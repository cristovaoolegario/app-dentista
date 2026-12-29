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

var brasilia = time.FixedZone("Brasília", -3*60*60)

func day(add int) string { return time.Now().In(brasilia).AddDate(0, 0, add).Format("02/01/2006") }

type markSeen struct {
	ID, Tipo, Material, Feito, Anotado string
	Dente                              int
	Faces                              []string
	Sessoes                            *struct{ Feitas, Total int }
}

type chartSeen struct {
	Marcas, Primeiras []markSeen
	PrimeiroDia       string
}

// chartOf lê o odontograma que a ficha manda ao navegador.
func chartOf(t *testing.T, c *client, path string) (v chartSeen) {
	t.Helper()
	body, _ := c.get(path, 200)
	m := regexp.MustCompile(`(?s)<script type="application/json" id="dados">(.*?)</script>`).FindStringSubmatch(body)
	must(t, json.Unmarshal([]byte(m[1]), &v))
	return v
}

func teeth(list string) url.Values { return url.Values{"mudancas": {`{"dentes":[` + list + `]}`}} }

func TestOdontograma(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	c, email := openClinic(t)
	path := create(t, c, form())
	id := strings.TrimPrefix(path, "/pacientes/")
	for _, wrong := range []url.Values{{}, teeth(""), teeth(`{"tipo":"canal","dente":19,"estado":"feito"}`), {"mudancas": {`{"dentes":[],"retorno":{"data":"2030-01-01","motivo":"x"}}`}}} {
		c.post(path+"/dentes", wrong, 422)
	}
	c.post(path+"/dentes", teeth(`{"tipo":"ausente","dente":18,"estado":"veio"},{"tipo":"ausente","dente":28,"estado":"veio"}`), 303)
	c.post(path+"/dentes", teeth(`{"tipo":"ausente","dente":18,"estado":"veio"}`), 303) // já estava
	_, resp := c.post(path+"/dentes", teeth(`{"tipo":"restauracao","dente":36,"estado":"fazer","faces":["oclusal"]},{"tipo":"coroa","dente":46,"estado":"veio","material":"Porcelana"}`), 303)
	goesTo(t, resp, path+"?marcado&dente=36")
	v := chartOf(t, c, path)
	if len(v.Marcas) != 4 || len(v.Primeiras) != 4 {
		t.Fatalf("marcas: %+v", v)
	}
	find := func(list []markSeen, kind string, tooth int) (m markSeen) {
		for _, x := range list {
			if x.Tipo == kind && x.Dente == tooth {
				m = x
			}
		}
		return m
	}
	todo := find(v.Marcas, "restauracao", 36)

	// Passam uns dias: o que se faz agora não muda como a boca estava.
	admin := connect(t, adminURL)
	_, err := admin.Exec(ctx, "update treatments set found_on = found_on - 10 where patient_id = $1", id)
	must(t, err)
	_, err = admin.Exec(ctx, "update patient_log set at = at - interval '10 days' where patient_id = $1", id)
	must(t, err)
	c.post(path+"/dentes", teeth(`{"id":"`+todo.ID+`","tipo":"restauracao","dente":36,"estado":"feito","faces":["oclusal","mesial"],"material":"Resina"}`), 303)
	c.post(path+"/dentes", teeth(`{"tipo":"canal","dente":11,"estado":"fazer"}`), 303)
	v = chartOf(t, c, path)
	now, first := find(v.Marcas, "restauracao", 36), find(v.Primeiras, "restauracao", 36)
	if now.Feito != time.Now().In(brasilia).Format("2006-01-02") || len(now.Faces) != 2 || now.Material != "Resina" {
		t.Errorf("agora: %+v", now)
	}
	if first.Feito != "" || len(first.Faces) != 1 || first.Material != "" || len(v.Primeiras) != 4 || find(v.Primeiras, "coroa", 46).Feito != "antes" {
		t.Errorf("como chegou: %+v", v.Primeiras)
	}

	// Tirar uma marca não a apaga, e não se mexe numa que já foi tirada.
	missing := find(v.Marcas, "ausente", 18)
	remove := teeth(`{"id":"` + missing.ID + `","tipo":"ausente","dente":18,"estado":"veio","tirar":true}`)
	c.post(path+"/dentes", remove, 303)
	_, resp = c.post(path+"/dentes", remove, 303)
	goesTo(t, resp, path+"?mudou")
	if v = chartOf(t, c, path); find(v.Marcas, "ausente", 18).ID != "" || find(v.Primeiras, "ausente", 18).Tipo != "" {
		t.Error("o 18 continua ausente")
	}
	var kept, logged int
	var before, who string
	must(t, admin.QueryRow(ctx, "select count(*) from treatments where id = $1 and removed", missing.ID).Scan(&kept))
	must(t, admin.QueryRow(ctx, `select count(*), max(l.before->>'faces'), max(u.email) from patient_log l join users u on u.id = l.user_id
		where item = $1 and what = 'dente' and before is not null`, todo.ID).Scan(&logged, &before, &who))
	if kept != 1 || logged != 1 || before != `["oclusal"]` || who != email {
		t.Errorf("guardadas %d; %d no registro, antes %s, por %s", kept, logged, before, who)
	}
}

func TestAtendimentos(t *testing.T) {
	t.Parallel()
	c, email := openClinic(t)
	path := create(t, c, form())
	visit := path + "/atendimento"
	send := func(want int, pairs ...string) (string, string) {
		t.Helper()
		v := url.Values{"texto": {"Limpeza."}, "dia": {day(0)}}
		for i := 0; i < len(pairs); i += 2 {
			v.Set(pairs[i], pairs[i+1])
		}
		body, resp := c.post(visit, v, want)
		return body, resp.Header.Get("Location")
	}
	body, _ := send(422, "texto", " \n ")
	has(t, body, `id="texto-erro"`)
	for _, wrong := range []string{"", "31/02/2026", day(1)} {
		body, _ = send(422, "dia", wrong, "texto", "Não me percam <b>este</b> texto")
		has(t, body, `id="dia-erro"`, "Não me percam &lt;b&gt;este&lt;/b&gt; texto")
	}
	body, _ = send(422, "texto", strings.Repeat("a", 5001))
	has(t, body, "Use até 5000 letras.")
	send(422, "mudancas", `{"dentes":[{"tipo":"x"}]}`)
	// Uma marca que não é desta ficha: nada se salva, e o texto continua lá.
	body, _ = send(422, "mudancas", `{"dentes":[{"id":"00000000-0000-4000-8000-000000000000","tipo":"canal","dente":11,"estado":"feito"}]}`)
	has(t, body, "Esta ficha mudou enquanto você escrevia", "Limpeza.")
	body, _ = c.get(path, 200)
	has(t, body, "O que você registrar aparece aqui.")

	body, _ = c.get(visit, 200)
	has(t, body, "sem o número do seu CRO")
	c.post("/consultorio", withCRO(), 303)
	id := regexp.MustCompile(`name="id" value="([^"]+)"`).FindStringSubmatch(body)[1]
	due := time.Now().In(brasilia).AddDate(0, 6, 0).Format("2006-01-02")
	for range 2 { // dois toques no botão salvam uma vez só
		send(303, "id", id, "dia", day(-1), "texto", "Restaurei o 36.\r\nSem dor.",
			"mudancas", `{"dentes":[{"tipo":"restauracao","dente":36,"estado":"feito","faces":["oclusal"],"material":"Resina"}],"retorno":{"data":"`+due+`","motivo":"Revisão"}}`)
	}
	body, _ = c.get(path, 200)
	has(t, body, "Restaurei o 36.\nSem dor.", "36, restauração feita: resina, face oclusal", "Lívia Moura, CRO SP 12345, escrito em "+day(0),
		"Combinado no atendimento de "+day(-1), "Revisão em ")
	if n := strings.Count(body, `<article class="atendimento">`); n != 1 {
		t.Errorf("%d atendimentos", n)
	}
	if v := chartOf(t, c, path); len(v.Marcas) != 1 || v.Marcas[0].Feito != time.Now().In(brasilia).AddDate(0, 0, -1).Format("2006-01-02") {
		t.Errorf("marcas: %+v", v.Marcas)
	}

	// A correção fica por baixo; o original não muda.
	fix := path + "/atendimentos/" + id + "/corrigir"
	c.post(fix, url.Values{"texto": {""}}, 422)
	c.post(fix, url.Values{"texto": {"Foi o 37, e não o 36."}}, 303)
	body, _ = c.get(path, 200)
	has(t, body, "Restaurei o 36.\nSem dor.", "Correção de "+day(0), "Foi o 37, e não o 36.")
	recall := regexp.MustCompile(`action="(/pacientes/[^"]+/retornos/[^"]+)"`).FindStringSubmatch(body)[1]
	c.post(recall, nil, 303)
	body, _ = c.get(path, 200)
	if strings.Contains(body, "Combinado no atendimento") {
		t.Error("o retorno continua na ficha")
	}

	// Outro consultório não chega a nada disto, nem conhecendo os endereços.
	other, emailB := openClinic(t)
	theirs := create(t, other, form("name", "Outra pessoa"))
	other.get(visit, 404)
	other.post(visit, url.Values{"texto": {"x"}, "dia": {day(0)}}, 404)
	other.post(path+"/dentes", teeth(`{"tipo":"canal","dente":11,"estado":"feito"}`), 404)
	other.get(fix, 404)
	other.get(theirs+"/atendimentos/"+id+"/corrigir", 404)
	other.post(recall, nil, 404)

	ctx := context.Background()
	admin, conn := connect(t, adminURL), connect(t, appURL)
	mine, foreign := strings.TrimPrefix(path, "/pacientes/"), strings.TrimPrefix(theirs, "/pacientes/")
	count := func() (n int) {
		t.Helper()
		must(t, conn.QueryRow(ctx, `select (select count(*) from treatments) + (select count(*) from visits)
			+ (select count(*) from visit_corrections) + (select count(*) from recalls)`).Scan(&n))
		return n
	}
	as := func(email string) {
		t.Helper()
		var user string
		must(t, admin.QueryRow(ctx, "select id::text from users where email = $1", email).Scan(&user))
		_, err := conn.Exec(ctx, "select set_config('app.user_id', $1, false)", user)
		must(t, err)
	}
	if count() != 0 {
		t.Error("sem sessão, vê-se alguma coisa")
	}
	as(emailB)
	if count() != 0 {
		t.Error("B vê o que é de A")
	}
	as(email)
	if n := count(); n != 4 {
		t.Errorf("A vê %d linhas", n)
	}
	for _, forbidden := range []string{
		"delete from treatments", "delete from visits", "delete from visit_corrections", "delete from recalls",
		"update visits set body = 'outro'", "update visits set day = day - 1", "update visit_corrections set body = 'outro'", "update recalls set due = due + 1",
		"update treatments set found_on = found_on - 1", "update treatments set patient_id = '" + foreign + "'",
		"insert into treatments (patient_id, kind, tooth, state) values ('" + foreign + "', 'canal', 11, 'fazer')",
		"insert into visits (id, patient_id, day, body) values (gen_random_uuid(), '" + foreign + "', '2026-01-01', 'x')",
		"insert into visits (id, patient_id, day, body, author) values (gen_random_uuid(), '" + mine + "', '2026-01-01', 'x', 'Outra pessoa')",
		"insert into visit_corrections (id, visit_id, patient_id, body) values (gen_random_uuid(), '" + id + "', '" + foreign + "', 'x')",
		"insert into treatments (patient_id, kind, tooth, state) values ('" + mine + "', 'canal', 19, 'fazer')",
		"insert into treatments (patient_id, kind, state) values ('" + mine + "', 'canal', 'fazer')",
	} {
		if _, err := conn.Exec(ctx, forbidden); err == nil {
			t.Errorf("a aplicação conseguiu: %s", forbidden)
		}
	}
}

func withCRO() url.Values {
	v := url.Values{}
	for k, x := range clinic {
		v[k] = x
	}
	v.Set("cro", "SP 12345")
	return v
}

// signedIn abre uma página já com a sessão do cliente.
func signedIn(t *testing.T, c *client, width int) screen {
	t.Helper()
	s := open(t, width)
	base, err := url.Parse(baseURL)
	must(t, err)
	cookie := c.http.Jar.Cookies(base)[0]
	must(t, s.p.Context().AddCookies([]pw.OptionalCookie{{Name: cookie.Name, Value: cookie.Value, URL: pw.String(baseURL)}}))
	return s
}

func (s screen) count(selector string, n int) {
	s.t.Helper()
	must(s.t, see.Locator(s.p.Locator(selector)).ToHaveCount(n))
}

// tooth escolhe um dente. No celular, abre antes o quadrante dele.
func (s screen) tooth(n int) {
	s.t.Helper()
	if s.width <= 860 {
		must(s.t, s.p.Locator("#q"+strconv.Itoa((n/10-1)%4+1)).Click())
	}
	must(s.t, s.p.Locator(".casa[data-dente='"+strconv.Itoa(n)+"']").Click())
	s.sees(".detalhe h3", strconv.Itoa(n)+", ")
}

// Do odontograma em branco a um atendimento registrado, lido e corrigido.
func TestFichaViva(t *testing.T) {
	for _, width := range []int{320, 390, 768, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			c, _ := openClinic(t)
			c.post("/consultorio", withCRO(), 303)
			path := create(t, c, form("name", "Helena Prates", "birth", "14/05/1992"))
			s := signedIn(t, c, width)
			p := s.p
			s.visit(path)
			s.sees("#fazer", "Nada a fazer por agora.")
			s.count("#boca .casa", 32)
			s.looks("20-em-branco")
			s.button("Marcar os dentes ausentes")
			for _, n := range []string{"18", "28", "38", "48"} {
				must(t, p.Locator("dialog [value='"+n+"']").Check())
			}
			s.looks("21-ausentes")
			s.button("Salvar")
			s.sees("[role=status]", "Odontograma atualizado")
			s.count("#boca .dente .ausente", 10) // quatro dentes e o desenho do 18 no detalhe, com raiz e coroa

			s.tooth(36)
			s.button("Pôr um tratamento")
			must(t, p.Locator("dialog [value=oclusal]").Check())
			must(t, p.Locator("dialog [value=mesial]").Check())
			s.looks("22-tratamento")
			s.button("Salvar")
			s.sees(".detalhe", "Restauração, oclusal e mesial, a fazer.")
			s.sees("#fazer", "Restauração do 36")
			s.tooth(46)
			s.button("Pôr um tratamento")
			_, err := p.Locator("#p-tipo").SelectOption(pw.SelectOptionValues{Values: &[]string{"coroa"}})
			must(t, err)
			must(t, p.GetByLabel("Já estava assim").Check())
			s.button("Salvar")
			s.sees(".detalhe", "Coroa. Feita antes de chegar aqui.")
			// Errou o dente: corrige, sem criar outra marca.
			must(t, p.GetByLabel("Mudar coroa do 46").Click())
			must(t, p.Locator("#p-dente").Fill("48"))
			s.button("Salvar")
			s.sees("dialog .erro", "O 48 está ausente")
			must(t, p.Locator("#p-dente").Fill("47"))
			s.button("Salvar")
			s.sees(".detalhe h3", "47, segundo molar inferior direito")
			s.count("[data-dente='46'] .dente .coroa", 0)

			s.link("Registrar atendimento")
			s.title("Helena Prates")
			must(t, see.Locator(p.Locator("#salvar")).ToBeDisabled())
			s.looks("23-registrar")
			must(t, p.Locator("#texto").Fill("Restaurei o de baixo com resina. Volta em 6 meses para revisão."))
			s.sees(".pergunta", "Não achei o número do dente")
			must(t, see.Locator(p.Locator("#salvar")).ToBeDisabled())
			s.looks("24-pergunta")
			must(t, p.Locator("#texto").Fill("Restaurei o 36 com resina, oclusal e mesial, com anestesia. Sem dor na saída. Volta em 6 meses para revisão."))
			s.sees(".leitura", "36, restauração feita")
			s.sees(".leitura", "Aparece na ficha")
			s.looks("25-lido")
			s.button("Salvar as 2 mudanças")
			s.sees("[role=status]", "Atendimento salvo")
			s.sees(".detalhe", "Restauração em resina, oclusal e mesial. Feita hoje.")
			s.sees("#fazer", "Nada a fazer por agora.")
			s.sees(".atendimento", "Restaurei o 36 com resina, oclusal e mesial, com anestesia.")
			s.sees(".atendimento", "36, restauração feita: resina, faces oclusal e mesial")
			s.sees(".atendimento", "Lívia Moura, CRO SP 12345")
			s.sees("main", "Revisão em")
			s.count(".casa[data-dente='36'] .dente .restauracao.feito", 1)
			s.looks("26-ficha")
			must(t, p.Locator("#fazer").ScrollIntoViewIfNeeded())
			s.looks("27-atendimentos")

			// Como chegou: o 36 ainda por fazer, e nada para mudar.
			s.button("Como chegou")
			s.sees(".nota", "Como a boca estava em "+day(0))
			s.count(".casa[data-dente='36'] .dente .restauracao.fazer", 1)
			s.count(".detalhe button", 0)
			s.looks("28-como-chegou")
			s.button("Agora")

			must(t, p.GetByLabel("Corrigir o atendimento de "+day(0)).Click())
			s.title("Corrigir atendimento")
			s.fill("O que estava errado e o que é certo", "A anestesia foi sem vasoconstritor.")
			s.looks("29-corrigir")
			s.button("Salvar a correção")
			s.sees(".correcao", "A anestesia foi sem vasoconstritor.")
			s.sees(".atendimento", "com anestesia. Sem dor na saída.")
			must(t, p.GetByRole("button", pw.PageGetByRoleOptions{Name: "Já voltou: Revisão"}).Click())
			s.sees("[role=status]", "Retorno tirado da ficha")
		})
	}
}

// Na criança, os dentes nascem e caem, e tratar um permanente diz que ele já nasceu.
func TestFichaCrianca(t *testing.T) {
	for _, width := range []int{390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			c, _ := openClinic(t)
			path := create(t, c, form("name", "Davi Rocha", "birth", time.Now().In(brasilia).AddDate(-8, 0, 0).Format("02/01/2006"), "guardian", "Renata Rocha", "kinship", "mae"))
			s := signedIn(t, c, width)
			p := s.p
			row := func(want string) {
				t.Helper()
				_, err := p.WaitForFunction(`(want) => [...document.querySelectorAll("#boca .casa")].map((c) => c.dataset.dente).join(" ") === want`, want)
				if err != nil {
					got, _ := p.Evaluate(`() => [...document.querySelectorAll("#boca .casa")].map((c) => c.dataset.dente).join(" ")`)
					t.Fatalf("dentes: %v\nem vez de %s", got, want)
				}
			}
			s.visit(path)
			row("16 55 54 53 52 51 61 62 63 64 65 26 46 85 84 83 82 81 71 72 73 74 75 36")
			s.button("O 51 caiu")
			s.sees(".detalhe", "Já caiu.")
			s.button("O 11 nasceu")
			row("16 55 54 53 52 11 61 62 63 64 65 26 46 85 84 83 82 81 71 72 73 74 75 36")
			s.tooth(16)
			s.sees(".detalhe", "Ainda não nasceu.")
			s.button("O 16 nasceu")
			row("17 16 55 54 53 52 11 61 62 63 64 65 26 27 47 46 85 84 83 82 81 71 72 73 74 75 36 37")
			s.looks("30-crianca")
			s.button("Marcar os que já nasceram")
			for _, n := range []string{"26", "31", "41"} {
				must(t, p.Locator("dialog [value='"+n+"']").Check())
			}
			must(t, p.Locator("dialog [value='11']").Uncheck())
			s.looks("31-nasceram")
			s.button("Salvar")
			s.sees("[role=status]", "Odontograma atualizado")
			row("17 16 55 54 53 52 51 61 62 63 64 65 26 27 47 46 85 84 83 82 41 31 72 73 74 75 36 37")

			s.link("Registrar atendimento")
			must(t, p.Locator("#texto").Fill("Selante no 46"))
			s.sees(".leitura", "46, selante feito")
			s.button("Salvar a mudança")
			s.sees(".atendimento", "46, já nasceu")
			s.sees(".atendimento", "46, selante feito")
			s.count(".casa[data-dente='46'] .dente .selante.feito", 1)
		})
	}
}

// Sair com um texto por salvar pede confirmação, e Enter no dia salva como o botão.
func TestTextoPorSalvar(t *testing.T) {
	t.Parallel()
	c, _ := openClinic(t)
	path := create(t, c, form())
	s := signedIn(t, c, 1440)
	s.visit(path + "/atendimento")
	must(t, s.p.Locator("#texto").PressSequentially("Canal do 26 feito."))
	asked := make(chan string, 1)
	s.p.OnDialog(func(d pw.Dialog) {
		asked <- d.Type()
		_ = d.Dismiss()
	})
	must(t, s.p.Locator(".voltar").Click())
	select {
	case kind := <-asked:
		if kind != "beforeunload" {
			t.Errorf("perguntou %q", kind)
		}
	case <-time.After(5 * time.Second):
		t.Error("saiu sem perguntar")
	}
	must(t, see.Locator(s.p.Locator("#texto")).ToHaveValue("Canal do 26 feito."))
	must(t, s.p.Locator("#dia").Press("Enter"))
	s.sees("[role=status]", "Atendimento salvo")
	s.sees(".atendimento", "26, canal feito")
}
