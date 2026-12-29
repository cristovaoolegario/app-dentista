package app

import (
	"context"
	"encoding/json"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgtype"

	"app-dentista/internal/store"
)

// planView é um plano como as páginas o leem. O dinheiro vai em centavos.
type planView struct {
	ID           string        `json:"id"`
	State        string        `json:"estado"`
	Current      bool          `json:"atual,omitempty"` // os outros são planos anteriores
	Discount     int32         `json:"desconto"`
	Installments int16         `json:"parcelas"`
	Sent         string        `json:"enviado,omitempty"`
	Thinking     string        `json:"pensando,omitempty"`
	Approved     string        `json:"aprovado,omitempty"`
	Declined     string        `json:"recusado,omitempty"`
	Items        []planItem    `json:"itens"`
	Payments     []installment `json:"pagamentos"`
}

type planItem struct {
	mark
	Cents int32 `json:"centavos"`
	Gone  bool  `json:"tirado,omitempty"` // já não está no odontograma
}

type installment struct {
	Number int16  `json:"n"`
	Of     int16  `json:"de"`
	Cents  int32  `json:"centavos"`
	Due    string `json:"vence"`
}

// open diz se ainda há o que fazer neste plano.
func (p planView) open() bool {
	return slices.ContainsFunc(p.Items, func(i planItem) bool { return i.Done == "" && !i.Gone })
}

func readPlans(ctx context.Context, q *store.Queries, ids []pgtype.UUID) (map[string][]planView, error) {
	plans, err := q.PlansOf(ctx, ids)
	if err != nil {
		return nil, err
	}
	items, err := q.PlanItemsOf(ctx, ids)
	if err != nil {
		return nil, err
	}
	payments, err := q.InstallmentsOf(ctx, ids)
	if err != nil {
		return nil, err
	}
	byPatient := map[string][]planView{}
	for _, p := range plans {
		v := planView{ID: p.ID.String(), State: p.State, Discount: p.Discount, Installments: p.Installments, Sent: iso(p.SentOn),
			Thinking: iso(p.ThinkingOn), Approved: iso(p.ApprovedOn), Declined: iso(p.DeclinedOn), Items: []planItem{}, Payments: []installment{}}
		for _, i := range items {
			if i.PlanID == p.ID {
				v.Items = append(v.Items, planItem{markOf(i.Treatment), i.Cents, i.Treatment.Removed})
			}
		}
		for _, x := range payments {
			if x.PlanID == p.ID {
				v.Payments = append(v.Payments, installment{x.Number, p.Installments, x.Cents, iso(x.Due)})
			}
		}
		byPatient[p.PatientID.String()] = append(byPatient[p.PatientID.String()], v)
	}
	for _, list := range byPatient {
		markCurrent(list)
	}
	return byPatient, nil
}

// markCurrent escolhe o que é "o plano" da pessoa: o que espera resposta e os
// aprovados com algo por fazer. Se tudo acabou, é o último aprovado.
func markCurrent(list []planView) {
	last, found := -1, false
	for i := range list {
		p := &list[i]
		p.Current = p.State == "novo" || p.State == "enviado" || (p.State == "aprovado" && p.open())
		found = found || p.Current
		if p.State == "aprovado" && (last < 0 || p.Approved >= list[last].Approved) {
			last = i
		}
	}
	if !found && last >= 0 {
		list[last].Current = true
	}
}

type clinicData struct {
	Name    string `json:"nome"`
	Dentist string `json:"dentista"`
	CRO     string `json:"cro"`
	Address string `json:"endereco"`
}

// plansOf prepara a página de planos das pessoas pedidas.
func (d *diary) plansOf(ctx context.Context, q *store.Queries, f frame, ids []pgtype.UUID) error {
	clinic, err := q.MyClinic(ctx)
	if err != nil {
		return err
	}
	address := slices.DeleteFunc([]string{clinic.Address, clinic.City}, func(s string) bool { return s == "" })
	d.Clinic = &clinicData{Name: clinic.Name, Dentist: f.Person, CRO: f.cro, Address: strings.Join(address, ", ")}
	booked, err := q.BookedTreatments(ctx, store.BookedTreatmentsParams{Ids: ids, Day: pgtype.Date{Time: d.today.Time.Add(-week), Valid: true}})
	if err != nil {
		return err
	}
	d.ByTreatment = map[string]slot{}
	for _, a := range booked {
		s := slotOf(a)
		d.ByTreatment[s.Treatment] = s
	}
	return d.readPeople(ctx, q, ids...)
}

// planNotices são os avisos que uma mudança num plano deixa no endereço seguinte.
var planNotices = []string{"enviado", "guardado", "aprovado", "pensando", "recusado", "reaberto", "feito", "porfazer", "mudou"}

func (d *diary) planNotice(r *http.Request) {
	for _, kind := range planNotices {
		if r.URL.Query().Has(kind) {
			d.Done = &done{Kind: "plano-" + kind}
		}
	}
}

func plans(r *http.Request, q *store.Queries, f frame) (reply, error) {
	d, err := newDiary(r, q, f)
	if err != nil {
		return nil, err
	}
	d.planNotice(r)
	d.Request = request{New: r.URL.Query().Has("novo"), Search: oneLine(r.URL.Query().Get("procura"))}
	if d.Request.New {
		if d.Found, err = findPeople(r.Context(), q, d.Request.Search); err != nil {
			return nil, err
		}
	}
	ids, err := q.LivePlans(r.Context())
	if err != nil {
		return nil, err
	}
	if err := d.plansOf(r.Context(), q, f, ids); err != nil {
		return nil, err
	}
	saturday, err := d.saturday(r.Context(), q, monday(d.today.Time))
	return d.page(f, "planos", "Planos de tratamento", saturday), err
}

// planPage é uma das telas do plano de uma pessoa.
func planPage(screen, title string) func(*http.Request, *store.Queries, frame) (reply, error) {
	return func(r *http.Request, q *store.Queries, f frame) (reply, error) {
		p, ok, err := openPatient(r, q)
		if err != nil {
			return nil, err
		}
		if !ok {
			return page(http.StatusNotFound, "semficha.html", f), nil
		}
		d, err := newDiary(r, q, f)
		if err != nil {
			return nil, err
		}
		d.planNotice(r)
		d.Request = request{Patient: p.ID.String()}
		if err := d.plansOf(r.Context(), q, f, []pgtype.UUID{p.ID}); err != nil {
			return nil, err
		}
		saturday, err := d.saturday(r.Context(), q, monday(d.today.Time))
		return d.page(f, screen, title, saturday), err
	}
}

// onPlan corre uma mudança no plano de uma pessoa, uma de cada vez.
func onPlan(h func(*http.Request, *store.Queries, store.Patient) (reply, error)) func(*http.Request, *store.Queries, frame) (reply, error) {
	return func(r *http.Request, q *store.Queries, f frame) (reply, error) {
		p, ok, err := readPatient(r, q)
		if err != nil {
			return nil, err
		}
		if !ok {
			return page(http.StatusNotFound, "semficha.html", f), nil
		}
		if err := q.LockPlan(r.Context(), p.ID); err != nil {
			return nil, err
		}
		return h(r, q, p)
	}
}

func toPlan(r *http.Request, p store.Patient, notice string) (reply, error) {
	return redirect(r, "/planos/"+p.ID.String()+"?"+notice), nil
}

// proposal é o que a página manda ao guardar um plano.
type proposal struct {
	Items        []proposed `json:"itens"`
	Discount     int64      `json:"desconto"`
	Installments int16      `json:"parcelas"`
	Send         bool       `json:"enviar"`
}

type proposed struct {
	ID    string   `json:"id,omitempty"` // a marca que já está na ficha
	Kind  string   `json:"tipo"`
	Tooth int16    `json:"dente,omitempty"`
	Faces []string `json:"faces,omitempty"`
	Name  string   `json:"nome,omitempty"`
	Cents int64    `json:"centavos"`
}

const maxCents = 99_999_999

func readProposal(s string) (p proposal, ok bool) {
	d := json.NewDecoder(strings.NewReader(s))
	d.DisallowUnknownFields()
	if d.Decode(&p) != nil || d.More() || len(p.Items) == 0 || len(p.Items) > 60 {
		return p, false
	}
	total := int64(0)
	for i := range p.Items {
		if !p.Items[i].valid() {
			return p, false
		}
		total += p.Items[i].Cents
	}
	return p, payable(total, p.Discount, p.Installments)
}

func (p *proposed) valid() bool {
	if p.Cents < 0 || p.Cents > maxCents {
		return false
	}
	if p.Kind == "outro" {
		var id pgtype.UUID
		p.Name = oneLine(p.Name)
		n := utf8.RuneCountInString(p.Name)
		return p.Tooth == 0 && len(p.Faces) == 0 && n > 0 && n <= 60 && (p.ID == "" || id.Scan(p.ID) == nil)
	}
	c := change{ID: p.ID, Kind: p.Kind, Tooth: p.Tooth, Faces: p.Faces, State: "fazer"}
	ok := p.Name == "" && c.valid() // o que se anota no dente sem ser tratamento não passa: não está por fazer
	p.Faces = c.Faces
	return ok
}

// payable diz se o desconto deixa algo a pagar e se dá para dividir assim.
func payable(total, discount int64, installments int16) bool {
	return total > 0 && total <= 10*maxCents && discount >= 0 && discount < total && installments >= 1 && installments <= 12 &&
		total-discount >= int64(installments)
}

func savePlan(r *http.Request, q *store.Queries, p store.Patient) (reply, error) {
	v, ok := readProposal(r.PostFormValue("plano"))
	if !ok {
		return invalid()
	}
	plan, err := orEmpty(q.OpenPlan(r.Context(), p.ID))
	if err != nil {
		return nil, err
	}
	state, notice, sent := "novo", "guardado", pgtype.Date{}
	if v.Send {
		state, notice, sent = "enviado", "enviado", dateOf(time.Now())
	}
	discount := int32(v.Discount) // #nosec G115 -- payable limita-o
	if plan.ID.Valid {
		err = q.ChangePlan(r.Context(), store.ChangePlanParams{ID: plan.ID, State: state, Discount: discount, Installments: v.Installments, SentOn: sent})
	} else {
		plan.ID, err = q.CreatePlan(r.Context(), store.CreatePlanParams{PatientID: p.ID, State: state, Discount: discount, Installments: v.Installments, SentOn: sent})
	}
	if err != nil {
		return nil, err
	}
	keep := []pgtype.UUID{}
	for n, i := range v.Items {
		id, drew, err := i.treatment(r.Context(), q, p.ID, plan.ID)
		if err != nil {
			return nil, err
		}
		if !id.Valid || slices.Contains(keep, id) { // a marca mudou noutra janela, ou veio duas vezes
			return nil, errPlanChanged
		}
		keep = append(keep, id)
		if err := q.PutPlanItem(r.Context(), store.PutPlanItemParams{PlanID: plan.ID, PatientID: p.ID, TreatmentID: id,
			Cents: int32(i.Cents), Position: int16(n), Drew: drew}); err != nil { // #nosec G115 -- conferidos em readProposal
			return nil, err
		}
	}
	if err := q.DropPlanItems(r.Context(), store.DropPlanItemsParams{PlanID: plan.ID, Keep: keep}); err != nil {
		return nil, err
	}
	if err := q.EraseDrawn(r.Context(), plan.ID); err != nil {
		return nil, err
	}
	return redirect(r, "/planos?"+notice), nil
}

// treatment devolve a marca da ficha que este item trata. Se não havia, cria-a
// e diz que nasceu com o plano. Sem ID válido, a marca pedida já não serve.
func (i proposed) treatment(ctx context.Context, q *store.Queries, patient, plan pgtype.UUID) (id pgtype.UUID, drew bool, err error) {
	var asked pgtype.UUID
	if i.ID != "" {
		_ = asked.Scan(i.ID) // já conferido
	}
	tooth := pgtype.Int2{Int16: i.Tooth, Valid: i.Tooth != 0}
	id, err = orEmpty(q.FreeTreatment(ctx, store.FreeTreatmentParams{PatientID: patient, ID: asked, Kind: i.Kind, Tooth: tooth, Name: i.Name, PlanID: plan}))
	if err != nil || id.Valid || asked.Valid {
		return id, false, err
	}
	n := store.PlanTreatmentParams{PatientID: patient, Kind: i.Kind, Tooth: tooth, Faces: i.Faces, Name: i.Name}
	if n.Faces == nil {
		n.Faces = []string{}
	}
	if i.Kind == "canal" {
		n.Planned = 2
	}
	id, err = q.PlanTreatment(ctx, n)
	return id, true, err
}

func answerPlan(r *http.Request, q *store.Queries, p store.Patient) (reply, error) {
	plan, err := orEmpty(q.OpenPlan(r.Context(), p.ID))
	if err != nil {
		return nil, err
	}
	if !plan.ID.Valid || plan.ID.String() != r.PostFormValue("plano") { // já respondido noutra janela
		return toPlan(r, p, "mudou")
	}
	total, err := q.PlanSum(r.Context(), plan.ID)
	if err != nil {
		return nil, err
	}
	today := dateOf(time.Now())
	a := store.AnswerPlanParams{ID: plan.ID, State: "enviado", Discount: plan.Discount, Installments: plan.Installments}
	notice := ""
	switch r.PostFormValue("disse") {
	case "aprovou":
		seen, err := strconv.ParseInt(r.PostFormValue("total"), 10, 64)
		discount, err2 := strconv.ParseInt(r.PostFormValue("desconto"), 10, 32)
		installments, err3 := strconv.ParseInt(r.PostFormValue("parcelas"), 10, 16)
		if err != nil || err2 != nil || err3 != nil {
			return invalid()
		}
		if seen != total { // aprova-se o valor que estava na tela, nunca outro
			return toPlan(r, p, "mudou")
		}
		if !payable(total, discount, int16(installments)) {
			return invalid()
		}
		a.State, a.Discount, a.Installments, a.ApprovedOn, notice = "aprovado", int32(discount), int16(installments), today, "aprovado"
		for i, cents := range split(total-discount, installments) {
			if err := q.AddInstallment(r.Context(), store.AddInstallmentParams{PlanID: plan.ID, PatientID: p.ID, Number: int16(i + 1), Cents: cents}); err != nil { // #nosec G115 -- até doze
				return nil, err
			}
		}
	case "pensar":
		a.ThinkingOn, notice = today, "pensando"
	case "recusou":
		a.State, a.DeclinedOn, notice = "recusado", today, "recusado"
		if err := q.EraseUnwanted(r.Context(), plan.ID); err != nil {
			return nil, err
		}
	default:
		return invalid()
	}
	if err := q.AnswerPlan(r.Context(), a); err != nil {
		return nil, err
	}
	if notice == "aprovado" && r.PostFormValue("marcar") != "" {
		return redirect(r, "/agenda?marcar="+p.ID.String()+"&aprovado"), nil
	}
	return toPlan(r, p, notice)
}

// split divide em n parcelas; o centavo que sobra vai na última, como na página.
func split(total, n int64) []int32 {
	list := make([]int32, n)
	for i := range list {
		list[i] = int32(total / n) // #nosec G115 -- payable limita o total
	}
	list[n-1] += int32(total % n) // #nosec G115 -- menor que n
	return list
}

// reopenPlan desfaz a última aprovação: o plano volta a esperar resposta.
func reopenPlan(r *http.Request, q *store.Queries, p store.Patient) (reply, error) {
	open, err := orEmpty(q.OpenPlan(r.Context(), p.ID))
	if err != nil {
		return nil, err
	}
	last, err := orEmpty(q.LastApproved(r.Context(), p.ID))
	if err != nil {
		return nil, err
	}
	if open.ID.Valid || !last.ID.Valid || last.ID.String() != r.PostFormValue("plano") {
		return toPlan(r, p, "mudou")
	}
	if err := q.ReopenPlan(r.Context(), last.ID); err != nil {
		return nil, err
	}
	if err := q.RemoveInstallments(r.Context(), last.ID); err != nil {
		return nil, err
	}
	return toPlan(r, p, "reaberto")
}

// doneInPlan marca um tratamento do plano como feito, ou volta atrás.
func doneInPlan(r *http.Request, q *store.Queries, p store.Patient) (reply, error) {
	var id pgtype.UUID
	if id.Scan(r.PostFormValue("tratamento")) != nil {
		return invalid()
	}
	done := r.PostFormValue("feito") != ""
	n, err := q.SetDone(r.Context(), store.SetDoneParams{ID: id, PatientID: p.ID, Done: done})
	if err != nil {
		return nil, err
	}
	return toPlan(r, p, map[bool]string{true: map[bool]string{true: "feito", false: "porfazer"}[done], false: "mudou"}[n > 0])
}

// plansFollow ajusta o plano por aprovar ao que se tirou do odontograma.
func plansFollow(ctx context.Context, q *store.Queries, patient pgtype.UUID) error {
	if err := q.DropErased(ctx, patient); err != nil {
		return err
	}
	return q.CloseEmptyPlan(ctx, patient)
}
