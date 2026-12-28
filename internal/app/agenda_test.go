package app

import (
	"testing"
	"time"
)

func TestParseTime(t *testing.T) {
	for in, want := range map[string]int16{"8:30": 510, "08:30": 510, "8h30": 510, "8h": 480, "8": 480, "18.00": 1080, "0:00": 0, "24:00": 1440, " 9 : 05 ": 545} {
		if got, ok := parseTime(in); !ok || got != want {
			t.Errorf("%q: %d %v, esperava %d", in, got, ok, want)
		}
	}
	for _, in := range []string{"", "oito", "8:3", "8:60", "24:01", "25", "-1", "8:30:00", "8h30min"} {
		if got, ok := parseTime(in); ok {
			t.Errorf("%q passou: %d", in, got)
		}
	}
	for in, want := range map[int16]string{510: "8:30", 545: "9:05", 0: "0:00", 1440: "24:00"} {
		if got := formatTime(in); got != want {
			t.Errorf("%d: %q", in, got)
		}
	}
}

func TestMonday(t *testing.T) {
	for in, want := range map[string]string{"2027-03-08": "2027-03-08", "2027-03-12": "2027-03-08", "2027-03-13": "2027-03-08", "2027-03-14": "2027-03-15", "2027-01-01": "2026-12-28"} {
		day, err := time.Parse(time.DateOnly, in)
		if err != nil {
			t.Fatal(err)
		}
		if got := monday(day).Format(time.DateOnly); got != want {
			t.Errorf("%s: %s, esperava %s", in, got, want)
		}
	}
}

func TestLeft(t *testing.T) {
	d := diary{now: 600, Slots: []slot{{Start: 540, Minutes: 60}, {Start: 570, Minutes: 60}, {Start: 700, Minutes: 30, State: "faltou"}, {Start: 800, Minutes: 30, Attended: true}}}
	if got := d.left(true); got != "Falta 1 paciente." {
		t.Error(got)
	}
	d.now = 631
	if got := d.left(true); got != "Dia terminado." {
		t.Error(got)
	}
	if got := (&diary{}).left(true); got != "Ninguém marcado para hoje." {
		t.Error(got)
	}
}
