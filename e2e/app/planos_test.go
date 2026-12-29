//go:build e2e

package app

import (
	"context"
	"encoding/json"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"testing"
	"time"

	pw "github.com/mxschmitt/playwright-go"
)

type planSeen struct {
	ID, Estado, Enviado, Pensando, Aprovado, Recusado string
	Atual                                             bool
	Desconto, Parcelas                                int
	Itens                                             []struct {
		ID, Tipo, Nome, Feito string
		Dente, Centavos       int
		Tirado                bool
	}
	Pagamentos []struct {
		N, De, Centavos int
		Vence           string
	}
}

func plansOf(t *testing.T, c *client, patient string) []planSeen {
	t.Helper()
	body, _ := c.get("/planos/"+patient, 200)
	m := regexp.MustCompile(`(?s)<script type="application/json" id="dados">(.*?)</script>`).FindStringSubmatch(body)
	var v struct {
		Pacientes map[string]struct{ Planos []planSeen }
	}
	must(t, json.Unmarshal([]byte(m[1]), &v))
	return v.Pacientes[patient].Planos
}

func proposal(items string, discount, installments int, send bool) url.Values {
	return url.Values{"plano": {`{"itens":[` + items + `],"desconto":` + strconv.Itoa(discount) + `,"parcelas":` + strconv.Itoa(installments) + `,"enviar":` + strconv.FormatBool(send) + `}`}}
}

func answer(plan, said string, pairs ...string) url.Values {
	v := url.Values{"plano": {plan}, "disse": {said}}
	for i := 0; i < len(pairs); i += 2 {
		v.Set(pairs[i], pairs[i+1])
	}
	return v
}

const (
	canal26 = `{"tipo":"canal","dente":26,"centavos":98000}`
	coroa26 = `{"tipo":"coroa","dente":26,"centavos":145000}`
	protese = `{"tipo":"outro","nome":"Prótese removível","centavos":180000}`
)

// Guardar, mandar, responder e voltar atrás, no servidor.
func TestPlanoGuardado(t *testing.T) {
	t.Parallel()
	c, _ := openClinic(t)
	path := create(t, c, form())
	id := idOf(path)
	c.post(path+"/dentes", teeth(`{"tipo":"canal","dente":26,"estado":"fazer"}`), 303)
	mark := chartOf(t, c, path).Marcas[0].ID

	for name, wrong := range map[string]url.Values{
		"vazio": proposal("", 0, 1, false), "desconto igual ao total": proposal(canal26, 98000, 1, false), "desconto negativo": proposal(canal26, -1, 1, false),
		"treze parcelas": proposal(canal26, 0, 13, false), "nenhuma parcela": proposal(canal26, 0, 0, false),
		"preço negativo": proposal(`{"tipo":"canal","dente":26,"centavos":-1}`, 0, 1, false), "sem valor": proposal(`{"tipo":"canal","dente":26,"centavos":0}`, 0, 1, false),
		"dente que não existe": proposal(`{"tipo":"canal","dente":19,"centavos":1}`, 0, 1, false), "não é tratamento": proposal(`{"tipo":"ausente","dente":26,"centavos":1}`, 0, 1, false),
		"sem nome": proposal(`{"tipo":"outro","centavos":100}`, 0, 1, false), "campo a mais": proposal(`{"tipo":"canal","dente":26,"centavos":1,"x":1}`, 0, 1, false), "lixo": {"plano": {"{"}},
	} {
		if _, resp := c.post("/planos/"+id, wrong, 422); resp.StatusCode != 422 {
			t.Error("aceitou:", name)
		}
	}

	// O canal já estava marcado: o plano usa essa marca. A coroa e a prótese nascem com ele.
	_, resp := c.post("/planos/"+id, proposal(canal26+","+coroa26+","+protese, 0, 1, false), 303)
	goesTo(t, resp, "/planos?guardado")
	plans := plansOf(t, c, id)
	if len(plans) != 1 || plans[0].Estado != "novo" || len(plans[0].Itens) != 3 || plans[0].Itens[0].ID != mark || plans[0].Itens[2].Nome != "Prótese removível" {
		t.Fatalf("plano: %+v", plans)
	}
	if marks := chartOf(t, c, path).Marcas; len(marks) != 3 {
		t.Errorf("marcas: %+v", marks)
	}
	// Enviar outra vez o mesmo não duplica nada; tirar a coroa do plano tira a marca que nasceu com ele.
	c.post("/planos/"+id, proposal(canal26+","+coroa26+","+protese, 0, 1, false), 303)
	c.post("/planos/"+id, proposal(canal26+","+protese, 8001, 3, true), 303)
	if marks := chartOf(t, c, path).Marcas; len(marks) != 2 {
		t.Errorf("a marca da coroa ficou: %+v", marks)
	}
	plans = plansOf(t, c, id)
	if len(plans) != 1 || plans[0].Estado != "enviado" || plans[0].Enviado != time.Now().In(brasilia).Format(time.DateOnly) {
		t.Fatalf("enviado: %+v", plans)
	}
	plan := plans[0].ID

	_, resp = c.post("/planos/"+id+"/resposta", answer(plan, "pensar"), 303)
	goesTo(t, resp, "/planos/"+id+"?pensando")
	if got := plansOf(t, c, id)[0]; got.Pensando == "" || got.Desconto != 8001 || got.Parcelas != 3 {
		t.Errorf("vai pensar: %+v", got)
	}
	// Aprova-se o que estava na tela: com outro total, ou outro plano, nada muda.
	for _, stale := range []url.Values{answer(plan, "aprovou", "total", "1", "desconto", "0", "parcelas", "1"), answer(uuid(), "aprovou", "total", "278000", "desconto", "0", "parcelas", "1")} {
		_, resp = c.post("/planos/"+id+"/resposta", stale, 303)
		goesTo(t, resp, "/planos/"+id+"?mudou")
	}
	c.post("/planos/"+id+"/resposta", answer(plan, "aprovou", "total", "278000", "desconto", "278000", "parcelas", "1"), 422)
	c.post("/planos/"+id+"/resposta", answer(plan, "talvez"), 422)
	_, resp = c.post("/planos/"+id+"/resposta", answer(plan, "aprovou", "total", "278000", "desconto", "8001", "parcelas", "3", "marcar", "1"), 303)
	goesTo(t, resp, "/agenda?marcar="+id+"&aprovado")
	got := plansOf(t, c, id)[0]
	if got.Estado != "aprovado" || len(got.Pagamentos) != 3 {
		t.Fatalf("aprovado: %+v", got)
	}
	sum := 0
	for _, x := range got.Pagamentos {
		sum += x.Centavos
	}
	// O primeiro vence um mês depois; o centavo que sobra vai na última.
	if first, last := got.Pagamentos[0], got.Pagamentos[2]; sum != 269999 || first.Centavos != 89999 || last.Centavos != 90001 || first.Vence <= time.Now().In(brasilia).AddDate(0, 0, 27).Format(time.DateOnly) {
		t.Errorf("parcelas: %+v", got.Pagamentos)
	}

	// Feito e por fazer, só no que está no plano.
	_, resp = c.post("/planos/"+id+"/feito", url.Values{"tratamento": {mark}, "feito": {"1"}}, 303)
	goesTo(t, resp, "/planos/"+id+"?feito")
	_, resp = c.post("/planos/"+id+"/feito", url.Values{"tratamento": {uuid()}, "feito": {"1"}}, 303)
	goesTo(t, resp, "/planos/"+id+"?mudou")
	c.post("/planos/"+id+"/feito", url.Values{"tratamento": {mark}}, 303)

	// O aprovado já não se propõe outra vez, mas um plano novo com outra coisa pode andar ao lado.
	_, resp = c.post("/planos/"+id, proposal(`{"id":"`+mark+`","tipo":"canal","dente":26,"centavos":98000}`, 0, 1, true), 303)
	goesTo(t, resp, "/planos/"+id+"?mudou")
	if n := len(plansOf(t, c, id)); n != 1 {
		t.Errorf("o plano recusado pelo servidor deixou rasto: %d planos", n)
	}

	// Tirar do odontograma um tratamento aprovado não muda o que se aprovou.
	c.post(path+"/dentes", teeth(`{"id":"`+mark+`","tipo":"canal","dente":26,"estado":"fazer","tirar":true}`), 303)
	if got := plansOf(t, c, id)[0]; !got.Itens[0].Tirado || got.Itens[0].Centavos != 98000 || len(got.Pagamentos) != 3 {
		t.Errorf("tirado: %+v", got)
	}

	_, resp = c.post("/planos/"+id+"/reabrir", url.Values{"plano": {plan}}, 303)
	goesTo(t, resp, "/planos/"+id+"?reaberto")
	if got := plansOf(t, c, id)[0]; got.Estado != "enviado" || len(got.Pagamentos) != 0 || got.Aprovado != "" {
		t.Errorf("reaberto: %+v", got)
	}
	// Não quer: a prótese, que só o plano tinha, sai da ficha.
	c.post("/planos/"+id+"/resposta", answer(plan, "recusou"), 303)
	if marks := chartOf(t, c, path).Marcas; len(marks) != 0 {
		t.Errorf("depois de não querer: %+v", marks)
	}
	if got := plansOf(t, c, id)[0]; got.Estado != "recusado" || got.Atual {
		t.Errorf("recusado: %+v", got)
	}

	// Tirar do odontograma o único tratamento de um plano por aprovar acaba com ele.
	c.post("/planos/"+id, proposal(coroa26, 0, 1, true), 303)
	mark = chartOf(t, c, path).Marcas[0].ID
	c.post(path+"/dentes", teeth(`{"id":"`+mark+`","tipo":"coroa","dente":26,"estado":"fazer","tirar":true}`), 303)
	if n := len(plansOf(t, c, id)); n != 1 {
		t.Errorf("o plano vazio ficou: %d", n)
	}
}

func TestPrecos(t *testing.T) {
	t.Parallel()
	c, _ := openClinic(t)
	idIn := func(body, name string) string {
		m := regexp.MustCompile(`href="/precos\?mudar=([0-9a-f-]+)#[^"]*" aria-label="Mudar ` + name + `"`).FindStringSubmatch(body)
		if m == nil {
			t.Fatalf("%s não está na tabela", name)
		}
		return m[1]
	}
	body, _ := c.get("/precos", 200)
	has(t, body, "R$ 1.450", "R$ 4.200", "Sem cobrança", "1 h 30", "6 meses", "Prótese removível")
	canal := idIn(body, "Canal")
	price := func(pairs ...string) url.Values {
		v := url.Values{"preco": {"1.100,50"}, "min": {"120"}, "volta": {""}}
		for i := 0; i < len(pairs); i += 2 {
			v.Set(pairs[i], pairs[i+1])
		}
		return v
	}

	// Um plano enviado guarda o preço; o que ainda não se mandou segue a tabela.
	sent, unsent := idOf(create(t, c, form("name", "Enviado"))), idOf(create(t, c, form("name", "Guardado")))
	c.post("/planos/"+sent, proposal(canal26, 0, 1, true), 303)
	c.post("/planos/"+unsent, proposal(canal26, 0, 1, false), 303)
	_, resp := c.post("/precos/"+canal, price(), 303)
	goesTo(t, resp, "/precos?salvo")
	if a, b := plansOf(t, c, sent)[0].Itens[0].Centavos, plansOf(t, c, unsent)[0].Itens[0].Centavos; a != 98000 || b != 110050 {
		t.Errorf("enviado %d, guardado %d", a, b)
	}
	body, _ = c.get("/precos", 200)
	has(t, body, "R$ 1.100,50")

	for _, wrong := range []string{"", "abc", "-5", "1.10.0", "10000000"} {
		body, _ = c.post("/precos/"+canal, price("preco", wrong), 422)
		has(t, body, `id="preco-erro"`, `value="`+wrong+`"`)
	}
	c.post("/precos/"+canal, price("min", "3"), 422)
	c.post("/precos/"+canal, price("volta", "10a"), 422)
	c.post("/precos/"+uuid(), price(), 303)

	c.post("/precos", price("nome", "Clareamento", "preco", "R$ 600"), 303)
	body, _ = c.post("/precos", price("nome", "clareamento"), 422)
	has(t, body, "Já há um tratamento com este nome")
	body, _ = c.get("/precos", 200)
	c.post("/precos/"+idIn(body, "Clareamento"), price("nome", "Canal"), 422)
	c.post("/precos/"+idIn(body, "Clareamento"), url.Values{"tirar": {"1"}}, 303)
	c.post("/precos/"+canal, url.Values{"tirar": {"1"}}, 303) // os que têm desenho não saem
	body, _ = c.get("/precos", 200)
	idIn(body, "Canal")
	if strings.Contains(body, "Clareamento") {
		t.Error("o tratamento tirado continua na tabela")
	}
}

func TestPlanosIsolados(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	a, email := openClinic(t)
	b, _ := openClinic(t)
	mine, foreign := idOf(create(t, a, form())), idOf(create(t, b, form("name", "Só do B")))
	b.post("/planos/"+foreign, proposal(canal26, 0, 1, true), 303)
	plan := plansOf(t, b, foreign)[0]
	for _, path := range []string{"", "/novo", "/folha"} {
		a.get("/planos/"+foreign+path, 404)
	}
	for _, path := range []string{"", "/resposta", "/reabrir", "/feito"} {
		a.post("/planos/"+foreign+path, url.Values{"plano": {plan.ID}}, 404)
	}
	// Nem pela própria ficha se chega à marca ou ao plano dos outros.
	_, resp := a.post("/planos/"+mine, proposal(`{"id":"`+plan.Itens[0].ID+`","tipo":"canal","dente":26,"centavos":100}`, 0, 1, false), 303)
	goesTo(t, resp, "/planos/"+mine+"?mudou")
	_, resp = a.post("/planos/"+mine+"/feito", url.Values{"tratamento": {plan.Itens[0].ID}, "feito": {"1"}}, 303)
	goesTo(t, resp, "/planos/"+mine+"?mudou")
	if body, _ := a.get("/planos", 200); strings.Contains(body, "Só do B") {
		t.Error("A vê os planos de B")
	}
	a.post("/planos/"+mine, proposal(canal26, 0, 1, true), 303)

	conn := connect(t, appURL)
	seen := func(table string) (n int) {
		must(t, conn.QueryRow(ctx, "select count(*) from "+table).Scan(&n))
		return n
	}
	for _, table := range []string{"plans", "plan_items", "installments", "prices"} {
		if seen(table) != 0 {
			t.Errorf("sem sessão, vê-se %s", table)
		}
	}
	_, err := conn.Exec(ctx, "select set_config('app.user_id', $1, false)", userID(t, email))
	must(t, err)
	if seen("plans") != 1 || seen("plan_items") != 1 || seen("prices") != 10 {
		t.Error("A não vê só o seu")
	}
	for _, forbidden := range []string{
		"delete from plans", "delete from plan_items", "delete from installments", "delete from prices", "update plans set patient_id = '" + foreign + "'",
		"insert into plans (patient_id) values ('" + foreign + "')", "insert into plans (patient_id) values ('" + mine + "')", // já há um por responder
		"insert into plan_items (plan_id, patient_id, treatment_id, cents) values ('" + plan.ID + "', '" + mine + "', '" + plan.Itens[0].ID + "', 1)",
		"insert into installments (plan_id, patient_id, number, cents, due) values ('" + plan.ID + "', '" + foreign + "', 1, 1, '2030-01-01')",
		"update installments set cents = 1", "update prices set kind = 'canal'", "insert into prices (clinic_id, kind, name, cents, minutes) values (gen_random_uuid(), 'outro', 'x', 1, 60)",
	} {
		if _, err := conn.Exec(ctx, forbidden); err == nil {
			t.Errorf("a aplicação conseguiu: %s", forbidden)
		}
	}
	// Fica registado quem mexeu no plano.
	var n int
	must(t, connect(t, adminURL).QueryRow(ctx, "select count(*) from patient_log where patient_id = $1 and what in ('plano', 'item')", mine).Scan(&n))
	if n != 2 {
		t.Errorf("%d linhas no registo", n)
	}
}

// Da tabela à folha impressa, como uma pessoa faz.
func TestPlanoVivo(t *testing.T) {
	for _, width := range []int{320, 390, 768, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			c, _ := openClinic(t)
			s := signedIn(t, c, width)
			p, asked, small := s.p, noWhats(t, s), width <= 860
			primary := p.Locator("dialog footer .principal")
			if small {
				s.visit("/mais")
				s.sees("main", "Nada esperando resposta")
				s.sees("main", "Falta o seu CRO")
				s.looks("60-mais")
				must(t, p.GetByRole("link", pw.PageGetByRoleOptions{Name: "Tabela de preços"}).Click())
			} else {
				s.visit("/planos")
				s.sees("main", "Nenhum plano por agora")
				s.looks("60-planos-vazio")
				s.link("Tabela de preços")
			}
			s.title("Tabela de preços")
			s.count(".precos .figura svg", 10)
			s.looks("61-precos")
			must(t, p.GetByLabel("Mudar Coroa").Click())
			s.sees(".a-mudar", "Coroa")
			s.fill("Preço por dente", "mil")
			s.button("Salvar")
			s.sees("[role=alert]", "Escreva um valor")
			s.looks("62-preco-erro")
			s.fill("Preço por dente", "1.500")
			_, err := p.GetByLabel("Tempo na agenda").SelectOption(pw.SelectOptionValues{Values: &[]string{"90"}})
			must(t, err)
			s.button("Salvar")
			s.sees("[role=status]", "Tabela atualizada")
			s.sees("main", "R$ 1.500")
			s.link("Novo")
			s.sees("h2", "Tratamento novo")
			s.looks("63-tratamento-novo")
			s.fill("Tratamento", "Clareamento")
			s.fill("Preço", "600")
			s.button("Salvar")
			s.sees("main", "Clareamento")

			// O que já está por fazer na ficha entra logo no plano.
			path := create(t, c, form("name", "Tiago Nunes", "phone", "(11) 90000-0041"))
			id := idOf(path)
			c.post(path+"/dentes", teeth(`{"tipo":"canal","dente":26,"estado":"fazer"}`), 303)
			s.visit("/planos")
			must(t, p.Locator("#novo-plano").Click())
			s.sees("dialog", "Primeiro, para quem é")
			must(t, p.GetByLabel("Escolher Tiago Nunes").Click())
			s.title("Plano de Tiago Nunes")
			s.sees("main", "Canal do 26")
			s.sees(".conta.total", "R$ 980,00")
			must(t, p.Locator("#t-coroa").Click())
			s.sees("main", "Depois do canal")
			must(t, p.Locator("#sem-dente").Click())
			must(t, p.Locator("dialog").GetByText("Clareamento").Click())
			s.looks("64-sem-dente")
			must(t, primary.Click())
			must(t, p.Locator("#p-desconto").Fill("80"))
			_, err = p.Locator("#p-parcelas").SelectOption(pw.SelectOptionValues{Values: &[]string{"3"}})
			must(t, err)
			s.sees(".conta.total", "R$ 3.000,00")
			s.looks("65-plano-novo")
			must(t, p.Locator("#guardar").Click())
			s.sees("[role=status]", "Plano guardado")
			s.sees("main", "Ainda não enviado")
			s.looks("66-guardado")
			must(t, p.GetByLabel("Rever e mandar o de Tiago Nunes").Click())
			s.sees(".conta.total", "R$ 3.000,00")
			must(t, p.Locator("#mandar").Click())
			must(t, see.Locator(p.Locator("#p-mensagem")).ToHaveValue(regexp.MustCompile("Oi, Tiago! Este é o seu plano de tratamento:\n\nCanal do dente 26: R\\$\\s980,00\nCoroa do dente 26: R\\$\\s1.500,00\nClareamento: R\\$\\s600,00\n\nCom desconto de R\\$\\s80,00, fica R\\$\\s3.000,00 em 3 parcelas de R\\$\\s1.000,00.\n(?s:.*)\nLívia Moura$")))
			s.looks("67-mensagem")
			must(t, primary.Click())
			wasAsked(t, asked, "5511900000041", "Este é o seu plano de tratamento")
			s.sees("[role=status]", "mensagem aberta no WhatsApp")
			s.sees("main", "Enviado hoje")
			s.looks("68-esperando")

			must(t, p.GetByLabel("Perguntar a Tiago Nunes").Click())
			must(t, see.Locator(p.Locator("#p-mensagem")).ToHaveValue(regexp.MustCompile("Conseguiu ver o seu plano de tratamento")))
			must(t, p.Keyboard().Press("Escape"))
			must(t, p.GetByLabel("Tiago Nunes respondeu").Click())
			s.sees("#p-conta", "3 parcelas de R$ 1.000,00")
			s.looks("69-resposta")
			must(t, primary.Click()) // aprovar e marcar horário
			s.sees("#tela .salvo", "Plano aprovado")
			s.sees("dialog", "Do plano, 1 hora e meia")
			s.sees("dialog", "Clareamento")
			s.looks("70-marcar")
			must(t, p.Locator("dialog [name=horario] >> nth=0").Check())
			must(t, p.Locator("#p-whats").Uncheck())
			must(t, primary.Click())
			s.sees("#tela .salvo", "horário marcado para")

			s.visit("/planos")
			s.sees("main", "Em andamento")
			s.sees("main", "R$ 3.000,00 em 3x")
			s.looks("71-em-andamento")
			s.visit("/planos/" + id)
			s.sees("main", "Marcado para")
			s.sees("main", "Parcela 1 de 3")
			s.count("[id^=receber-]", 0) // o caixa ainda não existe
			s.looks("72-plano")
			must(t, p.GetByLabel("Clareamento, feito").Click())
			s.sees("[role=status]", "Marcado como feito")
			must(t, see.Locator(p.GetByLabel("Clareamento, feito")).ToBeChecked())
			s.sees(".cabeca", "1 de 3 feitos.")
			s.visit(path)
			s.sees("#plano", "1 de 3 feitos")
			s.sees("#plano", "R$ 1.500,00")
			s.looks("73-ficha")

			// Registrar o atendimento diz em que pé fica o plano.
			s.visit(path + "/atendimento")
			must(t, p.Locator("#texto").Fill("Canal do 26 feito."))
			s.sees(".leitura", "Plano de tratamento, 2 de 3")
			s.sees(".leitura", "Falta o 26")
			must(t, p.Locator("#salvar").Click())
			s.sees("[role=status]", "Atendimento salvo")
			s.sees("#plano", "2 de 3 feitos")

			// A folha: sem CRO não se imprime.
			s.visit("/planos/" + id + "/folha")
			s.sees(".folha", "Endereço por preencher")
			s.sees("main", "Sem o CRO, a folha não pode ser impressa.")
			s.button("Preencher o CRO")
			s.title("Ajustes")
			s.fill("CRO e estado", "SP 12345")
			s.fill("Endereço", "Rua das Acácias, 120, sala 12")
			s.fill("Cidade", "Campinas")
			s.looks("74-ajustes")
			s.button("Salvar")
			s.sees("[role=status]", "Mudanças salvas")
			s.visit("/planos/" + id + "/folha")
			s.sees(".folha", "Rua das Acácias, 120, sala 12, Campinas")
			s.sees(".folha", "3 parcelas de R$ 1.000,00, todo dia")
			s.sees(".folha footer", "CRO SP 12345")
			s.sees(".folha .itens", "Feito hoje")
			s.looks("75-folha")
			must(t, see.Locator(p.Locator("#imprimir")).ToBeVisible())
			must(t, p.EmulateMedia(pw.PageEmulateMediaOptions{Media: pw.MediaPrint}))
			must(t, see.Locator(p.Locator(".lateral")).ToBeHidden())
			must(t, see.Locator(p.Locator(".folha")).ToBeVisible())
			must(t, p.EmulateMedia(pw.PageEmulateMediaOptions{Media: pw.MediaScreen}))

			s.visit("/planos/" + id)
			must(t, p.Locator("#reabrir").Click())
			s.sees("[role=status]", "Aprovação desfeita")
			must(t, p.Locator("#resposta-"+id).Click())
			must(t, p.Locator("dialog [value=recusou]").Check())
			must(t, primary.Click())
			s.sees("[role=status]", "não quer por enquanto")
			s.sees("main", "Planos anteriores")
			s.sees("main", "Não quis")
			s.looks("76-anteriores")
		})
	}
}

// O que se escreve num plano não se perde sem perguntar, e o prazo da tabela vira retorno.
func TestRascunhoEVolta(t *testing.T) {
	t.Parallel()
	c, _ := openClinic(t)
	path := create(t, c, form("name", "Helena Prates"))
	s := signedIn(t, c, 1440)
	p := s.p
	asked := make(chan string, 3)
	p.OnDialog(func(d pw.Dialog) { asked <- d.Type(); _ = d.Accept() })
	s.visit("/planos/" + idOf(path) + "/novo")
	s.sees("main", "Nada ainda. Escolha um dente e um tratamento.")
	must(t, p.Locator("#t-restauracao").Click())
	s.visit("/planos")
	select {
	case kind := <-asked:
		if kind != "beforeunload" {
			t.Error("perguntou", kind)
		}
	case <-time.After(3 * time.Second):
		t.Error("saiu sem perguntar")
	}

	s.visit(path + "/atendimento")
	must(t, p.Locator("#texto").Fill("Limpeza."))
	s.sees("main", "O prazo vem da sua tabela de preços")
	must(t, p.Locator("#salvar").Click())
	s.sees("main", "Limpeza em ")
	s.visit(path + "/atendimento")
	must(t, p.Locator("#texto").Fill("Fiz limpeza, volta em 3 meses para limpeza"))
	s.sees("main", "Aparece na ficha")
	must(t, p.Locator("#salvar").Click())
	s.sees("[role=status]", "Atendimento salvo")
	must(t, see.Locator(p.GetByLabel(regexp.MustCompile("^Já voltou: "))).ToHaveCount(1)) // o prazo novo substitui o anterior
}
