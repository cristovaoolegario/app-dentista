package app

import (
	"crypto/rand"
	"crypto/sha256"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"

	"app-dentista/internal/mail"
	"app-dentista/internal/store"
)

const sessionAge = 30 * 24 * time.Hour // igual a sessions.expires_at

func hash(secret string) []byte {
	h := sha256.Sum256([]byte(secret))
	return h[:]
}

// orEmpty troca "nenhuma linha" pelo valor vazio.
func orEmpty[T any](v T, err error) (T, error) {
	if errors.Is(err, pgx.ErrNoRows) {
		err = nil
	}
	return v, err
}

// safe tira do erro o que não pode ir para o log: o Postgres junta em Detail
// valores das linhas.
func safe(err error) error {
	if pg, ok := errors.AsType[*pgconn.PgError](err); ok {
		return fmt.Errorf("banco %s: %s", pg.Code, pg.Message)
	}
	return err
}

// loginView é um dos três estados da entrada: confirmar (Token), link enviado
// (Sent) ou o formulário, com ou sem erro.
type loginView struct {
	Token string
	Sent  bool
	Error string
	Email string
}

func loginError(w http.ResponseWriter, r *http.Request, status int, message string) {
	render(w, status, "entrar.html", loginView{Error: message, Email: r.PostFormValue("email")})
}

// loginPage não gasta o link: há leitores de e-mail que abrem os links sozinhos,
// por isso a sessão só começa quando a pessoa toca no botão.
func (s *server) loginPage(w http.ResponseWriter, r *http.Request) {
	token := r.URL.Query().Get("token")
	if token == "" {
		if id, err := s.sessionUser(r); err == nil && id.Valid {
			http.Redirect(w, r, "/hoje", http.StatusSeeOther)
			return
		}
	}
	render(w, http.StatusOK, "entrar.html", loginView{Token: token})
}

func (s *server) requestLink(w http.ResponseWriter, r *http.Request) {
	email, err := mail.ParseAddress(strings.ToLower(strings.TrimSpace(r.PostFormValue("email"))))
	if err != nil {
		loginError(w, r, http.StatusUnprocessableEntity, "Confira o e-mail. Ele precisa ser como nome@exemplo.com.")
		return
	}
	token := rand.Text()
	allowed, err := store.New(s.pool).RequestLink(r.Context(), store.RequestLinkParams{Email: email, TokenHash: hash(token)})
	if err != nil {
		s.fail(w, r, "pedir link", err)
		return
	}
	if !allowed {
		loginError(w, r, http.StatusTooManyRequests, "Já mandamos três links para este e-mail. Use o último ou espere 15 minutos.")
		return
	}
	link := s.cfg.AppURL + "/entrar?token=" + url.QueryEscape(token)
	if err := s.cfg.Mail.Send(r.Context(), email, "Seu link para entrar na Ficha do dentista",
		"Abra este link para entrar. Ele vale por 15 minutos e só funciona uma vez:\n\n"+link+
			"\n\nSe não foi você que pediu, ignore este e-mail.\n"); err != nil {
		s.log.Error("mandar link", "err", err)
		loginError(w, r, http.StatusBadGateway, "O e-mail não saiu. Tente de novo daqui a pouco.")
		return
	}
	render(w, http.StatusAccepted, "entrar.html", loginView{Sent: true, Email: email})
}

func (s *server) login(w http.ResponseWriter, r *http.Request) {
	session := rand.Text()
	id, err := orEmpty(store.New(s.pool).Login(r.Context(), store.LoginParams{
		TokenHash: hash(r.PostFormValue("token")), SessionHash: hash(session),
	}))
	if err != nil {
		s.fail(w, r, "entrar", err)
		return
	}
	if !id.Valid {
		loginError(w, r, http.StatusUnauthorized, "Este link venceu ou já foi usado. Peça outro.")
		return
	}
	http.SetCookie(w, s.cookie(session, sessionAge))
	http.Redirect(w, r, "/hoje", http.StatusSeeOther)
}

func (s *server) logout(w http.ResponseWriter, r *http.Request) {
	if c, err := r.Cookie(s.cookieName()); err == nil {
		if err := store.New(s.pool).Logout(r.Context(), hash(c.Value)); err != nil {
			s.fail(w, r, "sair", err)
			return
		}
	}
	http.SetCookie(w, s.cookie("", -time.Second))
	http.Redirect(w, r, "/entrar", http.StatusSeeOther)
}

func (s *server) secure() bool { return strings.HasPrefix(s.cfg.AppURL, "https://") }

// O prefixo __Host- impede que um subdomínio imponha o cookie, mas exige HTTPS.
func (s *server) cookieName() string {
	if s.secure() {
		return "__Host-session"
	}
	return "session"
}

func (s *server) cookie(value string, age time.Duration) *http.Cookie {
	return &http.Cookie{
		Name: s.cookieName(), Value: value, Path: "/", MaxAge: int(age.Seconds()),
		HttpOnly: true, Secure: s.secure(), SameSite: http.SameSiteLaxMode,
	}
}
