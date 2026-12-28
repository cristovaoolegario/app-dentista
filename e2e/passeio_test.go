//go:build e2e

package e2e

import (
	"strconv"
	"testing"

	pw "github.com/mxschmitt/playwright-go"
)

// O passeio inteiro, a fazer o que cada passo pede.
func TestPasseio(t *testing.T) {
	for _, width := range []int{320, 390, 1440} {
		t.Run(strconv.Itoa(width), func(t *testing.T) {
			t.Parallel()
			w := strconv.Itoa(width)
			p := open(t, "", width)
			passo := func(n int) {
				t.Helper()
				shot(t, p, "passeio-"+w+"-"+strconv.Itoa(n))
				// A barra não tapa o começo da tela nem alarga a página.
				got, err := p.Evaluate(`() => {
					const barra = document.getElementById("passeio").getBoundingClientRect(), painel = document.querySelector("dialog[open]");
					const topo = (painel ?? document.querySelector(".cabeca")).getBoundingClientRect().top;
					return barra.top === 0 && topo >= barra.bottom - 1 && barra.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth;
				}`)
				must(t, err)
				if got != true {
					t.Errorf("passo %d: a barra tapa a tela ou alarga a página", n)
				}
			}
			clica(t, p, ".abertura >> text=Fazer o passeio guiado")
			tem(t, p, "#passeio", "1 de 5. A Helena já saiu e falta registrar.")
			passo(1)
			clica(t, p, "main >> text=Registrar >> nth=-1")
			tem(t, p, "#passeio", "2 de 5. Conte o que você fez.")
			must(t, ver.Locator(p.Locator("#texto")).ToHaveValue(exemploDaHelena))
			passo(2)
			clica(t, p, "#salvar")
			tem(t, p, "#passeio", "3 de 5. A ficha se atualizou. O 36 ficou azul, o plano foi para 1 de 2 e a revisão entrou em Retornos.")
			passo(3)
			clica(t, p, "#passeio-avanca")
			tem(t, p, "dialog h2", "Chamar Otávio Reis")
			tem(t, p, "dialog #passeio", "4 de 5. O Otávio passou da hora. A mensagem já está escrita.")
			passo(4)
			clica(t, p, "dialog footer .principal")
			quantos(t, p, "dialog", 0)
			tem(t, p, "#passeio", "4 de 5. É assim que ninguém some.")
			clica(t, p, "#passeio-avanca")
			tem(t, p, "h1", "Plano de Tiago Nunes")
			tem(t, p, "#passeio", "5 de 5. O plano do Tiago, parcela por parcela.")
			passo(5)
			clica(t, p, "#receber-1")
			clica(t, p, "dialog footer .principal")
			quantos(t, p, ".etiqueta.paga", 2)
			clica(t, p, "#passeio-fim")
			tem(t, p, "h1", "Boa tarde")
			quantos(t, p, "#passeio", 0)
			_, err := p.Reload()
			must(t, err)
			tem(t, p, "h1", "Boa tarde")
			quantos(t, p, "#passeio", 0)
		})
	}
}

// Só com Avançar e Voltar, sem tocar em mais nada.
func TestPasseioSoAvancar(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#passeio", 1440)
	avanca := func(texto string) {
		t.Helper()
		clica(t, p, "#passeio-avanca")
		tem(t, p, "#passeio", texto)
	}
	volta := func(texto string) {
		t.Helper()
		clica(t, p, "#passeio-volta")
		tem(t, p, "#passeio", texto)
	}
	avanca("2 de 5")
	escreve(t, p, "#texto", exemploDaHelena+" Ficou bonito.")
	avanca("3 de 5. A ficha se atualizou. O 36 ficou azul")
	must(t, ver.Locator(p.Locator("h1")).ToBeFocused())
	avanca("4 de 5. O Otávio passou da hora. A mensagem já está escrita.")
	must(t, p.Keyboard().Press("Escape"))
	tem(t, p, "#passeio", "Toque em Chamar, na linha dele.")
	avanca("5 de 5")
	volta("4 de 5. O Otávio passou da hora. A mensagem já está escrita.")
	volta("3 de 5. A ficha se atualizou.")
	// Voltar ao passo 2 desfaz o que se salvou e devolve o texto.
	volta("2 de 5")
	must(t, ver.Locator(p.Locator("#texto")).ToHaveValue(exemploDaHelena+" Ficou bonito."))
	tem(t, p, "main", "36, restauração feita")
	volta("1 de 5")
	tem(t, p, "main", "Falta registrar")
	tem(t, p, "main", "Helena Prates")

	// Sem texto não há o que salvar: o passo 3 diz a verdade.
	avanca("2 de 5")
	escreve(t, p, "#texto", "")
	avanca("3 de 5. O atendimento ainda não foi salvo.")
	volta("2 de 5")
	must(t, ver.Locator(p.Locator("#texto")).ToHaveValue(exemploDaHelena))
	escreve(t, p, "#texto", "Conversei com ela.")
	avanca("3 de 5. A ficha se atualizou. O que você salvou já está na ficha dela.")
	clica(t, p, ".salvo >> text=Desfazer")
	tem(t, p, "#passeio", "3 de 5. O atendimento ainda não foi salvo.")
}

// Quem sai do caminho é esperado, e o passeio aguenta recarregar.
func TestPasseioEspera(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#passeio", 390)
	vai(t, p, "agenda")
	tem(t, p, "#passeio", "1 de 5. O passeio espera por você.")
	_, err := p.Reload()
	must(t, err)
	tem(t, p, "h1", "Março")
	clica(t, p, "#passeio-retoma")
	tem(t, p, "#passeio", "1 de 5. A Helena já saiu")
	clica(t, p, "#passeio-avanca")
	tem(t, p, "#passeio", "2 de 5")
	_, err = p.GoBack()
	must(t, err)
	tem(t, p, "#passeio", "1 de 5. A Helena já saiu")
	clica(t, p, "#passeio-sair")
	quantos(t, p, "#passeio", 0)

	// Recomeçar pelo rodapé de Hoje volta ao começo.
	vai(t, p, "paciente/helena/atendimento")
	escreve(t, p, "#texto", "Conversei com ela.")
	clica(t, p, "#salvar")
	vai(t, p, "hoje")
	clica(t, p, ".demo >> text=Fazer o passeio guiado")
	tem(t, p, "#passeio", "1 de 5. A Helena já saiu")
	tem(t, p, "main", "Falta registrar")
	naoTem(t, p, "main", "Tudo registrado.")
	// Explorar sozinho, vindo da apresentação, termina o passeio.
	vai(t, p, "explorar")
	quantos(t, p, "#passeio", 0)
	tem(t, p, "h1", "Boa tarde")
}

// Com o painel aberto, a barra tem de se alcançar pelo teclado e pelo toque.
func TestPasseioDentroDoPainel(t *testing.T) {
	t.Parallel()
	p := open(t, "demo/#passeio", 390)
	for range 3 {
		clica(t, p, "#passeio-avanca")
	}
	tem(t, p, "dialog h2", "Chamar Otávio Reis")
	got, err := p.Evaluate(`() => document.activeElement.closest("dialog") !== null && document.activeElement.closest("#passeio") === null`)
	must(t, err)
	if got != true {
		t.Error("o foco devia começar no painel, e não na barra")
	}
	must(t, p.Locator("#passeio-avanca").Focus())
	must(t, p.Keyboard().Press("Enter"))
	tem(t, p, "#passeio", "5 de 5")
	quantos(t, p, "dialog", 0)
	must(t, p.EmulateMedia(pw.PageEmulateMediaOptions{Media: pw.MediaPrint}))
	must(t, ver.Locator(p.Locator("#passeio")).ToBeHidden())
}
