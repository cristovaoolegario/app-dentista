package app

import (
	"context"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgtype"

	"app-dentista/internal/store"
)

// slot é um horário marcado, como as páginas o leem.
type slot struct {
	ID        string `json:"id"`
	Patient   string `json:"quem"`
	What      string `json:"oque"`
	Day       string `json:"data"`
	Start     int16  `json:"inicio"` // minutos desde a meia-noite
	Minutes   int16  `json:"min"`
	State     string `json:"situacao"`
	Treatment string `json:"tratamento,omitempty"`
	Attended  bool   `json:"atendido,omitempty"` // já tem atendimento
	MadeOn    string `json:"retorno,omitempty"`  // quando se marcou
}

func slotOf(a store.Appointment) slot {
	s := slot{ID: a.ID.String(), Patient: a.PatientID.String(), What: a.What, Day: iso(a.Day), Start: a.Start, Minutes: a.Minutes,
		State: a.State, Attended: a.VisitID.Valid, MadeOn: iso(dateOf(a.CreatedAt.Time))}
	if a.TreatmentID.Valid {
		s.Treatment = a.TreatmentID.String()
	}
	return s
}

// person é o que se mostra de um paciente fora da ficha.
type person struct {
	ID       string      `json:"id"`
	Name     string      `json:"nome"`
	Years    int         `json:"idade,omitempty"`
	Age      string      `json:"idadeTexto"`
	Phone    string      `json:"fone"`
	Alerts   []string    `json:"atencao,omitempty"`
	Allergic bool        `json:"alergia,omitempty"`
	Guardian []string    `json:"responsavel,omitempty"` // parentesco e nome
	Child    bool        `json:"crianca,omitempty"`
	Milk     bool        `json:"soLeite,omitempty"`
	Marks    []mark      `json:"marcas"`
	Plans    []planView  `json:"planos,omitempty"`
	Visits   []lastVisit `json:"atendimentos"` // só o último
}

type lastVisit struct {
	Day  string `json:"data"`
	Text string `json:"texto"`
}

type recallRow struct {
	ID        string `json:"id"`
	Patient   string `json:"quem"`
	Reason    string `json:"motivo"`
	Due       string `json:"data"`
	Why       string `json:"porque,omitempty"`
	Messaged  string `json:"mensagem,omitempty"`
	Treatment string `json:"tratamento,omitempty"`
}

type found struct {
	ID   string `json:"id"`
	Name string `json:"nome"`
	Sub  string `json:"sub"`
}

// done é o que acabou de mudar, para o aviso no alto da tela.
type done struct {
	Kind string `json:"tipo"`
	Slot *slot  `json:"horario,omitempty"`
}

// request é o painel que a página deve abrir.
type request struct {
	Day     string `json:"dia"`
	Book    bool   `json:"marcar,omitempty"`
	Patient string `json:"paciente,omitempty"`
	Recall  string `json:"retorno,omitempty"`
	Slot    string `json:"horario,omitempty"`
	Notify  bool   `json:"avisar,omitempty"`
	Taken   bool   `json:"ocupado,omitempty"`
	Search  string `json:"procura,omitempty"`
	New     bool   `json:"novoPlano,omitempty"`
}

// diary são os dados que a agenda, os retornos e a tela Hoje levam na página.
type diary struct {
	Sender      string               `json:"remetente"`
	Opens       int16                `json:"abre"`
	Closes      int16                `json:"fecha"`
	Lunch       []int16              `json:"almoco"`
	Weekdays    []int32              `json:"dias"`
	People      map[string]person    `json:"pacientes"`
	Slots       []slot               `json:"agenda"`
	Booked      map[string][][]int16 `json:"ocupados"`   // por dia, [início, minutos]
	Planned     []string             `json:"comHorario"` // tratamentos já marcados
	Recalls     []recallRow          `json:"retornos"`
	Recalled    []slot               `json:"dosRetornos"`  // os que se marcaram a partir de um retorno
	Missing     []slot               `json:"porRegistrar"` // já passaram e não têm atendimento
	Found       []found              `json:"achados"`      // para escolher quem marcar
	Request     request              `json:"pedido"`
	Done        *done                `json:"feito,omitempty"`
	NewID       string               `json:"novo"`
	Prices      []price              `json:"precos"`
	Clinic      *clinicData          `json:"consultorio,omitempty"` // só nos planos, como os dois seguintes
	ByTreatment map[string]slot      `json:"marcados,omitempty"`

	today pgtype.Date
	now   int32
}

type diaryView struct {
	frame
	Screen, Title string
	Today         string
	Now           int32
	Saturday      bool
	Data          *diary
}

// Tab é a parte do menu em que a tela está.
func (v diaryView) Tab() string {
	switch v.Screen {
	case "plano", "novo-plano", "folha":
		return "planos"
	}
	return v.Screen
}

const week = 7 * 24 * time.Hour

func minuteOf(t time.Time) int32 {
	t = t.In(brasilia)
	return int32(t.Hour()*60 + t.Minute()) // #nosec G115 -- até 1439
}

func newDiary(r *http.Request, q *store.Queries, f frame) (*diary, error) {
	clinic, err := q.MyClinic(r.Context())
	if err != nil {
		return nil, err
	}
	now := time.Now()
	d := &diary{Sender: "de " + f.Person, Opens: clinic.Opens, Closes: clinic.Closes, Weekdays: clinic.Weekdays, People: map[string]person{},
		Slots: []slot{}, Booked: map[string][][]int16{}, Planned: []string{}, Recalls: []recallRow{}, Recalled: []slot{}, Missing: []slot{},
		Found: []found{}, NewID: newID().String(), today: dateOf(now), now: minuteOf(now)}
	if clinic.LunchFrom.Valid {
		d.Lunch = []int16{clinic.LunchFrom.Int16, clinic.LunchTo.Int16}
	}
	if d.Prices, err = readPrices(r, q); err != nil {
		return nil, err
	}
	booked, err := q.Booked(r.Context(), d.today)
	for _, b := range booked {
		d.Booked[iso(b.Day)] = append(d.Booked[iso(b.Day)], []int16{b.Start, b.Minutes})
		if b.TreatmentID.Valid {
			d.Planned = append(d.Planned, b.TreatmentID.String())
		}
	}
	return d, err
}

func (d *diary) add(list []store.Appointment, err error) error {
	for _, a := range list {
		d.Slots = append(d.Slots, slotOf(a))
	}
	return err
}

func (d *diary) readRecalls(ctx context.Context, q *store.Queries) error {
	list, err := q.OpenRecalls(ctx)
	if err != nil {
		return err
	}
	for _, c := range list {
		row := recallRow{ID: c.ID.String(), Patient: c.PatientID.String(), Reason: c.Reason, Due: iso(c.Due), Messaged: iso(c.MessagedOn),
			Why: map[string]string{"faltou": "Não veio", "desmarcado": "Desmarcado"}[c.Why]}
		if c.TreatmentID.Valid {
			row.Treatment = c.TreatmentID.String()
		}
		d.Recalls = append(d.Recalls, row)
	}
	return nil
}

// readPeople lê todos os pacientes de que a página fala.
func (d *diary) readPeople(ctx context.Context, q *store.Queries, also ...pgtype.UUID) error {
	ids := []pgtype.UUID{}
	seen := map[string]bool{"": true}
	add := func(s string) {
		var id pgtype.UUID
		if !seen[s] && id.Scan(s) == nil {
			ids = append(ids, id)
		}
		seen[s] = true
	}
	for _, list := range [][]slot{d.Slots, d.Recalled, d.Missing} {
		for _, s := range list {
			add(s.Patient)
		}
	}
	for _, c := range d.Recalls {
		add(c.Patient)
	}
	add(d.Request.Patient)
	for _, id := range also {
		add(id.String())
	}
	if d.Done != nil && d.Done.Slot != nil {
		add(d.Done.Slot.Patient)
	}
	people, err := q.People(ctx, ids)
	if err != nil {
		return err
	}
	marks, err := q.MarksOf(ctx, ids)
	if err != nil {
		return err
	}
	byPatient := map[pgtype.UUID][]mark{}
	for _, t := range marks {
		byPatient[t.PatientID] = append(byPatient[t.PatientID], markOf(t))
	}
	plans, err := readPlans(ctx, q, ids)
	if err != nil {
		return err
	}
	now := time.Now()
	for _, p := range people {
		v := person{ID: p.ID.String(), Name: called(p.Name, p.SocialName), Age: age(p.Birth, now), Phone: formatPhone(p.Phone),
			Alerts: alerts(p.Allergies, p.Conditions, ""), Allergic: p.Allergies != "", Marks: byPatient[p.ID], Plans: plans[p.ID.String()], Visits: []lastVisit{}}
		if v.Marks == nil {
			v.Marks = []mark{}
		}
		if p.Birth.Valid {
			m := months(p.Birth, now)
			v.Years, v.Child, v.Milk = m/12, m < lastMilk, m < firstPermanent
		}
		if p.Guardian != "" {
			v.Guardian = []string{kinships[p.Kinship], p.Guardian}
		}
		if p.LastDay.Valid {
			v.Visits = append(v.Visits, lastVisit{iso(p.LastDay), p.LastBody})
		}
		d.People[v.ID] = v
	}
	return nil
}

func (d *diary) page(f frame, screen, title string, saturday bool) reply {
	return page(http.StatusOK, "telas.html", diaryView{frame: f, Screen: screen, Title: title, Today: iso(d.today), Now: d.now, Saturday: saturday, Data: d})
}

// saturday diz se a semana mostra o sábado: o consultório abre, ou há lá alguém marcado.
func (d *diary) saturday(ctx context.Context, q *store.Queries, from time.Time) (bool, error) {
	if slices.Contains(d.Weekdays, 6) {
		return true, nil
	}
	return q.SaturdayInUse(ctx, pgtype.Date{Time: from, Valid: true})
}

// monday é a segunda-feira da semana que se mostra nesse dia: no domingo já é a seguinte.
func monday(day time.Time) time.Time {
	return day.AddDate(0, 0, 1-int(day.Weekday()))
}

func agenda(r *http.Request, q *store.Queries, f frame) (reply, error) {
	d, err := newDiary(r, q, f)
	if err != nil {
		return nil, err
	}
	query := r.URL.Query()
	day := d.today.Time
	if asked, err := time.Parse(time.DateOnly, query.Get("dia")); err == nil && asked.Year() > 2000 && asked.Year() < 2100 {
		day = asked
	}
	saturday, err := d.saturday(r.Context(), q, monday(day))
	if err != nil {
		return nil, err
	}
	if day.Weekday() == time.Saturday && !saturday {
		day = day.AddDate(0, 0, 2)
	}
	first := monday(day)
	if day.Before(first) {
		day = first
	}
	if err := d.add(q.Appointments(r.Context(), store.AppointmentsParams{First: pgtype.Date{Time: first, Valid: true},
		Last: pgtype.Date{Time: first.Add(week - 1), Valid: true}})); err != nil {
		return nil, err
	}
	d.Request = request{Day: day.Format(time.DateOnly), Book: query.Has("marcar"), Slot: query.Get("horario"), Notify: query.Has("avisar"),
		Taken: query.Has("ocupado"), Search: oneLine(query.Get("procura"))}
	var id pgtype.UUID
	if id.Scan(query.Get("marcar")) == nil {
		d.Request.Patient = id.String()
		if id.Scan(query.Get("retorno")) == nil {
			d.Request.Recall = id.String()
		}
	}
	for _, kind := range []string{"marcou", "mudou", "situou", "desmarcou"} {
		if id.Scan(query.Get(kind)) != nil {
			continue
		}
		a, err := orEmpty(q.Appointment(r.Context(), id))
		if err != nil {
			return nil, err
		}
		if a.ID.Valid {
			s := slotOf(a)
			d.Done = &done{kind, &s}
		}
	}
	if query.Has("aprovado") {
		d.Done = &done{Kind: "plano-aprovado"}
	}
	if err := d.readRecalls(r.Context(), q); err != nil {
		return nil, err
	}
	if d.Request.Patient == "" { // só o painel de marcar precisa deles
		d.Recalls = []recallRow{}
	} else {
		d.Recalls = slices.DeleteFunc(d.Recalls, func(c recallRow) bool { return c.Patient != d.Request.Patient })
	}
	if d.Found, err = findPeople(r.Context(), q, d.Request.Search); err != nil {
		return nil, err
	}
	if err := d.readPeople(r.Context(), q); err != nil {
		return nil, err
	}
	if _, ours := d.People[d.Request.Patient]; !ours {
		d.Request.Patient, d.Request.Recall = "", ""
	}
	return d.page(f, "agenda", "Agenda", saturday), nil
}

// findPeople procura fichas por nome ou telefone; sem procura, são as últimas abertas.
func findPeople(ctx context.Context, q *store.Queries, search string) ([]found, error) {
	rows, err := searchPatients(ctx, q, search)
	list := []found{}
	for _, p := range rows[:min(len(rows), 20)] {
		sub := []string{age(p.Birth, time.Now()), formatPhone(p.Phone)}
		list = append(list, found{p.ID.String(), called(p.Name, p.SocialName), strings.Join(slices.DeleteFunc(sub, func(s string) bool { return s == "" }), ", ")})
	}
	return list, err
}

func recalls(r *http.Request, q *store.Queries, f frame) (reply, error) {
	d, err := newDiary(r, q, f)
	if err != nil {
		return nil, err
	}
	if err := d.readRecalls(r.Context(), q); err != nil {
		return nil, err
	}
	booked, err := q.BookedRecalls(r.Context(), d.today)
	if err != nil {
		return nil, err
	}
	for _, a := range booked {
		d.Recalled = append(d.Recalled, slotOf(a))
	}
	if r.URL.Query().Has("chamou") {
		d.Done = &done{Kind: "chamou"}
	}
	if err := d.readPeople(r.Context(), q); err != nil {
		return nil, err
	}
	saturday, err := d.saturday(r.Context(), q, monday(d.today.Time))
	return d.page(f, "retornos", "Retornos", saturday), err
}

// booking é o que se pede ao marcar ou mudar um horário.
type booking struct {
	day            pgtype.Date
	start, minutes int16
}

// readBooking confere o dia e a hora. O domingo não aparece na agenda, por isso não se marca.
func readBooking(r *http.Request, now time.Time) (b booking, ok bool) {
	day, err := time.Parse(time.DateOnly, r.PostFormValue("dia"))
	start, err2 := strconv.ParseInt(r.PostFormValue("inicio"), 10, 16)
	minutes, err3 := strconv.ParseInt(r.PostFormValue("min"), 10, 16)
	today := dateOf(now).Time
	if err != nil || err2 != nil || err3 != nil || day.Before(today) || day.After(today.AddDate(2, 0, 0)) || day.Weekday() == time.Sunday ||
		start < 0 || minutes < 5 || minutes > 480 || start+minutes > 24*60 {
		return b, false
	}
	return booking{pgtype.Date{Time: day, Valid: true}, int16(start), int16(minutes)}, true // #nosec G115 -- conferidos acima
}

// free fecha a agenda até ao fim do pedido e diz se o horário está livre.
func (b booking) free(ctx context.Context, q *store.Queries, id pgtype.UUID) (bool, error) {
	if err := q.LockAgenda(ctx); err != nil {
		return false, err
	}
	taken, err := q.Clash(ctx, store.ClashParams{Day: b.day, ID: id, Start: int32(b.start), Minutes: int32(b.minutes)})
	return !taken, err
}

func invalid() (reply, error) { return page(http.StatusUnprocessableEntity, "erro.html", nil), nil }

func toAgenda(r *http.Request, day pgtype.Date, pairs ...string) (reply, error) {
	v := url.Values{"dia": {iso(day)}}
	for i := 0; i < len(pairs); i += 2 {
		v.Set(pairs[i], pairs[i+1])
	}
	if r.PostFormValue("avisar") != "" && !v.Has("ocupado") {
		v.Set("avisar", "")
	}
	return redirect(r, "/agenda?"+v.Encode()), nil
}

func createAppointment(r *http.Request, q *store.Queries, f frame) (reply, error) {
	var id, patient, treatment, recall pgtype.UUID
	what := oneLine(r.PostFormValue("oque"))
	b, ok := readBooking(r, time.Now())
	if !ok || id.Scan(r.PostFormValue("id")) != nil || patient.Scan(r.PostFormValue("paciente")) != nil || what == "" || utf8.RuneCountInString(what) > 60 {
		return invalid()
	}
	_ = treatment.Scan(r.PostFormValue("tratamento")) // vazio = outra coisa
	_ = recall.Scan(r.PostFormValue("retorno"))
	p, err := orEmpty(q.Patient(r.Context(), patient))
	if err != nil {
		return nil, err
	}
	if !p.ID.Valid {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	free, err := b.free(r.Context(), q, id)
	if err != nil {
		return nil, err
	}
	if !free {
		return toAgenda(r, b.day, "marcar", patient.String(), "retorno", r.PostFormValue("retorno"), "ocupado", "")
	}
	closed, err := q.CloseBooked(r.Context(), store.CloseBookedParams{PatientID: patient, ID: recall, What: what})
	if err != nil {
		return nil, err
	}
	if _, err := q.CreateAppointment(r.Context(), store.CreateAppointmentParams{ID: id, PatientID: patient, Day: b.day, Start: b.start,
		Minutes: b.minutes, What: what, TreatmentID: treatment, Recalled: closed > 0}); err != nil {
		return nil, err
	}
	return toAgenda(r, b.day, "marcou", id.String())
}

// onAppointment corre uma mudança num horário que ainda se pode mudar: não foi
// desmarcado nem tem atendimento.
func onAppointment(h func(*http.Request, *store.Queries, store.Appointment) (reply, error)) func(*http.Request, *store.Queries, frame) (reply, error) {
	return func(r *http.Request, q *store.Queries, f frame) (reply, error) {
		var id pgtype.UUID
		if id.Scan(r.PathValue("id")) != nil {
			return page(http.StatusNotFound, "semficha.html", f), nil
		}
		if err := q.LockAgenda(r.Context()); err != nil {
			return nil, err
		}
		a, err := orEmpty(q.Appointment(r.Context(), id))
		if err != nil {
			return nil, err
		}
		if !a.ID.Valid {
			return page(http.StatusNotFound, "semficha.html", f), nil
		}
		if a.State == "desmarcado" || a.VisitID.Valid { // outra janela já tratou dele: mostra como está
			return redirect(r, "/agenda?dia="+iso(a.Day)), nil
		}
		return h(r, q, a)
	}
}

func moveAppointment(r *http.Request, q *store.Queries, a store.Appointment) (reply, error) {
	b, ok := readBooking(r, time.Now())
	if !ok {
		return invalid()
	}
	free, err := b.free(r.Context(), q, a.ID)
	if err != nil {
		return nil, err
	}
	if !free {
		return toAgenda(r, a.Day, "horario", a.ID.String(), "ocupado", "")
	}
	if err := q.MoveAppointment(r.Context(), store.MoveAppointmentParams{ID: a.ID, Day: b.day, Start: b.start, Minutes: b.minutes}); err != nil {
		return nil, err
	}
	if err := q.CloseMissed(r.Context(), a.ID); err != nil {
		return nil, err
	}
	return toAgenda(r, b.day, "mudou", a.ID.String())
}

func situateAppointment(r *http.Request, q *store.Queries, a store.Appointment) (reply, error) {
	state := r.PostFormValue("situacao")
	if !slices.Contains([]string{"marcado", "confirmou", "chegou", "faltou"}, state) {
		return invalid()
	}
	if state == a.State {
		return toAgenda(r, a.Day, "horario", a.ID.String())
	}
	if a.State == "faltou" {
		free, err := booking{a.Day, a.Start, a.Minutes}.free(r.Context(), q, a.ID)
		if err != nil {
			return nil, err
		}
		if !free {
			return toAgenda(r, a.Day, "horario", a.ID.String(), "ocupado", "")
		}
		if err := q.CloseMissed(r.Context(), a.ID); err != nil {
			return nil, err
		}
	}
	if err := q.SetAppointment(r.Context(), store.SetAppointmentParams{ID: a.ID, State: state}); err != nil {
		return nil, err
	}
	if state == "faltou" {
		if err := q.RecallAppointment(r.Context(), store.RecallAppointmentParams{ID: a.ID, Why: "faltou", Due: earliest(a.Day, dateOf(time.Now()))}); err != nil {
			return nil, err
		}
	}
	return toAgenda(r, a.Day, "horario", a.ID.String(), "situou", a.ID.String())
}

func cancelAppointment(r *http.Request, q *store.Queries, a store.Appointment) (reply, error) {
	by := r.PostFormValue("quem")
	if by != "paciente" && by != "consultorio" {
		return invalid()
	}
	if err := q.CloseMissed(r.Context(), a.ID); err != nil {
		return nil, err
	}
	if err := q.SetAppointment(r.Context(), store.SetAppointmentParams{ID: a.ID, State: "desmarcado", CancelledBy: by}); err != nil {
		return nil, err
	}
	if r.PostFormValue("voltar") != "" {
		if err := q.RecallAppointment(r.Context(), store.RecallAppointmentParams{ID: a.ID, Why: "desmarcado", Due: dateOf(time.Now())}); err != nil {
			return nil, err
		}
	}
	return toAgenda(r, a.Day, "desmarcou", a.ID.String())
}

func earliest(a, b pgtype.Date) pgtype.Date {
	if a.Time.Before(b.Time) {
		return a
	}
	return b
}

// messaged anota que se abriu a mensagem para chamar a pessoa de volta.
func messaged(r *http.Request, q *store.Queries, f frame) (reply, error) {
	var id pgtype.UUID
	if id.Scan(r.PathValue("id")) != nil {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	if _, err := q.Messaged(r.Context(), id); err != nil {
		return nil, err
	}
	if r.PostFormValue("volta") == "hoje" {
		return redirect(r, "/hoje?chamou"), nil
	}
	return redirect(r, "/retornos?chamou"), nil
}

// parseTime aceita "8:30", "8h30", "8h" e "8".
func parseTime(s string) (int16, bool) {
	s = strings.NewReplacer("h", ":", "H", ":", ".", ":", " ", "").Replace(s)
	hour, minute, _ := strings.Cut(strings.TrimSuffix(s, ":"), ":")
	if minute == "" {
		minute = "00"
	}
	h, err := strconv.ParseUint(hour, 10, 8)
	m, err2 := strconv.ParseUint(minute, 10, 8)
	if err != nil || err2 != nil || len(minute) != 2 || h > 24 || m > 59 || h*60+m > 24*60 {
		return 0, false
	}
	return int16(h*60 + m), true // #nosec G115 -- até 1440
}

func formatTime(minutes int16) string {
	s := strconv.Itoa(int(minutes % 60))
	if len(s) < 2 {
		s = "0" + s
	}
	return strconv.Itoa(int(minutes/60)) + ":" + s
}
