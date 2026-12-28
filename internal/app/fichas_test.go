package app

import (
	"strings"
	"testing"
	"time"
)

func at(t *testing.T, s string) time.Time {
	t.Helper()
	v, err := time.Parse(time.RFC3339, s)
	if err != nil {
		t.Fatal(err)
	}
	return v
}

func TestParseDate(t *testing.T) {
	now := at(t, "2027-03-10T02:59:00Z") // em Brasília ainda é dia 9
	for in, want := range map[string]string{
		"": "", "18/06/1994": "18/06/1994", "1/2/1994": "01/02/1994", "18-06-1994": "18/06/1994", "18 06 1994": "18/06/1994",
		"18061994": "18/06/1994", "09/03/2027": "09/03/2027", "29/02/2024": "29/02/2024",
		"10/03/2027": "?", "29/02/2023": "?", "31/04/1994": "?", "18/06/94": "?", "06/18/1994": "?", "18/06/1894": "?", "junho": "?", "1994": "?",
	} {
		d, ok := parseDate(in, now)
		got := formatDate(d)
		if !ok {
			got = "?"
		}
		if got != want {
			t.Errorf("parseDate(%q) = %q, esperava %q", in, got, want)
		}
	}
}

func TestAge(t *testing.T) {
	now := at(t, "2027-03-09T12:00:00Z")
	for in, want := range map[string]string{
		"": "", "02/11/1985": "41 anos", "09/03/2009": "18 anos", "10/03/2009": "17 anos", "21/08/2019": "7 anos",
		"09/03/2025": "2 anos", "10/03/2025": "1 ano", "09/03/2026": "1 ano", "10/03/2026": "11 meses", "09/02/2027": "1 mês", "10/02/2027": "menos de 1 mês",
	} {
		d, _ := parseDate(in, now)
		if got := age(d, now); got != want {
			t.Errorf("age(%q) = %q, esperava %q", in, got, want)
		}
		young := in != "" && !strings.HasPrefix(want, "41") && !strings.HasPrefix(want, "18")
		if minor(d, now) != young {
			t.Errorf("minor(%q) = %v", in, !young)
		}
	}
}

func TestParseCPF(t *testing.T) {
	for in, want := range map[string]string{
		"529.982.247-25": "529.982.247-25", "52998224725": "529.982.247-25", "123.456.789-09": "123.456.789-09",
		"529.982.247-24": "?", "111.111.111-11": "?", "5299822472": "?", "529.982.247-25 x": "?", "": "?",
	} {
		got, ok := parseCPF(in)
		if !ok {
			got = "?"
		}
		if got != want {
			t.Errorf("parseCPF(%q) = %q, esperava %q", in, got, want)
		}
	}
}

func TestAlerts(t *testing.T) {
	for _, c := range []struct {
		allergies, medicines string
		conditions           []string
		want                 string
	}{
		{"Penicilina", "Losartana", nil, "Alergia a penicilina. Toma losartana todo dia"},
		{"AAS", "", nil, "Alergia a AAS"},
		{"Alérgica a látex", "", nil, "Alérgica a látex"},
		{"", "Losartana", nil, ""},
		{"", "AAS", []string{"coracao", "pressao"}, "Pressão alta. Problema no coração. Toma AAS todo dia"},
		{"", "", nil, ""},
	} {
		if got := strings.Join(alerts(c.allergies, c.conditions, c.medicines), ". "); got != c.want {
			t.Errorf("veio %q, esperava %q", got, c.want)
		}
	}
	for in, want := range map[string]string{"Não": "", "nenhuma.": "", "não tem": "", "Não sabe": "Não sabe", "Naproxeno": "Naproxeno"} {
		if got := unlessNone(in); got != want {
			t.Errorf("unlessNone(%q) = %q", in, got)
		}
	}
}

func TestLines(t *testing.T) {
	if got := lines(" Uma\r\nduas\x00\n\n"); got != "Uma\nduas" {
		t.Errorf("veio %q", got)
	}
}
