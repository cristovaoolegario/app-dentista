// O comando app é o produto: o servidor e as migrações do banco.
package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	_ "github.com/jackc/pgx/v5/stdlib" // driver "pgx" para o goose
	"github.com/pressly/goose/v3"

	"app-dentista/db"
	"app-dentista/internal/app"
	"app-dentista/internal/mail"
)

const usage = `uso: app <comando>
  serve    servidor HTTP
  migrate  aplica as migrações`

func main() {
	ctx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	if err := run(ctx, os.Args[1:]); err != nil {
		fmt.Fprintln(os.Stderr, "erro:", err)
		stop()
		os.Exit(1)
	}
}

func run(ctx context.Context, args []string) error {
	if len(args) == 1 {
		switch args[0] {
		case "serve":
			return serve(ctx)
		case "migrate":
			return migrate(ctx)
		}
	}
	return errors.New(usage)
}

func env(name, fallback string) string {
	if v := os.Getenv(name); v != "" {
		return v
	}
	return fallback
}

func required(name string) (string, error) {
	v := os.Getenv(name)
	if v == "" {
		return "", fmt.Errorf("falta a variável %s", name)
	}
	return v, nil
}

// config usa por defeito o servidor e o Mailpit locais.
func config() app.Config {
	appURL := strings.TrimSuffix(env("APP_URL", "http://localhost:8080"), "/")
	return app.Config{
		AppURL:      appURL,
		BehindProxy: os.Getenv("BEHIND_PROXY") == "true",
		Mail: mail.Sender{
			Addr: env("SMTP_ADDR", "localhost:1025"), From: env("MAIL_FROM", "app@localhost.test"),
			User: os.Getenv("SMTP_USER"), Password: os.Getenv("SMTP_PASSWORD"),
			RequireTLS: strings.HasPrefix(appURL, "https://"),
		},
	}
}

func serve(ctx context.Context) error {
	url, err := required("DATABASE_URL")
	if err != nil {
		return err
	}
	pool, err := pgxpool.New(ctx, url)
	if err != nil {
		return err
	}
	defer pool.Close()
	// Para o dono das tabelas o isolamento não vale, e todos veriam tudo.
	var isolated bool
	if err := pool.QueryRow(ctx, "select row_security_active('clinics')").Scan(&isolated); err != nil {
		return err
	}
	if !isolated {
		return errors.New("DATABASE_URL tem de usar app_user, não o dono das tabelas")
	}

	log := slog.New(slog.NewJSONHandler(os.Stdout, nil))
	srv := &http.Server{
		Addr: env("ADDR", "127.0.0.1:8080"), Handler: app.New(pool, config(), log),
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 15 * time.Second,
		WriteTimeout: 30 * time.Second, IdleTimeout: 2 * time.Minute,
	}
	failed := make(chan error, 1)
	go func() { failed <- srv.ListenAndServe() }()
	log.Info("a ouvir", "addr", srv.Addr)
	select {
	case err := <-failed:
		return err
	case <-ctx.Done():
		done, cancel := context.WithTimeout(context.WithoutCancel(ctx), 15*time.Second)
		defer cancel()
		return srv.Shutdown(done)
	}
}

func migrate(ctx context.Context) (err error) {
	url, err := required("ADMIN_DATABASE_URL")
	if err != nil {
		return err
	}
	conn, err := sql.Open("pgx", url)
	if err != nil {
		return err
	}
	defer func() { err = errors.Join(err, conn.Close()) }()
	files, err := fs.Sub(db.Migrations, "migrations")
	if err != nil {
		return err
	}
	provider, err := goose.NewProvider(goose.DialectPostgres, conn, files)
	if err != nil {
		return err
	}
	results, err := provider.Up(ctx)
	for _, r := range results {
		fmt.Println(r)
	}
	if err != nil {
		return err
	}
	// As migrações criam app_user sem login; a senha vem do ambiente.
	password := os.Getenv("APP_DB_PASSWORD")
	if password == "" {
		return nil
	}
	var stmt string
	if err := conn.QueryRowContext(ctx,
		"select format('alter role app_user login password %L', $1::text)", password).Scan(&stmt); err != nil {
		return err
	}
	_, err = conn.ExecContext(ctx, stmt)
	return err
}
