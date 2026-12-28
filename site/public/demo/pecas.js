// Pedaços de tela usados em mais de um lugar.
import { dente, deLeite, direitaDoPaciente, existe, faces, inferior, nome } from '../static/dente.js';
import { marcas, presente } from './boca.js';
import { e, icone } from './dom.js';
import { comDente, comMaterial, lista, maiuscula, nomesDasFaces, tipos } from './tratamentos.js';

export const desenho = (t) => dente(t.dente ?? 11, [{ tipo: t.tipo, feito: Boolean(t.feito), faces: t.faces }]);
export const legenda = () => e('p', { class: 'legenda' }, e('span', { class: 'fazer' }, 'Vermelho, a fazer'), e('span', { class: 'feito' }, 'Azul, feito'));
export const linha = (imagem, forte, fraco, fim) => e('div', { class: 'linha' }, imagem, e('div', { class: 'oque' }, e('strong', {}, forte), fraco && e('span', {}, fraco)), fim);

const ate = (n) => Array.from({ length: n }, (_, i) => i + 1);

// Os quatro quadrantes, na ordem em que se veem: 1 e 2 em cima, 4 e 3 embaixo. Com
// `porNascer`, mostra também o próximo molar de cada lado, para se poder dizer que nasceu.
export function quadrantes(p, denticao) {
  const ultimo = p.porNascer ? Math.min(8, Math.max(5, ...p.nascidos.map((n) => n % 10)) + 1) : 0;
  return [1, 2, 4, 3].map((q) => {
    const n = denticao === 'leite' ? ate(5).map((d) => (q + 4) * 10 + d)
      : denticao === 'adulto' || !p.nascidos ? ate(8).map((d) => q * 10 + d)
        : ate(8).map((d) => (p.nascidos.includes(q * 10 + d) ? q * 10 + d : d < 6 ? (q + 4) * 10 + d : d <= ultimo ? q * 10 + d : 0)).filter(Boolean);
    return { q, dentes: q === 1 || q === 4 ? n.reverse() : n };
  });
}

const emTexto = (ms) => lista(ms.map((m) => (m.porNascer ? 'ainda não nasceu' : m.tipo === 'ausente' ? 'ausente' : `${tipos[m.tipo].nome} ${m.feito ? `feit${tipos[m.tipo].fim}` : 'a fazer'}`)));

// O odontograma. Com `escolher`, cada dente é um botão; sem, é só um desenho.
export function odontograma(p, { denticao = 'adulto', escolhido, quadrante, escolher, verQuadrante, so }) {
  const todos = quadrantes(p, denticao);
  const largura = Math.max(...todos.map((x) => x.dentes.length));
  const casa = (n) => {
    const ms = marcas(p, n), partes = [dente(n, ms), e('span', {}, n), !so && faces(n, ms)].filter(Boolean);
    const props = {
      class: ['casa', (so ? so.has(n) : ms.length) && 'com-marca', so && !so.has(n) && 'apagada', deLeite(n) && denticao !== 'leite' && 'de-leite'].filter(Boolean).join(' '),
      'data-dente': n,
    };
    if (inferior(n)) partes.reverse();
    if (!escolher) return e('div', { ...props, 'data-agora': n === escolhido }, partes);
    return e('button', {
      ...props, type: 'button', 'aria-pressed': String(n === escolhido),
      'aria-label': `${n}, ${nome(n)}${ms.length ? `: ${emTexto(ms)}` : ', sem marcação'}`, on: { click: () => escolher(n) },
    }, partes);
  };
  const arcada = (dois) => e('div', { class: `arcada de-${largura}` }, dois.map(({ q, dentes }) => e('div', { class: 'quadrante', 'data-q': q, 'data-aberto': q === quadrante }, dentes.map(casa))));
  const resumo = verQuadrante && e('div', { class: 'boca' }, todos.map(({ q, dentes }) => {
    const pontos = dentes.map((n) => marcas(p, n).find((m) => m.tipo !== 'ausente'));
    const faltam = dentes.filter((n) => marcas(p, n).some((m) => m.tipo !== 'ausente' && !m.feito)).length;
    return e('button', {
      type: 'button', id: `q${q}`, 'aria-pressed': String(q === quadrante), on: { click: () => verQuadrante(q) },
      'aria-label': `${q < 3 ? 'Superior' : 'Inferior'} ${direitaDoPaciente(q * 10) ? 'direito' : 'esquerdo'}, ${faltam || 'nenhum'} a fazer`,
    }, dentes.map((n, i) => e('i', { class: pontos[i] && (marcas(p, n).some((m) => !m.feito) ? 'fazer' : 'feito') })));
  }));
  return [
    resumo,
    e('div', { class: 'lados', 'aria-hidden': 'true' }, e('span', {}, 'Direita do paciente'), denticao === 'mista' && p.nascidos && e('span', {}, 'Os dentes menores são de leite'), e('span', {}, 'Esquerda do paciente')),
    e('div', { class: 'odontograma', role: escolher ? 'group' : 'img', 'aria-label': 'Odontograma' }, arcada(todos.slice(0, 2)), arcada(todos.slice(2))),
  ];
}

// Abre um painel por cima da tela: ao lado no computador, inteiro no celular.
// `aoUsar` devolve false para o painel continuar aberto, ou uma função para correr depois de fechar.
export function painel({ titulo, sub, corpo, acao, aoUsar, verde, extra }) {
  const origem = document.activeElement?.id;
  let depois;
  const botao = acao && e('button', { class: `botao principal${verde ? ' verde' : ''}` }, acao);
  const d = e('dialog', { class: 'painel', 'aria-labelledby': 'titulo-painel' },
    e('form', { novalidate: true, on: { submit: (ev) => { ev.preventDefault(); depois = aoUsar?.(); if (depois !== false) d.close(); } } },
      e('header', {}, e('div', {}, e('h2', { id: 'titulo-painel' }, titulo), e('p', {}, sub)),
        e('button', { type: 'button', class: 'fechar', 'aria-label': 'Fechar', on: { click: () => d.close() } }, icone('fechar'))),
      e('div', { class: 'campos' }, corpo),
      e('footer', {}, botao, extra)));
  // A tela por baixo pode ter sido redesenhada: devolve o foco a quem abriu, ou ao título.
  d.addEventListener('close', () => {
    d.remove();
    dispatchEvent(new Event('painel'));
    if (!document.activeElement || document.activeElement === document.body) (document.getElementById(origem) ?? document.querySelector('h1'))?.focus({ preventScroll: true });
    if (typeof depois === 'function') depois();
  });
  // Um painel que abre outro: o primeiro já fechou, mas ainda está na página.
  for (const x of document.querySelectorAll('dialog:not([open])')) x.remove();
  document.body.append(d);
  d.showModal();
  dispatchEvent(new Event('painel')); // o passeio muda-se para dentro dele
  d.botao = botao;
  return d;
}

export const campo = (rotulo, entrada) => e('label', { class: 'campo' }, rotulo, entrada);
export const caixinha = (id, rotulo, marcado, fraco) => e('label', { class: 'caixinha' }, e('input', { type: 'checkbox', id, checked: Boolean(marcado) }), e('span', {}, rotulo, fraco && e('small', {}, fraco)));
export const escolha = (rotulo, name, opcoes, atual) => e('fieldset', {}, e('legend', {}, rotulo), e('div', { class: 'opcoes' }, opcoes.map(([valor, r]) => opcao('radio', name, valor, r, valor === atual))));
export const listaDe = (id, opcoes, atual) => {
  const s = e('select', { id }, opcoes.map(([valor, r]) => e('option', { value: valor }, r)));
  s.value = atual;
  return s;
};
export const escolhido = (d, name) => d.querySelector(`[name=${name}]:checked`)?.value;
export const comNumero = (t) => e('span', { class: 'com-numero' }, desenho(t), e('span', {}, t.dente));
const opcao = (tipo, name, valor, rotulo, marcado) => e('label', { class: 'opcao' }, e('input', { type: tipo, name, value: valor, checked: Boolean(marcado) }), rotulo);

// Por que este dente não serve, ou nada se serve.
export function recusa(p, n, tipo) {
  if (!existe(n)) return 'Use o número do dente, de 11 a 48. Os de leite vão de 51 a 85.';
  if (tipo === 'implante') return deLeite(n) ? 'Dente de leite não leva implante.' : '';
  if (!presente(p, n)) return p.ausentes?.includes(n) || !(deLeite(n) || p.nascidos) ? `O ${n} está ausente nesta ficha.` : `O ${n} não está na boca, segundo esta ficha.`;
  return '';
}

// `situacoes` são as respostas possíveis: 'antes' é o que já estava assim quando a pessoa chegou.
const comuns = [['sim', 'Feito'], ['nao', 'A fazer']];
export function painelTratamento(p, m, { sub, usar, tirar, acao = 'Usar assim', rotuloTirar = 'Tirar esta mudança', situacoes = comuns }) {
  const atual = m.feito === 'antes' && situacoes.length > 2 ? 'antes' : m.feito ? 'sim' : 'nao';
  const rotuloFace = { oclusal: m.dente % 10 < 4 ? 'Incisal' : 'Oclusal' };
  const numero = e('input', { id: 'p-dente', inputmode: 'numeric', maxlength: 2, autocomplete: 'off', value: String(m.dente ?? ''), 'aria-describedby': 'p-erro' });
  const tipo = e('select', { id: 'p-tipo' }, comDente.map((k) => e('option', { value: k }, maiuscula(tipos[k].nome))));
  tipo.value = m.tipo;
  const material = e('input', { id: 'p-material', maxlength: 40, autocomplete: 'off', value: m.material ?? '' });
  const erro = e('p', { class: 'erro', id: 'p-erro', role: 'alert' });
  const quadrado = e('div', { class: 'quadrado' });
  const escolhaDeFaces = e('fieldset', { class: 'com-quadrado' }, e('legend', {}, 'Faces'), quadrado,
    e('div', { class: 'opcoes' }, nomesDasFaces.map((f) => opcao('checkbox', 'face', f, rotuloFace[f] ?? maiuscula(f), m.faces?.includes(f)))));
  const campoMaterial = campo('Material', material);
  const d = painel({ titulo: m.dente ? `${m.dente}, ${tipos[m.tipo].nome}` : 'Tratamento', sub, corpo: [
    e('div', { class: 'dois' }, campo('Dente', numero), campo('Tratamento', tipo)), erro, escolhaDeFaces,
    e('fieldset', {}, e('legend', {}, 'Situação'), e('div', { class: 'opcoes' }, situacoes.map(([valor, r]) => opcao('radio', 'feito', valor, r, valor === atual)))),
    campoMaterial,
    tirar && e('button', { type: 'button', class: 'botao texto', on: { click: () => { d.close(); tirar(); } } }, rotuloTirar),
  ], acao, aoUsar: () => {
    const n = Number(numero.value.trim());
    erro.textContent = recusa(p, n, tipo.value);
    numero.setAttribute('aria-invalid', String(Boolean(erro.textContent)));
    if (erro.textContent) { numero.focus(); return false; }
    const novo = { tipo: tipo.value, dente: n, feito: { sim: true, nao: false, antes: 'antes' }[escolhido(d, 'feito')] };
    if (novo.tipo === 'restauracao') novo.faces = marcadas();
    if (comMaterial.includes(novo.tipo)) novo.material = material.value.trim();
    usar(novo);
    return true;
  } });
  const marcadas = () => [...d.querySelectorAll('[name=face]:checked')].map((x) => x.value);
  const atualiza = () => {
    const n = Number(numero.value), feito = escolhido(d, 'feito') !== 'nao';
    escolhaDeFaces.hidden = tipo.value !== 'restauracao';
    campoMaterial.hidden = !comMaterial.includes(tipo.value);
    quadrado.replaceChildren(faces(existe(n) ? n : 36, marcadas().length ? [{ tipo: 'restauracao', feito, faces: marcadas() }] : []));
  };
  d.addEventListener('input', atualiza);
  atualiza();
}
