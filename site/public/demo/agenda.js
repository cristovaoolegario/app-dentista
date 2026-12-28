// A semana no computador, o dia no celular, e os painéis para marcar, mudar e desmarcar.
import { almoco, desmarca, dia, horario, livres, marca, muda, paciente, porMarcar, proximaConsulta, retorno, retornoDe, chamou, situa } from './dados.js';
import { agora, comAno, curta, diaDoMes, hoje, hora, intervalo, maiusculaDoMes, nomeDoDia, porExtenso, semana, somaDias } from './datas.js';
import { e, icone } from './dom.js';
import { abreMensagem, textoDesmarcado, textoMarcado, textoMudou } from './mensagem.js';
import { caixinha, campo, desenho, escolha, escolhido, listaDe, painel, pessoas } from './pecas.js';
import { comecado, maiuscula, tabela, titulo } from './tratamentos.js';

const topo = 8 * 60; // a grade começa às 8:00
const semSessao = (c) => c.oque.split(',')[0];
const tratamentoDe = (c) => paciente(c.quem).tratamentos.find((t) => t.id === c.tratamento);
const duracao = (min) => ({ 30: '30 minutos', 45: '45 minutos', 60: '1 hora', 90: '1 hora e meia', 120: '2 horas' }[min] ?? `${min} minutos`);
const quando = (data, inicio) => `${maiuscula(nomeDoDia(data))}, ${porExtenso(data)}, ${hora(inicio)}`;
export const estadoDe = (c) => (c.atendido ? `atendid${paciente(c.quem).fim}` : { confirmou: 'confirmou', chegou: 'chegou', faltou: 'não veio' }[c.situacao] ?? '');

function bloco(c, mostrar) {
  const p = paciente(c.quem), estado = estadoDe(c);
  const classe = ['bloco', c.atendido && 'passou', c.situacao === 'faltou' && 'faltou', c === proximaConsulta() && 'agora'].filter(Boolean).join(' ');
  return e('button', { type: 'button', id: `bloco-${c.id}`, class: classe, vars: { inicio: c.inicio - topo, min: c.min }, on: { click: () => painelHorario(c.id, mostrar) }, 'aria-label': [hora(c.inicio), p.nome, c.oque, estado, p.atencao?.[0]].filter(Boolean).join(', ') },
    e('span', {}, e('strong', {}, hora(c.inicio)), ` ${p.nome}`), e('span', {}, semSessao(c)), p.atencao && c.min >= 60 && e('span', { class: 'etiqueta' }, p.atencao[0]));
}

function linhaDoDia(c, mostrar) {
  const p = paciente(c.quem), t = tratamentoDe(c), estado = estadoDe(c);
  return e('button', { type: 'button', id: `dia-${c.id}`, class: `cartao linha-do-dia${c === proximaConsulta() ? ' proxima' : ''}`, 'data-passou': String(Boolean(c.atendido)), on: { click: () => painelHorario(c.id, mostrar) } },
    e('strong', {}, hora(c.inicio)), e('span', { class: 'figura' }, t && desenho(t)),
    e('span', { class: 'oque' }, e('strong', {}, p.nome + (p.idade < 14 ? `, ${p.idade} anos` : '')), e('span', {}, c.oque + (estado ? `, ${estado}` : ''))),
    p.atencao && e('span', { class: 'etiqueta' }, p.alergia ? 'Alergia' : p.atencao[0]));
}

export function telaAgenda(pedido, mostrar) {
  const valido = /^\d{4}-\d{2}-\d{2}$/.test(pedido ?? '') && !Number.isNaN(Date.parse(pedido)) ? pedido : hoje;
  const dias = semana(valido), data = dias.includes(valido) ? valido : dias[0];
  const doDia = dia(data), n = dias.reduce((t, d) => t + dia(d).length, 0);
  const ir = (d, rotulo, seta) => e('a', { class: 'botao quadrado', href: `#agenda/${d}`, 'aria-label': rotulo }, icone(seta));
  const pessoasNo = (k) => (k ? `${k} paciente${k > 1 ? 's' : ''}` : 'Nenhum paciente');
  const marcar = () => painelMarcar({ data }, mostrar);
  const manha = doDia.filter((c) => c.inicio < almoco[1]), tarde = doDia.filter((c) => c.inicio >= almoco[1]);
  return {
    aba: 'agenda', titulo: intervalo(dias[0], dias[4]), tituloCelular: maiusculaDoMes(data),
    sub: `${pessoasNo(n)} nesta semana.`, subCelular: `${pessoasNo(doDia.length)} na ${nomeDoDia(data)}`,
    botoes: e('div', { class: 'botoes so-pc' }, e('a', { class: 'botao', href: `#agenda/${hoje}` }, 'Hoje'), ir(somaDias(dias[0], -7), 'Semana anterior', 'volta'), ir(somaDias(dias[0], 7), 'Semana seguinte', 'segue'),
      e('button', { type: 'button', class: 'botao principal', id: 'marcar', on: { click: marcar } }, 'Marcar horário')),
    faixa: e('nav', { class: 'faixa so-celular', 'aria-label': 'Dias da semana' }, ir(somaDias(dias[0], -7), 'Semana anterior', 'volta'),
      dias.map((d) => e('a', { href: `#agenda/${d}`, 'aria-current': d === data ? 'date' : null }, e('span', {}, nomeDoDia(d).slice(0, 3)), e('strong', {}, diaDoMes(d)))), ir(somaDias(dias[0], 7), 'Semana seguinte', 'segue')),
    corpo: [
      e('section', { class: 'cartao semana so-pc', 'aria-label': 'Semana' },
        e('div', { class: 'dias' }, e('span'), dias.map((d) => e('h2', { 'data-hoje': String(d === hoje) }, `${maiuscula(nomeDoDia(d).slice(0, 3))}, ${diaDoMes(d)}`))),
        e('div', { class: 'grade' }, e('div', { class: 'horas', 'aria-hidden': 'true' }, [9, 10, 11, 12, 13, 14, 15, 16, 17].map((h) => e('span', { vars: { inicio: h * 60 - topo } }, `${h}:00`))),
          dias.map((d) => e('div', { class: 'coluna' }, e('span', { class: 'almoco', vars: { inicio: almoco[0] - topo, min: almoco[1] - almoco[0] } }, 'Almoço'),
            d === hoje && e('span', { class: 'ponteiro', vars: { inicio: agora - topo } }), dia(d).map((c) => bloco(c, mostrar)))))),
      e('section', { class: 'do-dia so-celular', 'aria-label': comAno(data) }, manha.map((c) => linhaDoDia(c, mostrar)),
        e('p', { class: 'intervalo' }, 'Almoço, das 12:00 às 14:00'), tarde.map((c) => linhaDoDia(c, mostrar)),
        e('button', { type: 'button', class: 'botao principal', id: 'marcar-celular', on: { click: marcar } }, 'Marcar horário')),
    ],
  };
}

export function painelHorario(cid, mostrar) {
  const c = horario(cid), p = paciente(c.quem), t = tratamentoDe(c), ultimo = p.atendimentos[0];
  const abreDepois = (f) => { d.close(); f(); };
  const d = painel({
    titulo: p.nome, sub: `${p.idade} anos, ${p.fone}`, acao: c.atendido && !c.registrado ? 'Registrar atendimento' : 'Abrir a ficha',
    aoUsar: () => { location.hash = `#paciente/${p.id}${c.atendido && !c.registrado ? '/atendimento' : ''}`; },
    corpo: [
      e('div', { class: 'resumo' }, t && e('span', { class: 'figura' }, desenho(t)), e('p', {}, e('strong', {}, c.oque), e('span', {}, `${maiuscula(nomeDoDia(c.data))}, ${hora(c.inicio)} às ${hora(c.inicio + c.min)}${c.atendido ? `, atendid${p.fim}` : ''}`))),
      p.atencao && e('p', { class: 'alerta' }, icone('atencao'), e('strong', {}, p.atencao[0])),
      !c.atendido && e('div', { id: 'situacao' }, escolha('Situação', 'situacao', [['marcado', 'Marcado'], ['confirmou', 'Confirmou'], ['chegou', 'Chegou'], ['faltou', 'Não veio']], c.situacao),
        e('p', { class: 'dica' }, 'Quem não veio vai para Retornos, para você chamar de novo.')),
      ultimo && e('div', {}, e('strong', {}, `Na última vez, em ${curta(ultimo.data)}`), e('p', {}, p.ultima ?? ultimo.texto)),
      !c.atendido && e('div', { class: 'botoes separados' }, e('button', { type: 'button', class: 'botao', id: 'p-mudar', on: { click: () => abreDepois(() => painelMudar(cid, mostrar)) } }, 'Mudar horário'),
        e('button', { type: 'button', class: 'botao texto', id: 'p-desmarcar', on: { click: () => abreDepois(() => painelDesmarcar(cid, mostrar)) } }, 'Desmarcar')),
    ],
  });
  d.querySelector('#situacao')?.addEventListener('change', (ev) => { situa(cid, ev.target.value); mostrar(); });
}

// Os horários livres da semana, em botões. `min()` diz o tempo pedido e `aoEscolher` recebe [data, inicio].
function escolheHorario({ comeca, min, menos, aoEscolher }) {
  let base = semana(comeca < hoje ? hoje : comeca)[0], atual;
  const caixa = e('fieldset', { class: 'horarios' });
  const refaz = (mantem) => {
    const dias = semana(base).map((d) => [d, livres(d, min(), menos)]).filter(([, h]) => h.length);
    if (!mantem || !dias.some(([d, h]) => atual?.[0] === d && h.includes(atual[1]))) atual = null;
    const pula = (n, rotulo) => e('button', { type: 'button', class: 'botao texto', id: `semana${n}`, on: { click: () => { base = somaDias(base, n); refaz(true); document.getElementById(`semana${n}`)?.focus(); } } }, rotulo);
    caixa.replaceChildren(e('legend', {}, `Horários com ${duracao(min())} livre${[60, 90].includes(min()) ? '' : 's'}`), e('p', { class: 'dica' }, `Semana de ${intervalo(semana(base)[0], semana(base)[4])}`),
      ...dias.map(([d, horas]) => e('div', {}, e('p', { class: 'dica' }, `${maiuscula(nomeDoDia(d))}, ${diaDoMes(d)}`), e('div', { class: 'horas-livres' }, horas.map((h) =>
        e('label', {}, e('input', { type: 'radio', name: 'horario', value: `${d} ${h}`, 'aria-label': `${nomeDoDia(d)}, ${porExtenso(d)}, ${hora(h)}`, checked: atual?.[0] === d && atual[1] === h, on: { change: () => { atual = [d, h]; aoEscolher(atual); } } }), hora(h)))))),
      ...(dias.length ? [] : [e('p', {}, 'Nenhum horário livre nesta semana.')]),
      e('div', { class: 'botoes' }, base > hoje && pula(-7, 'Semana anterior'), pula(7, 'Ver outra semana')));
    aoEscolher(atual);
  };
  refaz();
  return { caixa, refaz, valor: () => atual };
}

const outras = [['Limpeza', 60], ['Avaliação', 60], ['Revisão', 60], ['Manutenção do aparelho', 60]];

export function painelMarcar({ quem = 'helena', data = hoje, rid }, mostrar) {
  const r = rid && retorno(rid);
  const quemEh = listaDe('p-quem', pessoas(), r?.quem ?? quem);
  const oque = e('fieldset', { class: 'oque-fazer' }), whats = caixinha('p-whats', 'Abrir a confirmação no WhatsApp depois', true);
  let opcoes = [];
  const outra = () => (r && !r.tratamento && r.quem === quemEh.value && !outras.some(([n]) => n === r.motivo) ? [[r.motivo, 60], ...outras] : outras);
  const escolhida = () => {
    const i = oque.querySelector('[name=oque]:checked')?.value;
    if (i !== 'outra') return opcoes[i];
    const [nome, min] = outra()[oque.querySelector('select').value];
    return { oque: nome, min };
  };
  const montaOpcoes = () => {
    const p = paciente(quemEh.value);
    opcoes = porMarcar(p).map((t) => ({ t, oque: comecado(t) ? `${titulo(t)}, sessão ${t.sessoes.feitas + 1}` : titulo(t), min: tabela[t.tipo].min, tratamento: t.id }));
    const preferida = r?.quem === p.id ? opcoes.findIndex((o) => o.tratamento === r.tratamento) : 0, usaOutra = !opcoes[preferida];
    const motivo = Math.max(0, outra().findIndex(([n]) => n === (r?.quem === p.id ? r.motivo : retornoDe(p.id)?.motivo)));
    oque.replaceChildren(e('legend', {}, 'O que vai fazer'), ...opcoes.map((o, i) => e('label', { class: 'resposta' }, e('input', { type: 'radio', name: 'oque', value: String(i), checked: i === preferida }), desenho(o.t),
      e('span', { class: 'oque' }, e('strong', {}, o.oque), e('span', {}, `Do plano del${p.fim === 'o' ? 'e' : 'a'}, ${duracao(o.min)}`)))),
    e('label', { class: 'resposta' }, e('input', { type: 'radio', name: 'oque', value: 'outra', checked: usaOutra }), e('span', { class: 'oque' }, e('strong', {}, 'Outra coisa'), e('span', {}, 'Limpeza, avaliação, revisão'))),
    campo('O quê', listaDe('p-outra', outra().map(([n], i) => [String(i), n]), String(motivo))));
    atualiza();
  };
  const atualiza = () => { oque.querySelector('.campo').hidden = oque.querySelector('[name=oque]:checked')?.value !== 'outra'; };
  montaOpcoes();
  let d;
  const nomeia = (h) => { if (d) { d.botao.textContent = h ? `Marcar ${nomeDoDia(h[0])}${semana(hoje).includes(h[0]) ? '' : `, ${curta(h[0])}`}, ${hora(h[1])}` : 'Escolha um horário'; d.botao.disabled = !h; } };
  const horas = escolheHorario({ comeca: data, min: () => escolhida().min, aoEscolher: nomeia });
  quemEh.addEventListener('change', () => { montaOpcoes(); horas.refaz(true); });
  oque.addEventListener('change', () => { atualiza(); horas.refaz(true); });
  d = painel({
    titulo: 'Marcar horário', sub: 'O que está na agenda não aparece como livre.', acao: 'Escolha um horário',
    corpo: [campo('Paciente', quemEh), oque, horas.caixa, whats],
    aoUsar: () => {
      const h = horas.valor(), { t: _, ...feito } = escolhida();
      if (!h) return false;
      const cid = marca({ quem: quemEh.value, ...feito, data: h[0], inicio: h[1], retorno: r?.quem === quemEh.value ? rid : undefined });
      mostrar();
      if (whats.querySelector('input').checked) return () => avisa(cid, textoMarcado(horario(cid)), mostrar);
      return true;
    },
  });
  nomeia(null);
}

const avisa = (cid, texto, mostrar) => { const c = typeof cid === 'object' ? cid : horario(cid); abreMensagem({ quem: c.quem, titulo: `Avisar ${paciente(c.quem).nome}`, texto, aoEnviar: () => { chamou(); mostrar(); } }); };

function painelMudar(cid, mostrar) {
  const c = horario(cid), p = paciente(c.quem), whats = caixinha('p-whats', 'Abrir o aviso no WhatsApp depois', true);
  let d;
  const nomeia = (h) => { if (d) { d.botao.textContent = h ? `Mudar para ${nomeDoDia(h[0])}${semana(hoje).includes(h[0]) ? '' : `, ${curta(h[0])}`}, ${hora(h[1])}` : 'Escolha um horário'; d.botao.disabled = !h; } };
  const horas = escolheHorario({ comeca: c.data, min: () => c.min, menos: cid, aoEscolher: nomeia });
  d = painel({
    titulo: 'Mudar horário', sub: `${p.nome}, ${semSessao(c).toLowerCase()}`, acao: 'Escolha um horário',
    corpo: [e('p', { class: 'agora-esta' }, e('span', {}, 'Agora está em'), e('strong', {}, quando(c.data, c.inicio))), horas.caixa, whats],
    aoUsar: () => {
      const h = horas.valor();
      if (!h) return false;
      muda(cid, ...h);
      mostrar();
      return whats.querySelector('input').checked ? () => avisa(cid, textoMudou(horario(cid)), mostrar) : true;
    },
  });
  nomeia(null);
}

function painelDesmarcar(cid, mostrar) {
  const c = { ...horario(cid) }, p = paciente(c.quem), t = tratamentoDe(c);
  const voltar = caixinha('p-voltar', 'Colocar em Retornos para marcar de novo', true, t && comecado(t) ? `${titulo(t)} ainda não terminou` : null);
  const whats = caixinha('p-whats', 'Abrir o aviso no WhatsApp depois', true);
  const manter = e('button', { type: 'button', class: 'botao', on: { click: () => d.close() } }, 'Manter');
  const d = painel({
    titulo: `Desmarcar ${p.nome}`, sub: quando(c.data, c.inicio), acao: 'Desmarcar', extra: manter,
    corpo: [escolha('Quem desmarcou', 'quem', [['paciente', 'O paciente'], ['consultorio', 'O consultório']], 'consultorio'), voltar, whats],
    aoUsar: () => {
      desmarca(cid, voltar.querySelector('input').checked);
      mostrar();
      return whats.querySelector('input').checked ? () => avisa(c, textoDesmarcado(c), mostrar) : true;
    },
  });
  d.addEventListener('change', () => { if (escolhido(d, 'quem') === 'paciente') whats.querySelector('input').checked = false; }, { once: true });
}
