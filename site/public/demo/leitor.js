// Lê o que o dentista escreveu e diz o que muda na ficha. São regras fixas:
// na dúvida, pergunta ou deixa a frase só no texto do atendimento.
import { dataValida, hoje, mesesSemAcento, somaDias, somaMeses } from './datas.js';
import { nomesDasFaces } from './tratamentos.js';

// Tira os acentos sem mudar o tamanho, para as posições servirem no texto original.
const simples = (s) => Array.from(s, (c) => {
  const r = c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return r.length === c.length ? r : c;
}).join('');

const numeros = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, doze: 12, quinze: 15, vinte: 20, trinta: 30 };
const quantos = `(\\d{1,3}|${Object.keys(numeros).join('|')})`;

// A ordem decide quando duas regras começam no mesmo lugar.
const regras = [
  ['sessao', /\b(?:segunda|2[aª]) sessao\b/g, 2],
  ['sessao', /\b(?:terceira|3[aª]) sessao\b/g, 3],
  ['comeco', /\b(?:comec(?:ei|o|amos)|inici(?:ei|o|amos)|(?:primeira|1[aª]) sessao)\b/g],
  ['depois', /\b(?:fic(?:ou|a|am|aram) para|deix(?:ei|amos) para|pendentes?|(?:a|por) fazer)\b/g],
  ['falta', /\b(?:falt(?:a|am|ou|aram)|precisa(?:m|ra|rao)?|vou|vamos|planej\w*|indiquei|indicad[ao]s?|agendei|marquei|marcar|fazer)\b/g],
  ['feito', /\b(?:fiz|fizemos|termin(?:ei|amos)|fech(?:ei|amos)|conclui(?:mos)?|finaliz(?:ei|amos)|trat(?:ei|amos))\b/g],
  ['trata', /\brestaur(?:ei|amos)\b/g, 'restauracao', true],
  ['trata', /\brestaurar\b/g, 'restauracao', false],
  ['trata', /\brestaurac(?:ao|oes)\b/g, 'restauracao'],
  ['trata', /\b(?:canal|canais|endodontia)\b/g, 'canal'],
  ['trata', /\bcoroas?\b/g, 'coroa'],
  ['trata', /\b(?:extrai(?:mos)?|arranquei|(?:tirei|removi)(?= (?:os? )?(?:dentes? |sisos? )*(?:[1-8][1-8]\b|dente|siso)))\b/g, 'extracao', true],
  ['trata', /\bextrair\b/g, 'extracao', false],
  ['trata', /\b(?:extrac(?:ao|oes)|exodontias?)\b/g, 'extracao'],
  ['trata', /\bimplant(?:ei|amos)\b/g, 'implante', true],
  ['trata', /\bimplantes?\b/g, 'implante'],
  ['trata', /\bsel(?:ei|amos)\b/g, 'selante', true],
  ['trata', /\bselantes?\b/g, 'selante'],
  ['trata', /\b(?:limpezas?|profilaxia)\b/g, 'limpeza'],
  ['material', /\b(?:resina|ionomero|amalgama|porcelana|ceramica|zirconia)\b/g],
  ['face', /\boclus(?:al|ais|o(?=-))|\bincisal\b/g, 'oclusal'],
  ['face', /\bmesi(?:al|ais|o(?=-))/g, 'mesial'],
  ['face', /\bdist(?:al|ais|o(?=-))/g, 'distal'],
  ['face', /\bvestibul(?:ar|ares|o(?=-))/g, 'vestibular'],
  ['face', /\blingu(?:al|ais|o(?=-))|\bpalatinas?\b/g, 'lingual'],
];
const materiais = { resina: 'Resina', ionomero: 'Ionômero', amalgama: 'Amálgama', porcelana: 'Porcelana', ceramica: 'Cerâmica', zirconia: 'Zircônia' };

// Um número só é dente se existir na boca e não for prazo, hora, data, dose, lima ou preço.
const numeroDeDente = /(?<![\d/:.,$-])(?<!\b(?:dia|as|lima|cor|por|r\$) )(?:[1-4][1-8]|[5-8][1-5])\b(?![/:.,-]?\d)(?!\s*(?:dias?|semanas?|mes|meses|anos?|min|minutos?|h|hs|horas?|mg|ml|mm|cm|%|x|vezes|reais|sess(?:ao|oes)|tubetes?|graus|gotas|comprimidos?)(?!\w))/g;
const siglaDeFaces = /\b(?:MOD|MO|OD|OM|DO)\b/g; // só em maiúsculas

const lugar = /\b(?:dentes?|sisos?|molar(?:es)?|pre-?molar(?:es)?|caninos?|incisivos?|de baixo|de cima|do fundo|da frente|doendo|do lado)\b/;
const nega = /\b(?:nao|nem|sem|fratur\w*|trinc\w*|quebr\w*|queda|dor|ajust\w*|avali\w*|examin\w*|radiografia|raio-x)\s+(?:[\w-]+\s+){0,3}$/;
const negaVerbo = /\b(?:nao|nem)\s+(?:\w+\s+)?$/;

function pecas(original, texto) {
  const achadas = [];
  const junta = (p) => { if (!achadas.some((o) => p.i < o.fim && o.i < p.fim)) achadas.push(p); };
  for (const [classe, re, valor, passado] of regras) {
    for (const m of texto.matchAll(re)) junta({ classe, valor: valor ?? m[0], passado, i: m.index, fim: m.index + m[0].length });
  }
  for (const m of texto.matchAll(numeroDeDente)) junta({ classe: 'dente', valor: Number(m[0]), i: m.index, fim: m.index + 2 });
  for (const m of original.matchAll(siglaDeFaces)) {
    // "DO" em letras maiúsculas também é a preposição de uma frase gritada.
    if (m[0] === 'DO' && original === original.toUpperCase()) continue;
    for (const [k, letra] of [...m[0]].entries()) {
      junta({ classe: 'face', valor: { M: 'mesial', O: 'oclusal', D: 'distal' }[letra], i: m.index + k, fim: m.index + k + 1 });
    }
  }
  return achadas.sort((a, b) => a.i - b.i);
}

// Divide sem partir "1,5" nem "12.04", e guarda onde cada parte começa.
function divide(s, inicio, separador) {
  const partes = [];
  let i = 0;
  for (const m of [...s.matchAll(separador), { index: s.length, 0: '' }]) {
    const parte = s.slice(i, m.index), margem = parte.length - parte.trimStart().length;
    if (parte.trim()) partes.push({ i: inicio + i + margem, fim: inicio + i + parte.trimEnd().length });
    i = m.index + m[0].length;
  }
  return partes;
}

function prazo(texto) {
  const n = (s) => numeros[s] ?? Number(s);
  let m = texto.match(new RegExp(`\\b(?:em|daqui a|daqui|dentro de|apos|a cada) ${quantos} (dias?|semanas?|mes|meses|anos?)\\b`));
  if (m) {
    const q = n(m[1]), unidade = m[2][0];
    if (q < 1 || (unidade === 'a' ? q > 3 : unidade === 'm' ? q > 36 : q > 400)) return null;
    const data = unidade === 'd' ? somaDias(hoje, q) : unidade === 's' ? somaDias(hoje, 7 * q) : somaMeses(hoje, unidade === 'm' ? q : 12 * q);
    return { data, m };
  }
  for (const [re, data] of [
    [/\bamanha\b/, () => somaDias(hoje, 1)],
    [/\b(?:n?a )?(?:semana que vem|proxima semana)\b/, () => somaDias(hoje, 7)],
    [/\b(?:n?o )?(?:mes que vem|proximo mes)\b/, () => somaMeses(hoje, 1)],
    [/\b(?:n?o )?(?:ano que vem|proximo ano)\b/, () => somaMeses(hoje, 12)],
  ]) {
    m = texto.match(re);
    if (m) return { data: data(), m, vago: true };
  }
  const [ano, mes] = hoje.split('-').map(Number);
  m = texto.match(new RegExp(`\\b(\\d{1,2})(?:/(\\d{1,2})| de (${mesesSemAcento.join('|')}))(?:(?:/| de )(\\d{4}))?\\b`));
  if (m) {
    const qual = m[2] ? Number(m[2]) : mesesSemAcento.indexOf(m[3]) + 1;
    let data = dataValida(m[4] ? Number(m[4]) : ano, qual, Number(m[1]));
    if (data && data <= hoje && !m[4]) data = dataValida(ano + 1, qual, Number(m[1]));
    return data > hoje ? { data, m } : null;
  }
  m = texto.match(/\bdia (\d{1,2})\b/);
  if (m) {
    for (let k = 0; k < 3; k++) {
      const data = dataValida(ano + Math.floor((mes - 1 + k) / 12), ((mes - 1 + k) % 12) + 1, Number(m[1]));
      if (data > hoje) return { data, m };
    }
  }
  return null;
}

const volta = /(?<!\b(?:em|de|deu|a) )\b(?:volta|voltar|retorn[ao]|retornar|rever|revisao|reavaliar|reavaliacao|ver de novo)\b/;

// Junta cada tratamento aos dentes, faces e material de uma frase.
function grupos(lista, texto) {
  const todos = [], limpezas = [];
  let feito = true, comecou = false, g;
  const novo = (extra) => { g = { tipos: [], herda: [], dentes: [], faces: [], pecas: [], feito, ...extra }; todos.push(g); };
  const herdados = () => (g.tipos.length ? g.tipos : g.herda);
  novo();
  for (const p of lista) {
    const antes = texto.slice(texto.lastIndexOf(',', p.i) + 1, p.i);
    switch (p.classe) {
      case 'feito':
        feito = true;
        if (g.dentes.length && g.tipos.length) novo();
        g.feito = true;
        g.verbo = p;
        break;
      case 'falta':
        if (negaVerbo.test(antes)) { g.nulo = true; break; }
        feito = false;
        if (g.dentes.length) novo({ herda: herdados() });
        g.feito = false;
        break;
      case 'depois':
        g.feito = false;
        break;
      case 'comeco':
        comecou = true;
        break;
      case 'sessao':
        g.sessao = p.valor;
        break;
      case 'trata': {
        const nulo = (p.passado ? negaVerbo : nega).test(antes);
        if (p.passado !== undefined) feito = p.passado;
        if (p.valor === 'limpeza') {
          if (!nulo) limpezas.push({ tipo: 'limpeza', feito, pecas: [p] });
          continue; // não tem dente, por isso não entra no grupo
        }
        if (g.dentes.length && !g.denteAntes) novo();
        g.tipos.push(p.valor);
        g.feito = feito && !comecou;
        g.comecou = comecou;
        g.nulo ||= nulo;
        if (p.passado) g.verbo = p;
        comecou = false;
        break;
      }
      case 'dente':
        if (g.fechado || (g.denteAntes && g.tipos.length)) novo({ herda: herdados(), denteAntes: g.denteAntes, nulo: g.nulo, comecou: g.comecou, feito: g.feito && feito });
        if (!g.tipos.length && !g.herda.length) g.denteAntes = true;
        g.dentes.push(p.valor);
        break;
      case 'face':
        if (g.dentes.length && g.facesAntes) novo({ herda: herdados(), nulo: g.nulo });
        if (!g.dentes.length) g.facesAntes = true;
        else g.fechado = true;
        g.faces.push(p.valor);
        break;
      case 'material':
        g.material = materiais[p.valor];
        if (g.dentes.length) g.fechado = true;
        break;
    }
    g.pecas.push(p);
  }
  return { todos, limpezas };
}

// Devolve { tratamentos, limpeza, duvidas, retorno, soTexto }. `pendentes` são os
// tratamentos ainda por fazer desta pessoa, na ordem do plano.
export function ler(escrito, pendentes = []) {
  const original = escrito.normalize('NFC'), texto = simples(original);
  const tratamentos = new Map(), duvidas = [], usadas = [];
  let retorno = null;
  const usa = (...ps) => usadas.push(...ps);

  for (const f of divide(texto, 0, /[.;!?]+(?=\s|$)|\n+/g)) {
    const frase = texto.slice(f.i, f.fim);
    let lidas = pecas(original.slice(f.i, f.fim), frase);
    const cue = frase.match(volta), p = cue && !negaVerbo.test(frase.slice(0, cue.index)) && prazo(frase);
    if (p) {
      const corte = Math.min(cue.index, p.m.index);
      const motivo = lidas.filter((x) => x.i >= corte);
      lidas = lidas.filter((x) => x.i < corte);
      const tipo = motivo.find((x) => x.classe === 'trata')?.valor;
      retorno = { data: p.data, tipo, dente: tipo && tipo !== 'limpeza' ? motivo.find((x) => x.classe === 'dente')?.valor : undefined };
      if (p.vago) retorno.trecho = original.slice(f.i + p.m.index, f.i + p.m.index + p.m[0].length);
      usa({ i: f.i + cue.index, fim: f.i + cue.index + cue[0].length }, { i: f.i + p.m.index, fim: f.i + p.m.index + p.m[0].length });
    }
    const naFrase = (x) => ({ i: f.i + x.i, fim: f.i + x.fim });
    const { todos, limpezas } = grupos(lidas, frase);
    for (const l of limpezas) {
      if (!l.feito) continue;
      tratamentos.set('limpeza', { tipo: 'limpeza', feito: true });
      usa(...l.pecas.map(naFrase));
    }
    for (const g of todos) {
      if (g.nulo) continue;
      let quais = g.tipos.length ? g.tipos : g.herda;
      if (g.dentes.length) {
        for (const dente of new Set(g.dentes)) {
          let destes = quais;
          if (!destes.length && g.material) destes = ['restauracao'];
          if (!destes.length && g.verbo) destes = pendentes.filter((t) => t.dente === dente).slice(0, 1).map((t) => t.tipo);
          for (const tipo of destes) {
            const t = { tipo, dente, feito: g.feito };
            if (g.comecou) t.comecou = true;
            if (g.sessao) t.sessao = g.sessao;
            if (tipo === 'restauracao' && g.faces.length) t.faces = nomesDasFaces.filter((x) => g.faces.includes(x));
            if ((tipo === 'restauracao' || tipo === 'coroa') && g.material) t.material = g.material;
            const chave = `${tipo}-${dente}`;
            tratamentos.set(chave, { ...tratamentos.get(chave), ...t }); // dito em duas partes, soma
          }
          if (destes.length) usa(...g.pecas.map(naFrase));
        }
        continue;
      }
      // Fez alguma coisa num dente, mas não disse em qual.
      const semDente = g.pecas.find((x) => x.classe === 'trata');
      if (!g.feito || (!semDente && !(g.verbo && lugar.test(frase)))) continue;
      const base = g.verbo ?? semDente, ate = frase.indexOf(',', base.fim);
      let i = g.verbo && !g.verbo.passado ? base.fim : base.i;
      while (frase[i] === ' ') i++;
      duvidas.push({ tipo: quais[0], certa: Boolean(g.verbo), trecho: original.slice(f.i + i, f.i + (ate < 0 ? frase.length : ate)).trim(), peca: naFrase(base) });
    }
  }

  // "A restauração ficou boa", depois de dizer o dente, não é uma dúvida.
  const lidos = [...tratamentos.values()];
  const reais = duvidas.filter((d) => d.certa || !lidos.some((t) => t.tipo === d.tipo));
  usa(...reais.map((d) => d.peca));
  const soTexto = [];
  for (const f of divide(texto, 0, /[.;!?]+(?=\s|$)|\n+/g)) {
    for (const c of divide(texto.slice(f.i, f.fim), f.i, /,(?!\d)/g)) {
      if (!usadas.some((u) => u.i < c.fim && c.i < u.fim)) soTexto.push(original.slice(c.i, c.fim));
    }
  }
  return { tratamentos: lidos, duvidas: reais.map(({ tipo, trecho }) => ({ tipo, trecho })), retorno, soTexto };
}
