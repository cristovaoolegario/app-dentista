package app

import (
	"errors"
	"net/http"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"github.com/jackc/pgx/v5/pgtype"

	"app-dentista/internal/store"
)

// price é uma linha da tabela, como as páginas com código a leem.
type price struct {
	Kind    string `json:"tipo"`
	Name    string `json:"nome"`
	Cents   int32  `json:"centavos"`
	Minutes int16  `json:"min"`
	Recall  string `json:"volta,omitempty"`
}

func readPrices(r *http.Request, q *store.Queries) ([]price, error) {
	rows, err := q.Prices(r.Context())
	list := []price{}
	for _, p := range rows {
		list = append(list, price{p.Kind, p.Name, p.Cents, p.Minutes, p.Recall})
	}
	return list, err
}

type option struct {
	Value, Label string
	Selected     bool
}

var recallNames = []option{{Value: "", Label: "Não chamar"}, {Value: "30d", Label: "30 dias"}, {Value: "4s", Label: "4 semanas"},
	{Value: "6m", Label: "6 meses"}, {Value: "1a", Label: "1 ano"}}

// priceRow é uma linha da tabela, ou o formulário dela quando se está a mudar.
type priceRow struct {
	ID, Kind, Name    string
	PerTooth, Own     bool // Own: foi o consultório que o pôs, e pode tirá-lo
	Price, Time, Back string
	Editing           bool
	Minutes, Recalls  []option
	Errors            map[string]string
}

type pricesView struct {
	frame
	Saved string
	Rows  []priceRow
	New   *priceRow
}

func duration(minutes int16) string {
	h, m := int(minutes/60), int(minutes%60)
	switch {
	case h == 0:
		return strconv.Itoa(m) + " min"
	case m == 0:
		return strconv.Itoa(h) + " h"
	}
	return strconv.Itoa(h) + " h " + strconv.Itoa(m)
}

// formatMoney escreve 1.450 ou 1.450,50, sem o R$.
func formatMoney(cents int32) string {
	s := strconv.Itoa(int(cents / 100))
	for i := len(s) - 3; i > 0; i -= 3 {
		s = s[:i] + "." + s[i:]
	}
	if c := int(cents % 100); c > 0 {
		s += "," + strconv.Itoa(c/10) + strconv.Itoa(c%10)
	}
	return s
}

var (
	thousands = regexp.MustCompile(`^\d{1,3}(\.\d{3})+(,\d{1,2})?$`)
	plain     = regexp.MustCompile(`^\d+([.,]\d{1,2})?$`)
)

// parseMoney lê "R$ 1.234,56", "1234,5" e "90". Vazio não é zero.
func parseMoney(s string) (int32, bool) {
	s = strings.NewReplacer("R$", "", " ", "", "\u00a0", "").Replace(s)
	switch {
	case thousands.MatchString(s):
		s = strings.Replace(strings.ReplaceAll(s, ".", ""), ",", ".", 1)
	case plain.MatchString(s):
		s = strings.Replace(s, ",", ".", 1)
	default:
		return 0, false
	}
	whole, cents, _ := strings.Cut(s, ".")
	n, err := strconv.ParseInt(whole+(cents + "00")[:2], 10, 64)
	return int32(n), err == nil && n <= maxCents // #nosec G115 -- conferido aqui
}

func (p *priceRow) choose(minutes int16, recall string) {
	times := []int16{30, 45, 60, 90, 120}
	if minutes > 0 && !slices.Contains(times, minutes) {
		times = append(times, minutes)
		slices.Sort(times)
	}
	for _, t := range times {
		p.Minutes = append(p.Minutes, option{strconv.Itoa(int(t)), duration(t), t == minutes})
	}
	for _, c := range recallNames {
		c.Selected = c.Value == recall
		p.Recalls = append(p.Recalls, c)
	}
}

// pricesPage monta a tabela. `form` é a linha que se está a mudar, com o que a pessoa escreveu.
func pricesPage(r *http.Request, q *store.Queries, f frame, status int, form *priceRow) (reply, error) {
	rows, err := q.Prices(r.Context())
	if err != nil {
		return nil, err
	}
	v := pricesView{frame: f}
	query := r.URL.Query()
	for key, text := range map[string]string{"salvo": "Tabela atualizada", "novo-salvo": "Tratamento novo na tabela", "tirado": "Tratamento tirado da tabela"} {
		if query.Has(key) {
			v.Saved = text
		}
	}
	for _, p := range rows {
		row := priceRow{ID: p.ID.String(), Kind: p.Kind, Name: p.Name, Own: p.Kind == "outro", PerTooth: p.Kind != "outro" && p.Kind != "limpeza",
			Time: duration(p.Minutes), Back: "Não chama"}
		if p.Cents > 0 {
			row.Price = formatMoney(p.Cents)
		}
		for _, c := range recallNames[1:] {
			if c.Value == p.Recall {
				row.Back = c.Label
			}
		}
		switch {
		case form != nil && form.ID == row.ID:
			form.Kind, form.Own, form.PerTooth, form.Editing = row.Kind, row.Own, row.PerTooth, true
			if !row.Own {
				form.Name = row.Name
			}
			row = *form
		case form == nil && query.Get("mudar") == row.ID:
			row.Editing = true
			row.Price = formatMoney(p.Cents)
			row.choose(p.Minutes, p.Recall)
		}
		v.Rows = append(v.Rows, row)
	}
	switch {
	case form != nil && form.ID == "":
		v.New = form
	case form == nil && query.Has("novo"):
		v.New = &priceRow{Own: true}
		v.New.choose(60, "")
	}
	return page(status, "precos.html", v), nil
}

func prices(r *http.Request, q *store.Queries, f frame) (reply, error) {
	return pricesPage(r, q, f, http.StatusOK, nil)
}

// readPrice lê o formulário de uma linha.
func readPrice(r *http.Request, named bool) (row priceRow, cents int32, minutes int16, recall string, ok bool) {
	row = priceRow{Name: oneLine(r.PostFormValue("nome")), Price: oneLine(r.PostFormValue("preco")), Own: named, Errors: map[string]string{}}
	cents, valid := parseMoney(row.Price)
	if !valid {
		row.Errors["preco"] = "Escreva um valor, como 180 ou 180,50. Zero é sem cobrança."
	}
	if n := utf8.RuneCountInString(row.Name); named && n == 0 {
		row.Errors["nome"] = "Escreva o nome do tratamento."
	} else if n > 60 {
		row.Errors["nome"] = "Use até 60 letras."
	}
	n, err := strconv.ParseInt(r.PostFormValue("min"), 10, 16)
	recall = r.PostFormValue("volta")
	if err != nil || n < 5 || n > 480 || !slices.ContainsFunc(recallNames, func(c option) bool { return c.Value == recall }) {
		return row, 0, 0, "", false
	}
	minutes = int16(n)
	row.choose(minutes, recall)
	return row, cents, minutes, recall, true
}

const nameTaken = "Já há um tratamento com este nome na tabela."

func addPrice(r *http.Request, q *store.Queries, f frame) (reply, error) {
	row, cents, minutes, _, ok := readPrice(r, true)
	if !ok {
		return invalid()
	}
	if len(row.Errors) == 0 {
		id, err := orEmpty(q.AddPrice(r.Context(), store.AddPriceParams{Name: row.Name, Cents: cents, Minutes: minutes}))
		if err != nil {
			return nil, err
		}
		if id.Valid {
			return redirect(r, "/precos?novo-salvo"), nil
		}
		row.Errors["nome"] = nameTaken
	}
	return pricesPage(r, q, f, http.StatusUnprocessableEntity, &row)
}

func changePrice(r *http.Request, q *store.Queries, f frame) (reply, error) {
	var id pgtype.UUID
	if id.Scan(r.PathValue("id")) != nil {
		return page(http.StatusNotFound, "semficha.html", f), nil
	}
	rows, err := q.Prices(r.Context())
	if err != nil {
		return nil, err
	}
	at := slices.IndexFunc(rows, func(p store.Price) bool { return p.ID == id })
	if at < 0 { // tirado noutra janela
		return redirect(r, "/precos"), nil
	}
	old := rows[at]
	if r.PostFormValue("tirar") != "" {
		if _, err := q.RemovePrice(r.Context(), id); err != nil {
			return nil, err
		}
		return redirect(r, "/precos?tirado"), nil
	}
	row, cents, minutes, recall, ok := readPrice(r, old.Kind == "outro")
	if !ok {
		return invalid()
	}
	row.ID = id.String()
	if row.Own && len(row.Errors) == 0 {
		taken, err := q.PriceNamed(r.Context(), store.PriceNamedParams{Name: row.Name, ID: id})
		if err != nil {
			return nil, err
		}
		if taken {
			row.Errors["nome"] = nameTaken
		}
	}
	if len(row.Errors) > 0 {
		return pricesPage(r, q, f, http.StatusUnprocessableEntity, &row)
	}
	if _, err := q.ChangePrice(r.Context(), store.ChangePriceParams{ID: id, Name: row.Name, Cents: cents, Minutes: minutes, Recall: recall}); err != nil {
		return nil, err
	}
	if err := q.RepriceUnsent(r.Context(), store.RepriceUnsentParams{Cents: cents, Kind: old.Kind, Name: old.Name}); err != nil {
		return nil, err
	}
	return redirect(r, "/precos?salvo"), nil
}

type moreView struct {
	frame
	Waiting int64
	NoCRO   bool
}

// more é o resto do menu, no celular.
func more(r *http.Request, q *store.Queries, f frame) (reply, error) {
	n, err := q.CountWaiting(r.Context())
	return page(http.StatusOK, "mais.html", moreView{f, n, f.cro == ""}), err
}

// errPlanChanged desfaz o pedido inteiro: o plano que se guardava já não era o da ficha.
var errPlanChanged = errors.New("a ficha mudou enquanto se montava o plano")
