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

type slotSeen struct {
	ID, Quem, Oque, Data, Situacao, Tratamento string
	Inicio, Min                                int
	Atendido                                   bool
}

type recallSeen struct{ ID, Quem, Motivo, Data, Porque, Mensagem, Tratamento string }

type diarySeen struct {
	Novo                              string
	Agenda, DosRetornos, PorRegistrar []slotSeen
	Retornos                          []recallSeen
	Ocupados                          map[string][][]int
	Pacientes                         map[string]struct{ Nome string }
}

func diaryOf(t *testing.T, c *client, path string) (v diarySeen) {
	t.Helper()
	body, _ := c.get(path, 200)
	m := regexp.MustCompile(`(?s)<script type="application/json" id="dados">(.*?)</script>`).FindStringSubmatch(body)
	must(t, json.Unmarshal([]byte(m[1]), &v))
	return v
}

// weekday é esse dia da semana que vem, como AAAA-MM-DD: 1 é a segunda.
func weekday(n int) string {
	now := time.Now().In(brasilia)
	return now.AddDate(0, 0, 7-int(now.Weekday())+n).Format(time.DateOnly)
}

func book(patient, day string, start int, pairs ...string) url.Values {
	v := url.Values{"id": {uuid()}, "paciente": {patient}, "oque": {"Avaliação"}, "dia": {day}, "inicio": {strconv.Itoa(start)}, "min": {"60"}}
	for i := 0; i < len(pairs); i += 2 {
		v.Set(pairs[i], pairs[i+1])
	}
	return v
}

func idOf(path string) string { return strings.TrimPrefix(path, "/pacientes/") }

func TestAgenda(t *testing.T) {
	t.Parallel()
	c, _ := openClinic(t)
	helena, tiago := idOf(create(t, c, form("name", "Helena Prates"))), idOf(create(t, c, form("name", "Tiago Nunes")))
	c.post("/pacientes/"+helena+"/dentes", teeth(`{"tipo":"restauracao","dente":37,"estado":"fazer","faces":["oclusal"]}`), 303)
	mark := chartOf(t, c, "/pacientes/"+helena).Marcas[0].ID
	tue, wed, sun := weekday(2), weekday(3), weekday(7)
	yesterday := time.Now().In(brasilia).AddDate(0, 0, -1).Format(time.DateOnly)

	for _, wrong := range []url.Values{book(helena, yesterday, 600), book(helena, sun, 600), book(helena, "2999-01-04", 600), book(helena, tue, -5), book(helena, tue, 1400),
		book(helena, tue, 600, "min", "0"), book(helena, tue, 600, "oque", " "), book(helena, tue, 600, "oque", strings.Repeat("a", 61)), book(helena, tue, 600, "id", "x")} {
		c.post("/agenda", wrong, 422)
	}
	c.post("/agenda", book("00000000-0000-4000-8000-000000000000", tue, 600), 404)

	first := book(helena, tue, 600, "oque", "Restauração do 37", "tratamento", mark, "avisar", "1")
	for range 2 { // dois toques no botão marcam uma vez só
		_, resp := c.post("/agenda", first, 303)
		goesTo(t, resp, "/agenda?avisar=&dia="+tue+"&marcou="+first.Get("id"))
	}
	// Encostar pode; sobrepor, não, nem um minuto.
	for _, x := range []struct {
		start int
		taken bool
	}{{541, true}, {630, true}, {659, true}, {540, false}, {660, false}} {
		_, resp := c.post("/agenda", book(tiago, tue, x.start), 303)
		if got := strings.Contains(resp.Header.Get("Location"), "ocupado"); got != x.taken {
			t.Errorf("às %d: ocupado %v", x.start, got)
		}
	}
	v := diaryOf(t, c, "/agenda?dia="+tue)
	if len(v.Agenda) != 3 || v.Agenda[1].Tratamento != mark || len(v.Ocupados[tue]) != 3 {
		t.Fatalf("agenda: %+v", v)
	}
	chart, _ := c.get("/pacientes/"+helena, 200)
	has(t, chart, "Restauração do 37", ", 10:00", `"marcados":{"`+mark+`"`)

	at := "/agenda/" + first.Get("id")
	c.post(at+"/situacao", url.Values{"situacao": {"desmarcado"}}, 422)
	// Quem não veio liberta o horário e vai para Retornos; se foi engano, volta de lá.
	c.post(at+"/situacao", url.Values{"situacao": {"faltou"}}, 303)
	if r := diaryOf(t, c, "/retornos").Retornos; len(r) != 1 || r[0].Porque != "Não veio" || r[0].Tratamento != mark || r[0].Motivo != "Restauração do 37" {
		t.Errorf("retornos: %+v", r)
	}
	taken := book(tiago, tue, 600)
	c.post("/agenda", taken, 303)
	_, resp := c.post(at+"/situacao", url.Values{"situacao": {"chegou"}}, 303)
	if !strings.Contains(resp.Header.Get("Location"), "ocupado") {
		t.Error("voltou para um horário que já é de outro")
	}
	_, resp = c.post(at+"/mudar", url.Values{"dia": {tue}, "inicio": {"660"}, "min": {"60"}}, 303)
	if !strings.Contains(resp.Header.Get("Location"), "ocupado") {
		t.Error("mudou para cima de outro")
	}
	s := signedIn(t, c, 390) // e quem pediu fica a saber porquê
	s.visit(resp.Header.Get("Location"))
	s.sees("dialog [role=alert]", "Esse horário já é de outro paciente.")
	c.post(at+"/mudar", url.Values{"dia": {wed}, "inicio": {"600"}, "min": {"90"}}, 303)
	v = diaryOf(t, c, "/retornos")
	if len(v.Retornos) != 0 || len(v.Ocupados[wed]) != 1 || v.Ocupados[wed][0][1] != 90 {
		t.Errorf("depois de mudar: %+v", v)
	}

	// Desmarcar com volta: o retorno fica até se marcar outra vez.
	c.post(at+"/desmarcar", url.Values{"quem": {"ninguém"}}, 422)
	c.post(at+"/desmarcar", url.Values{"quem": {"paciente"}, "voltar": {"1"}}, 303)
	c.post(at+"/desmarcar", url.Values{"quem": {"paciente"}, "voltar": {"1"}}, 303) // já estava: nada muda
	v = diaryOf(t, c, "/retornos")
	if len(v.Retornos) != 1 || v.Retornos[0].Porque != "Desmarcado" || len(v.Ocupados[wed]) != 0 {
		t.Fatalf("depois de desmarcar: %+v", v)
	}
	c.post("/retornos/"+v.Retornos[0].ID+"/chamou", url.Values{"volta": {"retornos"}}, 303)
	if v = diaryOf(t, c, "/retornos"); v.Retornos[0].Mensagem == "" {
		t.Error("a mensagem não ficou anotada")
	}
	c.post("/agenda", book(helena, wed, 840, "retorno", v.Retornos[0].ID), 303)
	if v = diaryOf(t, c, "/retornos"); len(v.Retornos) != 0 || len(v.DosRetornos) != 1 {
		t.Errorf("depois de marcar pelo retorno: %+v", v)
	}
	c.get("/agenda?dia=lixo&marcar=lixo&horario=lixo&marcou=lixo&retorno=lixo", 200)
}

// Registrar o atendimento liga-o ao horário do dia e resolve os retornos.
func TestAtendimentoDoHorario(t *testing.T) {
	t.Parallel()
	c, _ := openClinic(t)
	id := idOf(create(t, c, form("name", "Helena Prates")))
	hoje := time.Now().In(brasilia).Format(time.DateOnly)
	missed, came := book(id, hoje, 0, "min", "5"), book(id, hoje, 5, "min", "5", "oque", "Limpeza")
	c.post("/agenda", missed, 303)
	c.post("/agenda", came, 303)
	if v := diaryOf(t, c, "/hoje"); len(v.PorRegistrar) != 2 {
		t.Fatalf("falta registrar: %+v", v.PorRegistrar)
	}
	c.post("/agenda/"+missed.Get("id")+"/situacao", url.Values{"situacao": {"faltou"}}, 303)
	due := time.Now().In(brasilia).AddDate(0, 6, 0).Format(time.DateOnly)
	for i := range 2 { // a segunda limpeza resolve o retorno que a primeira combinou
		c.post("/pacientes/"+id+"/atendimento", url.Values{"texto": {"Limpeza."}, "dia": {day(0)},
			"mudancas": {`{"dentes":[{"tipo":"limpeza","estado":"feito"}],"retorno":{"data":"` + due + `","motivo":"Limpeza"}}`}}, 303)
		v := diaryOf(t, c, "/hoje")
		if len(v.PorRegistrar) != 0 || !v.Agenda[1].Atendido {
			t.Errorf("%d: o horário não ficou registrado: %+v", i, v.Agenda)
		}
		if r := diaryOf(t, c, "/retornos").Retornos; len(r) != 1 || r[0].Porque != "" || r[0].Data != due {
			t.Errorf("%d: retornos %+v", i, r)
		}
	}
	// Um horário registrado já não se muda.
	c.post("/agenda/"+came.Get("id")+"/desmarcar", url.Values{"quem": {"paciente"}}, 303)
	if v := diaryOf(t, c, "/hoje"); !v.Agenda[1].Atendido {
		t.Error("desmarcou um atendimento já registrado")
	}
}

func TestAgendaIsolada(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	a, email := openClinic(t)
	b, emailB := openClinic(t)
	mine, foreign := idOf(create(t, a, form())), idOf(create(t, b, form("name", "Só do B")))
	tue := weekday(2)
	other := book(foreign, tue, 600)
	b.post("/agenda", other, 303)
	a.post("/agenda", book(foreign, tue, 600), 404)
	a.post("/agenda", book(mine, tue, 600), 303) // a hora ocupada em B está livre em A
	for _, what := range []string{"/mudar", "/situacao", "/desmarcar"} {
		a.post("/agenda/"+other.Get("id")+what, url.Values{"dia": {tue}, "inicio": {"0"}, "min": {"60"}, "situacao": {"faltou"}, "quem": {"paciente"}}, 404)
	}
	body, _ := a.get("/agenda?dia="+tue+"&marcar="+foreign+"&horario="+other.Get("id")+"&marcou="+other.Get("id"), 200)
	if strings.Contains(body, "Só do B") || strings.Contains(body, foreign) {
		t.Error("A vê a agenda de B")
	}

	conn := connect(t, appURL)
	as := func(who string) {
		_, err := conn.Exec(ctx, "select set_config('app.user_id', $1, false)", userID(t, who))
		must(t, err)
	}
	seen := func() (n int) {
		must(t, conn.QueryRow(ctx, "select count(*) from appointments").Scan(&n))
		return n
	}
	if seen() != 0 {
		t.Error("sem sessão, vê-se alguma coisa")
	}
	as(emailB)
	if seen() != 1 {
		t.Error("B não vê só o seu")
	}
	as(email)
	for _, forbidden := range []string{
		"delete from appointments", "update appointments set patient_id = '" + foreign + "'", "update appointments set what = 'outra coisa'",
		"insert into appointments (id, patient_id, day, start, minutes, what) values (gen_random_uuid(), '" + foreign + "', '2030-01-01', 600, 60, 'x')",
		"insert into appointments (id, patient_id, day, start, minutes, what) values (gen_random_uuid(), '" + mine + "', '2030-01-01', 1430, 60, 'x')",
		"insert into appointments (id, clinic_id, patient_id, day, start, minutes, what) values (gen_random_uuid(), gen_random_uuid(), '" + mine + "', '2030-01-01', 600, 60, 'x')",
		"update clinics set opens = 0",
	} {
		if _, err := conn.Exec(ctx, forbidden); err == nil {
			t.Errorf("a aplicação conseguiu: %s", forbidden)
		}
	}
}

func TestHorarioDoConsultorio(t *testing.T) {
	t.Parallel()
	c, _ := openClinic(t)
	send := func(want int, pairs ...string) string {
		t.Helper()
		v := withCRO()
		for i := 0; i < len(pairs); i += 2 {
			v.Set(pairs[i], pairs[i+1])
		}
		body, _ := c.post("/consultorio", v, want)
		return body
	}
	for field, wrong := range map[string][]string{"opens": {"opens", "oito"}, "closes": {"closes", "7:00"}, "lunch_to": {"lunch_to", ""}, "lunch_from": {"lunch_from", "7h"}} {
		has(t, send(422, wrong...), `id="`+field+`-erro"`, "Nada foi salvo")
	}
	send(303, "opens", "7h", "closes", "19h30", "lunch_from", "", "lunch_to", "")
	body, _ := c.get("/ajustes", 200)
	has(t, body, `value="7:00"`, `value="19:30"`)
	body, _ = c.get("/agenda", 200)
	has(t, body, `"abre":420,"fecha":1170,"almoco":null`)
}

// noWhats impede que um teste fale com o WhatsApp, e guarda o que se pediria.
func noWhats(t *testing.T, s screen) chan string {
	t.Helper()
	asked := make(chan string, 9)
	must(t, s.p.Context().Route(regexp.MustCompile(`^https://`), func(r pw.Route) {
		asked <- r.Request().URL()
		_ = r.Fulfill(pw.RouteFulfillOptions{Status: pw.Int(200), Body: "ok"})
	}))
	return asked
}

func wasAsked(t *testing.T, asked chan string, phone, text string) {
	t.Helper()
	select {
	case got := <-asked:
		u, err := url.Parse(got)
		must(t, err)
		if u.Host != "wa.me" || u.Path != "/"+phone || !strings.Contains(u.Query().Get("text"), text) {
			t.Errorf("abriu %s", got)
		}
	case <-time.After(5 * time.Second):
		t.Error("o WhatsApp não abriu")
	}
}

// Marcar, avisar, mudar, desmarcar e chamar de volta, como uma pessoa faz.
func TestAgendaViva(t *testing.T) {
	for _, width := range []int{320, 390, 768, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			c, _ := openClinic(t)
			s := signedIn(t, c, width)
			p, asked := s.p, noWhats(t, s)
			block := func(name string) pw.Locator {
				selector := map[bool]string{true: ".linha-do-dia", false: ".bloco"}[width <= 860]
				return p.Locator(selector, pw.PageLocatorOptions{HasText: name})
			}
			tue, wed := weekday(2), weekday(3)
			s.visit("/hoje")
			s.sees("main", "Ninguém marcado para hoje.")
			s.looks("40-hoje-vazio")

			// Alguém novo: a ficha cria-se a caminho de marcar.
			s.visit("/agenda?dia=" + tue)
			s.looks("41-agenda-vazia")
			s.button("Marcar horário")
			s.sees("dialog", "Nenhuma ficha ainda.")
			must(t, p.GetByText("É alguém novo: criar a ficha").Click())
			s.fill("Nome completo", "Helena Prates")
			s.fill("WhatsApp", "(11) 90000-0063")
			s.button("Criar a ficha")
			s.sees("dialog .escolhido", "Helena Prates")
			must(t, p.Keyboard().Press("Escape"))
			path := create(t, c, form("name", "Tiago Nunes", "phone", "(11) 90000-0041", "allergies", "penicilina", "birth", "10/02/1985"))
			c.post(path+"/dentes", teeth(`{"tipo":"canal","dente":26,"estado":"fazer","sessoes":1,"total":2}`), 303)

			s.visit("/agenda?dia=" + tue)
			s.button("Marcar horário")
			s.fill("Procurar por nome ou telefone", "tiago")
			s.looks("42-quem")
			s.button("Procurar")
			s.count("dialog .linha", 1)
			must(t, p.GetByLabel("Escolher Tiago Nunes").Click())
			s.sees("dialog", "Canal do 26, sessão 2")
			s.sees("dialog", "Horários com 1 hora e meia livre")
			must(t, see.Locator(p.Locator("dialog footer .principal")).ToBeDisabled())
			must(t, p.Locator("dialog [value='"+tue+" 840']").Check())
			s.looks("43-marcar")
			must(t, p.Locator("dialog footer .principal").Click())
			s.sees("dialog h2", "Avisar Tiago Nunes")
			s.sees("#tela .salvo", "Tiago Nunes: horário marcado para")
			got, err := p.Locator("#p-mensagem").InputValue()
			must(t, err)
			has(t, got, "Oi, Tiago! Aqui é do consultório de Lívia Moura. O seu horário ficou para terça, ", " às 14:00.")
			s.looks("44-avisar")
			must(t, p.Locator("dialog footer .principal").Click())
			wasAsked(t, asked, "5511900000041", "O seu horário ficou para terça")
			s.looks("45-agenda")

			// Outro horário: avisa se bate e aceita uma hora que não está nos botões.
			s.visit("/agenda?dia=" + tue)
			s.button("Marcar horário")
			must(t, p.GetByLabel("Escolher Helena Prates").Click())
			s.count("dialog [value='"+tue+" 840']", 0)
			_, err = p.Locator("#p-tempo").SelectOption(pw.SelectOptionValues{Values: &[]string{"30"}})
			must(t, err)
			_, err = p.Locator("#p-outra").SelectOption(pw.SelectOptionValues{Values: &[]string{"livre"}})
			must(t, err)
			s.fill("Motivo", "Moldagem")
			_, err = p.Locator("#p-tempo").SelectOption(pw.SelectOptionValues{Values: &[]string{"30"}})
			must(t, err)
			must(t, p.GetByText("Outro horário").Click())
			must(t, p.Locator("#p-outro-dia").Fill(tue))
			must(t, p.Locator("#p-outra-hora").Fill("15:15"))
			s.sees("#p-outro-erro", "Nessa hora já há outro paciente")
			must(t, see.Locator(p.Locator("dialog footer .principal")).ToBeDisabled())
			must(t, p.Locator("#p-outra-hora").Fill("15:35"))
			s.looks("46-outro-horario")
			must(t, p.Locator("#p-whats").Uncheck())
			must(t, p.Locator("dialog footer .principal").Click())
			s.sees("#tela .salvo", "Helena Prates: horário marcado para")
			must(t, see.Locator(block("Helena Prates")).ToContainText("Moldagem"))

			must(t, block("Tiago Nunes").Click())
			s.sees("dialog .alerta", "Alergia a penicilina")
			s.looks("47-horario")
			must(t, p.Locator("dialog [value=faltou]").Click())
			s.sees("#tela .salvo", "Tiago Nunes: não veio. Foi para Retornos")
			must(t, see.Locator(p.Locator("dialog [value=faltou]")).ToBeChecked())
			must(t, p.Locator("dialog [value=confirmou]").Click())
			s.sees("#tela .salvo", "Tiago Nunes: confirmou")
			must(t, see.Locator(p.Locator("dialog [value=confirmou]")).ToBeFocused())
			s.button("Mudar horário")
			must(t, p.Locator("dialog [value='"+wed+" 540']").Check())
			s.looks("48-mudar")
			must(t, p.Locator("dialog footer .principal").Click())
			must(t, see.Locator(p.Locator("#p-mensagem")).ToHaveValue(regexp.MustCompile("mudou para quarta, .* às 9:00. Fica bom")))
			must(t, p.Keyboard().Press("Escape"))
			must(t, block("Tiago Nunes").Click())
			s.button("Desmarcar")
			s.sees("dialog", "Canal do 26 ainda não terminou")
			s.looks("49-desmarcar")
			must(t, p.Locator("dialog footer .principal").Click())
			must(t, see.Locator(p.Locator("#p-mensagem")).ToHaveValue(regexp.MustCompile("foi desmarcado")))
			must(t, p.Keyboard().Press("Escape"))
			must(t, see.Locator(block("Tiago Nunes")).ToHaveCount(0))

			s.visit("/retornos")
			s.sees(".quente", "Desmarcado hoje, sem mensagem")
			s.looks("50-retornos")
			must(t, p.GetByLabel("Chamar Tiago Nunes").Click())
			must(t, p.Locator("dialog [name=oferta] >> nth=0").Check())
			must(t, see.Locator(p.Locator("#p-mensagem")).ToHaveValue(regexp.MustCompile("Vamos marcar outro dia para o seu atendimento(?s:.*)Tenho livre: ")))
			s.looks("51-chamar")
			must(t, p.Locator("dialog footer .principal").Click())
			wasAsked(t, asked, "5511900000041", "Tenho livre")
			s.sees(".quente", "mensagem hoje")
			if width > 860 {
				must(t, p.GetByLabel("Marcar Tiago Nunes").Click())
			} else { // no celular, a lista só tem o Chamar: marca-se pela ficha
				must(t, p.GetByRole("link", pw.PageGetByRoleOptions{Name: "Tiago Nunes"}).Click())
				must(t, p.GetByLabel("Marcar: Canal do 26, sessão 2").Click())
			}
			s.sees("dialog", "Canal do 26, sessão 2")
			free := p.Locator("dialog [value='" + wed + " 900']")
			must(t, see.Locator(p.Locator("#semana7")).ToBeVisible())
			if n, err := free.Count(); err != nil || n == 0 { // abre na primeira semana, que pode ser a de hoje
				s.button("Ver outra semana")
			}
			must(t, free.Check())
			must(t, p.Locator("#p-whats").Uncheck())
			must(t, p.Locator("dialog footer .principal").Click())
			s.sees("#tela .salvo", "Tiago Nunes: horário marcado para")
			s.visit("/retornos")
			s.count(".quente", 0)
			s.sees("main", "Já com horário")

			s.visit(path)
			s.sees("#fazer", "marcado para")
			s.sees("main", "Na agenda")
			s.looks("52-ficha")
		})
	}
}

// O dia: o próximo, o que ficou por registrar e quem chamar, com um sábado de trabalho.
func TestHoje(t *testing.T) {
	for _, width := range []int{390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			c, _ := openClinic(t)
			v := withCRO()
			v["weekday"] = []string{"1", "2", "3", "4", "5", "6"}
			c.post("/consultorio", v, 303)
			path := create(t, c, form("name", "Tiago Nunes", "allergies", "penicilina"))
			c.post(path+"/dentes", teeth(`{"tipo":"canal","dente":26,"estado":"fazer"}`), 303)
			mark := chartOf(t, c, path).Marcas[0].ID
			davi := idOf(create(t, c, form("name", "Davi Rocha", "birth", time.Now().In(brasilia).AddDate(-8, 0, 0).Format("02/01/2006"), "guardian", "Renata Rocha", "kinship", "mae")))
			now := time.Now().In(brasilia)
			hoje := now.Format(time.DateOnly)
			if now.Weekday() != time.Sunday { // ao domingo não se marca
				c.post("/agenda", book(davi, hoje, 0, "min", "5", "oque", "Selante do 46"), 303)
				c.post("/agenda", book(idOf(path), hoje, 23*60+30, "min", "20", "oque", "Canal do 26", "tratamento", mark), 303)
			}
			s := signedIn(t, c, width)
			s.visit("/hoje")
			if now.Weekday() != time.Sunday {
				s.sees(".cabeca", "Falta 1 paciente.")
				s.sees(".proximo", "Tiago Nunes")
				s.sees(".proximo .etiqueta", "Alergia a penicilina")
				s.count(".proximo .grande .canal", 1)
				s.sees("main", "Davi Rocha, 8 anos")
				s.looks("55-hoje")
				must(t, s.p.GetByLabel("Registrar Davi Rocha").Click())
				must(t, s.p.Locator("#texto").Fill("Limpeza. Volta em 6 meses."))
				must(t, s.p.Locator("#salvar").Click())
				s.sees("[role=status]", "Atendimento salvo")
				s.visit("/hoje")
				s.sees("main", "Tudo registrado.")
			}
			s.visit("/agenda?dia=" + weekday(6))
			s.count(".faixa a[href*='dia=']", 8)
			if width > 860 {
				s.count(".semana .coluna", 6)
			}
			s.looks("56-com-sabado")
		})
	}
}

func userID(t *testing.T, email string) (id string) {
	t.Helper()
	must(t, connect(t, adminURL).QueryRow(context.Background(), "select id::text from users where email = $1", email).Scan(&id))
	return id
}
