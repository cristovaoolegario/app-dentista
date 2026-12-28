//go:build e2e

// Package app testa o produto: o binário real contra Postgres e Mailpit.
// Cria uma base e um utilizador próprios e apaga-os no fim.
package app

import (
	"bytes"
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/http/cookiejar"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"runtime"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"github.com/jackc/pgx/v5"
	pw "github.com/mxschmitt/playwright-go"
)

var (
	baseURL  string
	adminURL string // a base de teste, como dono
	appURL   string // a mesma, com os direitos da aplicação
	browser  pw.Browser
	mailpit  = env("E2E_MAILPIT_URL", "http://127.0.0.1:8025")
)

func env(name, fallback string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return fallback
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

func TestMain(m *testing.M) {
	code, err := setup(m)
	if err != nil {
		fmt.Fprintln(os.Stderr, "preparar os testes:", err)
		code = 1
	}
	os.Exit(code)
}

func setup(m *testing.M) (code int, err error) {
	ctx := context.Background()
	db, err := url.Parse(env("E2E_ADMIN_DATABASE_URL", "postgres://postgres:dev@127.0.0.1:5432/postgres"))
	if err != nil {
		return 0, err
	}
	conn, err := pgx.Connect(ctx, db.String())
	if err != nil {
		return 0, err
	}
	defer func() { err = errors.Join(err, conn.Close(ctx)) }()

	name := "e2e_" + strings.ToLower(rand.Text()[:10])
	if _, err := conn.Exec(ctx, "create database "+name); err != nil {
		return 0, err
	}
	defer func() {
		_, e := conn.Exec(ctx, "drop database "+name+" with (force)")
		_, e2 := conn.Exec(ctx, "drop role if exists "+name)
		err = errors.Join(err, e, e2)
	}()
	db.Path = "/" + name
	adminURL = db.String()
	db.User = url.UserPassword(name, name)
	appURL = db.String()

	dir, err := os.MkdirTemp("", "e2e")
	if err != nil {
		return 0, err
	}
	defer func() { err = errors.Join(err, os.RemoveAll(dir)) }()
	binary := filepath.Join(dir, "app")
	if runtime.GOOS == "windows" {
		binary += ".exe"
	}
	build := []string{"build", "-o", binary}
	if os.Getenv("E2E_RACE") != "" { // precisa de um compilador de C
		build = append(build, "-race")
	}
	if out, err := exec.Command("go", append(build, "../../cmd/app")...).CombinedOutput(); err != nil {
		return 0, fmt.Errorf("go build: %w\n%s", err, out)
	}
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	addr := l.Addr().String()
	_ = l.Close()
	baseURL = "http://" + addr
	command := func(databaseURL string, args ...string) *exec.Cmd {
		c := exec.Command(binary, args...)
		c.Env = append(os.Environ(), "ADMIN_DATABASE_URL="+adminURL, "DATABASE_URL="+databaseURL, "APP_DB_PASSWORD=",
			"ADDR="+addr, "APP_URL="+baseURL, "SMTP_ADDR="+env("E2E_SMTP_ADDR", "127.0.0.1:1025"), "SMTP_USER=")
		return c
	}
	if out, err := command(appURL, "migrate").CombinedOutput(); err != nil {
		return 0, fmt.Errorf("migrate: %w\n%s", err, out)
	}
	// Um login só desta execução: não mexe na senha do app_user, comum a todo o servidor.
	if _, err := conn.Exec(ctx, fmt.Sprintf("create role %s login password '%s' in role app_user", name, name)); err != nil {
		return 0, err
	}
	if out, err := command(adminURL, "serve").CombinedOutput(); err == nil || !strings.Contains(string(out), "app_user") {
		return 0, fmt.Errorf("servir como dono das tabelas devia falhar: %v %s", err, out)
	}

	serve := command(appURL, "serve")
	var log bytes.Buffer
	serve.Stdout, serve.Stderr = &log, &log
	if err := serve.Start(); err != nil {
		return 0, err
	}
	defer func() {
		_ = serve.Process.Kill()
		_ = serve.Wait()
		if s := log.String(); strings.Contains(s, "@exemplo.com") || strings.Contains(s, "token=") {
			fmt.Println("FALHOU: o log tem e-mails ou links de entrada")
			code = 1
		} else if strings.Contains(s, "WARNING: DATA RACE") {
			fmt.Println("FALHOU: procure DATA RACE no log")
			code = 1
		}
		if code != 0 {
			fmt.Printf("log do servidor:\n%s", log.String())
		}
	}()
	if err := ready(); err != nil {
		return 1, err
	}

	options := &pw.RunOptions{Browsers: []string{"chromium-headless-shell"}, Stdout: os.Stderr}
	if err := pw.Install(options); err != nil {
		return 1, err
	}
	driver, err := pw.Run(options)
	if err != nil {
		return 1, err
	}
	defer func() { _ = driver.Stop() }()
	if browser, err = driver.Chromium.Launch(); err != nil {
		return 1, err
	}
	return m.Run(), nil
}

func ready() error {
	for range 100 {
		if r, err := http.Get(baseURL + "/healthz"); err == nil {
			_ = r.Body.Close()
			if r.StatusCode == http.StatusOK {
				return nil
			}
		}
		time.Sleep(100 * time.Millisecond)
	}
	return errors.New("o servidor não respondeu em 10 s")
}

// client guarda cookies e não segue redirecionamentos. Cada um liga de um IP
// local diferente, para não gastarem o mesmo limite.
type client struct {
	t    *testing.T
	http *http.Client
}

var clients atomic.Uint32

func newClient(t *testing.T) *client {
	jar, err := cookiejar.New(nil)
	must(t, err)
	dialer := net.Dialer{LocalAddr: &net.TCPAddr{IP: net.IPv4(127, 0, 1, byte(1+clients.Add(1)))}}
	transport := &http.Transport{DialContext: dialer.DialContext}
	t.Cleanup(transport.CloseIdleConnections)
	return &client{t, &http.Client{Jar: jar, Transport: transport, Timeout: 20 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}}
}

func (c *client) do(req *http.Request, want int) (string, *http.Response) {
	c.t.Helper()
	resp, err := c.http.Do(req)
	must(c.t, err)
	defer func() { _ = resp.Body.Close() }()
	body, err := io.ReadAll(resp.Body)
	must(c.t, err)
	if resp.StatusCode != want {
		c.t.Fatalf("%s %s: veio %d, esperava %d: %s", req.Method, req.URL.Path, resp.StatusCode, want, body)
	}
	return string(body), resp
}

func (c *client) get(path string, want int) (string, *http.Response) {
	c.t.Helper()
	req, err := http.NewRequest("GET", baseURL+path, nil)
	must(c.t, err)
	return c.do(req, want)
}

func (c *client) post(path string, v url.Values, want int) (string, *http.Response) {
	c.t.Helper()
	req, err := http.NewRequest("POST", baseURL+path, strings.NewReader(v.Encode()))
	must(c.t, err)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	return c.do(req, want)
}

func newEmail() string { return strings.ToLower(rand.Text()) + "@exemplo.com" }

func signIn(t *testing.T, email string) *client {
	t.Helper()
	c := newClient(t)
	c.post("/auth/link", url.Values{"email": {email}}, http.StatusAccepted)
	c.post("/auth/session", url.Values{"token": {token(t, email)}}, http.StatusSeeOther)
	return c
}

var link = regexp.MustCompile(`http\S+/entrar\?token=([A-Z0-9]+)`)

// linkTo devolve o link do e-mail mais recente para este endereço.
func linkTo(t *testing.T, email string) []string {
	t.Helper()
	get := func(path string, out any) {
		resp, err := http.Get(mailpit + path)
		must(t, err)
		defer func() { _ = resp.Body.Close() }()
		must(t, json.NewDecoder(resp.Body).Decode(out))
	}
	for range 50 {
		var found struct{ Messages []struct{ ID string } }
		get("/api/v1/search?query="+url.QueryEscape(`to:"`+email+`"`), &found)
		if len(found.Messages) > 0 {
			var msg struct{ Text string }
			get("/api/v1/message/"+found.Messages[0].ID, &msg)
			if m := link.FindStringSubmatch(msg.Text); m != nil {
				return m
			}
			t.Fatalf("o e-mail não traz o link: %s", msg.Text)
		}
		time.Sleep(100 * time.Millisecond)
	}
	t.Fatal("o e-mail não chegou")
	return nil
}

func token(t *testing.T, email string) string { t.Helper(); return linkTo(t, email)[1] }

func connect(t *testing.T, url string) *pgx.Conn {
	t.Helper()
	conn, err := pgx.Connect(context.Background(), url)
	must(t, err)
	t.Cleanup(func() { _ = conn.Close(context.Background()) })
	return conn
}

func uuid() string {
	b := make([]byte, 16)
	_, _ = rand.Read(b)
	b[6], b[8] = b[6]&0x0f|0x40, b[8]&0x3f|0x80
	return fmt.Sprintf("%x-%x-%x-%x-%x", b[:4], b[4:6], b[6:8], b[8:10], b[10:])
}
