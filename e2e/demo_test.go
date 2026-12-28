//go:build e2e

package e2e

import (
	"strconv"
	"strings"
	"testing"

	pw "github.com/mxschmitt/playwright-go"
)

var ver = pw.NewPlaywrightAssertions(4000)

const exemploDaHelena = "Restaurei o 36 com resina, oclusal e mesial, com anestesia. Sem dor na saída. Volta em 6 meses para revisão."

func tem(t *testing.T, p pw.Page, seletor, texto string) {
	t.Helper()
	must(t, ver.Locator(p.Locator(seletor)).ToContainText(texto))
}

func clica(t *testing.T, p pw.Page, seletor string) {
	t.Helper()
	must(t, p.Locator(seletor).Click())
}

func quantos(t *testing.T, p pw.Page, seletor string, n int) {
	t.Helper()
	must(t, ver.Locator(p.Locator(seletor)).ToHaveCount(n))
}

func vai(t *testing.T, p pw.Page, endereco string) {
	t.Helper()
	_, err := p.Evaluate(`(h) => { location.hash = h }`, endereco)
	must(t, err)
}

// Cada tela cabe na largura, tem um título só e controles com nome e tamanho para o dedo.
func TestDemoTelas(t *testing.T) {
	for _, width := range []int{320, 390, 768, 1024, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			p := open(t, "demo/", width)
			for _, tela := range []struct{ endereco, titulo string }{
				{"hoje", "Boa tarde, Dra. Lívia"},
				{"pacientes", "Pacientes"},
				{"paciente/tiago", "Tiago Nunes"},
				{"paciente/davi", "Davi Rocha"},
				{"paciente/sofia", "Sofia Lemos"},
				{"paciente/irene", "Irene Campos"},
				{"agenda", "8 a 12 de março"},
				{"agenda/2027-03-31", "29 de março a 2 de abril"},
				{"retornos", "Retornos"},
				{"planos", "Planos de tratamento"},
				{"plano/tiago", "Plano de Tiago Nunes"},
				{"plano/otavio", "Plano de Otávio Reis"},
				{"plano/sofia", "Plano de Sofia Lemos"},
				{"plano/marcelo/novo", "Plano de Marcelo Pinto"},
				{"plano/tiago/folha", "Folha do plano"},
				{"caixa", "Caixa de março"},
				{"documentos", "Documentos"},
				{"documento/novo", "Novo documento"},
				{"documento/doc3", "Orientações depois do canal"},
				{"mais", "Lívia Moura"},
				{"paciente/helena/atendimento", "Helena Prates"},
			} {
				vai(t, p, tela.endereco)
				tem(t, p, "h1", tela.titulo)
				if tela.endereco == "paciente/helena/atendimento" {
					must(t, p.Locator("#texto").Fill(exemploDaHelena))
					tem(t, p, "#salvar", "Salvar as 3 mudanças")
				}
				got, err := p.Evaluate(`() => {
					const erros = [];
					if (document.documentElement.scrollWidth > innerWidth) erros.push("passa da largura: " + document.documentElement.scrollWidth);
					if (document.querySelectorAll("h1").length !== 1) erros.push("títulos");
					for (const c of document.querySelectorAll("a, button, input, select, textarea")) {
						if (!c.checkVisibility()) continue;
						const r = c.getBoundingClientRect(), nome = c.getAttribute("aria-label") || c.innerText || c.labels?.[0]?.innerText;
						if (!nome?.trim()) erros.push("sem nome: " + c.outerHTML.slice(0, 80));
						if (c.matches("button, .botao") && r.height < 40 && !c.matches(".bloco")) erros.push("baixo: " + nome);
						if (r.right > innerWidth + 1 || r.left < -1) erros.push("fora da tela: " + nome);
					}
					for (const a of document.querySelectorAll("a[href^='#']")) if (!/^#(hoje|passeio|pacientes|agenda|retornos|planos|caixa|documentos|mais|agenda\/\d{4}-\d\d-\d\d|documento\/\w+|paciente\/[a-z]+(\/atendimento)?|plano\/[a-z]+(\/novo|\/folha)?)$/.test(a.getAttribute("href"))) erros.push("link: " + a.href);
					return erros.join("\n");
				}`)
				must(t, err)
				if got != "" {
					t.Errorf("%s: %v", tela.endereco, got)
				}
				shot(t, p, "demo-"+strconv.Itoa(width)+"-"+strings.ReplaceAll(tela.endereco, "/", "-"))
			}
		})
	}
}

// O caminho principal: de Hoje até a ficha atualizada, e de volta com o Desfazer.
func TestRegistrar(t *testing.T) {
	for _, width := range []int{390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			p := open(t, "demo/", width)
			w := strconv.Itoa(width)
			clica(t, p, "text=Registrar >> nth=-1")
			must(t, ver.Locator(p.Locator("#salvar")).ToBeDisabled())
			must(t, p.Locator("#texto").Fill(exemploDaHelena))
			tem(t, p, ".leitura", "36, restauração feita")
			tem(t, p, ".leitura", "Resina, faces oclusal e mesial")
			tem(t, p, ".leitura", "Plano de restaurações, 1 de 2")
			tem(t, p, ".leitura", "Falta o 37, sem horário")
			tem(t, p, ".leitura", "Revisão em 9 de setembro")
			tem(t, p, ".leitura", "“Com anestesia” e “sem dor na saída” ficam só no texto do atendimento.")

			// O texto não se perde ao recarregar a página.
			_, err := p.Reload()
			must(t, err)
			must(t, ver.Locator(p.Locator("#texto")).ToHaveValue(exemploDaHelena))
			tem(t, p, "#salvar", "Salvar as 3 mudanças")
			clica(t, p, "#salvar")

			tem(t, p, ".salvo", "3 mudanças salvas")
			tem(t, p, ".detalhe", "Restauração em resina, oclusal e mesial. Feita hoje.")
			tem(t, p, "main", "1 de 2 feitos")
			tem(t, p, "main", "Revisão em 9 de setembro")
			tem(t, p, ".atendimento >> nth=0", exemploDaHelena)
			quantos(t, p, "[data-dente='36'] .dente .restauracao.feito", 1)
			quantos(t, p, ".atendimento", 2)
			shot(t, p, "demo-"+w+"-salvo")

			clica(t, p, "text=Desfazer")
			quantos(t, p, ".salvo", 0)
			quantos(t, p, ".atendimento", 1)
			quantos(t, p, "[data-dente='36'] .dente .restauracao.fazer", 1)
			vai(t, p, "hoje")
			tem(t, p, "main", "Hoje às 10:00, restauração do 36")
			vai(t, p, "paciente/helena/atendimento")
			must(t, ver.Locator(p.Locator("#texto")).ToHaveValue(exemploDaHelena))
			clica(t, p, "#so-texto")
			tem(t, p, ".salvo", "Atendimento salvo")
			quantos(t, p, "[data-dente='36'] .dente .restauracao.fazer", 1)
			vai(t, p, "hoje")
			tem(t, p, "main", "Tudo registrado.")
			clica(t, p, "text=Começar de novo")
			tem(t, p, "main", "Hoje às 10:00, restauração do 36")
		})
	}
}

// O app leu uma coisa e o dentista corrige antes de salvar.
func TestCorrigir(t *testing.T) {
	for _, width := range []int{390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			p := open(t, "demo/#paciente/helena/atendimento", width)
			must(t, p.Locator("#texto").Fill(exemploDaHelena))
			clica(t, p, "[aria-label='Mudar restauração do 36']")
			tem(t, p, "dialog h2", "36, restauração")
			shot(t, p, "demo-"+strconv.Itoa(width)+"-corrigir")
			for dente, porque := range map[string]string{"39": "de 11 a 48", "": "de 11 a 48", "38": "O 38 está ausente", "75": "não está na boca"} {
				must(t, p.Locator("#p-dente").Fill(dente))
				clica(t, p, "dialog footer button")
				tem(t, p, "dialog .erro", porque)
			}
			must(t, p.Locator("#p-dente").Fill("37"))
			must(t, p.Locator("dialog [value=distal]").Check())
			must(t, p.Locator("dialog [value=mesial]").Uncheck())
			clica(t, p, "dialog footer button")
			quantos(t, p, "dialog", 0)
			tem(t, p, ".leitura", "37, restauração feita")
			tem(t, p, ".leitura", "faces oclusal e distal")
			tem(t, p, ".leitura", "Falta o 36")

			// Tirar o retorno, e sair do painel sem mudar nada.
			clica(t, p, "#mudar-retorno")
			clica(t, p, "dialog >> text=Tirar esta mudança")
			tem(t, p, "#salvar", "Salvar as 2 mudanças")
			clica(t, p, "[aria-label='Mudar restauração do 37']")
			must(t, p.Keyboard().Press("Escape"))
			quantos(t, p, "dialog", 0)
			clica(t, p, "#salvar")
			tem(t, p, ".salvo", "2 mudanças salvas")
			quantos(t, p, "[data-dente='37'] .dente .restauracao.feito", 1)
			quantos(t, p, "[data-dente='36'] .dente .restauracao.fazer", 1)
		})
	}
}

// Sem o número do dente, o app pergunta e não deixa salvar às cegas.
func TestSemNumero(t *testing.T) {
	for _, width := range []int{390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			p := open(t, "demo/#paciente/helena/atendimento", width)
			clica(t, p, "text=Exemplo sem o número do dente")
			tem(t, p, ".pergunta", "Não achei o número do dente em “o de baixo que estava doendo”.")
			tem(t, p, ".leitura", "Revisão em 9 de abril")
			tem(t, p, ".leitura", "De “no mês que vem”")
			must(t, ver.Locator(p.Locator("#salvar")).ToBeDisabled())
			shot(t, p, "demo-"+strconv.Itoa(width)+"-sem-numero")
			must(t, p.Locator("#r-0-outro").Check())
			must(t, ver.Locator(p.Locator("#outro-0")).ToBeFocused())
			must(t, p.Keyboard().Type("38"))
			tem(t, p, ".pergunta .erro", "O 38 está ausente")
			must(t, ver.Locator(p.Locator("#salvar")).ToBeDisabled())
			must(t, p.Keyboard().Press("Backspace"))
			must(t, p.Keyboard().Type("7"))
			tem(t, p, ".leitura", "37, restauração feita")
			must(t, p.Locator("#r-0-h3").Check())
			tem(t, p, ".leitura", "36, restauração feita")
			clica(t, p, "#salvar")
			quantos(t, p, "[data-dente='36'] .dente .restauracao.feito", 1)
		})
	}
}

// Canal em duas sessões: o plano anda, e só fecha quando o dentista diz que terminou.
func TestSessoes(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#paciente/tiago", 1440)
	tem(t, p, ".detalhe", "Canal começado em 23/02, falta uma sessão. Depois, coroa.")
	vai(t, p, "paciente/tiago/atendimento")
	must(t, p.Locator("#texto").Fill("Segunda sessão do canal do 26. Volta em 15 dias para fazer a coroa do 26."))
	tem(t, p, ".leitura", "26, canal feito")
	tem(t, p, ".leitura", "Coroa do 26 em 24 de março")
	clica(t, p, "#salvar")
	quantos(t, p, "[data-dente='26'] .dente .canal.feito", 1)
	quantos(t, p, "[data-dente='26'] .dente .coroa.fazer", 1)
	tem(t, p, "main", "2 de 5 feitos")
	vai(t, p, "hoje")
	tem(t, p, ".proximo", "Sofia Lemos")
	tem(t, p, "header", "Faltam 2 pacientes")
}

// O texto do dentista nunca vira HTML, nem na leitura nem na ficha.
func TestTextoLivre(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#paciente/sofia/atendimento", 390)
	const texto = `<img src=x onerror="document.title='x'"> Restaurei "o de cima" <b>hoje</b>`
	must(t, p.Locator("#texto").Fill(texto))
	quantos(t, p, "main img, main b", 0)
	clica(t, p, "#so-texto")
	must(t, ver.Locator(p.Locator(".atendimento p")).ToHaveText(texto))
	quantos(t, p, "main img, main b", 0)
}

// Na criança, os dois tipos de dente convivem, e o permanente toma o lugar do de leite.
func TestCrianca(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#paciente/davi", 1440)
	fila := func(quer string) {
		t.Helper()
		got, err := p.Evaluate(`() => [...document.querySelectorAll(".odontograma .casa")].map((c) => c.dataset.dente).join(" ")`)
		must(t, err)
		if got != quer {
			t.Errorf("dentes: %v\nem vez de %s", got, quer)
		}
	}
	fila("16 55 54 53 52 51 61 62 63 64 65 26 46 85 84 83 82 41 31 72 73 74 75 36")
	clica(t, p, ".casa[data-dente='51']")
	tem(t, p, ".detalhe", "51, incisivo central superior direito de leite")
	tem(t, p, ".detalhe", "Quando o 11 nascer, ele toma este lugar.")
	clica(t, p, "#nasceu")
	fila("16 55 54 53 52 11 61 62 63 64 65 26 46 85 84 83 82 41 31 72 73 74 75 36")
	clica(t, p, "#d-leite")
	quantos(t, p, ".odontograma .casa", 20)
	clica(t, p, "#d-adulto")
	quantos(t, p, ".odontograma .casa", 32)
	vai(t, p, "paciente/davi/atendimento")
	must(t, p.Locator("#texto").Fill("Selante no 46"))
	tem(t, p, ".leitura", "46, selante feito")
	tem(t, p, ".leitura", "Plano de selantes, 1 de 4")
}

// Marcar direto no odontograma, sem escrever um atendimento.
func TestMarcarNoDente(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#paciente/tiago", 390)
	clica(t, p, "#q3")
	clica(t, p, ".casa[data-dente='38']")
	clica(t, p, "#feito")
	tem(t, p, ".salvo", "Marcado como feito")
	quantos(t, p, "[data-dente='38'] .dente .ausente", 2)
	quantos(t, p, "#outro", 0)
	clica(t, p, ".casa[data-dente='34']")
	clica(t, p, "#outro")
	must(t, p.Locator("dialog [value=oclusal]").Check())
	clica(t, p, "dialog footer button")
	quantos(t, p, "[data-dente='34'] .dente .restauracao.fazer", 1)
	tem(t, p, "main", "Ainda não enviado")
}

func TestProcurar(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#pacientes", 390)
	quantos(t, p, "tbody tr", 17)
	for escrito, n := range map[string]int{"celia": 1, "90000-0041": 1, "ROCHA": 1, "zé": 0, "": 17} {
		must(t, p.Locator("#procura").Fill(escrito))
		quantos(t, p, "tbody tr", n)
	}
	must(t, p.Locator("#procura").Fill("tiago"))
	clica(t, p, "tbody a")
	tem(t, p, "h1", "Tiago Nunes")
	tem(t, p, ".alerta", "Alergia a penicilina. Toma losartana todo dia.")
}
