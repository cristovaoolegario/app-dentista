package app

import (
	"slices"
	"testing"
)

func TestSplit(t *testing.T) {
	for _, c := range []struct {
		total, n int64
		want     []int32
	}{{269999, 3, []int32{89999, 89999, 90001}}, {100, 1, []int32{100}}, {12, 12, slices.Repeat([]int32{1}, 12)}} {
		if got := split(c.total, c.n); !slices.Equal(got, c.want) {
			t.Errorf("split(%d, %d) = %v", c.total, c.n, got)
		}
	}
}

func TestMoney(t *testing.T) {
	for text, want := range map[string]int32{"180": 18000, "R$ 1.234,56": 123456, "1234,5": 123450, "1.450": 145000, "90.5": 9050, "0": 0, "999.999,99": maxCents} {
		if got, ok := parseMoney(text); !ok || got != want {
			t.Errorf("parseMoney(%q) = %d, %v", text, got, ok)
		}
	}
	for _, text := range []string{"", "mil", "-1", "1,234", "1.10.0", "1.000.000", "99999999999999999999", "1e5"} {
		if got, ok := parseMoney(text); ok {
			t.Errorf("parseMoney(%q) = %d, devia recusar", text, got)
		}
	}
	for cents, want := range map[int32]string{0: "0", 18000: "180", 145050: "1.450,50", 100005: "1.000,05", maxCents: "999.999,99"} {
		if got := formatMoney(cents); got != want {
			t.Errorf("formatMoney(%d) = %q", cents, got)
		}
	}
}

func TestMarkCurrent(t *testing.T) {
	todo, finished := []planItem{{mark: mark{}}}, []planItem{{mark: mark{Done: "2026-01-02"}}, {Gone: true}}
	for name, c := range map[string]struct {
		plans []planView
		want  []bool
	}{
		"só o último dos que acabaram":  {[]planView{{State: "aprovado", Approved: "2026-01-01", Items: finished}, {State: "aprovado", Approved: "2026-02-01", Items: finished}}, []bool{false, true}},
		"o aberto esconde o que acabou": {[]planView{{State: "aprovado", Approved: "2026-01-01", Items: finished}, {State: "enviado", Items: todo}}, []bool{false, true}},
		"aprovado a meio e outro novo":  {[]planView{{State: "aprovado", Approved: "2026-01-01", Items: todo}, {State: "novo", Items: todo}}, []bool{true, true}},
		"não quis":                      {[]planView{{State: "recusado", Items: todo}}, []bool{false}},
	} {
		markCurrent(c.plans)
		for i, want := range c.want {
			if c.plans[i].Current != want {
				t.Errorf("%s: plano %d atual = %v", name, i, c.plans[i].Current)
			}
		}
	}
}
