//go:build e2e

// Package e2e abre o site num navegador de verdade.
package e2e

import (
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"testing"

	pw "github.com/mxschmitt/playwright-go"

	"app-dentista/site"
)

var browser pw.Browser

func TestMain(m *testing.M) {
	opts := &pw.RunOptions{Browsers: []string{"chromium-headless-shell"}}
	if err := pw.Install(opts); err != nil {
		panic(err)
	}
	p, err := pw.Run(opts)
	if err != nil {
		panic(err)
	}
	if browser, err = p.Chromium.Launch(); err != nil {
		panic(err)
	}
	code := m.Run()
	_ = browser.Close()
	_ = p.Stop()
	os.Exit(code)
}

func must(t *testing.T, err error) {
	t.Helper()
	if err != nil {
		t.Fatal(err)
	}
}

// open serve o site numa subpasta, como o Pages, e falha se houver erro na
// página ou pedido para fora.
func open(t *testing.T, path string, width int) pw.Page {
	t.Helper()
	dir := t.TempDir()
	must(t, site.Build(dir))
	s := httptest.NewServer(http.StripPrefix("/app/", http.FileServer(http.Dir(dir))))
	t.Cleanup(s.Close)
	page, err := browser.NewPage(pw.BrowserNewPageOptions{Viewport: &pw.Size{Width: width, Height: 844}})
	must(t, err)
	page.SetDefaultTimeout(4000)
	var mu sync.Mutex
	var bad []string
	add := func(s string) { mu.Lock(); bad = append(bad, s); mu.Unlock() }
	page.OnRequest(func(r pw.Request) {
		if !strings.HasPrefix(r.URL(), s.URL+"/app/") {
			add("pedido para fora: " + r.URL())
		}
	})
	page.OnPageError(func(err error) { add("erro: " + err.Error()) })
	page.OnConsole(func(m pw.ConsoleMessage) {
		if m.Type() == "error" && !strings.Contains(m.Location().URL, "favicon") {
			add("consola: " + m.Text())
		}
	})
	t.Cleanup(func() {
		_ = page.Close()
		mu.Lock()
		defer mu.Unlock()
		for _, b := range bad {
			t.Error(b)
		}
	})
	_, err = page.Goto(s.URL + "/app/" + path)
	must(t, err)
	return page
}

// shot guarda a tela em SHOTS, para olhar o visual.
func shot(t *testing.T, p pw.Page, name string) {
	t.Helper()
	if dir := os.Getenv("SHOTS"); dir != "" {
		_, err := p.Screenshot(pw.PageScreenshotOptions{Path: pw.String(filepath.Join(dir, name+".png")), FullPage: pw.Bool(true)})
		must(t, err)
	}
}

func TestPagina(t *testing.T) {
	for _, width := range []int{320, 390, 761, 1001, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			p := open(t, "", width)
			check := func(what, js string, want any) {
				t.Helper()
				got, err := p.Evaluate(js)
				must(t, err)
				if got != want {
					t.Errorf("%s: %v em vez de %v", what, got, want)
				}
			}
			check("título", `() => document.querySelector("h1").innerText`, "Conte o atendimento e a ficha se atualiza")
			check("letra carregada", `async () => { await document.fonts.ready; return document.fonts.check("16px 'Hanken Grotesk'") && [...document.fonts].some((f) => f.status === "loaded") }`, true)
			check("largura", `() => document.documentElement.scrollWidth <= innerWidth`, true)
			check("dentes à vista", `() => [...document.querySelectorAll(".casa")].filter((c) => c.checkVisibility()).length`, map[bool]int{true: 32, false: 16}[width > 760])
			// O texto diz que o 36 está feito e o 37 por fazer: o desenho tem de dizer o mesmo.
			check("marcas", `() => [17, 36, 37, 46].map((n) => [...document.querySelectorAll("[data-dente='" + n + "'] .dente :is(.feito, .fazer)")].map((e) => e.getAttribute("class")).join("+")).join(", ")`,
				"restauracao feito, restauracao feito, restauracao fazer, coroa feito+canal feito")
			check("faces do 36", `() => document.querySelectorAll("[data-dente='36'] .faces .feito").length`, 2)
			check("desenhos do plano", `() => document.querySelectorAll("[data-plano] .dente").length`, 5)
			// Os preços menos o desconto têm de dar o total.
			check("contas", `() => {
				const reais = (s) => Number(s.match(/R\$\s([\d.]+),00/)[1].replace(".", ""));
				const soma = [...document.querySelectorAll(".plano li")].reduce((t, li) => t + reais(li.innerText), 0);
				const [total, desconto] = document.querySelector(".total").innerText.match(/R\$\s[\d.]+,00/g).map(reais);
				return soma - desconto === total;
			}`, true)
			check("links", `() => [...document.querySelectorAll("a")].map((a) => a.getAttribute("href")).join()`, "demo/#passeio,demo/#explorar,demo/#passeio")
			shot(t, p, "pagina-"+strconv.Itoa(width))
		})
	}
}

// A mesial olha para o meio da boca, dos dois lados e nas duas arcadas.
func TestFaces(t *testing.T) {
	t.Parallel()
	p := open(t, "", 390)
	got, err := p.Evaluate(`async () => {
		const { faces } = await import(new URL("static/dente.js", location.href));
		const lados = { "M2 2H26L19 9H9Z": "cima", "M2 26H26L19 19H9Z": "baixo", "M2 2V26L9 19V9Z": "esquerda", "M26 2V26L19 19V9Z": "direita", "M9 9H19V19H9Z": "meio" };
		return [16, 26, 36, 46, 55, 65, 75, 85].map((n) => n + " " + ["mesial", "distal", "vestibular", "lingual", "oclusal"].map((f) =>
			lados[faces(n, [{ tipo: "restauracao", faces: [f] }]).querySelector(".fazer").getAttribute("d")]).join(" ")).join("\n");
	}`)
	must(t, err)
	want := `16 direita esquerda cima baixo meio
26 esquerda direita cima baixo meio
36 esquerda direita baixo cima meio
46 direita esquerda baixo cima meio
55 direita esquerda cima baixo meio
65 esquerda direita cima baixo meio
75 esquerda direita baixo cima meio
85 direita esquerda baixo cima meio`
	if got != want {
		t.Errorf("faces:\n%s\nem vez de\n%s", got, want)
	}
}
