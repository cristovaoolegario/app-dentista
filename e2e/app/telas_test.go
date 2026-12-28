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

func open(t *testing.T, width int) pw.Page {
	t.Helper()
	ctx, err := browser.NewContext(pw.BrowserNewContextOptions{
		BaseURL: pw.String(baseURL), Viewport: &pw.Size{Width: width, Height: 844}, Locale: pw.String("pt-BR"),
		ReducedMotion: pw.ReducedMotionReduce,
	})
	must(t, err)
	t.Cleanup(func() { _ = ctx.Close() })
	p, err := ctx.NewPage()
	must(t, err)
	p.OnConsole(func(m pw.ConsoleMessage) {
		// O navegador regista como erro cada resposta 4xx, e o teste provoca uma.
		if m.Type() == "error" && !regexp.MustCompile(`status of 422`).MatchString(m.Text()) {
			t.Errorf("consola: %s", m.Text())
		}
	})
	return p
}

// Do e-mail ao primeiro dia, como uma pessoa faz, no celular e no computador.
func TestPrimeiroAcesso(t *testing.T) {
	for _, width := range []int{320, 390, 768, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			p := open(t, width)
			title := func(text string) { t.Helper(); must(t, see.Locator(p.Locator("h1")).ToContainText(text)) }
			button := func(name string) {
				t.Helper()
				must(t, p.GetByRole("button", pw.PageGetByRoleOptions{Name: name, Exact: pw.Bool(true)}).Click())
			}
			fill := func(label, value string) {
				t.Helper()
				must(t, p.GetByLabel(label, pw.PageGetByLabelOptions{Exact: pw.Bool(true)}).Fill(value))
			}
			looks := func(name string) {
				t.Helper()
				if dir := os.Getenv("SHOTS"); dir != "" {
					_, err := p.Screenshot(pw.PageScreenshotOptions{Path: pw.String(filepath.Join(dir, "app-"+strconv.Itoa(width)+"-"+name+".png"))})
					must(t, err)
				}
				got, err := p.Evaluate(`() => {
					const largo = document.documentElement.scrollWidth > innerWidth ? ["a página passa da largura"] : [];
					const pequenos = [...document.querySelectorAll("button, a, input:not([type=hidden]):not([type=checkbox]), .opcao")]
						.filter((e) => e.checkVisibility() && e.getBoundingClientRect().height < 44).map((e) => "baixo: " + e.outerHTML.slice(0, 80));
					const semNome = [...document.querySelectorAll("input:not([type=hidden])")].filter((e) => !e.labels.length).map((e) => "sem nome: " + e.id);
					return [...largo, ...pequenos, ...semNome].join("\n");
				}`)
				must(t, err)
				if got != "" {
					t.Errorf("%s: %s", name, got)
				}
			}

			email := newEmail()
			_, err := p.Goto("/")
			must(t, err)
			title("Entrar")
			looks("1-entrar")
			fill("E-mail", email)
			button("Receber o link")
			title("Abra o seu e-mail")
			must(t, see.Locator(p.Locator("main")).ToContainText(email))
			looks("2-enviado")
			button("Mandar de novo")
			title("Abra o seu e-mail")

			_, err = p.Goto(linkTo(t, email)[0])
			must(t, err)
			title("Falta só confirmar")
			looks("3-confirmar")
			button("Entrar")
			title("Seu consultório")
			looks("4-consultorio")
			fill("Seu nome", "Lívia Moura")
			fill("Nome do consultório", "Lívia Moura Odontologia")
			fill("WhatsApp", "90000-0001")
			button("Abrir o consultório")
			must(t, see.Locator(p.GetByRole("alert")).ToContainText("Nada foi salvo ainda"))
			must(t, see.Locator(p.Locator("#phone")).ToHaveAccessibleDescription("Escreva o número com DDD, como (11) 90000-0000."))
			must(t, see.Locator(p.Locator("#person")).ToHaveValue("Lívia Moura")) // não se perde o que se escreveu
			looks("5-erro")
			fill("WhatsApp", "(11) 90000-0001")
			button("Abrir o consultório")
			title(", Lívia")
			looks("6-hoje")

			must(t, p.GetByRole("link", pw.PageGetByRoleOptions{Name: "Escrever"}).Click())
			title("Ajustes")
			fill("CRO e estado", "cro-sp 12.345")
			looks("7-ajustes")
			button("Salvar")
			must(t, see.Locator(p.GetByRole("status")).ToContainText("Mudanças salvas"))
			must(t, see.Locator(p.Locator("#cro")).ToHaveValue("SP 12345"))
			_, err = p.Goto("/hoje")
			must(t, err)
			must(t, see.Locator(p.Locator("main")).Not().ToContainText("Para começar"))

			_, err = p.Goto("/ajustes")
			must(t, err)
			button("Sair deste aparelho")
			title("Entrar")
			_, err = p.Goto("/hoje")
			must(t, err)
			title("Entrar")
		})
	}
}
