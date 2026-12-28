package app

import (
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	_ "time/tzdata" // o servidor pode não trazer a base de fusos
	"unicode"
	"unicode/utf8"

	"app-dentista/internal/store"
)

type weekday struct {
	Number  int32
	Name    string
	Checked bool
}

var weekdayNames = []string{"Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"}

// clinicView é o formulário do consultório, no primeiro acesso e em Ajustes.
type clinicView struct {
	First                      bool
	Saved                      bool
	Email                      string
	Person, Clinic, CRO, Phone string
	Weekdays                   []weekday
	Errors                     map[string]string // por campo
}

func (v *clinicView) check(days []int32) {
	v.Weekdays = nil
	for i, name := range weekdayNames {
		n := int32(i + 1) // #nosec G115 -- são seis dias
		v.Weekdays = append(v.Weekdays, weekday{n, name, slices.Contains(days, n)})
	}
}

func firstAccess(r *http.Request, q *store.Queries) (reply, error) {
	me, clinic, err := account(r, q)
	if err != nil {
		return nil, err
	}
	if clinic.Name != "" {
		return redirect(r, "/ajustes"), nil
	}
	v := clinicView{First: true, Email: me.Email}
	v.check([]int32{1, 2, 3, 4, 5})
	return page(http.StatusOK, "consultorio.html", v), nil
}

func settings(r *http.Request, q *store.Queries) (reply, error) {
	me, clinic, err := account(r, q)
	if err != nil {
		return nil, err
	}
	if clinic.Name == "" {
		return redirect(r, "/primeiro-acesso"), nil
	}
	v := clinicView{Saved: r.URL.Query().Has("salvo"), Email: me.Email,
		Person: me.Name, CRO: me.Cro, Clinic: clinic.Name, Phone: formatPhone(clinic.Phone)}
	v.check(clinic.Weekdays)
	return page(http.StatusOK, "consultorio.html", v), nil
}

func saveClinic(r *http.Request, q *store.Queries) (reply, error) {
	me, clinic, err := account(r, q)
	if err != nil {
		return nil, err
	}
	v := clinicView{First: clinic.Name == "", Email: me.Email, Errors: map[string]string{},
		Person: oneLine(r.PostFormValue("person")), Clinic: oneLine(r.PostFormValue("clinic")),
		CRO: oneLine(r.PostFormValue("cro")), Phone: oneLine(r.PostFormValue("phone"))}
	days := []int32{}
	for i := range weekdayNames {
		if n := i + 1; slices.Contains(r.PostForm["weekday"], strconv.Itoa(n)) {
			days = append(days, int32(n)) // #nosec G115 -- são seis dias
		}
	}
	v.check(days)

	for field, value := range map[string]string{"person": v.Person, "clinic": v.Clinic} {
		if value == "" {
			v.Errors[field] = map[string]string{"person": "Escreva o seu nome.", "clinic": "Escreva o nome do consultório."}[field]
		} else if utf8.RuneCountInString(value) > 120 {
			v.Errors[field] = "Use até 120 letras."
		}
	}
	cro, ok := parseCRO(v.CRO)
	if !ok {
		v.Errors["cro"] = "Escreva o estado e o número, como SP 12345."
	}
	phone, ok := parsePhone(v.Phone)
	if !ok {
		v.Errors["phone"] = "Escreva o número com DDD, como (11) 90000-0000."
	}
	if len(days) == 0 {
		v.Errors["weekday"] = "Escolha pelo menos um dia."
	}
	if len(v.Errors) > 0 {
		return page(http.StatusUnprocessableEntity, "consultorio.html", v), nil
	}
	if err := q.SaveClinic(r.Context(), store.SaveClinicParams{
		Person: v.Person, Cro: cro, Name: v.Clinic, Phone: phone, Weekdays: days,
	}); err != nil {
		return nil, err
	}
	if v.First {
		return redirect(r, "/hoje"), nil
	}
	return redirect(r, "/ajustes?salvo"), nil
}

// account devolve a pessoa e o consultório dela, vazio se ainda não o abriu.
func account(r *http.Request, q *store.Queries) (me store.MeRow, clinic store.MyClinicRow, err error) {
	if me, err = q.Me(r.Context()); err != nil {
		return me, clinic, err
	}
	clinic, err = orEmpty(q.MyClinic(r.Context()))
	return me, clinic, err
}

// oneLine troca por espaço o que não se vê, apara o texto e junta os espaços.
func oneLine(s string) string {
	s = strings.Map(func(c rune) rune {
		if unicode.IsControl(c) {
			return ' '
		}
		return c
	}, strings.ToValidUTF8(s, ""))
	return strings.Join(strings.Fields(s), " ")
}

func digits(s string) string {
	return strings.Map(func(c rune) rune {
		if c < '0' || c > '9' {
			return -1
		}
		return c
	}, s)
}

var (
	letters = regexp.MustCompile(`\p{L}+`)
	states  = strings.Fields("AC AL AM AP BA CE DF ES GO MA MG MS MT PA PB PE PI PR RJ RN RO RR RS SC SE SP TO")
)

// parseCRO aceita as formas em que se costuma escrever ("CRO-SP 12.345",
// "12345/SP", "CRO SP CD 12345") e devolve "SP 12345". Vazio fica por preencher.
func parseCRO(s string) (string, bool) {
	if s == "" {
		return "", true
	}
	state := ""
	for _, word := range letters.FindAllString(strings.ToUpper(s), -1) {
		switch {
		case word == "CRO", word == "CD": // conselho; cirurgião-dentista
		case state == "" && slices.Contains(states, word):
			state = word
		default:
			return "", false
		}
	}
	number := digits(s)
	if state == "" || number == "" || len(number) > 6 {
		return "", false
	}
	return state + " " + number, true
}

// parsePhone devolve DDD e número, sem o 55 nem o zero que alguns põem à frente.
func parsePhone(s string) (string, bool) {
	n := digits(s)
	if len(n) >= 12 {
		n = strings.TrimPrefix(n, "55")
	}
	n = strings.TrimPrefix(n, "0")
	if len(n) < 10 || len(n) > 11 || n[0] == '0' || n[1] == '0' || letters.MatchString(s) {
		return "", false
	}
	return n, true
}

func formatPhone(n string) string {
	if len(n) < 10 {
		return n
	}
	split := len(n) - 4
	return "(" + n[:2] + ") " + n[2:split] + "-" + n[split:]
}

type todayView struct {
	Greeting, Date string
	Person, Clinic string
	NoCRO          bool
	NoPatients     bool
}

func today(r *http.Request, q *store.Queries) (reply, error) {
	me, clinic, err := account(r, q)
	if err != nil {
		return nil, err
	}
	if clinic.Name == "" {
		return redirect(r, "/primeiro-acesso"), nil
	}
	count, err := q.CountPatients(r.Context())
	if err != nil {
		return nil, err
	}
	greeting, date := greet(time.Now(), me.Name)
	return page(http.StatusOK, "hoje.html", todayView{Greeting: greeting, Date: date, Person: me.Name, Clinic: clinic.Name,
		NoCRO: me.Cro == "", NoPatients: count == 0}), nil
}

// Por enquanto, todos os consultórios usam a hora de Brasília.
var brasilia = func() *time.Location {
	l, err := time.LoadLocation("America/Sao_Paulo")
	if err != nil {
		panic(err) // a base de fusos vai dentro do binário
	}
	return l
}()

var monthNames = []string{"janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"}

func greet(now time.Time, name string) (greeting, date string) {
	now = now.In(brasilia)
	greeting = "Boa noite"
	switch h := now.Hour(); {
	case h >= 5 && h < 12:
		greeting = "Bom dia"
	case h >= 12 && h < 18:
		greeting = "Boa tarde"
	}
	first, _, _ := strings.Cut(name, " ")
	days := []string{"Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"}
	return greeting + ", " + first, days[now.Weekday()] + ", " + strconv.Itoa(now.Day()) + " de " + monthNames[now.Month()-1]
}

// inWords escreve "9 de setembro de 2027".
func inWords(d time.Time) string {
	day := strconv.Itoa(d.Day())
	if d.Day() == 1 {
		day = "1º"
	}
	return day + " de " + monthNames[d.Month()-1] + " de " + strconv.Itoa(d.Year())
}
