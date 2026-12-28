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
	for _, width := range []int{320, 390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			p := open(t, "", width)
			title, err := p.Locator("h1").InnerText()
			must(t, err)
			if title != "Conte o atendimento e a ficha se atualiza" {
				t.Errorf("título: %q", title)
			}
			// Prova que o CSS carregou apesar da CSP.
			color, err := p.Evaluate(`() => getComputedStyle(document.body).backgroundColor`)
			must(t, err)
			if color != "rgb(75, 23, 66)" {
				t.Errorf("fundo: %v", color)
			}
			fits, err := p.Evaluate(`() => document.documentElement.scrollWidth <= innerWidth`)
			must(t, err)
			if fits != true {
				t.Error("a página rola para o lado")
			}
			shot(t, p, "pagina-"+strconv.Itoa(width))
		})
	}
}
