// Package app é o produto. As páginas são HTML do servidor; quem pode ver e
// mudar o quê é decidido pelo Postgres, linha a linha, e não aqui.
package app

import (
	"errors"
	"log/slog"
	"net/http"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgtype"
	"github.com/jackc/pgx/v5/pgxpool"

	"app-dentista/internal/mail"
	"app-dentista/internal/store"
)

const maxBody = 1 << 20

// Config é o que muda entre ambientes.
type Config struct {
	AppURL string // endereço público, sem barra no fim
	Mail   mail.Sender
	// Só um proxy nosso chega ao servidor, e diz o IP da pessoa em X-Forwarded-For.
	BehindProxy bool
}

type server struct {
	pool *pgxpool.Pool
	cfg  Config
	log  *slog.Logger
}

// New devolve o handler com todas as rotas.
func New(pool *pgxpool.Pool, cfg Config, log *slog.Logger) http.Handler {
	s := &server{pool: pool, cfg: cfg, log: log}
	limit := func(next http.HandlerFunc) http.HandlerFunc { // por rota
		l := newLimiter(30, 15*time.Minute)
		l.proxy = cfg.BehindProxy
		return l.wrap(next)
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", s.health)
	mux.HandleFunc("GET /static/{file}", static())
	mux.Handle("GET /{$}", http.RedirectHandler("/hoje", http.StatusSeeOther))
	mux.HandleFunc("GET /entrar", s.loginPage)
	mux.HandleFunc("POST /auth/link", limit(s.requestLink))
	mux.HandleFunc("POST /auth/session", limit(s.login))
	mux.HandleFunc("POST /auth/logout", s.logout)
	mux.HandleFunc("GET /primeiro-acesso", s.user(firstAccess))
	mux.HandleFunc("GET /hoje", s.user(inClinic(today)))
	mux.HandleFunc("GET /ajustes", s.user(settings))
	mux.HandleFunc("POST /consultorio", s.user(saveClinic))
	mux.HandleFunc("GET /pacientes", s.user(inClinic(patients)))
	mux.HandleFunc("POST /pacientes", s.user(inClinic(createPatient)))
	mux.HandleFunc("GET /pacientes/nova", s.user(inClinic(newPatient)))
	mux.HandleFunc("GET /pacientes/{id}", s.user(inClinic(patient)))
	mux.HandleFunc("POST /pacientes/{id}", s.user(inClinic(updatePatient)))
	mux.HandleFunc("GET /pacientes/{id}/editar", s.user(inClinic(editPatient)))
	mux.HandleFunc("POST /pacientes/{id}/dentes", s.user(inClinic(markTeeth)))
	mux.HandleFunc("GET /pacientes/{id}/atendimento", s.user(inClinic(newVisit)))
	mux.HandleFunc("POST /pacientes/{id}/atendimento", s.user(inClinic(createVisit)))
	mux.HandleFunc("GET /pacientes/{id}/atendimentos/{visit}/corrigir", s.user(inClinic(correctVisit)))
	mux.HandleFunc("POST /pacientes/{id}/atendimentos/{visit}/corrigir", s.user(inClinic(correctVisit)))
	mux.HandleFunc("POST /pacientes/{id}/retornos/{recall}", s.user(inClinic(closeRecall)))

	mux.HandleFunc("GET /agenda", s.user(inClinic(agenda)))
	mux.HandleFunc("POST /agenda", s.user(inClinic(createAppointment)))
	mux.HandleFunc("POST /agenda/{id}/mudar", s.user(inClinic(onAppointment(moveAppointment))))
	mux.HandleFunc("POST /agenda/{id}/situacao", s.user(inClinic(onAppointment(situateAppointment))))
	mux.HandleFunc("POST /agenda/{id}/desmarcar", s.user(inClinic(onAppointment(cancelAppointment))))
	mux.HandleFunc("GET /planos", s.user(inClinic(plans)))
	mux.HandleFunc("GET /planos/{id}", s.user(inClinic(planPage("plano", "Plano"))))
	mux.HandleFunc("GET /planos/{id}/novo", s.user(inClinic(planPage("novo-plano", "Plano"))))
	mux.HandleFunc("GET /planos/{id}/folha", s.user(inClinic(planPage("folha", "Folha do plano"))))
	mux.HandleFunc("POST /planos/{id}", s.user(inClinic(onPlan(savePlan))))
	mux.HandleFunc("POST /planos/{id}/resposta", s.user(inClinic(onPlan(answerPlan))))
	mux.HandleFunc("POST /planos/{id}/reabrir", s.user(inClinic(onPlan(reopenPlan))))
	mux.HandleFunc("POST /planos/{id}/feito", s.user(inClinic(onPlan(doneInPlan))))
	mux.HandleFunc("GET /precos", s.user(inClinic(prices)))
	mux.HandleFunc("POST /precos", s.user(inClinic(addPrice)))
	mux.HandleFunc("POST /precos/{id}", s.user(inClinic(changePrice)))
	mux.HandleFunc("GET /mais", s.user(inClinic(more)))
	mux.HandleFunc("GET /retornos", s.user(inClinic(recalls)))
	mux.HandleFunc("POST /retornos/{id}/chamou", s.user(inClinic(messaged)))

	// Recusa escritas vindas de outros sites (CSRF).
	return s.logged(headers(http.NewCrossOriginProtection().Handler(mux)))
}

func (s *server) health(w http.ResponseWriter, r *http.Request) {
	if err := s.pool.Ping(r.Context()); err != nil {
		http.Error(w, "banco indisponível", http.StatusServiceUnavailable)
		return
	}
	_, _ = w.Write([]byte("ok\n"))
}

func headers(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		h := w.Header()
		h.Set("Cache-Control", "no-store")
		h.Set("Referrer-Policy", "no-referrer") // o link de entrada leva o segredo no endereço
		h.Set("X-Content-Type-Options", "nosniff")
		r.Body = http.MaxBytesReader(w, r.Body, maxBody)
		next.ServeHTTP(w, r)
	})
}

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(status int) {
	w.status = status
	w.ResponseWriter.WriteHeader(status)
}

// logged regista a rota, nunca o endereço: sem segredos nem e-mails nos logs.
func (s *server) logged(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start, sw := time.Now(), &statusWriter{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(sw, r)
		s.log.Info("pedido", "route", r.Pattern, "status", sw.status, "ms", time.Since(start).Milliseconds())
	})
}

// reply escreve a resposta, depois de a transação fechar bem.
type reply func(w http.ResponseWriter)

func redirect(r *http.Request, to string) reply {
	return func(w http.ResponseWriter) { http.Redirect(w, r, to, http.StatusSeeOther) }
}

// user corre um pedido de quem tem sessão numa transação em que o banco sabe
// quem é. Os outros vão para a entrada.
func (s *server) user(h func(*http.Request, *store.Queries) (reply, error)) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id, err := s.sessionUser(r)
		if err != nil {
			s.fail(w, r, "ler a sessão", err)
			return
		}
		if !id.Valid {
			http.Redirect(w, r, "/entrar", http.StatusSeeOther)
			return
		}
		var answer reply
		err = pgx.BeginFunc(r.Context(), s.pool, func(tx pgx.Tx) error {
			q := store.New(tx)
			if err := q.SetUser(r.Context(), id.String()); err != nil {
				return err
			}
			answer, err = h(r, q)
			return err
		})
		if errors.Is(err, errPlanChanged) {
			http.Redirect(w, r, "/planos/"+r.PathValue("id")+"?mudou", http.StatusSeeOther)
			return
		}
		if err != nil {
			s.fail(w, r, "pedido falhou", err)
			return
		}
		answer(w)
	}
}

func (s *server) fail(w http.ResponseWriter, r *http.Request, what string, err error) {
	s.log.Error(what, "route", r.Pattern, "err", safe(err))
	render(w, http.StatusInternalServerError, "erro.html", nil)
}

// sessionUser devolve um ID vazio se não houver sessão válida.
func (s *server) sessionUser(r *http.Request) (pgtype.UUID, error) {
	c, err := r.Cookie(s.cookieName())
	if err != nil {
		return pgtype.UUID{}, nil //nolint:nilerr // só diz que não há cookie
	}
	return orEmpty(store.New(s.pool).SessionUser(r.Context(), hash(c.Value)))
}
