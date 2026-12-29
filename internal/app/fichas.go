package app

import (
	"cmp"
	"context"
	"crypto/rand"
	"encoding/json"
	"fmt"
	"net/http"
	"net/mail"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgtype"

	"app-dentista/internal/store"
)

// limits é o máximo de letras de cada campo da ficha; os outros vão até 120.
var limits = map[string]int{"allergies": 300, "medicines": 300, "address": 300, "previous": 300, "notes": 2000}

// field é um campo de texto do formulário.
type field struct {
	ID, Label, Value, Kind, Hint, Error string
	Max                                 int
	Required                            bool
}

type fieldGroup struct {
	Title  string
	Fields []field
}

// details é o que o manual do prontuário do Conselho Federal de Odontologia
// recomenda além do essencial. Tudo opcional, guardado em patients.details.
var details = []fieldGroup{
	{"Documentos e contato", []field{{ID: "cpf", Label: "CPF"}, {ID: "rg", Label: "RG"},
		{ID: "email", Label: "E-mail"}, {ID: "address", Label: "Endereço"}}},
	{"Sobre a pessoa", []field{{ID: "sex", Label: "Sexo ou gênero"}, {ID: "marital", Label: "Estado civil"},
		{ID: "job", Label: "Profissão"}, {ID: "birthplace", Label: "Cidade onde nasceu"}, {ID: "nationality", Label: "Nacionalidade"}}},
	{"Convênio", []field{{ID: "plan", Label: "Nome do convênio"}, {ID: "plan_number", Label: "Número da carteirinha"}}},
	{"Contato de emergência", []field{{ID: "emergency", Label: "Nome e parentesco"}, {ID: "emergency_phone", Label: "Telefone do contato"}}},
	{"Antes de chegar aqui", []field{{ID: "referral", Label: "Quem indicou"},
		{ID: "previous", Label: "Dentista e tratamento anteriores"}}},
}

type condition struct {
	Key, Name string
	Alert     string // no aviso, quando o nome sozinho não chega
	Checked   bool
}

var conditionNames = []condition{{Key: "asma", Name: "Asma"}, {Key: "pressao", Name: "Pressão alta"}, {Key: "diabetes", Name: "Diabetes"},
	{Key: "gravidez", Name: "Gravidez"}, {Key: "coracao", Name: "Coração", Alert: "Problema no coração"}, {Key: "sangra", Name: "Sangra fácil"}}

var kinships = map[string]string{"mae": "mãe", "pai": "pai", "avos": "avó ou avô", "outro": "responsável"}

// frame é o que o menu mostra em todas as páginas.
type frame struct {
	Person, Clinic, cro string
	Due                 int64 // retornos que já passaram da hora
}

// patientForm é o formulário da ficha, nova ou não. Values traz o que a pessoa
// escreveu, para nada se perder quando há um erro.
type patientForm struct {
	frame
	New          bool
	ID, Title    string
	Sub          string
	Values       map[string]string
	Errors       map[string]string
	Birth        pgtype.Date
	Conditions   []string
	guardedSoFar bool // já tinha responsável
	Book         bool // veio da agenda: depois de criar, volta para marcar
}

func (f patientForm) Minor() bool { return minor(f.Birth, time.Now()) }

// Guarded diz se o WhatsApp é de um responsável.
func (f patientForm) Guarded() bool {
	return f.Minor() || f.guardedSoFar || f.Values["guardian"] != ""
}

func (f patientForm) Age() string { return age(f.Birth, time.Now()) }

func (f patientForm) Field(id, label, kind, hint string) field {
	return field{ID: id, Label: label, Value: f.Values[id], Kind: kind, Hint: hint, Error: f.Errors[id], Max: limit(id),
		Required: id == "name" || id == "phone"}
}

// Details são os campos opcionais, com o CPF do responsável quando há um.
func (f patientForm) Details() []fieldGroup {
	groups := []fieldGroup{}
	for _, g := range details {
		fields := []field{}
		for _, d := range g.Fields {
			kind := map[string]string{"email": "email", "emergency_phone": "tel", "cpf": "numero"}[d.ID]
			fields = append(fields, f.Field(d.ID, d.Label, kind, ""))
		}
		groups = append(groups, fieldGroup{g.Title, fields})
	}
	groups[0].Fields = slices.Insert(groups[0].Fields, 0, f.Field("social_name", "Nome social", "", "Se houver, é o nome que aparece no app."))
	if f.Guarded() {
		groups[0].Fields = append(groups[0].Fields, f.Field("guardian_cpf", "CPF do responsável", "numero", ""))
	}
	return groups
}

// DetailsOpen abre a parte opcional quando há lá um erro para corrigir.
func (f patientForm) DetailsOpen() bool {
	return slices.ContainsFunc(f.Details(), func(g fieldGroup) bool {
		return slices.ContainsFunc(g.Fields, func(d field) bool { return d.Error != "" })
	})
}

// Choices são as condições que fazem sentido para a idade, mais as já marcadas.
func (f patientForm) Choices() []condition {
	list := []condition{}
	for _, c := range conditionNames {
		c.Checked = slices.Contains(f.Conditions, c.Key)
		child := c.Key != "pressao" && c.Key != "gravidez"
		if c.Checked || (f.Minor() && child) || (!f.Minor() && c.Key != "asma") {
			list = append(list, c)
		}
	}
	return list
}

func limit(id string) int { return cmp.Or(limits[id], 120) }

// detailIDs são os campos guardados em patients.details.
func detailIDs() []string {
	ids := []string{"guardian_cpf"}
	for _, g := range details {
		for _, d := range g.Fields {
			ids = append(ids, d.ID)
		}
	}
	return ids
}

// inClinic corre uma página de quem já abriu o consultório.
func inClinic(h func(*http.Request, *store.Queries, frame) (reply, error)) func(*http.Request, *store.Queries) (reply, error) {
	return func(r *http.Request, q *store.Queries) (reply, error) {
		me, clinic, err := account(r, q)
		if err != nil {
			return nil, err
		}
		if clinic.Name == "" {
			return redirect(r, "/primeiro-acesso"), nil
		}
		due, err := q.CountDue(r.Context())
		if err != nil {
			return nil, err
		}
		return h(r, q, frame{Person: me.Name, Clinic: clinic.Name, cro: me.Cro, Due: due})
	}
}

type patientRow struct {
	ID, Name, Age, Guardian, Phone string
	Tag, ShortTag                  string
}

type patientsView struct {
	frame
	Total  int64
	Query  string
	Recent bool
	Rows   []patientRow
}

func patients(r *http.Request, q *store.Queries, f frame) (reply, error) {
	v := patientsView{frame: f, Query: oneLine(r.URL.Query().Get("procura"))}
	var err error
	if v.Total, err = q.CountPatients(r.Context()); err != nil {
		return nil, err
	}
	var found []store.SearchPatientsRow
	v.Recent = v.Query == "" && v.Total > 10 && !r.URL.Query().Has("todas")
	if v.Recent {
		found, err = recentPatients(r.Context(), q)
	} else {
		found, err = searchPatients(r.Context(), q, v.Query)
	}
	if err != nil {
		return nil, err
	}
	for _, p := range found {
		row := patientRow{ID: p.ID.String(), Name: called(p.Name, p.SocialName), Age: age(p.Birth, time.Now()), Phone: formatPhone(p.Phone)}
		if p.Guardian != "" {
			row.Guardian = "com " + p.Guardian + " (" + kinships[p.Kinship] + ")"
		}
		if a := alerts(p.Allergies, p.Conditions, ""); len(a) > 0 {
			row.Tag, row.ShortTag = a[0], a[0]
			if p.Allergies != "" {
				row.ShortTag = "Alergia"
			}
		}
		v.Rows = append(v.Rows, row)
	}
	return page(http.StatusOK, "pacientes.html", v), nil
}

func recentPatients(ctx context.Context, q *store.Queries) (list []store.SearchPatientsRow, err error) {
	recent, err := q.RecentPatients(ctx)
	for _, p := range recent {
		list = append(list, store.SearchPatientsRow(p))
	}
	return list, err
}

// searchPatients procura pelo telefone, se só vierem números, ou por palavras do nome.
func searchPatients(ctx context.Context, q *store.Queries, query string) ([]store.SearchPatientsRow, error) {
	search := store.SearchPatientsParams{Words: strings.Fields(query)}
	if n := digits(query); n != "" && !letters.MatchString(query) {
		search = store.SearchPatientsParams{Words: []string{}, Phone: n}
	}
	return q.SearchPatients(ctx, search)
}

type item struct{ Label, Value, Note string }

type patientView struct {
	frame
	ID, Name, Sub, Saved string
	Alert                string
	AlertRest            []string
	Data, Health         []item
	Today                string // para as páginas com código
	Chart                chart
	Visits               []visitView
	Recalls              []recallView
	Slots                []item // os próximos horários; Value é o dia, para o abrir na agenda
}

func patient(r *http.Request, q *store.Queries, f frame) (reply, error) {
	p, ok, err := openPatient(r, q)
	if err != nil {
		return nil, err
	}
	if !ok {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	values := map[string]string{}
	if err := json.Unmarshal(p.Details, &values); err != nil {
		return nil, fmt.Errorf("ler os dados opcionais: %w", err)
	}
	v := patientView{frame: f, ID: p.ID.String(), Name: called(p.Name, p.SocialName)}
	switch query := r.URL.Query(); {
	case query.Has("criada"):
		v.Saved = "Ficha criada"
	case query.Has("salvo"):
		v.Saved = "Mudanças salvas"
	case query.Has("marcado"):
		v.Saved = "Odontograma atualizado"
	case query.Has("registrado"):
		v.Saved = "Atendimento salvo"
	case query.Has("corrigido"):
		v.Saved = "Correção salva"
	case query.Has("voltou"):
		v.Saved = "Retorno tirado da ficha"
	case query.Has("mudou"):
		v.Saved = "Outra pessoa mudou esta ficha. Aqui está como ficou"
	}
	now := time.Now()
	v.Today = iso(dateOf(now))
	if v.Chart, err = readChart(r.Context(), q, p, now); err != nil {
		return nil, err
	}
	if n, err := strconv.ParseInt(r.URL.Query().Get("dente"), 10, 16); err == nil && isTooth(int16(n)) {
		v.Chart.Tooth = int(n)
	}
	if v.Visits, err = readVisits(r.Context(), q, p.ID); err != nil {
		return nil, err
	}
	recalls, err := q.Recalls(r.Context(), p.ID)
	if err != nil {
		return nil, err
	}
	for _, c := range recalls {
		row := recallView{c.ID.String(), c.Reason + " em " + inWords(c.Due.Time), "Combinado no atendimento de " + formatDate(c.AgreedOn)}
		if c.Why != "" {
			row.Title = c.Reason
			row.Agreed = map[string]string{"faltou": "Não veio em ", "desmarcado": "Desmarcado em "}[c.Why] + formatDate(c.Due)
		}
		v.Recalls = append(v.Recalls, row)
	}
	upcoming, err := q.UpcomingOf(r.Context(), store.UpcomingOfParams{PatientID: p.ID, Day: dateOf(now)})
	if err != nil {
		return nil, err
	}
	v.Chart.Booked = map[string]slot{}
	for _, a := range upcoming {
		v.Slots = append(v.Slots, item{a.What, iso(a.Day), dayAndTime(a.Day.Time, a.Start)})
		if s := slotOf(a); s.Treatment != "" {
			if _, sooner := v.Chart.Booked[s.Treatment]; !sooner {
				v.Chart.Booked[s.Treatment] = s
			}
		}
	}
	payment, whose := "Particular", "WhatsApp"
	if p.Insured {
		payment = "Convênio"
	}
	sub := []string{age(p.Birth, time.Now()), strings.ToLower(payment), formatPhone(p.Phone)}
	add := func(to *[]item, label, value string) {
		if value != "" {
			*to = append(*to, item{Label: label, Value: value})
		}
	}
	if p.SocialName != "" {
		add(&v.Data, "Nome no documento", p.Name)
	}
	add(&v.Data, "Data de nascimento", formatDate(p.Birth))
	if p.Guardian != "" {
		whose = "WhatsApp do responsável"
		sub[1] = "com " + p.Guardian + " (" + kinships[p.Kinship] + ")"
		add(&v.Data, "Responsável", p.Guardian+" ("+kinships[p.Kinship]+")")
		add(&v.Data, "CPF do responsável", values["guardian_cpf"])
	}
	v.Sub = strings.Join(slices.DeleteFunc(sub, func(s string) bool { return s == "" }), ", ")
	add(&v.Data, whose, formatPhone(p.Phone))
	add(&v.Data, "Pagamento", payment)
	for _, g := range details {
		for _, d := range g.Fields {
			label := d.Label
			if d.ID == "emergency" {
				label = g.Title
			}
			add(&v.Data, label, values[d.ID])
		}
	}

	if a := alerts(p.Allergies, p.Conditions, p.Medicines); len(a) > 0 {
		v.Alert, v.AlertRest = a[0], a[1:]
	}
	names := []string{}
	for _, c := range conditionNames {
		if slices.Contains(p.Conditions, c.Key) {
			names = append(names, c.Name)
		}
	}
	notes := "Observações"
	if minor(p.Birth, time.Now()) {
		notes = "Como é no consultório"
	}
	for _, i := range []item{{Label: "Alergias", Value: p.Allergies}, {Label: "Remédios de todo dia", Value: p.Medicines}, {Label: "Condições", Value: strings.Join(names, ", ")}} {
		if i.Value == "" {
			i.Value = "Nada anotado"
		}
		v.Health = append(v.Health, i)
	}
	add(&v.Health, notes, p.Notes)
	add(&v.Health, "Última mudança na saúde", formatDate(p.HealthOn))
	return page(http.StatusOK, "ficha.html", v), nil
}

// openPatient lê a ficha do endereço e regista que foi aberta.
func openPatient(r *http.Request, q *store.Queries) (p store.Patient, ok bool, err error) {
	if p, ok, err = readPatient(r, q); err != nil || !ok {
		return p, false, err
	}
	return p, true, q.OpenPatient(r.Context(), p.ID)
}

// readPatient lê a ficha do endereço. false = não existe ou é de outro
// consultório, e não se diz qual das duas.
func readPatient(r *http.Request, q *store.Queries) (p store.Patient, ok bool, err error) {
	var id pgtype.UUID
	if id.Scan(r.PathValue("id")) != nil {
		return p, false, nil
	}
	p, err = orEmpty(q.Patient(r.Context(), id))
	return p, p.ID.Valid, err
}

func newPatient(r *http.Request, _ *store.Queries, f frame) (reply, error) {
	return page(http.StatusOK, "editar.html", patientForm{frame: f, New: true, ID: newID().String(), Title: "Nova ficha", Book: r.URL.Query().Has("marcar"),
		Values: map[string]string{"payment": "particular"}}), nil
}

func editPatient(r *http.Request, q *store.Queries, f frame) (reply, error) {
	p, ok, err := openPatient(r, q)
	if err != nil {
		return nil, err
	}
	if !ok {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	v := formOf(p, f)
	if err := json.Unmarshal(p.Details, &v.Values); err != nil {
		return nil, fmt.Errorf("ler os dados opcionais: %w", err)
	}
	for id, value := range map[string]string{"name": p.Name, "social_name": p.SocialName, "phone": formatPhone(p.Phone),
		"birth": formatDate(p.Birth), "guardian": p.Guardian, "kinship": p.Kinship, "allergies": p.Allergies,
		"medicines": p.Medicines, "notes": p.Notes, "payment": map[bool]string{true: "convenio", false: "particular"}[p.Insured]} {
		v.Values[id] = value
	}
	v.Birth, v.Conditions = p.Birth, p.Conditions
	return page(http.StatusOK, "editar.html", v), nil
}

// formOf devolve o formulário de uma ficha que já existe, ainda sem valores.
func formOf(p store.Patient, f frame) patientForm {
	v := patientForm{frame: f, ID: p.ID.String(), Title: called(p.Name, p.SocialName), Values: map[string]string{}, guardedSoFar: p.Guardian != ""}
	switch {
	case minor(p.Birth, time.Now()):
		v.Sub = "Menor de idade, com responsável"
	case p.HealthOn.Valid:
		v.Sub = "Última mudança na saúde em " + formatDate(p.HealthOn)
	}
	return v
}

func createPatient(r *http.Request, q *store.Queries, f frame) (reply, error) {
	v := patientForm{frame: f, New: true, Title: "Nova ficha", Book: r.PostFormValue("marcar") != ""}
	var id pgtype.UUID
	if id.Scan(r.PostFormValue("id")) != nil {
		id = newID()
	}
	v.ID = id.String()
	p, ok := v.read(r)
	if !ok {
		return page(http.StatusUnprocessableEntity, "editar.html", v), nil
	}
	p.ID = id
	if p.Allergies != "" || p.Medicines != "" || len(p.Conditions) > 0 {
		p.HealthOn = dateOf(time.Now())
	}
	created, err := q.CreatePatient(r.Context(), p)
	if err != nil {
		return nil, err
	}
	if v.Book {
		return redirect(r, "/agenda?marcar="+v.ID), nil
	}
	if created == 0 { // o mesmo formulário, enviado outra vez
		return redirect(r, "/pacientes/"+v.ID), nil
	}
	return redirect(r, "/pacientes/"+v.ID+"?criada"), nil
}

func updatePatient(r *http.Request, q *store.Queries, f frame) (reply, error) {
	old, ok, err := readPatient(r, q)
	if err != nil {
		return nil, err
	}
	if !ok {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	v := formOf(old, f)
	p, ok := v.read(r)
	if !ok {
		return page(http.StatusUnprocessableEntity, "editar.html", v), nil
	}
	p.HealthOn = old.HealthOn
	if p.Allergies != old.Allergies || p.Medicines != old.Medicines || !slices.Equal(p.Conditions, old.Conditions) {
		p.HealthOn = dateOf(time.Now())
	}
	if err := q.UpdatePatient(r.Context(), store.UpdatePatientParams{ID: old.ID, Name: p.Name, SocialName: p.SocialName,
		Phone: p.Phone, Birth: p.Birth, Insured: p.Insured, Guardian: p.Guardian, Kinship: p.Kinship, Allergies: p.Allergies,
		Medicines: p.Medicines, Conditions: p.Conditions, Notes: p.Notes, HealthOn: p.HealthOn, Details: p.Details}); err != nil {
		return nil, err
	}
	return redirect(r, "/pacientes/"+v.ID+"?salvo"), nil
}

// read lê e confere o que veio no formulário. false = há erros, já em f.Errors.
func (f *patientForm) read(r *http.Request) (p store.CreatePatientParams, ok bool) {
	f.Values, f.Errors = map[string]string{}, map[string]string{}
	for _, id := range append(detailIDs(), "name", "social_name", "phone", "birth", "payment", "guardian", "kinship", "allergies", "medicines") {
		f.Values[id] = oneLine(r.PostFormValue(id))
	}
	f.Values["notes"] = lines(r.PostFormValue("notes"))
	for _, id := range []string{"allergies", "medicines"} {
		f.Values[id] = unlessNone(f.Values[id])
	}
	for id, value := range f.Values {
		if n := limit(id); utf8.RuneCountInString(value) > n {
			f.Errors[id] = "Use até " + strconv.Itoa(n) + " letras."
		}
	}
	f.Conditions = []string{}
	for _, c := range conditionNames {
		if slices.Contains(r.PostForm["condition"], c.Key) {
			f.Conditions = append(f.Conditions, c.Key)
		}
	}

	if f.Values["name"] == "" {
		f.Errors["name"] = "Escreva o nome."
	}
	phone, valid := parsePhone(f.Values["phone"])
	if !valid {
		f.Errors["phone"] = "Escreva o número com DDD, como (11) 90000-0000."
	}
	if f.Birth, valid = parseDate(f.Values["birth"], time.Now()); !valid {
		f.Errors["birth"] = "Escreva dia, mês e ano, como 18/06/1994."
	}
	if f.Guarded() {
		if f.Minor() && f.Values["guardian"] == "" {
			f.Errors["guardian"] = "Escreva o nome de quem responde pela criança ou adolescente."
		}
		if f.Values["guardian"] != "" && kinships[f.Values["kinship"]] == "" {
			f.Errors["kinship"] = "Escolha o parentesco."
		}
	}
	if f.Values["guardian"] == "" {
		f.Values["kinship"], f.Values["guardian_cpf"] = "", ""
	}
	for _, id := range []string{"cpf", "guardian_cpf"} {
		if f.Values[id] == "" {
			continue
		}
		if cpf, valid := parseCPF(f.Values[id]); valid {
			f.Values[id] = cpf
		} else {
			f.Errors[id] = "Confira o CPF: são 11 números, e estes não fecham."
		}
	}
	if s := f.Values["email"]; s != "" {
		if a, err := mail.ParseAddress(s); err != nil || a.Address != s {
			f.Errors["email"] = "Escreva o e-mail completo, como nome@exemplo.com."
		}
	}
	if s := f.Values["emergency_phone"]; s != "" {
		if n, valid := parsePhone(s); valid {
			f.Values["emergency_phone"] = formatPhone(n)
		} else {
			f.Errors["emergency_phone"] = "Escreva o número com DDD, como (11) 90000-0000."
		}
	}
	if len(f.Errors) > 0 {
		return p, false
	}

	extra := map[string]string{}
	for _, id := range detailIDs() {
		if f.Values[id] != "" {
			extra[id] = f.Values[id]
		}
	}
	packed, err := json.Marshal(extra)
	if err != nil {
		panic(err) // só textos
	}
	return store.CreatePatientParams{Name: f.Values["name"], SocialName: f.Values["social_name"], Phone: phone, Birth: f.Birth,
		Insured: f.Values["payment"] == "convenio", Guardian: f.Values["guardian"], Kinship: f.Values["kinship"],
		Allergies: f.Values["allergies"], Medicines: f.Values["medicines"], Conditions: f.Conditions, Notes: f.Values["notes"],
		Details: packed}, true
}

func called(name, social string) string { return cmp.Or(social, name) }

func newID() (id pgtype.UUID) {
	_, _ = rand.Read(id.Bytes[:])                                           // nunca falha
	id.Bytes[6], id.Bytes[8] = id.Bytes[6]&0x0f|0x40, id.Bytes[8]&0x3f|0x80 // versão 4
	id.Valid = true
	return id
}

// alerts é o que tem de saltar à vista, do mais importante para o menos. Os
// remédios só acompanham um aviso: sozinhos, tornariam o destaque banal.
func alerts(allergies string, conditions []string, medicines string) []string {
	list := []string{}
	if allergies != "" {
		if start := strings.ToLower(allergies); strings.HasPrefix(start, "alergi") || strings.HasPrefix(start, "alérgi") {
			list = append(list, allergies)
		} else {
			list = append(list, "Alergia a "+lowerFirst(allergies))
		}
	}
	for _, c := range conditionNames {
		if slices.Contains(conditions, c.Key) {
			list = append(list, cmp.Or(c.Alert, c.Name))
		}
	}
	if len(list) > 0 && medicines != "" {
		list = append(list, "Toma "+lowerFirst(medicines)+" todo dia")
	}
	return list
}

// lowerFirst baixa a primeira letra, menos em siglas como AAS.
func lowerFirst(s string) string {
	first, n := utf8.DecodeRuneInString(s)
	if second, _ := utf8.DecodeRuneInString(s[n:]); unicode.IsUpper(second) {
		return s
	}
	return string(unicode.ToLower(first)) + s[n:]
}

var none = regexp.MustCompile(`(?i)^(n[ãa]o|nenhum|nenhuma|nada|nega|n[ãa]o tem|n[ãa]o toma|sem alergias?)\.?$`)

// unlessNone deixa vazio o que diz que não há: "Alergia a não" seria um aviso falso.
func unlessNone(s string) string {
	if none.MatchString(s) {
		return ""
	}
	return s
}

// lines limpa um texto de várias linhas.
func lines(s string) string {
	s = strings.ReplaceAll(strings.ToValidUTF8(s, ""), "\r\n", "\n")
	return strings.TrimSpace(strings.Map(func(c rune) rune {
		if unicode.IsControl(c) && c != '\n' {
			return ' '
		}
		return c
	}, s))
}

var notDigits = regexp.MustCompile(`\D+`)

// parseDate aceita 18/06/1994, com qualquer separador ou nenhum. Vazio fica por
// preencher; o futuro e os anos com dois números não passam.
func parseDate(s string, now time.Time) (pgtype.Date, bool) {
	if s == "" {
		return pgtype.Date{}, true
	}
	if len(s) == 8 && digits(s) == s {
		s = s[:2] + "/" + s[2:4] + "/" + s[4:]
	}
	t, err := time.Parse("2/1/2006", notDigits.ReplaceAllString(s, "/"))
	if err != nil || t.Year() < 1900 || t.After(dateOf(now).Time) {
		return pgtype.Date{}, false
	}
	return pgtype.Date{Time: t, Valid: true}, true
}

func formatDate(d pgtype.Date) string {
	if !d.Valid {
		return ""
	}
	return d.Time.Format("02/01/2006")
}

// dateOf é o dia em Brasília.
func dateOf(t time.Time) pgtype.Date {
	y, m, d := t.In(brasilia).Date()
	return pgtype.Date{Time: time.Date(y, m, d, 0, 0, 0, 0, time.UTC), Valid: true}
}

// months conta os meses completos de vida.
func months(birth pgtype.Date, now time.Time) int {
	today, b := dateOf(now).Time, birth.Time
	n := (today.Year()-b.Year())*12 + int(today.Month()) - int(b.Month())
	if today.Day() < b.Day() {
		n--
	}
	return n
}

func minor(birth pgtype.Date, now time.Time) bool { return birth.Valid && months(birth, now) < 18*12 }

func age(birth pgtype.Date, now time.Time) string {
	if !birth.Valid {
		return ""
	}
	switch n := months(birth, now); {
	case n < 1:
		return "menos de 1 mês"
	case n == 1:
		return "1 mês"
	case n < 12:
		return strconv.Itoa(n) + " meses"
	case n < 24:
		return "1 ano"
	default:
		return strconv.Itoa(n/12) + " anos"
	}
}

// parseCPF confere os dois últimos números, que se calculam dos outros.
func parseCPF(s string) (string, bool) {
	n := digits(s)
	if len(n) != 11 || letters.MatchString(s) || strings.Count(n, n[:1]) == 11 {
		return "", false
	}
	for size := 9; size < 11; size++ {
		sum := 0
		for i := range size {
			sum += int(n[i]-'0') * (size + 1 - i)
		}
		if int(n[size]-'0') != sum*10%11%10 {
			return "", false
		}
	}
	return n[:3] + "." + n[3:6] + "." + n[6:9] + "-" + n[9:], true
}

// menuView é a lateral, com a página em que se está.
type menuView struct {
	frame
	Active string
}

// InMore diz se, no celular, esta página está dentro de Mais.
func (m menuView) InMore() bool {
	return slices.Contains([]string{"planos", "precos", "ajustes", "mais"}, m.Active)
}

func (f frame) Menu(active string) menuView { return menuView{f, active} }
