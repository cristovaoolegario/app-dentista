//go:build e2e

package app

import (
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"testing"

	pw "github.com/mxschmitt/playwright-go"
)

var see = pw.NewPlaywrightAssertions(5000)

// screen é uma página aberta numa largura, com o que uma pessoa faz nela.
type screen struct {
	t     *testing.T
	p     pw.Page
	width int
}

func open(t *testing.T, width int) screen {
	t.Helper()
	ctx, err := browser.NewContext(pw.BrowserNewContextOptions{
		BaseURL: pw.String(baseURL), Viewport: &pw.Size{Width: width, Height: 844}, Locale: pw.String("pt-BR"),
		ReducedMotion: pw.ReducedMotionReduce,
	})
	must(t, err)
	t.Cleanup(func() { _ = ctx.Close() })
	ctx.SetDefaultTimeout(8000)
	p, err := ctx.NewPage()
	must(t, err)
	p.OnConsole(func(m pw.ConsoleMessage) {
		// O navegador regista como erro cada resposta 4xx, e o teste provoca uma.
		if m.Type() == "error" && !regexp.MustCompile(`status of 422`).MatchString(m.Text()) {
			t.Errorf("consola: %s", m.Text())
		}
	})
	p.OnPageError(func(err error) { t.Errorf("erro na página: %v", err) })
	return screen{t, p, width}
}

func (s screen) visit(path string) {
	s.t.Helper()
	_, err := s.p.Goto(path)
	must(s.t, err)
}

func (s screen) title(text string) { s.t.Helper(); s.sees("h1", text) }

func (s screen) sees(selector, text string) {
	s.t.Helper()
	must(s.t, see.Locator(s.p.Locator(selector)).ToContainText(text))
}

func (s screen) button(name string) {
	s.t.Helper()
	must(s.t, s.p.GetByRole("button", pw.PageGetByRoleOptions{Name: name, Exact: pw.Bool(true)}).Click())
}

func (s screen) link(name string) {
	s.t.Helper()
	must(s.t, s.p.Locator("#tela").GetByRole("link", pw.LocatorGetByRoleOptions{Name: name}).Click())
}

func (s screen) fill(label, value string) {
	s.t.Helper()
	must(s.t, s.p.GetByLabel(label, pw.PageGetByLabelOptions{Exact: pw.Bool(true)}).Fill(value))
}

// looks fotografa a tela, se pedirem, e confere a largura, os alvos e os nomes.
func (s screen) looks(name string) {
	s.t.Helper()
	must(s.t, s.p.WaitForLoadState()) // sem os estilos, as medidas não valem
	if dir := os.Getenv("SHOTS"); dir != "" {
		_, err := s.p.Screenshot(pw.PageScreenshotOptions{Path: pw.String(filepath.Join(dir, "app-"+strconv.Itoa(s.width)+"-"+name+".png"))})
		must(s.t, err)
	}
	got, err := s.p.Evaluate(`() => {
		const largo = document.documentElement.scrollWidth <= innerWidth ? [] : ["a página passa da largura:",
			...[...document.querySelectorAll("#tela *")].filter((e) => e.getBoundingClientRect().right > innerWidth).slice(0, 5).map((e) => e.outerHTML.slice(0, 80))];
		// Com o dedo, 44; com o rato, 24. Nas listas e no próximo paciente, no celular toca-se na linha toda.
		const alvo = (e) => innerWidth <= 860 && (e.closest("tr") || (e.matches(".oque > a, .proximo a") && e.closest(".linha, .proximo, .registro"))) || e, minimo = innerWidth <= 860 ? 44 : 24;
		const pequenos = [...document.querySelectorAll("button, a, input:not([type=hidden], [type=checkbox], [type=radio]), select, textarea, summary, .opcao")]
			.filter((e) => e.checkVisibility() && alvo(e).getBoundingClientRect().height < minimo).map((e) => "baixo: " + e.outerHTML.slice(0, 80));
		const semNome = [...document.querySelectorAll("input:not([type=hidden]), select, textarea")].filter((e) => !e.labels.length).map((e) => "sem nome: " + e.id);
		return [...largo, ...pequenos, ...semNome].join("\n");
	}`)
	must(s.t, err)
	if got != "" {
		s.t.Errorf("%s: %s", name, got)
	}
}

// Do e-mail ao primeiro dia, como uma pessoa faz, no celular e no computador.
func TestPrimeiroAcesso(t *testing.T) {
	for _, width := range []int{320, 390, 768, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			s := open(t, width)
			p := s.p
			email := newEmail()
			_, err := p.Goto("/")
			must(t, err)
			s.title("Entrar")
			s.looks("1-entrar")
			s.fill("E-mail", email)
			s.button("Receber o link")
			s.title("Abra o seu e-mail")
			must(t, see.Locator(p.Locator("main")).ToContainText(email))
			s.looks("2-enviado")
			s.button("Mandar de novo")
			s.title("Abra o seu e-mail")

			_, err = p.Goto(linkTo(t, email)[0])
			must(t, err)
			s.title("Falta só confirmar")
			s.looks("3-confirmar")
			s.button("Entrar")
			s.title("Seu consultório")
			s.looks("4-consultorio")
			s.fill("Seu nome", "Lívia Moura")
			s.fill("Nome do consultório", "Lívia Moura Odontologia")
			s.fill("WhatsApp", "90000-0001")
			s.button("Abrir o consultório")
			must(t, see.Locator(p.GetByRole("alert")).ToContainText("Nada foi salvo ainda"))
			must(t, see.Locator(p.Locator("#phone")).ToHaveAccessibleDescription("Escreva o número com DDD, como (11) 90000-0000."))
			must(t, see.Locator(p.Locator("#person")).ToHaveValue("Lívia Moura")) // não se perde o que se escreveu
			s.looks("5-erro")
			s.fill("WhatsApp", "(11) 90000-0001")
			s.button("Abrir o consultório")
			s.title(", Lívia")
			s.looks("6-hoje")

			must(t, p.GetByRole("link", pw.PageGetByRoleOptions{Name: "Escrever"}).Click())
			s.title("Ajustes")
			s.fill("CRO e estado", "cro-sp 12.345")
			s.looks("7-ajustes")
			s.button("Salvar")
			must(t, see.Locator(p.GetByRole("status")).ToContainText("Mudanças salvas"))
			must(t, see.Locator(p.Locator("#cro")).ToHaveValue("SP 12345"))
			_, err = p.Goto("/hoje")
			must(t, err)
			must(t, see.Locator(p.Locator("main")).Not().ToContainText("Escrever o seu CRO"))

			_, err = p.Goto("/ajustes")
			must(t, err)
			s.button("Sair deste aparelho")
			s.title("Entrar")
			_, err = p.Goto("/hoje")
			must(t, err)
			s.title("Entrar")
		})
	}
}
