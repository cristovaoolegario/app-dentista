package app

import (
	"net/http/httptest"
	"path"
	"regexp"
	"slices"
	"strings"
	"testing"
	"time"
)

func TestReadChanges(t *testing.T) {
	now := time.Date(2026, 12, 28, 15, 0, 0, 0, time.UTC)
	good := map[string]string{ // o que se pede e como fica escrito no atendimento
		`{"tipo":"restauracao","dente":36,"estado":"feito","faces":["mesial","oclusal","oclusal"],"material":"Resina"}`: "36, restauração feita: resina, faces oclusal e mesial",
		`{"tipo":"restauracao","dente":75,"estado":"fazer","faces":["distal"]}`:                                         "75, restauração a fazer: face distal",
		`{"tipo":"canal","dente":26,"estado":"fazer","sessoes":1,"total":2}`:                                            "26, canal, sessão 1 de 2",
		`{"tipo":"limpeza","estado":"feito"}`:                                                                           "Limpeza feita",
		`{"tipo":"nasceu","dente":16,"estado":"veio"}`:                                                                  "16, já nasceu",
	}
	for in, want := range good {
		c, ok := readChanges(`{"dentes":[`+in+`]}`, now)
		if !ok || c.Teeth[0].text() != want {
			t.Errorf("%s: %v, %v", in, ok, c.Teeth)
		}
	}
	for _, bad := range []string{
		`{"tipo":"clareamento","dente":11,"estado":"feito"}`, `{"tipo":"canal","estado":"feito"}`, `{"tipo":"limpeza","dente":11,"estado":"feito"}`,
		`{"tipo":"canal","dente":19,"estado":"feito"}`, `{"tipo":"canal","dente":56,"estado":"feito"}`, `{"tipo":"canal","dente":-11,"estado":"feito"}`,
		`{"tipo":"canal","dente":11,"estado":"talvez"}`, `{"tipo":"canal","dente":11,"estado":"feito","faces":["oclusal"]}`,
		`{"tipo":"restauracao","dente":11,"estado":"feito","faces":["norte"]}`, `{"tipo":"canal","dente":11,"estado":"feito","material":"Resina"}`,
		`{"tipo":"canal","dente":11,"estado":"fazer","sessoes":3,"total":2}`, `{"tipo":"canal","dente":11,"estado":"fazer","sessoes":-1}`,
		`{"tipo":"nasceu","dente":51,"estado":"veio"}`, `{"tipo":"ausente","dente":18,"estado":"feito"}`, `{"tipo":"implante","dente":55,"estado":"fazer"}`,
		`{"id":"x","tipo":"canal","dente":11,"estado":"feito"}`, `{"tipo":"canal","dente":11,"estado":"feito","outro":1}`, `[]`, `{`,
		`{"tipo":"coroa","dente":11,"estado":"feito","material":"` + strings.Repeat("a", 41) + `"}`,
	} {
		if _, ok := readChanges(`{"dentes":[`+bad+`]}`, now); ok {
			t.Errorf("passou: %s", bad)
		}
	}
	for due, want := range map[string]bool{"2026-12-29": true, "2026-12-28": false, "2020-01-01": false, "2040-01-01": false, "2027-02-30": false, "": false} {
		if c, ok := readChanges(`{"dentes":[],"retorno":{"data":"`+due+`","motivo":"Revisão"}}`, now); ok != want || ok && iso(c.due) != due {
			t.Errorf("retorno em %q: %v", due, ok)
		}
	}
	if _, ok := readChanges("", now); !ok {
		t.Error("um atendimento só com texto tem de passar")
	}
}

// As páginas usam código da demonstração: tudo o que ele importa tem de estar servido,
// e nada pode trazer atrás o estado inventado dela.
func TestScripts(t *testing.T) {
	h := static()
	seen, imports := []string{}, regexp.MustCompile(`from '([^']+)'`)
	var visit func(name string)
	visit = func(name string) {
		if slices.Contains(seen, name) {
			return
		}
		seen = append(seen, name)
		r, w := httptest.NewRequest("GET", "/static/"+name, nil), httptest.NewRecorder()
		r.SetPathValue("file", name)
		h(w, r)
		if w.Code != 200 || !strings.HasPrefix(w.Header().Get("Content-Type"), "text/javascript") {
			t.Errorf("%s: %d %s", name, w.Code, w.Header().Get("Content-Type"))
			return
		}
		for _, m := range imports.FindAllStringSubmatch(w.Body.String(), -1) {
			visit(path.Base(m[1]))
		}
	}
	visit("ficha.js")
	visit("registrar.js")
	if len(seen) < 10 || slices.Contains(seen, "dados.js") || slices.Contains(seen, "passeio.js") {
		t.Errorf("módulos: %v", seen)
	}
}
