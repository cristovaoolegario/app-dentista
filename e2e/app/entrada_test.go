//go:build e2e

package app

import (
	"context"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"testing"
)

var clinic = url.Values{"person": {"Lívia Moura"}, "clinic": {"Lívia Moura Odontologia"}, "cro": {""},
	"phone": {"(11) 90000-0001"}, "weekday": {"1", "2", "3"},
	"opens": {"8:30"}, "closes": {"18:00"}, "lunch_from": {"12:00"}, "lunch_to": {"14:00"}}

func with(field string, values ...string) url.Values {
	v := url.Values{}
	for k, old := range clinic {
		v[k] = old
	}
	v[field] = values
	return v
}

func goesTo(t *testing.T, resp *http.Response, want string) {
	t.Helper()
	if got := resp.Header.Get("Location"); got != want {
		t.Errorf("foi para %q, esperava %q", got, want)
	}
}

func TestEntrar(t *testing.T) {
	t.Parallel()
	email := newEmail()
	c := newClient(t)
	for _, path := range []string{"/hoje", "/ajustes", "/primeiro-acesso"} {
		_, resp := c.get(path, 303)
		goesTo(t, resp, "/entrar")
	}
	c.post("/consultorio", clinic, 303)

	c.post("/auth/link", url.Values{"email": {" " + strings.ToUpper(email)}}, 202)
	secret := token(t, email)
	// Um leitor de e-mail que abra o link sozinho não o gasta.
	for range 2 {
		if body, _ := c.get("/entrar?token="+secret, 200); !strings.Contains(body, secret) {
			t.Error("a página não leva o segredo no formulário")
		}
	}
	_, resp := c.post("/auth/session", url.Values{"token": {secret}}, 303)
	cookie := resp.Cookies()[0]
	if !cookie.HttpOnly || cookie.SameSite != http.SameSiteLaxMode || cookie.Path != "/" {
		t.Errorf("cookie: %+v", cookie)
	}
	_, resp = c.get("/hoje", 303)
	goesTo(t, resp, "/primeiro-acesso")
	_, resp = c.get("/entrar", 303) // já entrou
	goesTo(t, resp, "/hoje")

	newClient(t).post("/auth/session", url.Values{"token": {secret}}, 401) // só serve uma vez

	// Sair mata a sessão no servidor, e não só o cookie.
	c.post("/auth/logout", nil, 303)
	req, err := http.NewRequest("GET", baseURL+"/hoje", nil)
	must(t, err)
	req.AddCookie(&http.Cookie{Name: "session", Value: cookie.Value})
	_, resp = newClient(t).do(req, 303)
	goesTo(t, resp, "/entrar")
}

func TestRecusas(t *testing.T) {
	t.Parallel()
	c := newClient(t)
	c.post("/auth/link", url.Values{"email": {"não é e-mail"}}, 422)
	c.post("/auth/link", url.Values{"email": {"a@exemplo.com\r\nBcc: b@exemplo.com"}}, 422)
	c.post("/auth/session", url.Values{"token": {"inventado"}}, 401)

	email := newEmail()
	for range 3 {
		c.post("/auth/link", url.Values{"email": {email}}, 202)
	}
	c.post("/auth/link", url.Values{"email": {email}}, 429)

	late := newEmail()
	c.post("/auth/link", url.Values{"email": {late}}, 202)
	_, err := connect(t, adminURL).Exec(context.Background(), "update login_tokens set expires_at = now() where email = $1", late)
	must(t, err)
	c.post("/auth/session", url.Values{"token": {token(t, late)}}, 401)

	// Outro site não muda nada em nome de quem entrou.
	mine := signIn(t, newEmail())
	req, err := http.NewRequest("POST", baseURL+"/consultorio", strings.NewReader(clinic.Encode()))
	must(t, err)
	req.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	req.Header.Set("Sec-Fetch-Site", "cross-site")
	mine.do(req, 403)

	// Quem insiste do mesmo lugar espera.
	stubborn := newClient(t)
	for range 30 {
		stubborn.post("/auth/session", nil, 401)
	}
	stubborn.post("/auth/session", nil, 429)
}

func TestConsultorio(t *testing.T) {
	t.Parallel()
	email := newEmail()
	c := signIn(t, email)
	for _, wrong := range []url.Values{with("person", " "), with("clinic", ""), with("person", strings.Repeat("a", 121)),
		with("cro", "12345"), with("phone", "90000"), with("weekday"), with("weekday", "7")} {
		if body, _ := c.post("/consultorio", wrong, 422); !strings.Contains(body, `class="erro"`) || !strings.Contains(body, "Abrir o consultório") {
			t.Errorf("%v: sem o erro, ou fora do primeiro acesso", wrong)
		}
	}
	_, resp := c.get("/hoje", 303)
	goesTo(t, resp, "/primeiro-acesso")

	// Dois toques no botão abrem um consultório só.
	var both sync.WaitGroup
	for range 2 {
		both.Go(func() { c.post("/consultorio", clinic, 303) })
	}
	both.Wait()
	var count int
	must(t, connect(t, adminURL).QueryRow(context.Background(), `select count(*) from clinics c
		where c.phone = '11900000001' and not exists (select 1 from members m where m.clinic_id = c.id)`).Scan(&count))
	if count != 0 {
		t.Errorf("%d consultórios sem dono", count)
	}

	c.post("/consultorio", with("cro", "cro-sp 12.345"), 303)
	c.post("/consultorio", with("person", `<b>"Ana"</b>`), 303)
	body, _ := c.get("/ajustes", 200)
	if strings.Contains(body, "<b>") || !strings.Contains(body, "&lt;b&gt;") {
		t.Error("o nome virou HTML")
	}
	c.post("/consultorio", with("cro", "cro-sp 12.345"), 303)

	// Entrar de novo encontra tudo.
	body, _ = signIn(t, email).get("/ajustes", 200)
	for _, want := range []string{`value="Lívia Moura"`, `value="SP 12345"`, `value="(11) 90000-0001"`, `value="3" checked`, email} {
		if !strings.Contains(body, want) {
			t.Errorf("falta %s em Ajustes", want)
		}
	}
	if strings.Contains(body, `value="4" checked`) {
		t.Error("quinta ficou marcada")
	}
}

// Mesmo com um erro no servidor, o banco não mostra a um consultório o que é de outro.
func TestIsolamento(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	a, b := newEmail(), newEmail()
	signIn(t, a).post("/consultorio", with("clinic", "Consultório A"), 303)
	signIn(t, b).post("/consultorio", with("clinic", "Consultório B"), 303)
	var id string
	must(t, connect(t, adminURL).QueryRow(ctx, "select id::text from users where email = $1", a).Scan(&id))

	conn := connect(t, appURL)
	count := func(table string) (n int) {
		t.Helper()
		must(t, conn.QueryRow(ctx, "select count(*) from "+table).Scan(&n))
		return n
	}
	if count("users")+count("clinics") != 0 {
		t.Error("sem sessão, vê-se alguma coisa")
	}
	_, err := conn.Exec(ctx, "select set_config('app.user_id', $1, false)", id)
	must(t, err)
	var name, email string
	must(t, conn.QueryRow(ctx, "select c.name, u.email from clinics c, users u").Scan(&name, &email))
	if count("clinics") != 1 || count("users") != 1 || name != "Consultório A" || email != a {
		t.Errorf("A vê %d consultórios e %d pessoas; o primeiro é %q, de %s", count("clinics"), count("users"), name, email)
	}
	for _, forbidden := range []string{
		"select * from sessions", "select * from login_tokens", "select * from members",
		"update clinics set name = 'x'", "delete from clinics", "update users set email = 'x@exemplo.com'",
		"insert into members select id, cur_clinic() from users", "alter table clinics disable row level security",
	} {
		if _, err := conn.Exec(ctx, forbidden); err == nil {
			t.Errorf("a aplicação conseguiu: %s", forbidden)
		}
	}
}
