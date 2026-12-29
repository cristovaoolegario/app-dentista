package app

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgtype"

	"app-dentista/internal/store"
)

// kinds são os tratamentos e o que mais se anota num dente, com o género do nome.
var kinds = map[string]struct{ name, end string }{
	"restauracao": {"restauração", "a"}, "canal": {"canal", "o"}, "coroa": {"coroa", "a"}, "extracao": {"extração", "a"},
	"implante": {"implante", "o"}, "selante": {"selante", "o"}, "limpeza": {"limpeza", "a"}, "ausente": {}, "nasceu": {},
}

var faceNames = []string{"oclusal", "mesial", "distal", "vestibular", "lingual"}

// change é o que a página pede para mudar num dente. Sem ID, é uma marca nova.
type change struct {
	ID       string   `json:"id,omitempty"`
	Kind     string   `json:"tipo"`
	Tooth    int16    `json:"dente,omitempty"`
	Faces    []string `json:"faces,omitempty"`
	Material string   `json:"material,omitempty"`
	State    string   `json:"estado"` // fazer, feito ou veio
	Sessions int16    `json:"sessoes,omitempty"`
	Planned  int16    `json:"total,omitempty"`
	Remove   bool     `json:"tirar,omitempty"`
}

type recall struct {
	Due    string `json:"data"`
	Reason string `json:"motivo"`
}

// changes é o que vem no campo "mudancas" dos formulários.
type changes struct {
	Teeth  []change `json:"dentes"`
	Recall *recall  `json:"retorno"`
	due    pgtype.Date
}

// readChanges confere tudo: a página é nossa, mas o pedido pode não ser.
func readChanges(s string, now time.Time) (c changes, ok bool) {
	if s == "" {
		return c, true
	}
	d := json.NewDecoder(strings.NewReader(s))
	d.DisallowUnknownFields()
	if d.Decode(&c) != nil || d.More() || len(c.Teeth) > 60 {
		return c, false
	}
	for i := range c.Teeth {
		if !c.Teeth[i].valid() {
			return c, false
		}
	}
	if c.Recall != nil {
		due, err := time.Parse(time.DateOnly, c.Recall.Due)
		c.Recall.Reason = oneLine(c.Recall.Reason)
		n := utf8.RuneCountInString(c.Recall.Reason)
		if today := dateOf(now).Time; err != nil || !due.After(today) || due.After(today.AddDate(5, 0, 0)) || n == 0 || n > 60 {
			return c, false
		}
		c.due = pgtype.Date{Time: due, Valid: true}
	}
	return c, true
}

func (c *change) valid() bool {
	if _, known := kinds[c.Kind]; !known {
		return false
	}
	c.Material = oneLine(c.Material)
	slices.SortFunc(c.Faces, func(a, b string) int { return slices.Index(faceNames, a) - slices.Index(faceNames, b) })
	c.Faces = slices.Compact(c.Faces)
	noted := c.Kind == "ausente" || c.Kind == "nasceu"
	switch {
	case (c.Kind == "limpeza") != (c.Tooth == 0), c.Tooth != 0 && !isTooth(c.Tooth),
		c.Tooth > 50 && (c.Kind == "nasceu" || c.Kind == "implante"),
		!slices.Contains([]string{"fazer", "feito", "veio"}, c.State), noted && c.State != "veio",
		len(c.Faces) > 0 && c.Kind != "restauracao", slices.ContainsFunc(c.Faces, func(f string) bool { return !slices.Contains(faceNames, f) }),
		c.Material != "" && c.Kind != "restauracao" && c.Kind != "coroa", utf8.RuneCountInString(c.Material) > 40,
		c.Sessions < 0, c.Planned < c.Sessions, c.Planned > 20:
		return false
	}
	var id pgtype.UUID
	return c.ID == "" || id.Scan(c.ID) == nil
}

// isTooth diz se o número da FDI existe: 11 a 48 e, de leite, 51 a 85.
func isTooth(n int16) bool {
	last := int16(8)
	if n > 50 {
		last = 5
	}
	return n > 10 && n < 90 && n%10 > 0 && n%10 <= last
}

// text é a mudança em palavras, para ficar junto do atendimento.
func (c change) text() string {
	k := kinds[c.Kind]
	s := k.name
	switch c.Kind {
	case "ausente":
		return strconv.Itoa(int(c.Tooth)) + ", ausente"
	case "nasceu":
		return strconv.Itoa(int(c.Tooth)) + ", já nasceu"
	}
	if c.Tooth != 0 {
		s = strconv.Itoa(int(c.Tooth)) + ", " + s
	} else {
		s = strings.ToUpper(s[:1]) + s[1:]
	}
	switch {
	case c.State == "feito":
		s += " feit" + k.end
	case c.Sessions > 0:
		s += fmt.Sprintf(", sessão %d de %d", c.Sessions, c.Planned)
	default:
		s += " a fazer"
	}
	details := []string{}
	if c.Material != "" {
		details = append(details, lowerFirst(c.Material))
	}
	if n := len(c.Faces); n > 0 {
		details = append(details, map[bool]string{true: "faces ", false: "face "}[n > 1]+join(c.Faces))
	}
	if len(details) > 0 {
		s += ": " + strings.Join(details, ", ")
	}
	return s
}

// join escreve "a, b e c".
func join(list []string) string {
	if len(list) < 2 {
		return strings.Join(list, "")
	}
	return strings.Join(list[:len(list)-1], ", ") + " e " + list[len(list)-1]
}

// apply guarda as mudanças. false = uma das marcas já não existe nesta ficha.
func apply(ctx context.Context, q *store.Queries, patient pgtype.UUID, list []change, day pgtype.Date) (bool, error) {
	for _, c := range list {
		tooth := pgtype.Int2{Int16: c.Tooth, Valid: c.Tooth != 0}
		if c.Faces == nil {
			c.Faces = []string{}
		}
		if c.ID != "" {
			var id pgtype.UUID
			_ = id.Scan(c.ID) // já conferido
			n, err := q.ChangeTreatment(ctx, store.ChangeTreatmentParams{ID: id, PatientID: patient, Kind: c.Kind, Tooth: tooth, Faces: c.Faces,
				Material: c.Material, State: c.State, Sessions: c.Sessions, Planned: c.Planned, Day: day, Removed: c.Remove})
			if err != nil || n == 0 {
				return false, err
			}
			continue
		}
		p := store.AddTreatmentParams{PatientID: patient, Kind: c.Kind, Tooth: tooth, Faces: c.Faces, Material: c.Material,
			State: c.State, Sessions: c.Sessions, Planned: c.Planned}
		if c.State == "feito" {
			p.DoneOn = day
		}
		if c.Sessions > 0 {
			p.StartedOn = day
		}
		if err := q.AddTreatment(ctx, p); err != nil {
			return false, err
		}
	}
	return true, nil
}

// mark é uma marca como o desenho dos dentes a lê, igual à da demonstração.
type mark struct {
	ID       string    `json:"id,omitempty"`
	Kind     string    `json:"tipo"`
	Name     string    `json:"nome,omitempty"` // só do que não tem desenho
	Tooth    int16     `json:"dente,omitempty"`
	Faces    []string  `json:"faces,omitempty"`
	Material string    `json:"material,omitempty"`
	Done     string    `json:"feito,omitempty"` // a data, ou "antes" se já veio assim
	Sessions *sessions `json:"sessoes,omitempty"`
	Noted    string    `json:"anotado"`
}

type sessions struct {
	Done    int16  `json:"feitas"`
	Planned int16  `json:"total"`
	Since   string `json:"desde,omitempty"`
}

// chart é o que o odontograma precisa de saber.
type chart struct {
	ID       string          `json:"id"`
	Name     string          `json:"nome"`
	Child    bool            `json:"crianca"`
	Milk     bool            `json:"soLeite"` // antes dos seis anos, ainda só há dentes de leite
	Tooth    int             `json:"escolhido,omitempty"`
	Marks    []mark          `json:"marcas"`
	First    []mark          `json:"primeiras"`
	FirstDay string          `json:"primeiroDia,omitempty"`
	Booked   map[string]slot `json:"marcados,omitempty"` // por tratamento, o próximo horário
	Plans    []planView      `json:"planos,omitempty"`
	Prices   []price         `json:"precos,omitempty"` // só para registrar: diz quando chamar de volta
}

// Dos seis aos doze anos convivem os dois tipos de dente.
const firstPermanent, lastMilk = 6 * 12, 13 * 12

func readChart(ctx context.Context, q *store.Queries, p store.Patient, now time.Time) (chart, error) {
	v := chart{ID: p.ID.String(), Name: called(p.Name, p.SocialName), Marks: []mark{}, First: []mark{}}
	if p.Birth.Valid {
		m := months(p.Birth, now)
		v.Child, v.Milk = m < lastMilk, m < firstPermanent
	}
	list, err := q.Treatments(ctx, p.ID)
	if err != nil {
		return v, err
	}
	for _, t := range list {
		v.Marks = append(v.Marks, markOf(t))
	}
	plans, err := readPlans(ctx, q, []pgtype.UUID{p.ID})
	if err != nil {
		return v, err
	}
	v.Plans = plans[v.ID]
	first, err := q.FirstDay(ctx, p.ID)
	if err != nil {
		return v, err
	}
	for _, f := range first {
		var was struct {
			Kind     string
			Tooth    int16
			Faces    []string
			Material string
			State    string
		}
		if err := json.Unmarshal(f.Mark, &was); err != nil {
			return v, fmt.Errorf("ler o primeiro odontograma: %w", err)
		}
		v.FirstDay = iso(f.FoundOn)
		if was.Kind == "limpeza" || was.Kind == "outro" {
			continue
		}
		m := mark{Kind: was.Kind, Tooth: was.Tooth, Faces: was.Faces, Material: was.Material, Noted: v.FirstDay}
		if was.State == "veio" { // o que se fez aqui nesse dia ainda estava por fazer quando a pessoa chegou
			m.Done = "antes"
		}
		v.First = append(v.First, m)
	}
	return v, nil
}

func markOf(t store.Treatment) mark {
	m := mark{ID: t.ID.String(), Kind: t.Kind, Name: t.Name, Tooth: t.Tooth.Int16, Faces: t.Faces, Material: t.Material, Noted: iso(t.FoundOn)}
	switch t.State {
	case "feito":
		m.Done = iso(t.DoneOn)
	case "veio":
		m.Done = "antes"
	}
	if t.Planned > 0 {
		m.Sessions = &sessions{t.Sessions, t.Planned, iso(t.StartedOn)}
	}
	return m
}

// has diz se todas as marcas a mudar ainda estão na ficha.
func (v chart) has(list []change) bool {
	return !slices.ContainsFunc(list, func(c change) bool {
		return c.ID != "" && !slices.ContainsFunc(v.Marks, func(m mark) bool { return m.ID == c.ID })
	})
}

func iso(d pgtype.Date) string {
	if !d.Valid {
		return ""
	}
	return d.Time.Format(time.DateOnly)
}

// markTeeth guarda o que se marca direto no odontograma.
func markTeeth(r *http.Request, q *store.Queries, f frame) (reply, error) {
	p, ok, err := readPatient(r, q)
	if err != nil {
		return nil, err
	}
	if !ok {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	c, ok := readChanges(r.PostFormValue("mudancas"), time.Now())
	if !ok || len(c.Teeth) == 0 || c.Recall != nil {
		return page(http.StatusUnprocessableEntity, "erro.html", nil), nil
	}
	to := "/pacientes/" + p.ID.String()
	if ok, err = apply(r.Context(), q, p.ID, c.Teeth, dateOf(time.Now())); err != nil {
		return nil, err
	}
	if !ok { // outra pessoa tirou a marca entretanto: mostra a ficha como está
		return redirect(r, to+"?mudou"), nil
	}
	if err := plansFollow(r.Context(), q, p.ID); err != nil {
		return nil, err
	}
	return redirect(r, to+"?marcado&dente="+strconv.Itoa(int(c.Teeth[0].Tooth))), nil
}
