package app

import (
	"bytes"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"html/template"
	"io/fs"
	"net/http"
	"path"
	"time"

	"app-dentista/site"
)

//go:embed *.html static
var files embed.FS

var pages = template.Must(template.ParseFS(files, "*.html"))

// Só ficheiros nossos, sem código nem estilos dentro do HTML, e sem connect-src: o
// código das páginas não fala com servidor nenhum, só preenche formulários.
const policy = "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"

func render(w http.ResponseWriter, status int, name string, data any) {
	h := w.Header()
	h.Set("Content-Type", "text/html; charset=utf-8")
	h.Set("Content-Security-Policy", policy)
	w.WriteHeader(status)
	_ = pages.ExecuteTemplate(w, name, data) // só falha se o cliente desligar
}

func page(status int, name string, data any) reply {
	return func(w http.ResponseWriter) { render(w, status, name, data) }
}

type asset struct {
	body       []byte
	mime, etag string
}

// shared é o que o produto usa da demonstração tal como está.
// Os dados e os endereços não: esses módulos existem dos dois lados, com os mesmos nomes.
var shared = []string{"demo.css", "agenda.js", "boca.js", "contas.js", "datas.js", "dia-de-hoje.js", "dinheiro.js", "dom.js", "horarios.js", "leitor.js",
	"leitura.js", "mensagem.js", "pecas.js", "planos.js", "retornos.js", "tela.js", "tratamentos.js"}

// static serve os ficheiros do produto e os que ele partilha com a apresentação e
// a demonstração. O navegador guarda-os, mas pergunta sempre se mudaram: uma
// versão nova nunca fica com estilos antigos.
func static() http.HandlerFunc {
	types := map[string]string{".css": "text/css; charset=utf-8", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".js": "text/javascript; charset=utf-8"}
	assets := map[string]asset{}
	add := func(from fs.FS, pattern string) {
		names, err := fs.Glob(from, pattern)
		if err != nil || len(names) == 0 {
			panic("sem ficheiros em " + pattern) // vão dentro do binário
		}
		for _, name := range names {
			kind := types[path.Ext(name)]
			if kind == "" {
				continue
			}
			body, err := fs.ReadFile(from, name)
			if err != nil {
				panic(err)
			}
			sum := sha256.Sum256(body)
			if _, taken := assets[path.Base(name)]; taken {
				panic("dois ficheiros com o nome " + path.Base(name)) // iriam para o mesmo endereço
			}
			assets[path.Base(name)] = asset{body, kind, `"` + hex.EncodeToString(sum[:8]) + `"`}
		}
	}
	add(site.Files(), "static/*")
	for _, name := range shared {
		add(site.Files(), "demo/"+name)
	}
	add(files, "static/*")
	return func(w http.ResponseWriter, r *http.Request) {
		a, ok := assets[r.PathValue("file")]
		if !ok {
			http.NotFound(w, r)
			return
		}
		h := w.Header()
		h.Set("Content-Type", a.mime)
		h.Set("ETag", a.etag)
		h.Set("Cache-Control", "no-cache")
		http.ServeContent(w, r, "", time.Time{}, bytes.NewReader(a.body))
	}
}
