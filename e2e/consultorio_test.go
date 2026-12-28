//go:build e2e

package e2e

import (
	rx "regexp"
	"strconv"
	"strings"
	"testing"

	pw "github.com/mxschmitt/playwright-go"
)

func escreve(t *testing.T, p pw.Page, seletor, texto string) {
	t.Helper()
	must(t, p.Locator(seletor).Fill(texto))
}

func seleciona(t *testing.T, p pw.Page, seletor, rotulo string) {
	t.Helper()
	_, err := p.Locator(seletor).SelectOption(pw.SelectOptionValues{Labels: &[]string{rotulo}})
	must(t, err)
}

func desliga(t *testing.T, p pw.Page, seletor string) {
	t.Helper()
	must(t, p.Locator(seletor).Uncheck())
}

func naoTem(t *testing.T, p pw.Page, seletor, texto string) {
	t.Helper()
	must(t, ver.Locator(p.Locator(seletor)).Not().ToContainText(texto))
}

// Corre um pedaço de JavaScript por caso e compara uma linha por caso.
func tabela(t *testing.T, p pw.Page, js string, casos [][2]string) {
	t.Helper()
	in := make([]string, len(casos))
	for i, c := range casos {
		in[i] = c[0]
	}
	got, err := p.Evaluate(js, in)
	must(t, err)
	for i, s := range strings.Split(strings.ReplaceAll(got.(string), "\u00a0", " "), "\n") {
		if s != casos[i][1] {
			t.Errorf("%q: %q em vez de %q", casos[i][0], s, casos[i][1])
		}
	}
}

func TestDinheiro(t *testing.T) {
	t.Parallel()
	p := open(t, "", 390)
	tabela(t, p, `async (casos) => {
		const { leReais } = await import(new URL("demo/dinheiro.js", location.href));
		return casos.map((c) => String(leReais(c))).join("\n");
	}`, [][2]string{
		{"R$ 1.234,56", "1234.56"}, {"1234,5", "1234.5"}, {"180", "180"}, {"180.50", "180.5"}, {"1.000", "1000"}, {"R$ 600,00", "600"},
		{"", "null"}, {"abc", "null"}, {"-5", "null"}, {"1,234.56", "null"}, {"12.34.56", "null"}, {"9999999", "null"},
	})
	tabela(t, p, `async (casos) => {
		const { emParcelas, divide, reaisPorExtenso } = await import(new URL("demo/dinheiro.js", location.href));
		return casos.map((c) => { const [v, n] = c.split(" ").map(Number); return n ? emParcelas(v, n) + " = " + Math.round(divide(v, n).reduce((a, b) => a + b) * 100) : reaisPorExtenso(v); }).join("\n");
	}`, [][2]string{
		{"3200 4", "4 parcelas de R$ 800,00 = 320000"}, {"100 3", "3 parcelas de R$ 33,33, a última de R$ 33,34 = 10000"}, {"520 1", "R$ 520,00 à vista = 52000"},
		{"180", "cento e oitenta reais"}, {"1", "um real"}, {"0.5", "cinquenta centavos"}, {"100", "cem reais"}, {"1450", "mil quatrocentos e cinquenta reais"},
		{"4200", "quatro mil e duzentos reais"}, {"1001.01", "mil e um reais e um centavo"}, {"21019", "vinte e um mil e dezenove reais"},
	})
}

// Só se oferecem horários em que o atendimento cabe inteiro, e nunca no passado.
func TestHorariosLivres(t *testing.T) {
	t.Parallel()
	p := open(t, "", 390)
	tabela(t, p, `async (casos) => {
		const { livres } = await import(new URL("demo/dados.js", location.href));
		const { hora } = await import(new URL("demo/datas.js", location.href));
		return casos.map((c) => { const [d, m] = c.split(" "); return livres(d, Number(m)).map(hora).join(" "); }).join("\n");
	}`, [][2]string{
		{"2027-03-10 60", "10:00 14:00 15:00 16:00 17:00"}, {"2027-03-11 60", "11:00 15:00 17:00"}, {"2027-03-12 60", "11:00 14:00 15:00 16:00 17:00"},
		{"2027-03-10 90", "14:00 15:00 16:00"}, {"2027-03-11 90", "10:30"}, {"2027-03-12 90", "10:30 14:00 15:00 16:00"},
		{"2027-03-08 60", ""}, {"2027-03-09 60", ""}, {"2027-03-09 30", "16:30"}, {"2027-03-15 120", "9:00 10:00 14:00 15:00 16:00"},
	})
}

// O que o produto tem a mais: sem almoço, e gente marcada fora do horário.
func TestContasDaAgenda(t *testing.T) {
	t.Parallel()
	p := open(t, "", 390)
	tabela(t, p, `async (casos) => {
		const { cabem, bate } = await import(new URL("demo/horarios.js", location.href));
		return casos.map((c) => { const [ocupados, ...n] = JSON.parse(c); return n.length > 2 ? cabem(ocupados, n[0], { abre: n[1], fecha: n[2], almoco: n[3] }).join(" ") : String(bate(ocupados, ...n)); }).join("\n");
	}`, [][2]string{
		{"[[], 60, 660, 840, null]", "660 720 780"}, {"[[], 60, 660, 840, [720, 780]]", "660 780"}, {"[[[600, 90]], 30, 660, 780, null]", "720"},
		{"[[[900, 60]], 60, 660, 780, null]", "660 720"}, {"[[[690, 20], [720, 30]], 45, 660, 840, null]", "780"}, {"[[], 180, 660, 780, null]", ""},
		{"[[[600, 60]], 660, 30]", "false"}, {"[[[600, 60]], 570, 30]", "false"}, {"[[[600, 60]], 659, 5]", "true"}, {"[[[600, 60]], 540, 240]", "true"},
	})
}

func TestMarcarHorario(t *testing.T) {
	for _, width := range []int{390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			w := strconv.Itoa(width)
			p := open(t, "demo/#agenda", width)
			clica(t, p, map[int]string{390: "#marcar-celular", 1440: "#marcar"}[width])
			tem(t, p, "dialog", "Restauração do 37")
			tem(t, p, "dialog", "Horários com 1 hora livre")
			must(t, ver.Locator(p.Locator("dialog footer .principal")).ToBeDisabled())
			must(t, p.Locator("dialog [value='2027-03-10 840']").Check())
			tem(t, p, "dialog footer", "Marcar quarta, 14:00")
			shot(t, p, "demo-"+w+"-marcar")
			clica(t, p, "dialog footer .principal")

			// A confirmação abre pronta, e o WhatsApp da demonstração não chama ninguém.
			tem(t, p, "dialog h2", "Avisar Helena Prates")
			must(t, ver.Locator(p.Locator("#p-mensagem")).ToHaveValue("Oi, Helena! Aqui é do consultório da Dra. Lívia. O seu horário ficou para quarta, 10 de março, às 14:00. Se precisar mudar, me avisa por aqui."))
			clica(t, p, "dialog footer .principal")
			tem(t, p, ".salvo", "Na demonstração, o WhatsApp não abre")
			vai(t, p, "agenda/2027-03-10")
			tem(t, p, "main", "Restauração do 37")
			vai(t, p, "paciente/helena")
			tem(t, p, "main", "Marcada para amanhã às 14:00")
			vai(t, p, "pacientes")
			escreve(t, p, "#procura", "Helena")
			tem(t, p, "tbody tr", "Atendida hoje")

			// O horário ocupado deixa de ser oferecido.
			vai(t, p, "agenda")
			clica(t, p, map[int]string{390: "#marcar-celular", 1440: "#marcar"}[width])
			quantos(t, p, "dialog [value='2027-03-10 840']", 0)
			quantos(t, p, "dialog [value='2027-03-10 900']", 1)
			clica(t, p, "#semana7")
			quantos(t, p, "dialog [value='2027-03-15 840']", 1)
			must(t, p.Keyboard().Press("Escape"))
			quantos(t, p, "dialog", 0)
		})
	}
}

func TestMudarEDesmarcar(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#agenda", 1440)
	clica(t, p, ".bloco.agora")
	tem(t, p, "dialog", "Terça, 14:00 às 15:30")
	tem(t, p, "dialog .alerta", "Alergia a penicilina")
	shot(t, p, "demo-1440-horario")
	clica(t, p, "#p-mudar")
	tem(t, p, "dialog", "Horários com 1 hora e meia livre")
	must(t, p.Locator("dialog [value='2027-03-11 630']").Check())
	desliga(t, p, "#p-whats")
	clica(t, p, "dialog footer .principal")
	tem(t, p, ".salvo", "Horário mudado para dia 11/03, às 10:30")
	tem(t, p, ".bloco.agora", "Sofia Lemos")
	clica(t, p, "text=Desfazer")
	tem(t, p, ".bloco.agora", "Tiago Nunes")

	clica(t, p, ".bloco.agora")
	clica(t, p, "#p-desmarcar")
	tem(t, p, "dialog", "Canal do 26 ainda não terminou")
	desliga(t, p, "#p-whats")
	clica(t, p, "dialog footer .principal")
	tem(t, p, ".bloco.agora", "Sofia Lemos")
	vai(t, p, "retornos")
	tem(t, p, ".quente", "Desmarcado hoje")

	// Quem não veio também vai para Retornos, e volta de lá se foi engano.
	vai(t, p, "agenda")
	clica(t, p, ".bloco.agora")
	must(t, p.Locator("dialog [value=faltou]").Check())
	must(t, p.Keyboard().Press("Escape"))
	quantos(t, p, ".bloco.faltou", 1)
	vai(t, p, "retornos")
	tem(t, p, ".quente", "Não veio hoje")
	vai(t, p, "agenda")
	clica(t, p, ".bloco.faltou")
	must(t, p.Locator("dialog [value=chegou]").Check())
	must(t, p.Keyboard().Press("Escape"))
	vai(t, p, "retornos")
	naoTem(t, p, ".quente", "Não veio hoje")
}

func TestRetornos(t *testing.T) {
	for _, width := range []int{390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			p := open(t, "demo/#retornos", width)
			tem(t, p, ".quente", "Há 11 dias, sem mensagem")
			clica(t, p, "#chamar-r0")
			tem(t, p, "dialog", "Ele também tem um orçamento sem resposta: implante do 46, enviado há 15 dias.")
			must(t, p.Locator("dialog [name=oferta] >> nth=0").Check())
			must(t, p.Locator("dialog [name=oferta] >> nth=1").Check())
			must(t, ver.Locator(p.Locator("#p-mensagem")).ToHaveValue("Oi, Otávio! Aqui é do consultório da Dra. Lívia. Já está na hora da sua limpeza. Quer marcar para esta semana? Prefere de manhã ou à tarde?\nTenho livre: quarta às 14:00 ou quinta às 11:00."))
			must(t, p.Locator("dialog [name=oferta] >> nth=0").Uncheck())
			must(t, p.Locator("dialog [name=oferta] >> nth=1").Uncheck())
			naoTem(t, p, "#p-mensagem", "Tenho livre")
			shot(t, p, "demo-"+strconv.Itoa(width)+"-chamar")
			clica(t, p, "dialog footer .principal")
			tem(t, p, ".quente", "Há 11 dias, mensagem hoje")
		})
	}
	// Marcar pelo retorno tira o nome da lista de quem falta chamar.
	t.Run("marcar", func(t *testing.T) {
		t.Parallel()
		p := open(t, "demo/#retornos", 1440)
		clica(t, p, "#marcar-r1")
		must(t, ver.Locator(p.Locator("#p-quem")).ToHaveValue("celia"))
		must(t, p.Locator("dialog [value='2027-03-12 660']").Check())
		desliga(t, p, "#p-whats")
		clica(t, p, "dialog footer .principal")
		naoTem(t, p, ".quente", "Célia Prado")
		tem(t, p, "main", "Sexta, 12/03, 11:00")
		tem(t, p, "main", "Marcado hoje")
	})
	// Registrar um atendimento com prazo põe a pessoa em Retornos.
	t.Run("registrar", func(t *testing.T) {
		t.Parallel()
		p := open(t, "demo/#paciente/helena/atendimento", 1440)
		escreve(t, p, "#texto", exemploDaHelena)
		clica(t, p, "#salvar")
		tem(t, p, ".salvo", "3 mudanças salvas")
		vai(t, p, "retornos")
		tem(t, p, "main", "Helena Prates")
		tem(t, p, "main", "09/09")
	})
}

func TestPlanos(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#planos", 1440)
	tem(t, p, ".cabeca", "R$ 4.470,00 esperando resposta e R$ 520,00 aprovados sem horário.")
	tem(t, p, "main", "Selantes")
	tem(t, p, "main", "R$ 3.200,00 em 4x")
	clica(t, p, "#resposta-otavio")
	tem(t, p, "#p-conta", "6 parcelas de R$ 700,00")
	shot(t, p, "demo-1440-resposta")
	escreve(t, p, "#p-desconto", "5000")
	tem(t, p, "#p-conta", "O desconto tem de ser um valor menor que o total.")
	clica(t, p, "#p-so-aprovar")
	quantos(t, p, "dialog", 1)
	escreve(t, p, "#p-desconto", "200")
	seleciona(t, p, "#p-parcelas", "4")
	tem(t, p, "#p-conta", "4 parcelas de R$ 1.000,00")
	clica(t, p, "#p-so-aprovar")
	tem(t, p, ".salvo", "Plano aprovado")
	tem(t, p, ".cabeca", "R$ 270,00 esperando resposta e R$ 4.520,00 aprovados sem horário.")
	vai(t, p, "plano/otavio")
	tem(t, p, ".conta.total", "R$ 4.000,00")
	tem(t, p, "main", "Vence em 09/04, R$ 1.000,00")

	// Não querer tira do plano; pensar deixa à espera.
	vai(t, p, "planos")
	clica(t, p, "#resposta-davi")
	must(t, p.Locator("dialog [value=pensar]").Check())
	clica(t, p, "dialog footer .principal")
	tem(t, p, "main", "Vai pensar, disse hoje")
	clica(t, p, "#resposta-davi")
	must(t, p.Locator("dialog [value=recusou]").Check())
	clica(t, p, "dialog footer .principal")
	tem(t, p, ".cabeca", "R$ 4.520,00 aprovados sem horário.")
	naoTem(t, p, ".cabeca", "esperando resposta e")
	clica(t, p, "text=Desfazer")
	tem(t, p, ".cabeca", "R$ 270,00 esperando resposta")
}

func TestPlanoNovo(t *testing.T) {
	for _, width := range []int{390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			p := open(t, "demo/#planos", width)
			clica(t, p, "#novo-plano")
			clica(t, p, "dialog footer .principal")
			tem(t, p, "h1", "Plano de Marcelo Pinto")
			must(t, ver.Locator(p.Locator("#mandar")).ToBeDisabled())
			clica(t, p, "#t-canal")
			clica(t, p, "#t-coroa")
			must(t, ver.Locator(p.Locator("#t-coroa")).ToBeFocused())
			if width < 800 {
				clica(t, p, "#q2")
			}
			clica(t, p, ".casa[data-dente='25']")
			clica(t, p, "#t-restauracao")
			escreve(t, p, "#p-desconto", "90")
			seleciona(t, p, "#p-parcelas", "4")
			tem(t, p, ".valores", "R$ 2.690,00")
			tem(t, p, ".conta.total", "R$ 2.600,00")
			tem(t, p, ".valores", "4 parcelas de R$ 650,00")
			shot(t, p, "demo-"+strconv.Itoa(width)+"-plano-novo")

			// O rascunho aguenta recarregar.
			_, err := p.Reload()
			must(t, err)
			tem(t, p, ".conta.total", "R$ 2.600,00")
			clica(t, p, "#mandar")
			must(t, ver.Locator(p.Locator("#p-mensagem")).ToHaveValue(regexp("Canal do dente 14: R\\$\\s980,00\nCoroa do dente 14: R\\$\\s1.450,00\nRestauração do dente 25: R\\$\\s260,00\n\nCom desconto de R\\$\\s90,00, fica R\\$\\s2.600,00 em 4 parcelas de R\\$\\s650,00")))
			desliga(t, p, "#p-precos")
			must(t, ver.Locator(p.Locator("#p-mensagem")).ToHaveValue(regexp("Canal do dente 14\nCoroa do dente 14\n")))
			clica(t, p, "dialog footer .principal")
			tem(t, p, "h1", "Planos")
			tem(t, p, "main", "Marcelo Pinto")
			tem(t, p, "main", "Enviado hoje")
			vai(t, p, "paciente/marcelo")
			tem(t, p, "main", "Enviado hoje")
			quantos(t, p, "[data-dente='14'] .dente .canal.fazer", 1)
		})
	}
}

func TestCaixa(t *testing.T) {
	for _, width := range []int{390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			p := open(t, "demo/#caixa", width)
			tem(t, p, ".cabeca", "Entraram R$ 1.870,00")
			tem(t, p, ".cabeca", "Faltam receber R$ 1.660,00 até o dia 31.")
			clica(t, p, "#recebi-irene-1")
			tem(t, p, "dialog", "Parcela 2 de 3, prótese de cima")
			tem(t, p, "dialog", "Venceu em 05/03, há 4 dias")
			shot(t, p, "demo-"+strconv.Itoa(width)+"-receber")
			for valor, erro := range map[string]string{"": "Escreva quanto recebeu", "0": "Escreva quanto recebeu", "700": "Esta parcela é de R$ 600,00"} {
				escreve(t, p, "#p-valor", valor)
				clica(t, p, "dialog footer .principal")
				tem(t, p, "dialog", erro)
			}
			// Recebeu só uma parte: o resto continua à vista.
			escreve(t, p, "#p-valor", "250,50")
			tem(t, p, "dialog footer", "Anotar R$ 250,50")
			clica(t, p, "dialog footer .principal")
			tem(t, p, ".cabeca", "Entraram R$ 2.120,50")
			tem(t, p, ".cabeca", "Faltam receber R$ 1.409,50")
			tem(t, p, "main", "recebida em parte")
			clica(t, p, "#recebi-irene-1")
			clica(t, p, "dialog footer .principal")
			quantos(t, p, "#recebi-irene-1", 0)
			vai(t, p, "plano/irene")
			quantos(t, p, ".etiqueta.paga", 2)
			tem(t, p, ".conta.total", "R$ 1.800,00")
		})
	}
}

// Do pagamento avulso ao recibo pronto para imprimir.
func TestReciboEDocumentos(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#caixa", 1440)
	clica(t, p, "#anotar")
	clica(t, p, "dialog footer .principal")
	tem(t, p, "dialog", "Escreva de quem veio.")
	must(t, ver.Locator(p.Locator("#p-recibo")).ToBeHidden())
	escreve(t, p, "#p-nome", "Rui Castro")
	must(t, p.Locator("#p-nome").Blur())
	must(t, p.Locator("#p-recibo").Check())
	clica(t, p, "dialog footer .principal")
	tem(t, p, ".folha", "Recebi de Rui Castro a quantia de R$ 180,00 (cento e oitenta reais), referente a limpeza, em 9 de março de 2027.")
	must(t, ver.Locator(p.Locator("#imprimir")).ToBeDisabled())
	escreve(t, p, "#d-cro", "CRO-SP 00000")
	tem(t, p, ".folha", "CRO -SP 00000")
	must(t, ver.Locator(p.Locator("#imprimir")).ToBeEnabled())
	clica(t, p, "#guardar")
	tem(t, p, "main", "Rui Castro, hoje")
	quantos(t, p, "main >> text=Falta o seu CRO.", 0)
	vai(t, p, "caixa")
	tem(t, p, ".cabeca", "Entraram R$ 2.050,00")
}

func TestAtestado(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#documento/novo", 1440)
	tem(t, p, ".folha", "Atesto que Helena Prates esteve em atendimento odontológico nesta data e precisa de afastamento das suas atividades por 1 (um) dia, a partir de 9 de março de 2027.")
	escreve(t, p, "#c-dias", "2")
	tem(t, p, ".folha", "por 2 (dois) dias")
	naoTem(t, p, ".folha", "CID")
	// O CID só entra com autorização, e a folha incompleta não imprime.
	must(t, p.Locator("#c-autorizou").Check())
	escreve(t, p, "#d-cro", "SP 00000")
	tem(t, p, "#imprimir", "Falta preencher")
	escreve(t, p, "#c-cid", "K02.1")
	tem(t, p, ".folha", "CID K02.1, informado com autorização da paciente.")
	tem(t, p, "#imprimir", "Imprimir")
	desliga(t, p, "#c-autorizou")
	naoTem(t, p, ".folha", "K02.1")
	seleciona(t, p, "#tipo", "Termo de consentimento")
	seleciona(t, p, "#quem", "Davi Rocha")
	tem(t, p, ".folha", "Eu, Renata Rocha, responsável por Davi Rocha")
	seleciona(t, p, "#tipo", "Declaração de comparecimento")
	seleciona(t, p, "#quem", "Helena Prates")
	tem(t, p, ".folha", "das 10:00 às 11:30")

	// No papel sai só a folha.
	must(t, p.EmulateMedia(pw.PageEmulateMediaOptions{Media: pw.MediaPrint}))
	must(t, ver.Locator(p.Locator(".lateral")).ToBeHidden())
	must(t, ver.Locator(p.Locator(".formulario")).ToBeHidden())
	must(t, ver.Locator(p.Locator(".folha")).ToBeVisible())
}

func TestFolhaDoPlano(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#plano/tiago/folha", 390)
	tem(t, p, ".folha", "4 parcelas de R$ 800,00, todo dia 23, a partir de fevereiro.")
	desliga(t, p, "#folha-precos")
	naoTem(t, p, ".folha .itens", "R$")
	clica(t, p, "#cro")
	clica(t, p, "dialog footer .principal")
	tem(t, p, "dialog", "Escreva o número do CRO.")
	escreve(t, p, "#p-cro", "SP 00000")
	clica(t, p, "dialog footer .principal")
	tem(t, p, "#imprimir", "Imprimir")
	tem(t, p, ".folha", "CRO SP 00000")
}

func regexp(s string) *rx.Regexp { return rx.MustCompile(s) }
