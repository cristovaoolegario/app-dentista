package app

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgtype"

	"app-dentista/internal/store"
)

const maxVisit = 5000

// visitForm é a página de registrar um atendimento.
type visitForm struct {
	frame
	Today         string // para as páginas com código
	Chart         chart
	NewID, Day    string
	Text          string
	NoCRO         bool
	Error, DayErr string
}

func newVisit(r *http.Request, q *store.Queries, f frame) (reply, error) {
	v, _, ok, err := visitPage(r, q, f, openPatient)
	if err != nil {
		return nil, err
	}
	if !ok {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	if day, err := time.Parse(time.DateOnly, r.URL.Query().Get("dia")); err == nil && !day.After(dateOf(time.Now()).Time) { // vem do horário na agenda
		v.Day = formatDate(pgtype.Date{Time: day, Valid: true})
	}
	return page(http.StatusOK, "registrar.html", v), nil
}

func visitPage(r *http.Request, q *store.Queries, f frame, read func(*http.Request, *store.Queries) (store.Patient, bool, error)) (v visitForm, p store.Patient, ok bool, err error) {
	if p, ok, err = read(r, q); err != nil || !ok {
		return v, p, false, err
	}
	now := time.Now()
	v = visitForm{frame: f, Today: iso(dateOf(now)), NewID: newID().String(), Day: formatDate(dateOf(now)), NoCRO: f.cro == ""}
	if v.Chart, err = readChart(r.Context(), q, p, now); err != nil {
		return v, p, false, err
	}
	v.Chart.Prices, err = readPrices(r, q)
	return v, p, true, err
}

func createVisit(r *http.Request, q *store.Queries, f frame) (reply, error) {
	v, p, ok, err := visitPage(r, q, f, readPatient)
	if err != nil {
		return nil, err
	}
	if !ok {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	now := time.Now()
	v.Text, v.Day = lines(r.PostFormValue("texto")), oneLine(r.PostFormValue("dia"))
	var id pgtype.UUID
	if id.Scan(r.PostFormValue("id")) == nil {
		v.NewID = id.String()
	} else {
		_ = id.Scan(v.NewID)
	}
	day, valid := parseDate(v.Day, now)
	if !valid || !day.Valid {
		v.DayErr = "Escreva o dia do atendimento, até hoje, como " + formatDate(dateOf(now)) + "."
	}
	c, valid := readChanges(r.PostFormValue("mudancas"), now)
	switch {
	case v.Text == "":
		v.Error = "Escreva o que você fez."
	case utf8.RuneCountInString(v.Text) > maxVisit:
		v.Error = "Use até " + strconv.Itoa(maxVisit) + " letras."
	case !valid || !v.Chart.has(c.Teeth): // por exemplo, outra pessoa mudou a ficha entretanto
		v.Error = "Esta ficha mudou enquanto você escrevia. Confira a lista e salve de novo."
	}
	if v.Error != "" || v.DayErr != "" {
		return page(http.StatusUnprocessableEntity, "registrar.html", v), nil
	}

	to := "/pacientes/" + p.ID.String()
	noted := []change{}
	for _, t := range c.Teeth {
		t.ID = ""
		noted = append(noted, t)
	}
	packed, err := json.Marshal(noted)
	if err != nil {
		return nil, err
	}
	created, err := q.CreateVisit(r.Context(), store.CreateVisitParams{ID: id, PatientID: p.ID, Day: day, Body: v.Text, Changes: packed})
	if err != nil {
		return nil, err
	}
	if created == 0 { // o mesmo formulário, enviado outra vez
		return redirect(r, to), nil
	}
	ok, err = apply(r.Context(), q, p.ID, c.Teeth, day)
	if err != nil {
		return nil, err
	}
	if !ok {
		return nil, errors.New("uma das marcas mudou durante o pedido")
	}
	if err := q.LinkVisit(r.Context(), store.LinkVisitParams{PatientID: p.ID, VisitID: id, Day: day}); err != nil {
		return nil, err
	}
	cleaned := slices.ContainsFunc(c.Teeth, func(t change) bool { return t.Kind == "limpeza" && t.State == "feito" })
	if err := q.CloseVisited(r.Context(), store.CloseVisitedParams{PatientID: p.ID, Day: day, Cleaned: cleaned}); err != nil {
		return nil, err
	}
	if err := plansFollow(r.Context(), q, p.ID); err != nil {
		return nil, err
	}
	if c.Recall != nil {
		if err := q.CloseSameRecall(r.Context(), store.CloseSameRecallParams{PatientID: p.ID, Reason: c.Recall.Reason}); err != nil {
			return nil, err
		}
		if err := q.CreateRecall(r.Context(), store.CreateRecallParams{PatientID: p.ID, VisitID: id, Reason: c.Recall.Reason, Due: c.due}); err != nil {
			return nil, err
		}
	}
	to += "?registrado"
	for _, t := range c.Teeth {
		if t.Tooth != 0 {
			to += "&dente=" + strconv.Itoa(int(t.Tooth))
			break
		}
	}
	return redirect(r, to), nil
}

type note struct{ When, Author, Text string }

type visitView struct {
	ID, Day, Author, Text string
	Changes               []string
	Corrections           []note
}

type recallView struct{ ID, Title, Agreed string }

func readVisits(ctx context.Context, q *store.Queries, patient pgtype.UUID) ([]visitView, error) {
	visits, err := q.Visits(ctx, patient)
	if err != nil {
		return nil, err
	}
	corrections, err := q.Corrections(ctx, patient)
	if err != nil {
		return nil, err
	}
	notes := map[pgtype.UUID][]note{}
	for _, c := range corrections {
		notes[c.VisitID] = append(notes[c.VisitID], note{formatDate(dateOf(c.CreatedAt.Time)), signed(c.Author, c.Cro), c.Body})
	}
	list := []visitView{}
	for _, v := range visits {
		row, err := viewVisit(v)
		if err != nil {
			return nil, err
		}
		row.Corrections = notes[v.ID]
		list = append(list, row)
	}
	return list, nil
}

func viewVisit(v store.Visit) (visitView, error) {
	row := visitView{ID: v.ID.String(), Day: formatDate(v.Day), Author: signed(v.Author, v.Cro), Text: v.Body}
	if written := dateOf(v.CreatedAt.Time); !written.Time.Equal(v.Day.Time) {
		row.Author += ", escrito em " + formatDate(written)
	}
	var noted []change
	if err := json.Unmarshal(v.Changes, &noted); err != nil {
		return row, fmt.Errorf("ler as mudanças do atendimento: %w", err)
	}
	for _, c := range noted {
		row.Changes = append(row.Changes, c.text())
	}
	return row, nil
}

func signed(name, cro string) string {
	if cro == "" {
		return name
	}
	return name + ", CRO " + cro
}

type correctionForm struct {
	frame
	PatientID, Name, NewID string
	Visit                  visitView
	Text, Error            string
}

// correctVisit mostra e guarda a correção de um atendimento. O texto original
// fica como estava, com a correção por baixo.
func correctVisit(r *http.Request, q *store.Queries, f frame) (reply, error) {
	p, ok, err := readPatient(r, q)
	if err != nil {
		return nil, err
	}
	var id pgtype.UUID
	var visit store.Visit
	if ok && id.Scan(r.PathValue("visit")) == nil {
		if visit, err = orEmpty(q.Visit(r.Context(), store.VisitParams{ID: id, PatientID: p.ID})); err != nil {
			return nil, err
		}
	}
	if !visit.ID.Valid {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	v := correctionForm{frame: f, PatientID: p.ID.String(), Name: called(p.Name, p.SocialName), NewID: newID().String()}
	if v.Visit, err = viewVisit(visit); err != nil {
		return nil, err
	}
	if r.Method != http.MethodPost {
		return page(http.StatusOK, "corrigir.html", v), nil
	}
	v.Text = lines(r.PostFormValue("texto"))
	if id.Scan(r.PostFormValue("id")) == nil {
		v.NewID = id.String()
	} else {
		_ = id.Scan(v.NewID)
	}
	if v.Text == "" {
		v.Error = "Escreva o que estava errado e o que é certo."
	} else if utf8.RuneCountInString(v.Text) > maxVisit {
		v.Error = "Use até " + strconv.Itoa(maxVisit) + " letras."
	}
	if v.Error != "" {
		return page(http.StatusUnprocessableEntity, "corrigir.html", v), nil
	}
	if err := q.CorrectVisit(r.Context(), store.CorrectVisitParams{ID: id, VisitID: visit.ID, PatientID: p.ID, Body: v.Text}); err != nil {
		return nil, err
	}
	return redirect(r, "/pacientes/"+v.PatientID+"?corrigido"), nil
}

// closeRecall tira um retorno da ficha: a pessoa já voltou, ou não vai voltar.
func closeRecall(r *http.Request, q *store.Queries, f frame) (reply, error) {
	p, ok, err := readPatient(r, q)
	if err != nil {
		return nil, err
	}
	var id pgtype.UUID
	if !ok || id.Scan(r.PathValue("recall")) != nil {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	if err := q.CloseRecall(r.Context(), store.CloseRecallParams{ID: id, PatientID: p.ID}); err != nil {
		return nil, err
	}
	return redirect(r, "/pacientes/"+p.ID.String()+"?voltou"), nil
}
