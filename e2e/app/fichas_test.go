//go:build e2e

package app

import (
	"context"
	"fmt"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"testing"

	pw "github.com/mxschmitt/playwright-go"
)

func form(pairs ...string) url.Values {
	v := url.Values{"name": {"Caio Bastos"}, "phone": {"(11) 90000-0063"}, "payment": {"particular"}}
	for i := 0; i < len(pairs); i += 2 {
		v.Set(pairs[i], pairs[i+1])
	}
	return v
}

func openClinic(t *testing.T) (*client, string) {
	t.Helper()
	email := newEmail()
	c := signIn(t, email)
	c.post("/consultorio", clinic, 303)
	return c, email
}

var recordPath = regexp.MustCompile(`^/pacientes/[0-9a-f-]{36}`)

// create devolve o endereço da ficha criada.
func create(t *testing.T, c *client, v url.Values) string {
	t.Helper()
	_, resp := c.post("/pacientes", v, 303)
	return recordPath.FindString(resp.Header.Get("Location"))
}

func has(t *testing.T, body string, wanted ...string) {
	t.Helper()
	for _, want := range wanted {
		if !strings.Contains(body, want) {
			t.Errorf("falta %s", want)
		}
	}
}

func TestFichas(t *testing.T) {
	t.Parallel()
	c := signIn(t, newEmail())
	_, resp := c.get("/pacientes", 303)
	goesTo(t, resp, "/primeiro-acesso")
	c.post("/pacientes", form(), 303) // sem consultório, não cria
	c.post("/consultorio", clinic, 303)
	body, _ := c.get("/pacientes", 200)
	has(t, body, "Nenhuma ficha ainda")

	for field, wrong := range map[string]url.Values{
		"name": form("name", " "), "phone": form("phone", "90000"), "birth": form("birth", "31/02/1990"),
		"allergies": form("allergies", strings.Repeat("a", 301)), "guardian": form("birth", "21/08/2019"),
		"kinship": form("birth", "21/08/2019", "guardian", "Renata Rocha", "kinship", "tia"),
	} {
		body, _ := c.post("/pacientes", wrong, 422)
		has(t, body, `id="`+field+`-erro"`, "Nada foi salvo")
	}

	// O mesmo formulário enviado duas vezes cria uma ficha só.
	body, _ = c.get("/pacientes/nova", 200)
	id := regexp.MustCompile(`name="id" value="([^"]+)"`).FindStringSubmatch(body)[1]
	for range 2 {
		c.post("/pacientes", form("id", id, "name", "<b>Zé</b>", "allergies", "não"), 303)
	}
	body, _ = c.get("/pacientes", 200)
	has(t, body, "1 ficha", "&lt;b&gt;Zé&lt;/b&gt;")
	body, _ = c.get("/pacientes/"+id, 200)
	if strings.Contains(body, "Alergia a") {
		t.Error("quem não tem alergia ficou com o aviso")
	}

	path := create(t, c, form("name", "Sônia Conceição", "phone", "11 90000-0099"))
	for _, wrong := range []url.Values{form("cpf", "123.456.789-00"), form("email", "x@"), form("emergency_phone", "9"), form("notes", strings.Repeat("a", 2001))} {
		c.post(path, wrong, 422)
	}
	body, _ = c.post(path, form("cpf", "123"), 422)
	has(t, body, `class="cartao mais" open`) // o erro não fica escondido
	c.post(path, form("name", "Sônia Conceição", "social_name", "Sol Conceição", "phone", "11 90000-0099", "cpf", "52998224725",
		"address", "Rua das Flores, 10", "allergies", "Dipirona", "condition", "diabetes", "notes", "Linha 1\r\nLinha 2"), 303)
	body, _ = c.get(path, 200)
	has(t, body, "<h1>Sol Conceição</h1>", "Alergia a dipirona.", "Diabetes.", "529.982.247-25", "Rua das Flores, 10", "Linha 1\nLinha 2", "Sônia Conceição")
	body, _ = c.get(path+"/editar", 200)
	has(t, body, `value="529.982.247-25"`, `value="diabetes" checked`)

	create(t, c, form("name", "Davi Rocha", "birth", "21/08/2019", "guardian", "Renata Rocha", "kinship", "mae", "phone", "11 90000-0077"))
	for query, want := range map[string]string{"sonia": "Sol", "CONCEICAO sol": "Sol", "0099": "Sol", "(11) 90000-0099": "Sol", "renata": "Davi", "rocha dav": "Davi",
		"sonia rocha": "", "%": "", "ninguém": ""} {
		body, _ := c.get("/pacientes?procura="+url.QueryEscape(query), 200)
		got := strings.Count(body, `<tr><td><a`)
		if (want == "" && got != 0) || (want != "" && (got != 1 || !strings.Contains(body, ">"+want))) {
			t.Errorf("%q: %d fichas, esperava %q", query, got, want)
		}
	}

	for _, missing := range []string{"/pacientes/x", "/pacientes/00000000-0000-4000-8000-000000000000", "/pacientes/x/editar"} {
		c.get(missing, 404)
	}
}

// Com muitas fichas, a lista abre nas dez últimas que a pessoa criou ou viu.
func TestUltimasFichas(t *testing.T) {
	t.Parallel()
	c, _ := openClinic(t)
	paths := []string{}
	for i := range 12 {
		paths = append(paths, create(t, c, form("name", fmt.Sprintf("Paciente %02d", i))))
	}
	for _, i := range []int{3, 7} {
		c.get(paths[i], 200)
	}
	body, _ := c.get("/pacientes", 200)
	has(t, body, "As últimas fichas que você abriu", "Ver as 12 fichas")
	if n, last, before := strings.Count(body, "<tr><td><a"), strings.Index(body, "Paciente 07"), strings.Index(body, "Paciente 03"); n != 10 || last > before || strings.Contains(body, "Paciente 00") {
		t.Errorf("%d fichas; a 07 na posição %d e a 03 na %d", n, last, before)
	}
	body, _ = c.get("/pacientes?todas", 200)
	if n := strings.Count(body, "<tr><td><a"); n != 12 {
		t.Errorf("todas são %d", n)
	}
}

// O banco não deixa um consultório ver nem mudar as fichas de outro, nem apagar
// ou esconder o que mudou nas próprias.
func TestIsolamentoFichas(t *testing.T) {
	t.Parallel()
	ctx := context.Background()
	a, emailA := openClinic(t)
	b, _ := openClinic(t)
	mine, theirs := create(t, a, form("allergies", "Látex")), create(t, b, form("name", "De outro consultório"))
	a.get(theirs, 404)
	a.get(theirs+"/editar", 404)
	a.post(theirs, form("name", "x"), 404)
	// Mandar o número de uma ficha alheia não a mostra nem a muda.
	_, resp := a.post("/pacientes", form("id", strings.TrimPrefix(theirs, "/pacientes/"), "name", "x"), 303)
	a.get(resp.Header.Get("Location"), 404)
	body, _ := b.get(theirs, 200)
	has(t, body, "De outro consultório")

	a.get(mine, 200)
	a.post(mine, form("name", "Caio B. Bastos", "allergies", ""), 303)
	a.post(mine, form("name", "Caio B. Bastos", "allergies", ""), 303) // nada mudou, nada a registar
	admin := connect(t, adminURL)
	var kinds, before, who string
	must(t, admin.QueryRow(ctx, `select string_agg(l.kind, ' ' order by l.id), max(l.before->>'allergies'), max(u.email)
		from patient_log l join users u on u.id = l.user_id where patient_id = $1`, strings.TrimPrefix(mine, "/pacientes/")).Scan(&kinds, &before, &who))
	if kinds != "criou abriu mudou" || before != "Látex" || who != emailA {
		t.Errorf("registro: %q, antes %q, por %q", kinds, before, who)
	}

	var user, clinicB string
	must(t, admin.QueryRow(ctx, "select id::text from users where email = $1", emailA).Scan(&user))
	must(t, admin.QueryRow(ctx, "select clinic_id::text from patients where name = 'De outro consultório'").Scan(&clinicB))
	conn := connect(t, appURL)
	count := func(table string) (n int) {
		t.Helper()
		must(t, conn.QueryRow(ctx, "select count(*) from "+table).Scan(&n))
		return n
	}
	if count("patients")+count("patient_log") != 0 {
		t.Error("sem sessão, vê-se alguma ficha")
	}
	_, err := conn.Exec(ctx, "select set_config('app.user_id', $1, false)", user)
	must(t, err)
	if count("patients") != 1 || count("patient_log") != 3 {
		t.Errorf("A vê %d fichas e %d registros", count("patients"), count("patient_log"))
	}
	for _, forbidden := range []string{
		"delete from patients", "delete from patient_log", "update patient_log set kind = 'abriu'",
		"insert into patient_log (patient_id, kind) select id, 'abriu' from patients",
		"update patients set clinic_id = '" + clinicB + "'",
		"insert into patients (id, clinic_id, name, phone) values (gen_random_uuid(), '" + clinicB + "', 'x', '11900000000')",
		"alter table patients disable trigger patients_log",
	} {
		if _, err := conn.Exec(ctx, forbidden); err == nil {
			t.Errorf("a aplicação conseguiu: %s", forbidden)
		}
	}
	_, err = conn.Exec(ctx, "select log_patient_open($1::uuid)", strings.TrimPrefix(theirs, "/pacientes/"))
	must(t, err)
	var n int
	must(t, admin.QueryRow(ctx, "select count(*) from patient_log where patient_id = $1 and user_id = $2", strings.TrimPrefix(theirs, "/pacientes/"), user).Scan(&n))
	if n != 0 {
		t.Error("ficou registado que A abriu uma ficha de B")
	}
}

// Do primeiro dia vazio à ficha de um adulto e à de uma criança.
func TestFichasNaTela(t *testing.T) {
	for _, width := range []int{320, 390, 768, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			c, _ := openClinic(t)
			s := open(t, width)
			p := s.p
			base, err := url.Parse(baseURL)
			must(t, err)
			cookie := c.http.Jar.Cookies(base)[0]
			must(t, p.Context().AddCookies([]pw.OptionalCookie{{Name: cookie.Name, Value: cookie.Value, URL: pw.String(baseURL)}}))
			s.visit("/hoje")
			s.sees("main", "Criar a primeira ficha")
			s.looks("8-hoje-vazio")
			s.visit("/pacientes")
			s.looks("9-sem-fichas")
			s.link("Nova ficha")

			s.title("Nova ficha")
			s.fill("Nome completo", "Tiago Nunes")
			s.fill("WhatsApp", "(11) 90000-0041")
			s.looks("10-nova")
			s.button("Criar a ficha")
			s.title("Tiago Nunes")
			s.sees("[role=status]", "Ficha criada")

			s.link("Editar")
			s.title("Dados de Tiago Nunes")
			s.fill("Data de nascimento", "02/11/1985")
			s.fill("Alergias", "Penicilina")
			s.fill("Remédios de todo dia", "Losartana")
			must(t, p.GetByLabel("Pressão alta").Check())
			s.looks("11-editar")
			must(t, p.GetByText("Mais dados para o prontuário").Click())
			s.fill("CPF", "529.982.247-24")
			s.button("Salvar")
			must(t, see.Locator(p.Locator("#cpf")).ToHaveAccessibleDescription("Confira o CPF: são 11 números, e estes não fecham."))
			must(t, see.Locator(p.Locator("#allergies")).ToHaveValue("Penicilina"))
			must(t, p.Locator("#cpf").ScrollIntoViewIfNeeded())
			s.looks("12-mais-dados")
			s.fill("CPF", "529.982.247-25")
			s.fill("Profissão", "Professor")
			s.button("Salvar")
			s.title("Tiago Nunes")
			s.sees(".alerta", "Alergia a penicilina. Pressão alta. Toma losartana todo dia.")
			s.sees("main", "529.982.247-25")
			s.looks("13-ficha")

			s.visit("/pacientes/nova")
			s.fill("Nome completo", "Davi Rocha")
			s.fill("WhatsApp", "(11) 90000-0077")
			s.fill("Data de nascimento", "21/08/2019")
			s.button("Criar a ficha")
			must(t, see.Locator(p.Locator("#guardian")).ToHaveAccessibleDescription(regexp.MustCompile("Escreva o nome de quem responde")))
			must(t, see.Locator(p.Locator("#phone")).ToHaveValue("(11) 90000-0077"))
			s.looks("14-crianca")
			must(t, p.Locator("#guardian").Fill("Renata Rocha"))
			_, err = p.GetByLabel("Parentesco").SelectOption(pw.SelectOptionValues{Labels: &[]string{"Mãe"}})
			must(t, err)
			s.button("Criar a ficha")
			s.title("Davi Rocha")
			s.sees("header", "com Renata Rocha (mãe)")
			s.link("Editar")
			s.fill("Como é no consultório", "Gosta de ver o espelho antes.")
			s.looks("15-editar-crianca")
			s.button("Salvar")
			s.sees("main", "Gosta de ver o espelho antes.")

			s.visit("/pacientes")
			s.looks("16-lista")
			s.fill("Procurar por nome ou telefone", "tiago")
			must(t, p.Keyboard().Press("Enter"))
			must(t, see.Locator(p.Locator("tbody tr")).ToHaveCount(1))
			s.fill("Procurar por nome ou telefone", "ninguém")
			s.button("Procurar")
			s.sees("main", "Ninguém com esse nome ou telefone.")
			s.link("Limpar a busca")
			must(t, p.Locator("tbody a").First().Click()) // a linha toda abre a ficha no celular
			s.title("Davi Rocha")
			s.visit("/hoje")
			s.sees("main", "Nenhum horário marcado.")
			s.looks("17-hoje")
		})
	}
}
