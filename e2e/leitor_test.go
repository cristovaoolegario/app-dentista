//go:build e2e

package e2e

import (
	"strings"
	"testing"
)

// O que o leitor entende de cada frase. Helena tem o 36 e o 37 por restaurar e
// Tiago tem canal e coroa do 26. Hoje é terça, 9 de março de 2027.
// "?" é uma pergunta, "volta" é o retorno e "texto" é o que não muda a ficha.
var frases = []struct{ escrito, lido string }{
	{"Restaurei o 36 com resina, oclusal e mesial, com anestesia. Sem dor na saída. Volta em 6 meses para revisão.",
		"restauracao 36 feito oclusal+mesial Resina; volta 2027-09-09; texto: com anestesia; texto: Sem dor na saída"},
	{"Fiz o de baixo que estava doendo, ficou bom. Ver de novo no mês que vem.",
		"? o de baixo que estava doendo; volta 2027-04-09 (no mês que vem); texto: ficou bom"},

	// Vários dentes e tratamentos.
	{"Restaurei o 36 e o 37 com resina.", "restauracao 36 feito Resina; restauracao 37 feito Resina"},
	{"Restaurei o 36 oclusal e mesial e o 37 distal", "restauracao 36 feito oclusal+mesial; restauracao 37 feito distal"},
	{"restaurei a oclusal do 36 e a distal do 37", "restauracao 36 feito oclusal; restauracao 37 feito distal"},
	{"Restaurei o 36 com resina e o 45 com ionômero", "restauracao 36 feito Resina; restauracao 45 feito Ionômero"},
	{"Fiz canal e coroa do 26.", "canal 26 feito; coroa 26 feito"},
	{"No 36 fiz restauração, no 26 canal.", "restauracao 36 feito; canal 26 feito"},
	{"Restaurei o 36 e extraí o 38.", "restauracao 36 feito; extracao 38 feito"},
	{"Restauração MOD no 36", "restauracao 36 feito oclusal+mesial+distal"},
	{"Restauração mésio-oclusal do 14 em resina", "restauracao 14 feito oclusal+mesial Resina"},
	{"Selante no 46 e no 36", "selante 46 feito; selante 36 feito"},
	{"RESTAUREI O 36 COM RESINA, OCLUSAL DO 36", "restauracao 36 feito oclusal Resina"},
	{"Limpeza e começo do canal do 26.", "limpeza feito; canal 26 comecou"},
	{"Profilaxia. Restaurei a palatina do 55.", "limpeza feito; restauracao 55 feito lingual"},
	{"Tirei o siso 38", "extracao 38 feito"},
	{"Tirei o 38 sem intercorrência", "extracao 38 feito"},
	{"Resina no 36, oclusal", "restauracao 36 feito oclusal Resina"},

	// Sessões e o que já estava no plano.
	{"Comecei o canal do 26.", "canal 26 comecou"},
	{"Segunda sessão do canal do 26, obturação.", "canal 26 feito sessao 2; texto: obturação"},
	{"Terminei o 26", "canal 26 feito"},
	{"Fiz o 36", "restauracao 36 feito"},
	{"Fiz o 11", "texto: Fiz o 11"},

	// O que falta fazer.
	{"Restaurei o 36 e falta o 37", "restauracao 36 feito; restauracao 37 fazer"},
	{"Falta a coroa do 26", "coroa 26 fazer"},
	{"Precisa restaurar o 14, oclusal", "restauracao 14 fazer oclusal"},
	{"Restauração do 37 ficou para a próxima", "restauracao 37 fazer"},

	// Negação e conversa não mudam a ficha.
	{"Não restaurei o 36", "texto: Não restaurei o 36"},
	{"Não deu para restaurar o 37", "texto: Não deu para restaurar o 37"},
	{"Não precisa de canal no 26", "texto: Não precisa de canal no 26"},
	{"Fratura da coroa do 26", "texto: Fratura da coroa do 26"},
	{"Dor no 26 ao mastigar", "texto: Dor no 26 ao mastigar"},
	{"Avaliação. Cárie no 36.", "texto: Avaliação; texto: Cárie no 36"},
	{"Tirei radiografia do 36", "texto: Tirei radiografia do 36"},
	{"Sem anestesia, restaurei o 36", "restauracao 36 feito; texto: Sem anestesia"},
	{"Sem anestesia restaurei o 36", "restauracao 36 feito"},

	// Números que não são dentes.
	{"Restaurei o 36 em 45 minutos", "restauracao 36 feito"},
	{"Canal do 26, lima 25, 1,8 ml de lidocaína, das 14:15 às 15:30", "canal 26 feito; texto: lima 25; texto: 1,8 ml de lidocaína; texto: das 14:15 às 15:30"},
	{"Ibuprofeno por 11 dias, paciente de 34 anos", "texto: Ibuprofeno por 11 dias; texto: paciente de 34 anos"},
	{"Restaurei o 39", "? Restaurei o 39 restauracao"},

	// Falta dizer o dente.
	{"Restaurei com resina.", "? Restaurei com resina restauracao"},
	{"Restaurei o 36. A restauração ficou boa.", "restauracao 36 feito; texto: A restauração ficou boa"},
	{"Fiz moldagem e radiografia", "texto: Fiz moldagem e radiografia"},

	// Prazos.
	{"Volta em duas semanas", "volta 2027-03-23"},
	{"Volta em 15 dias para fazer a coroa do 26", "volta 2027-03-24 coroa 26"},
	{"Restaurei o 36, volta em 6 meses para limpeza", "restauracao 36 feito; volta 2027-09-09 limpeza"},
	{"Retorno dia 12/04", "volta 2027-04-12"},
	{"Retorno em 5 de fevereiro", "volta 2028-02-05"},
	{"Volta dia 5", "volta 2027-04-05"},
	{"Volta semana que vem", "volta 2027-03-16 (semana que vem)"},
	{"Restaurei em volta do 36", "restauracao 36 feito"},
	{"Volta se doer", "texto: Volta se doer"},
	{"Volta dia 31/02", "texto: Volta dia 31/02"},
	{"Não precisa voltar em 6 meses", "texto: Não precisa voltar em 6 meses"},
	{"", ""},
	{"한글 🦷 İ restaurei o 36", "restauracao 36 feito"},
}

func TestLeitor(t *testing.T) {
	t.Parallel()
	p := open(t, "", 390)
	in := make([]string, len(frases))
	for i, f := range frases {
		in[i] = f.escrito
	}
	got, err := p.Evaluate(`async (frases) => {
		const { ler } = await import(new URL("demo/leitor.js", location.href));
		const pendentes = [["restauracao", 36], ["restauracao", 37], ["canal", 26], ["coroa", 26]].map(([tipo, dente]) => ({ tipo, dente }));
		return frases.map((f) => {
			const r = ler(f, pendentes);
			return [
				...r.tratamentos.map((t) => [t.tipo, t.dente, t.comecou ? "comecou" : t.feito ? "feito" : "fazer", t.sessao && "sessao " + t.sessao, t.faces?.join("+"), t.material].filter(Boolean).join(" ")),
				...r.duvidas.map((d) => ["?", d.trecho, d.tipo].filter(Boolean).join(" ")),
				...(r.retorno ? [["volta", r.retorno.data, r.retorno.tipo, r.retorno.dente, r.retorno.trecho && "(" + r.retorno.trecho + ")"].filter(Boolean).join(" ")] : []),
				...r.soTexto.map((s) => "texto: " + s),
			].join("; ");
		}).join("\n");
	}`, in)
	must(t, err)
	for i, lido := range strings.Split(got.(string), "\n") {
		if lido != frases[i].lido {
			t.Errorf("%q\n  leu      %s\n  esperado %s", frases[i].escrito, lido, frases[i].lido)
		}
	}
}
