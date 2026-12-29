// A ficha: o odontograma e o que falta fazer. Cada mudança é um formulário normal, que volta a abrir a página.
import { deLeite, dente, direitaDoPaciente, inferior, nome, quadrante } from './dente.js';
import { marcas, pendentes } from './boca.js';
import { anotacao, dados, monta, nasceram, paraGuardar } from './dados-da-ficha.js';
import { completa, hora, quando } from './datas.js';
import { e } from './dom.js';
import { doPlano, abertos, situacaoDe } from './contas.js';
import { precoDe } from './dinheiro.js';
import { novoPlano, planoDe } from './enderecos.js';
import { desenho, legenda, linha, odontograma, painel, painelTratamento } from './pecas.js';
import { comecado, detalhe, feitoEm, frase, maiuscula, tipos, titulo } from './tratamentos.js';

const agora = monta(dados.marcas), chegada = monta(dados.primeiras), form = document.getElementById('marcar');
const situacoes = [['nao', 'A fazer'], ['sim', 'Feito aqui'], ['antes', 'Já estava assim']];
const falta = pendentes(agora);
// Um adulto que já era paciente em criança pode ter marcas em dentes de leite.
const temLeite = dados.crianca || dados.marcas.some((m) => deLeite(m.dente));

const inicial = dados.escolhido ?? (falta.find((t) => t.dente) ?? agora.tratamentos.find((t) => t.dente))?.dente ?? (agora.denticao === 'adulto' || agora.nascidos.includes(11) ? 11 : 51);
const vista = { dente: inicial, quadrante: quadrante(inicial), denticao: deLeite(inicial) && agora.denticao === 'adulto' ? 'leite' : agora.denticao, chegou: false };
const muda = (nova) => { Object.assign(vista, nova); mostrar(); };

let enviado = false;
addEventListener('pageshow', () => { enviado = false; });
function envia(dentes) {
  if (enviado) return;
  enviado = true;
  form.elements.mudancas.value = JSON.stringify({ dentes });
  form.submit();
}

const botao = (id, rotulo, faz, classe = '') => e('button', { type: 'button', id, class: `botao ${classe}`, on: { click: faz } }, rotulo);
const grupo = (rotulo, opcoes, atual, escolhe) => e('div', { class: 'denticao', role: 'group', 'aria-label': rotulo }, opcoes.map(([k, r]) =>
  e('button', { type: 'button', id: `v-${k}`, 'aria-pressed': String(k === atual), on: { click: () => escolhe(k) } }, r)));

// Tratar um permanente que não estava anotado na criança também diz que ele já nasceu.
const comNascido = (t) => [...nasceram(dados.crianca && !deLeite(t.dente) && !agora.nascidos.includes(t.dente) ? [t.dente] : []), paraGuardar(t)];

const novo = (n, tipo) => painelTratamento(agora, { dente: n, tipo, feito: false }, { sub: `Na ficha de ${dados.nome}`, situacoes, acao: 'Salvar', usar: (m) => envia(comNascido(m)) });

function corrige(t) {
  const semEste = { ...agora, tratamentos: agora.tratamentos.filter((x) => x !== t) }; // um dente extraído ainda se pode corrigir
  painelTratamento(semEste, t, {
    sub: `Na ficha de ${dados.nome}`, situacoes, acao: 'Salvar', rotuloTirar: 'Tirar do odontograma',
    usar: (m) => envia(comNascido({ id: t.id, sessoes: t.sessoes, ...m })), tirar: () => envia([paraGuardar(t, { tirar: true })]),
  });
}

// Marca vários dentes de uma vez: os que faltam, no adulto, ou os que já nasceram, na criança.
function varios() {
  const tipo = dados.crianca ? 'nasceu' : 'ausente', antes = dados.crianca ? agora.nascidos : agora.ausentes;
  const extraidos = agora.tratamentos.filter((t) => t.tipo === 'extracao' && t.feito).map((t) => t.dente);
  const d = painel({
    titulo: dados.crianca ? 'Dentes que já nasceram' : 'Dentes ausentes', sub: dados.crianca ? 'Só os permanentes' : 'Marque todos os que faltam', acao: 'Salvar',
    corpo: [1, 2, 4, 3].map((q) => {
      const n = Array.from({ length: dados.crianca ? 7 : 8 }, (_, i) => q * 10 + i + 1).filter((x) => !extraidos.includes(x));
      return e('fieldset', {}, e('legend', {}, `${inferior(q * 10) ? 'Inferior' : 'Superior'} ${direitaDoPaciente(q * 10) ? 'direito' : 'esquerdo'}`),
        e('div', { class: 'opcoes' }, n.map((x) => e('label', { class: 'opcao' }, e('input', { type: 'checkbox', name: 'dente', value: x, checked: antes.includes(x), 'aria-label': `${x}, ${nome(x)}` }), x))));
    }),
    aoUsar: () => {
      const agoraSim = [...d.querySelectorAll('[name=dente]:checked')].map((x) => Number(x.value));
      const mudou = [
        ...agoraSim.filter((n) => !antes.includes(n)).map((n) => ({ tipo, dente: n, estado: 'veio' })),
        ...antes.filter((n) => !deLeite(n) && !agoraSim.includes(n) && !extraidos.includes(n)).map((n) => paraGuardar(anotacao(tipo, n), { tirar: true })),
      ];
      if (mudou.length) envia(mudou);
    },
  });
}

function doDente(p, n) {
  const ts = p.tratamentos.filter((t) => t.dente === n), porFazer = ts.find((t) => !t.feito), ausente = p.ausentes.includes(n);
  const extraido = ts.some((t) => t.tipo === 'extracao' && t.feito);
  // O permanente que toma este lugar e ainda não nasceu; nos molares, é o próprio.
  const permanente = !p.nascidos ? 0 : deLeite(n) ? (p.nascidos.includes(n - 40) ? 0 : n - 40) : p.nascidos.includes(n) || ts.length ? 0 : n;
  const nasceu = !deLeite(n) && p.nascidos?.includes(n);
  const nota = ausente ? (deLeite(n) ? 'Já caiu.' : 'Dente ausente.') : permanente === n ? 'Ainda não nasceu.' : ts.length ? '' : 'Sem marcação.';
  return e('div', { class: 'detalhe' }, e('div', { class: 'figura' }, dente(n, marcas(p, n))),
    e('div', { class: 'oque', 'aria-live': 'polite' }, e('h3', {}, `${n}, ${nome(n)}`),
      ts.map((t) => e('p', { class: 'marca-do-dente' }, e('span', {}, frase(t)), !vista.chegou && e('button', { type: 'button', class: 'botao texto', id: `mudar-${t.id}`, 'aria-label': `Mudar ${titulo(t).toLowerCase()}`, on: { click: () => corrige(t) } }, 'Mudar'))),
      nota && e('p', {}, nota)),
    !vista.chegou && e('div', { class: 'botoes' },
      porFazer && botao('feito', `Marcar ${tipos[porFazer.tipo].nome} como feit${tipos[porFazer.tipo].fim}`, () => envia([paraGuardar({ ...porFazer, feito: true })])),
      permanente > 0 && botao('nasceu', `O ${permanente} nasceu`, () => envia(nasceram([permanente]))),
      !ausente && !extraido && permanente !== n && botao('novo', ts.length ? 'Outro tratamento' : 'Pôr um tratamento', () => novo(n, 'restauracao'), 'texto'),
      (ausente || extraido) && !deLeite(n) && !ts.some((t) => t.tipo === 'implante') && botao('implante', 'Pôr um implante', () => novo(n, 'implante'), 'texto'),
      ausente && botao('presente', deLeite(n) ? 'Ainda não caiu' : 'Não está ausente', () => envia([paraGuardar(anotacao('ausente', n), { tirar: true })]), 'texto'),
      !ausente && !extraido && permanente !== n && !ts.length && botao('ausente', deLeite(n) ? `O ${n} caiu` : 'Está ausente', () => envia([{ tipo: 'ausente', dente: n, estado: 'veio' }]), 'texto'),
      nasceu && !ts.length && !ausente && botao('por-nascer', 'Ainda não nasceu', () => envia([paraGuardar(anotacao('nasceu', n), { tirar: true })]), 'texto')));
}

function mostrar() {
  const foco = document.activeElement, alvo = foco?.id ? `#${CSS.escape(foco.id)}` : foco?.dataset?.dente ? `[data-dente="${foco.dataset.dente}"]` : null;
  const p = vista.chegou ? chegada : agora;
  document.getElementById('boca').replaceChildren(...[
    e('div', { class: 'titulo' }, e('h2', {}, 'Odontograma'), legenda(),
      dados.marcas.length > 0 && grupo('Quando', [['agora', 'Agora'], ['chegou', 'Como chegou']], vista.chegou ? 'chegou' : 'agora', (k) => muda({ chegou: k === 'chegou' })),
      temLeite && grupo('Dentição', [['leite', 'De leite'], ['mista', 'Mista'], ['adulto', 'Adulto']], vista.denticao, (denticao) => muda({ denticao }))),
    vista.chegou && e('p', { class: 'nota' }, `Como a boca estava em ${completa(dados.primeiroDia)}, o primeiro dia anotado. O que se fez depois não muda este desenho.`),
    ...odontograma(p, {
      denticao: vista.denticao, escolhido: vista.dente, quadrante: vista.quadrante,
      escolher: (n) => muda({ dente: n, quadrante: quadrante(n) }), verQuadrante: (q) => muda({ quadrante: q }),
    }),
    doDente(p, vista.dente),
    !vista.chegou && e('p', { class: 'ver' }, botao('varios', dados.crianca ? 'Marcar os que já nasceram' : 'Marcar os dentes ausentes', varios, 'texto')),
  ].filter(Boolean));
  if (alvo) document.querySelector(alvo)?.focus({ preventScroll: true });
}

const plano = doPlano(agora), soltos = falta.filter((t) => t.preco === undefined), feitos = plano.filter((t) => t.feito).length;
document.getElementById('plano').replaceChildren(...(plano.length ? [
  e('div', { class: 'titulo' }, e('h2', {}, 'Plano de tratamento'), e('span', {}, agora.aberto ? { novo: 'Ainda não enviado', enviado: 'Esperando resposta' }[agora.aberto.estado] : abertos(plano).length ? `${feitos} de ${plano.length} feitos` : 'Terminado')),
  ...plano.map((t) => linha(e('span', { class: 'figura' }, desenho(t)), titulo(t), t.feito ? maiuscula(feitoEm(t)) : situacaoDe(agora, t, dados.marcados?.[t.id]), e('strong', { class: 'preco' }, precoDe(t.preco)))),
  e('p', { class: 'ver' }, e('a', { class: 'botao texto', href: planoDe(dados.id) }, 'Ver o plano'))] : []));
document.getElementById('plano').hidden = !plano.length;
document.getElementById('fazer').hidden = plano.length > 0 && !soltos.length;
document.getElementById('fazer').replaceChildren(
  e('div', { class: 'titulo' }, e('h2', {}, plano.length ? 'A fazer, fora do plano' : 'A fazer'), soltos.length > 1 && e('span', {}, `${soltos.length} tratamentos`)),
  ...(soltos.length ? soltos.map((t) => linha(e('span', { class: 'figura' }, desenho(t)), titulo(t),
    [comecado(t) ? `${t.sessoes.feitas} de ${t.sessoes.total} sessões` : detalhe(t), dados.marcados?.[t.id] ? `marcad${tipos[t.tipo].fim} para ${quando(dados.marcados[t.id].data).replace(/^em /, 'dia ')} às ${hora(dados.marcados[t.id].inicio)}` : `anotado ${quando(t.anotado)}`].filter(Boolean).map((s, i) => (i ? s : maiuscula(s))).join(', ')))
    : [e('p', { class: 'vazio' }, 'Nada a fazer por agora.')]),
  ...(agora.aberto ? [] : [e('p', { class: 'ver' }, e('a', { class: 'botao texto', href: novoPlano(dados.id) }, 'Fazer um plano'))]));
mostrar();
