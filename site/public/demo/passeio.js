// O passeio guiado: uma barra no topo que diz o que fazer em cada passo.
// Anda sozinha quando a pessoa faz o que o passo pede, e espera quando ela vai ver outra coisa.
import { antesDoAviso, consulta, guardaRascunho, paciente, rascunho, recomeca, repoe, retornoDe } from './dados.js';
import { hoje } from './datas.js';
import { e } from './dom.js';
import { exemplosDe } from './exemplos.js';

const chave = 'ficha-do-dentista-passeio';
const enderecos = [null, 'hoje', 'paciente/helena/atendimento', 'paciente/helena', 'retornos', 'plano/tiago'];
const ultimo = enderecos.length - 1;

// `antes` é a demonstração como estava antes de salvar a Helena, para o passo 3 poder voltar ao 2.
let passeio = null;
try { passeio = JSON.parse(sessionStorage.getItem(chave)); } catch { /* sem armazenamento */ }
let abrir = false;

const frase = e('p', { 'aria-live': 'polite' }), botoes = e('div', { class: 'botoes' });
const barra = e('section', { id: 'passeio', 'aria-label': 'Passeio guiado' }, frase, botoes);
const mede = () => document.documentElement.style.setProperty('--passeio', `${barra.offsetHeight}px`);
new ResizeObserver(mede).observe(barra);

function guarda() {
  try {
    if (passeio) sessionStorage.setItem(chave, JSON.stringify(passeio));
    else sessionStorage.removeItem(chave);
  } catch { /* idem */ }
}

const aqui = () => location.hash.slice(1) || 'hoje';
const registrou = () => Boolean(consulta('helena')?.registrado);

function passaA(n) {
  if (n === 3 && passeio.passo === 2) passeio.antes = antesDoAviso();
  passeio.passo = n;
  if (n === 2 && !registrou() && !rascunho('helena')) guardaRascunho('helena', exemplosDe('helena')[0]);
  guarda();
}

function vai(endereco) {
  for (const d of document.querySelectorAll('dialog[open]')) d.close();
  if (aqui() === endereco) dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = `#${endereco}`;
}

function avanca() {
  const salvar = passeio.passo === 2 && !registrou() && document.getElementById('salvar');
  // Quem avança sem salvar vê a ficha mudar na mesma.
  if (salvar && !salvar.disabled) { for (const d of document.querySelectorAll('dialog[open]')) d.close(); salvar.click(); return; }
  passaA(passeio.passo + 1);
  abrir = passeio.passo === 4;
  vai(enderecos[passeio.passo]);
}

function recua() {
  const n = passeio.passo - 1;
  if (n === 2 && registrou() && passeio.antes) repoe(passeio.antes);
  passaA(n);
  abrir = n === 4;
  vai(enderecos[n]);
}

function sai() {
  passeio = null;
  guarda();
  vai('hoje');
}

function fala() {
  switch (passeio.passo) {
    case 1: return ['A Helena já saiu e falta registrar.', 'Toque em Registrar, na linha dela.'];
    case 2: return ['Conte o que você fez.', 'Mude o texto e veja a lista mudar junto. Depois, salve.'];
    case 3: {
      if (!registrou()) return ['O atendimento ainda não foi salvo.', 'Volte um passo para contar o que você fez.'];
      const feito = (dente) => paciente('helena').tratamentos.some((t) => t.dente === dente && t.tipo === 'restauracao' && t.feito);
      return ['A ficha se atualizou.', feito(36) && !feito(37) && retornoDe('helena')?.motivo === 'Revisão'
        ? 'O 36 ficou azul, o plano foi para 1 de 2 e a revisão entrou em Retornos.' : 'O que você salvou já está na ficha dela.'];
    }
    case 4: {
      if (document.querySelector('dialog[open] #p-mensagem')) return ['O Otávio passou da hora.', 'A mensagem já está escrita. Mude o que quiser. Na demonstração, ela não é enviada.'];
      const r = retornoDe('otavio');
      if (document.getElementById(`chamar-${r?.id}`) && r.mensagem !== hoje) return ['O Otávio passou da hora.', 'Toque em Chamar, na linha dele.'];
      return ['É assim que ninguém some.', 'Avance para ver um plano com parcelas.'];
    }
    default: return ['O plano do Tiago, parcela por parcela.', 'Receba uma parcela ou marque um tratamento como feito.'];
  }
}

const botao = (id, rotulo, classe, faz) => e('button', { type: 'button', id: `passeio-${id}`, class: `botao ${classe}`, on: { click: faz } }, rotulo);

// Redesenha a barra. Com um painel aberto, vai para dentro dele: fora, ninguém lhe chegaria.
export function atualizaPasseio() {
  if (!passeio) { barra.remove(); mede(); return; }
  const n = passeio.passo, fora = aqui() !== enderecos[n];
  const [forte, resto] = fora ? ['O passeio espera por você.', 'Olhe à vontade e volte quando quiser.'] : fala();
  const texto = `${n} de ${ultimo}. ${forte} ${resto}`;
  if (frase.textContent !== texto) frase.replaceChildren(e('strong', {}, `${n} de ${ultimo}. ${forte}`), ` ${resto}`);
  const sair = botao('sair', [e('span', { class: 'so-pc' }, 'Explorar sozinho'), e('span', { class: 'so-celular' }, 'Sair do passeio')], 'texto', sai);
  botoes.replaceChildren(...(fora ? [sair, botao('retoma', 'Voltar ao passeio', 'principal', () => vai(enderecos[n]))]
    : [n < ultimo && sair, n > 1 && botao('volta', 'Voltar', '', recua), n < ultimo ? botao('avanca', 'Avançar', 'principal', avanca) : botao('fim', 'Explorar sozinho', 'principal', sai)].filter(Boolean)));
  const painel = document.querySelector('dialog[open]');
  if (painel) { if (barra.parentNode !== painel) painel.append(barra); }
  else if (barra.parentNode !== document.body) document.body.prepend(barra);
  mede();
}

addEventListener('painel', atualizaPasseio);

// Antes de desenhar a tela: começa, termina ou acompanha a pessoa até ao passo a que ela chegou.
// Devolve o endereço da tela a mostrar, ou nada se a página vai recarregar.
export function acompanha(endereco, primeira) {
  if (endereco === 'passeio' || endereco === 'explorar') {
    if (endereco === 'passeio') recomeca();
    passeio = endereco === 'passeio' ? { passo: 1 } : null;
    guarda();
    history.replaceState(null, '', '#hoje');
    // As telas guardam o que estava escolhido: recarregar é a maneira certa de começar do zero.
    if (!primeira) { location.reload(); return null; }
    return 'hoje';
  }
  if (passeio && endereco !== enderecos[passeio.passo]) {
    const n = passeio.passo;
    if (endereco === enderecos[n + 1] && (n !== 2 || registrou())) passaA(n + 1);
    else if (endereco === enderecos[n - 1] && n !== 3) passaA(n - 1);
  }
  return endereco;
}

// Depois de desenhar: quem avançou para o passo 4 já encontra a mensagem aberta.
export function abrePasso() {
  if (abrir) document.getElementById(`chamar-${retornoDe('otavio')?.id}`)?.click();
  abrir = false;
}
