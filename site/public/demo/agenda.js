// A semana no computador, o dia no celular, e os painéis para marcar, mudar e desmarcar.
import { aberto, abre, almoco, desmarca, dia, fecha, horario, livres, marca, muda, ocupados, paciente, porMarcar, porRegistrar, proximaConsulta, real, retorno, retornoDe, chamou, situa, pessoas } from './dados.js';
import { agora, comAno, curta, diaDoMes, domingo, hoje, hora, intervalo, maiusculaDoMes, nomeDoDia, porExtenso, semana, somaDias } from './datas.js';
import { e, icone } from './dom.js';
import { daAgenda, doPaciente, paraRegistrar } from './enderecos.js';
import { bate } from './horarios.js';
import { abreMensagem, textoDesmarcado, textoMarcado, textoMudou } from './mensagem.js';
import { caixinha, campo, desenho, escolha, escolhido, listaDe, painel } from './pecas.js';
import { comecado, daTabela, maiuscula, outros, tabela, titulo } from './tratamentos.js';

const semSessao = (c) => c.oque.split(',')[0];
const tratamentoDe = (c) => paciente(c.quem).tratamentos.find((t) => t.id === c.tratamento);
const duracao = (min) => ({ 30: '30 minutos', 45: '45 minutos', 60: '1 hora', 90: '1 hora e meia', 120: '2 horas' }[min] ?? `${min} minutos`);
const quando = (data, inicio) => `${maiuscula(nomeDoDia(data))}, ${porExtenso(data)}, ${hora(inicio)}`;
export const anos = (p) => p.idadeTexto ?? `${p.idade} anos`;
const atendido = (p) => (p.fim ? `atendid${p.fim}` : 'atendimento registrado');
export const estadoDe = (c) => (c.atendido ? atendido(paciente(c.quem)) : porRegistrar(c) ? 'falta registrar' : { confirmou: 'confirmou', chegou: 'chegou', faltou: 'não veio' }[c.situacao] ?? '');

function bloco(c, topo, mostrar) {
  const p = paciente(c.quem), estado = estadoDe(c);
  const classe = ['bloco', (c.atendido || porRegistrar(c)) && 'passou', c.situacao === 'faltou' && 'faltou', c === proximaConsulta() && 'agora'].filter(Boolean).join(' ');
  return e('button', { type: 'button', id: `bloco-${c.id}`, class: classe, vars: { inicio: c.inicio - topo, min: c.min }, on: { click: () => painelHorario(c.id, mostrar) }, 'aria-label': [hora(c.inicio), p.nome, c.oque, estado, p.atencao?.[0]].filter(Boolean).join(', ') },
    e('span', {}, e('strong', {}, hora(c.inicio)), ` ${p.nome}`), e('span', {}, semSessao(c)), p.atencao && c.min >= 60 && e('span', { class: 'etiqueta' }, p.atencao[0]));
}

function linhaDoDia(c, mostrar) {
  const p = paciente(c.quem), t = tratamentoDe(c), estado = estadoDe(c);
  return e('button', { type: 'button', id: `dia-${c.id}`, class: `cartao linha-do-dia${c === proximaConsulta() ? ' proxima' : ''}`, 'data-passou': String(Boolean(c.atendido || porRegistrar(c))), on: { click: () => painelHorario(c.id, mostrar) } },
    e('strong', {}, hora(c.inicio)), e('span', { class: 'figura' }, t && desenho(t)),
    e('span', { class: 'oque' }, e('strong', {}, p.nome + (p.idade < 14 ? `, ${anos(p)}` : '')), e('span', {}, c.oque + (estado ? `, ${estado}` : ''))),
    p.atencao && e('span', { class: 'etiqueta' }, p.alergia ? 'Alergia' : p.atencao[0]));
}

// `aoMarcar` recebe o dia que se está a ver.
export function telaAgenda(pedido, mostrar, aoMarcar) {
  const valido = /^\d{4}-\d{2}-\d{2}$/.test(pedido ?? '') && !Number.isNaN(Date.parse(pedido)) ? pedido : hoje;
  const dias = semana(valido), data = dias.includes(valido) ? valido : dias[0];
  const doDia = dia(data), n = dias.reduce((t, d) => t + dia(d).length, 0);
  const ir = (d, rotulo, seta) => e('a', { class: 'botao quadrado', href: daAgenda(d), 'aria-label': rotulo }, icone(seta));
  const pessoasNo = (k) => (k ? `${k} paciente${k > 1 ? 's' : ''}` : 'Nenhum paciente');
  const marcar = () => aoMarcar(data);
  const manha = doDia.filter((c) => !almoco || c.inicio < almoco[1]), tarde = doDia.filter((c) => almoco && c.inicio >= almoco[1]);
  // A grade vai de hora cheia a hora cheia, e estica se houver alguém fora do horário.
  const naSemana = dias.flatMap((d) => dia(d));
  const topo = Math.floor(Math.min(abre, ...naSemana.map((c) => c.inicio)) / 60) * 60, base = Math.ceil(Math.max(fecha, ...naSemana.map((c) => c.inicio + c.min)) / 60) * 60;
  const horas = Array.from({ length: (base - topo) / 60 - 1 }, (_, i) => topo / 60 + i + 1);
  return {
    aba: 'agenda', titulo: intervalo(dias[0], dias.at(-1)), tituloCelular: maiusculaDoMes(data),
    sub: `${pessoasNo(n)} nesta semana.`, subCelular: `${pessoasNo(doDia.length)} na ${nomeDoDia(data)}`,
    botoes: e('div', { class: 'botoes so-pc' }, e('a', { class: 'botao', href: daAgenda(hoje) }, 'Hoje'), ir(somaDias(dias[0], -7), 'Semana anterior', 'volta'), ir(somaDias(dias[0], 7), 'Semana seguinte', 'segue'),
      e('button', { type: 'button', class: 'botao principal', id: 'marcar', on: { click: marcar } }, 'Marcar horário')),
    faixa: e('nav', { class: 'faixa so-celular', 'aria-label': 'Dias da semana' }, ir(somaDias(dias[0], -7), 'Semana anterior', 'volta'),
      dias.map((d) => e('a', { href: daAgenda(d), 'aria-current': d === data ? 'date' : null }, e('span', {}, nomeDoDia(d).slice(0, 3)), e('strong', {}, diaDoMes(d)))), ir(somaDias(dias[0], 7), 'Semana seguinte', 'segue')),
    corpo: [
      e('section', { class: 'cartao semana so-pc', 'aria-label': 'Semana', vars: { dias: dias.length, altura: base - topo } },
        e('div', { class: 'dias' }, e('span'), dias.map((d) => e('h2', { 'data-hoje': String(d === hoje) }, `${maiuscula(nomeDoDia(d).slice(0, 3))}, ${diaDoMes(d)}`))),
        e('div', { class: 'grade' }, e('div', { class: 'horas', 'aria-hidden': 'true' }, horas.map((h) => e('span', { vars: { inicio: h * 60 - topo } }, `${h}:00`))),
          dias.map((d) => e('div', { class: `coluna${aberto(d) ? '' : ' fechado'}` }, almoco && aberto(d) && e('span', { class: 'almoco', vars: { inicio: almoco[0] - topo, min: almoco[1] - almoco[0] } }, 'Almoço'),
            d === hoje && agora > topo && agora < base && e('span', { class: 'ponteiro', vars: { inicio: agora - topo } }), dia(d).map((c) => bloco(c, topo, mostrar)))))),
      e('section', { class: 'do-dia so-celular', 'aria-label': comAno(data) }, manha.map((c) => linhaDoDia(c, mostrar)),
        !aberto(data) ? !doDia.length && e('p', { class: 'intervalo' }, 'O consultório não abre neste dia.') : almoco && e('p', { class: 'intervalo' }, `Almoço, das ${hora(almoco[0])} às ${hora(almoco[1])}`), tarde.map((c) => linhaDoDia(c, mostrar)),
        e('button', { type: 'button', class: 'botao principal', id: 'marcar-celular', on: { click: marcar } }, 'Marcar horário')),
    ],
  };
}

export function painelHorario(cid, mostrar) {
  const c = horario(cid), p = paciente(c.quem), t = tratamentoDe(c), ultimo = p.atendimentos[0];
  const abreDepois = (f) => { d.close(); f(); };
  const d = painel({
    titulo: p.nome, sub: [anos(p), p.fone].filter(Boolean).join(', '), acao: porRegistrar(c) ? 'Registrar atendimento' : 'Abrir a ficha',
    aoUsar: () => { location.href = porRegistrar(c) ? paraRegistrar(c) : doPaciente(p.id); },
    corpo: [
      e('div', { class: 'resumo' }, t && e('span', { class: 'figura' }, desenho(t)), e('p', {}, e('strong', {}, c.oque), e('span', {}, `${maiuscula(nomeDoDia(c.data))}, ${hora(c.inicio)} às ${hora(c.inicio + c.min)}${c.atendido ? `, ${atendido(p)}` : ''}`))),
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
  const caixa = e('fieldset', { class: 'horarios' }), outro = real ? outroHorario({ min, menos, aoEscolher: (h) => { atual = h; for (const x of caixa.querySelectorAll(':checked')) x.checked = false; aoEscolher(h); } }) : undefined;
  const refaz = (mantem) => {
    const dias = semana(base).map((d) => [d, livres(d, min(), menos)]).filter(([, h]) => h.length);
    if (!mantem || !dias.some(([d, h]) => atual?.[0] === d && h.includes(atual[1]))) atual = null;
    const pula = (n, rotulo) => e('button', { type: 'button', class: 'botao texto', id: `semana${n}`, on: { click: () => { base = somaDias(base, n); refaz(true); document.getElementById(`semana${n}`)?.focus(); } } }, rotulo);
    caixa.replaceChildren(e('legend', {}, `Horários com ${duracao(min())} livre${[60, 90].includes(min()) ? '' : 's'}`), e('p', { class: 'dica' }, `Semana de ${intervalo(semana(base)[0], semana(base)[4])}`),
      ...dias.map(([d, horas]) => e('div', {}, e('p', { class: 'dica' }, `${maiuscula(nomeDoDia(d))}, ${diaDoMes(d)}`), e('div', { class: 'horas-livres' }, horas.map((h) =>
        e('label', {}, e('input', { type: 'radio', name: 'horario', value: `${d} ${h}`, 'aria-label': `${nomeDoDia(d)}, ${porExtenso(d)}, ${hora(h)}`, checked: atual?.[0] === d && atual[1] === h, on: { change: () => { atual = [d, h]; outro?.limpa(); aoEscolher(atual); } } }), hora(h)))))),
      ...(dias.length ? [] : [e('p', {}, 'Nenhum horário livre nesta semana.')]),
      e('div', { class: 'botoes' }, base > hoje && pula(-7, 'Semana anterior'), pula(7, 'Ver outra semana')));
    if (outro) atual ??= outro.confere();
    aoEscolher(atual);
  };
  refaz();
  return { caixa: outro ? [caixa, outro.caixa] : caixa, refaz, valor: () => atual };
}

// Um horário que não está nos botões: outra hora, fora do horário ou num dia em que não se abre.
function outroHorario({ min, menos, aoEscolher }) {
  const data = e('input', { type: 'date', id: 'p-outro-dia', min: hoje, 'aria-describedby': 'p-outro-erro' }), inicio = e('input', { type: 'time', id: 'p-outra-hora', 'aria-describedby': 'p-outro-erro' });
  const erro = e('p', { class: 'erro', id: 'p-outro-erro', role: 'alert' });
  const confere = () => {
    const [h, m] = inicio.value.split(':').map(Number), comeca = h * 60 + m;
    if (!data.value || !inicio.value) erro.textContent = '';
    else if (data.value < hoje) erro.textContent = 'Este dia já passou.';
    else if (domingo(data.value)) erro.textContent = 'O domingo não aparece na agenda. Escolha outro dia.';
    else if (comeca + min() > 24 * 60) erro.textContent = 'O atendimento passaria da meia-noite.';
    else if (bate(ocupados(data.value, menos), comeca, min())) erro.textContent = 'Nessa hora já há outro paciente. Escolha outra ou mude o tempo.';
    else { erro.textContent = ''; return [data.value, comeca]; }
    return null;
  };
  const caixa = e('details', { class: 'outro-horario' }, e('summary', {}, 'Outro horário'), e('div', { class: 'dois' }, campo('Dia', data), campo('Hora', inicio)), erro);
  caixa.addEventListener('input', () => aoEscolher(confere()));
  return { caixa, confere, limpa: () => { data.value = inicio.value = erro.textContent = ''; } };
}

// O tempo na agenda. Na demonstração é sempre o da tabela.
function escolheTempo(inicial) {
  const lista = listaDe('p-tempo', [...new Set([15, 30, 45, 60, 90, 120, 180, inicial])].sort((a, b) => a - b).map((m) => [String(m), maiuscula(duracao(m))]), String(inicial));
  return { campo: campo('Tempo', lista), lista, min: () => Number(lista.value) };
}

const outras = real ? [['Limpeza', tabela.limpeza.min], ...outros.map((o) => [o.nome, o.min]), ['Revisão', 60]] : [['Limpeza', 60], ['Avaliação', 60], ['Revisão', 60], ['Manutenção do aparelho', 60]];

// Com `trocar`, o paciente já vem escolhido e o botão deixa procurar outro.
export function painelMarcar({ quem, data = hoje, rid, trocar }, mostrar) {
  const r = rid && retorno(rid);
  const quemEh = trocar ? e('input', { type: 'hidden', value: r?.quem ?? quem }) : listaDe('p-quem', pessoas(), r?.quem ?? quem);
  const oque = e('fieldset', { class: 'oque-fazer' }), whats = caixinha('p-whats', 'Abrir a confirmação no WhatsApp depois', true);
  const tempo = real ? escolheTempo(60) : undefined, livre = real ? e('input', { id: 'p-livre', maxlength: 60, autocomplete: 'off' }) : undefined;
  let opcoes = [];
  const outra = () => (r && !r.tratamento && r.quem === quemEh.value && !outras.some(([n]) => n === r.motivo) ? [[r.motivo, 60], ...outras] : outras);
  const escolhida = () => {
    const i = oque.querySelector('[name=oque]:checked')?.value;
    if (i !== 'outra') return opcoes[i];
    const qual = oque.querySelector('select').value;
    if (qual === 'livre') return { oque: livre.value.trim(), min: 60 };
    const [nome, min] = outra()[qual];
    return { oque: nome, min };
  };
  const montaOpcoes = () => {
    const p = paciente(quemEh.value);
    opcoes = porMarcar(p).map((t) => ({ t, oque: comecado(t) ? `${titulo(t)}, sessão ${t.sessoes.feitas + 1}` : titulo(t), min: daTabela(t).min, tratamento: t.id }));
    const preferida = r?.quem === p.id ? opcoes.findIndex((o) => o.tratamento === r.tratamento) : 0, usaOutra = !opcoes[preferida];
    const motivo = Math.max(0, outra().findIndex(([n]) => n === (r?.quem === p.id ? r.motivo : retornoDe(p.id)?.motivo)));
    oque.replaceChildren(e('legend', {}, 'O que vai fazer'), ...opcoes.map((o, i) => e('label', { class: 'resposta' }, e('input', { type: 'radio', name: 'oque', value: String(i), checked: i === preferida }), desenho(o.t),
      e('span', { class: 'oque' }, e('strong', {}, o.oque), e('span', {}, `${p.fim ? `Do plano del${p.fim === 'o' ? 'e' : 'a'}` : real && o.t.preco !== undefined && !o.t.fase ? 'Do plano' : 'Da ficha'}, ${duracao(o.min)}`)))),
    e('label', { class: 'resposta' }, e('input', { type: 'radio', name: 'oque', value: 'outra', checked: usaOutra }), e('span', { class: 'oque' }, e('strong', {}, 'Outra coisa'), e('span', {}, 'Limpeza, avaliação, revisão'))),
    campo('O quê', listaDe('p-outra', [...outra().map(([n], i) => [String(i), n]), ...(real ? [['livre', 'Escrever outro motivo']] : [])], String(motivo))), ...(livre ? [campo('Motivo', livre)] : []));
    atualiza();
  };
  const atualiza = () => {
    const [lista, motivo] = oque.querySelectorAll('.campo');
    lista.hidden = oque.querySelector('[name=oque]:checked')?.value !== 'outra';
    if (motivo) motivo.hidden = lista.hidden || lista.querySelector('select').value !== 'livre';
    if (tempo) tempo.lista.value = String(escolhida().min);
  };
  montaOpcoes();
  let d;
  const nomeia = (h) => { if (d) { d.botao.textContent = h ? `Marcar ${nomeDoDia(h[0])}${semana(hoje).includes(h[0]) ? '' : `, ${curta(h[0])}`}, ${hora(h[1])}` : 'Escolha um horário'; d.botao.disabled = !h; } };
  const horas = escolheHorario({ comeca: data, min: () => tempo?.min() ?? escolhida().min, aoEscolher: nomeia });
  quemEh.addEventListener('change', () => { montaOpcoes(); horas.refaz(true); });
  oque.addEventListener('change', (ev) => { if (ev.target !== livre) { atualiza(); horas.refaz(true); } });
  tempo?.lista.addEventListener('change', () => horas.refaz(true));
  const semMotivo = e('p', { class: 'erro', role: 'alert' });
  d = painel({
    titulo: 'Marcar horário', sub: 'O que está na agenda não aparece como livre.', acao: 'Escolha um horário',
    corpo: [trocar ? e('div', { class: 'escolhido' }, e('p', {}, e('span', {}, 'Paciente'), e('strong', {}, paciente(quemEh.value).nome)), e('button', { type: 'button', class: 'botao texto', on: { click: () => { d.close(); trocar(); } } }, 'Trocar'), quemEh) : campo('Paciente', quemEh),
      oque, real && semMotivo, tempo?.campo, horas.caixa, whats],
    aoUsar: () => {
      const h = horas.valor(), { t: _, ...feito } = escolhida();
      if (!h) return false;
      semMotivo.textContent = feito.oque ? '' : 'Escreva o motivo.';
      if (!feito.oque) { livre.focus(); return false; }
      const avisar = whats.querySelector('input').checked;
      const cid = marca({ quem: quemEh.value, ...feito, min: tempo?.min() ?? feito.min, data: h[0], inicio: h[1], retorno: r?.quem === quemEh.value ? rid : undefined, avisar });
      if (!cid) return true; // no produto, quem avisa é a página que se abre a seguir
      mostrar();
      if (avisar) return () => avisaQue('marcou', horario(cid), mostrar);
      return true;
    },
  });
  nomeia(null);
}

const avisa = (c, texto, mostrar) => abreMensagem({ quem: c.quem, titulo: `Avisar ${paciente(c.quem).nome}`, texto, aoEnviar: (t) => { chamou(undefined, paciente(c.quem), t); mostrar(); } });
export const avisaQue = (oque, c, mostrar) => avisa(c, { marcou: textoMarcado, mudou: textoMudou, desmarcou: textoDesmarcado }[oque](c), mostrar);

function painelMudar(cid, mostrar) {
  const c = horario(cid), p = paciente(c.quem), whats = caixinha('p-whats', 'Abrir o aviso no WhatsApp depois', true), tempo = real ? escolheTempo(c.min) : undefined;
  let d;
  const nomeia = (h) => { if (d) { d.botao.textContent = h ? `Mudar para ${nomeDoDia(h[0])}${semana(hoje).includes(h[0]) ? '' : `, ${curta(h[0])}`}, ${hora(h[1])}` : 'Escolha um horário'; d.botao.disabled = !h; } };
  const horas = escolheHorario({ comeca: c.data, min: () => tempo?.min() ?? c.min, menos: cid, aoEscolher: nomeia });
  tempo?.lista.addEventListener('change', () => horas.refaz(true));
  d = painel({
    titulo: 'Mudar horário', sub: `${p.nome}, ${semSessao(c).toLowerCase()}`, acao: 'Escolha um horário',
    corpo: [e('p', { class: 'agora-esta' }, e('span', {}, 'Agora está em'), e('strong', {}, quando(c.data, c.inicio))), tempo?.campo, horas.caixa, whats],
    aoUsar: () => {
      const h = horas.valor();
      if (!h) return false;
      const avisar = whats.querySelector('input').checked;
      if (!muda(cid, ...h, { min: tempo?.min(), avisar })) return true;
      mostrar();
      return avisar ? () => avisaQue('mudou', horario(cid), mostrar) : true;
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
      const avisar = whats.querySelector('input').checked;
      if (!desmarca(cid, voltar.querySelector('input').checked, { quem: escolhido(d, 'quem'), avisar })) return true;
      mostrar();
      return avisar ? () => avisaQue('desmarcou', c, mostrar) : true;
    },
  });
  d.addEventListener('change', () => { if (escolhido(d, 'quem') === 'paciente') whats.querySelector('input').checked = false; }, { once: true });
}
