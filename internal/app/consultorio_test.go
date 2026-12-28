package app

import (
	"testing"
	"time"
)

func TestParseCRO(t *testing.T) {
	for in, want := range map[string]string{
		"": "", "SP 12345": "SP 12345", "CRO-SP 12.345": "SP 12345", "12345/sp": "SP 12345",
		"cro sp cd 12345": "SP 12345", "CROSP 12345": "?", "12345": "?", "SP": "?", "XX 123": "?",
		"SP RJ 123": "?", "SP 1234567": "?",
	} {
		got, ok := parseCRO(in)
		if !ok {
			got = "?"
		}
		if got != want {
			t.Errorf("parseCRO(%q) = %q, esperava %q", in, got, want)
		}
	}
}

func TestParsePhone(t *testing.T) {
	for in, want := range map[string]string{
		"(11) 90000-0001": "(11) 90000-0001", "+55 11 90000-0001": "(11) 90000-0001", "011 90000 0001": "(11) 90000-0001",
		"55 90000-0001": "(55) 90000-0001", "(11) 3000-0001": "(11) 3000-0001",
		"": "?", "90000-0001": "?", "(10) 90000-0001": "?", "(11) 90000-0001 ramal 2": "?", "+1 212 555 0100 99": "?",
	} {
		n, ok := parsePhone(in)
		got := formatPhone(n)
		if !ok {
			got = "?"
		}
		if got != want {
			t.Errorf("parsePhone(%q) = %q, esperava %q", in, got, want)
		}
	}
}

func TestGreet(t *testing.T) {
	for in, want := range map[string]string{
		"2027-03-09T07:59:00Z": "Boa noite, Lívia; Terça, 9 de março",
		"2027-03-09T08:00:00Z": "Bom dia, Lívia; Terça, 9 de março",
		"2027-03-09T15:00:00Z": "Boa tarde, Lívia; Terça, 9 de março",
		"2027-03-10T02:59:00Z": "Boa noite, Lívia; Terça, 9 de março", // em Brasília ainda é terça
	} {
		now, err := time.Parse(time.RFC3339, in)
		if err != nil {
			t.Fatal(err)
		}
		greeting, date := greet(now, "Lívia Moura")
		if got := greeting + "; " + date; got != want {
			t.Errorf("%s: %q, esperava %q", in, got, want)
		}
	}
}

func TestOneLine(t *testing.T) {
	if got := oneLine("  Lívia\r\n\tMoura \x00\xff"); got != "Lívia Moura" {
		t.Errorf("veio %q", got)
	}
}
