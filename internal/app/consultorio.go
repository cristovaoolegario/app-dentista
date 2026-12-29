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

	"github.com/jackc/pgx/v5/pgtype"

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
	frame
	First      bool
	Saved      bool
	Email      string
	CRO, Phone string
	Hours      []field
	Place      []field // o endereço; no primeiro acesso não se pergunta
	Weekdays   []weekday
	Errors     map[string]string // por campo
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
	v := clinicView{frame: frame{Person: me.Name, Clinic: clinic.Name}, Saved: r.URL.Query().Has("salvo"), Email: me.Email,
		CRO: me.Cro, Phone: formatPhone(clinic.Phone)}
	v.check(clinic.Weekdays)
	v.Place = placeFields(clinic.Address, clinic.City)
	v.Hours = hourFields()
	for i, minutes := range []pgtype.Int2{{Int16: clinic.Opens, Valid: true}, {Int16: clinic.Closes, Valid: true}, clinic.LunchFrom, clinic.LunchTo} {
		if minutes.Valid {
			v.Hours[i].Value = formatTime(minutes.Int16)
		}
	}
	if v.Due, err = q.CountDue(r.Context()); err != nil {
		return nil, err
	}
	return page(http.StatusOK, "consultorio.html", v), nil
}

func saveClinic(r *http.Request, q *store.Queries) (reply, error) {
	me, clinic, err := account(r, q)
	if err != nil {
		return nil, err
	}
	v := clinicView{First: clinic.Name == "", Email: me.Email, Errors: map[string]string{},
		frame: frame{Person: oneLine(r.PostFormValue("person")), Clinic: oneLine(r.PostFormValue("clinic"))},
		CRO:   oneLine(r.PostFormValue("cro")), Phone: oneLine(r.PostFormValue("phone"))}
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
	// No primeiro acesso não se pergunta o horário: começa com um comum, que se muda em Ajustes.
	hours := [4]pgtype.Int2{{Int16: 8*60 + 30, Valid: true}, {Int16: 18 * 60, Valid: true}, {Int16: 12 * 60, Valid: true}, {Int16: 14 * 60, Valid: true}}
	if !v.First {
		if v.Hours, hours, ok = readHours(r); !ok {
			v.Errors["hours"] = "Confira o horário."
		}
	}
	address, city := oneLine(r.PostFormValue("address")), oneLine(r.PostFormValue("city"))
	if !v.First {
		v.Place = placeFields(address, city)
		for i, f := range v.Place {
			if utf8.RuneCountInString(f.Value) > f.Max {
				v.Place[i].Error = "Use até " + strconv.Itoa(f.Max) + " letras."
				v.Errors[f.ID] = v.Place[i].Error
			}
		}
	}
	if v.Due, err = q.CountDue(r.Context()); err != nil {
		return nil, err
	}
	if len(v.Errors) > 0 {
		return page(http.StatusUnprocessableEntity, "consultorio.html", v), nil
	}
	if err := q.SaveClinic(r.Context(), store.SaveClinicParams{
		Person: v.Person, Cro: cro, Name: v.Clinic, Phone: phone, Weekdays: days,
		Opens: hours[0].Int16, Closes: hours[1].Int16, LunchFrom: hours[2], LunchTo: hours[3], Address: address, City: city,
	}); err != nil {
		return nil, err
	}
	if v.First {
		return redirect(r, "/hoje"), nil
	}
	return redirect(r, "/ajustes?salvo"), nil
}

func placeFields(address, city string) []field {
	return []field{{ID: "address", Label: "Endereço", Value: address, Max: 200, Hint: "Sai na folha do plano."}, {ID: "city", Label: "Cidade", Value: city, Max: 80}}
}

func hourFields() []field {
	return []field{{ID: "opens", Label: "Abre", Max: 8, Required: true}, {ID: "closes", Label: "Fecha", Max: 8, Required: true},
		{ID: "lunch_from", Label: "Almoço, de", Max: 8}, {ID: "lunch_to", Label: "Até", Max: 8}}
}

// readHours lê o horário do consultório. O almoço pode ficar em branco.
func readHours(r *http.Request) (fields []field, hours [4]pgtype.Int2, ok bool) {
	fields, ok = hourFields(), true
	wrong := func(i int, text string) { fields[i].Error, ok = text, false }
	for i := range fields {
		f := &fields[i]
		f.Value = oneLine(r.PostFormValue(f.ID))
		if f.Value == "" && !f.Required {
			continue
		}
		minutes, valid := parseTime(f.Value)
		if !valid {
			wrong(i, "Escreva a hora, como 8:30.")
			continue
		}
		hours[i] = pgtype.Int2{Int16: minutes, Valid: true}
	}
	switch opens, closes, from, to := hours[0], hours[1], hours[2], hours[3]; {
	case !ok:
	case closes.Int16 <= opens.Int16:
		wrong(1, "Tem de ser depois de abrir.")
	case from.Valid && !to.Valid:
		wrong(3, "Falta quando o almoço acaba.")
	case !from.Valid && to.Valid:
		wrong(2, "Falta quando o almoço começa.")
	case from.Valid && (from.Int16 < opens.Int16 || to.Int16 > closes.Int16):
		wrong(2, "O almoço tem de caber no horário do consultório.")
	case from.Valid && to.Int16 <= from.Int16:
		wrong(3, "Tem de ser depois de começar.")
	}
	return fields, hours, ok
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
	diaryView
	Greeting, Date string
	NoCRO          bool
	NoPatients     bool
}

// today é o dia: quem vem a seguir, o que falta registrar e quem chamar de volta.
func today(r *http.Request, q *store.Queries, f frame) (reply, error) {
	count, err := q.CountPatients(r.Context())
	if err != nil {
		return nil, err
	}
	d, err := newDiary(r, q, f)
	if err != nil {
		return nil, err
	}
	if err := d.add(q.Appointments(r.Context(), store.AppointmentsParams{First: d.today, Last: d.today})); err != nil {
		return nil, err
	}
	missing, err := q.Unregistered(r.Context(), store.UnregisteredParams{First: pgtype.Date{Time: d.today.Time.Add(-week), Valid: true}, Day: d.today, Now: d.now})
	if err != nil {
		return nil, err
	}
	for _, a := range missing {
		d.Missing = append(d.Missing, slotOf(a))
	}
	if err := d.readRecalls(r.Context(), q); err != nil {
		return nil, err
	}
	// Aqui só se chama quem já passou da hora; os outros ficam em Retornos.
	d.Recalls = slices.DeleteFunc(d.Recalls, func(c recallRow) bool { return c.Due > iso(d.today) })
	if r.URL.Query().Has("chamou") {
		d.Done = &done{Kind: "chamou"}
	}
	if err := d.readPeople(r.Context(), q); err != nil {
		return nil, err
	}
	saturday, err := d.saturday(r.Context(), q, monday(d.today.Time))
	if err != nil {
		return nil, err
	}
	greeting, date := greet(time.Now(), f.Person)
	return page(http.StatusOK, "hoje.html", todayView{Greeting: greeting, Date: date + ". " + d.left(count > 0), NoCRO: f.cro == "", NoPatients: count == 0,
		diaryView: diaryView{frame: f, Screen: "hoje", Today: iso(d.today), Now: d.now, Saturday: saturday, Data: d}}), nil
}

// left diz quantos pacientes ainda vêm hoje.
func (d *diary) left(patients bool) string {
	n := 0
	for _, s := range d.Slots {
		if !s.Attended && s.State != "faltou" && int32(s.Start)+int32(s.Minutes) > d.now {
			n++
		}
	}
	switch {
	case !patients:
		return "Nenhum paciente ainda."
	case len(d.Slots) == 0:
		return "Ninguém marcado para hoje."
	case n == 0:
		return "Dia terminado."
	case n == 1:
		return "Falta 1 paciente."
	}
	return "Faltam " + strconv.Itoa(n) + " pacientes."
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
	return greeting + ", " + first, dayNames[now.Weekday()] + ", " + strconv.Itoa(now.Day()) + " de " + monthNames[now.Month()-1]
}

var dayNames = []string{"Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"}

// dayAndTime escreve "Terça, 9 de março de 2027, 14:00".
func dayAndTime(d time.Time, minutes int16) string {
	return dayNames[d.Weekday()] + ", " + inWords(d) + ", " + formatTime(minutes)
}

// inWords escreve "9 de setembro de 2027".
func inWords(d time.Time) string {
	day := strconv.Itoa(d.Day())
	if d.Day() == 1 {
		day = "1º"
	}
	return day + " de " + monthNames[d.Month()-1] + " de " + strconv.Itoa(d.Year())
}
