// Registrar um atendimento: o dentista escreve, o app mostra o que muda na ficha e só salva quando ele manda.
import { dente } from '../static/dente.js';
import { exemplosDe } from './exemplos.js';
import { aplica, consulta, doPlano, guardaRascunho, marcas, paciente, pendentes, presente, rascunho, salvaAtendimento, situacao } from './dados.js';
import { curta, dataValida, diaDoMes, hoje, hora, mesCurto, porExtenso, somaDias } from './datas.js';
import { e, icone } from './dom.js';
import { escolhe } from './ficha.js';
import { ler } from './leitor.js';
import { campo, desenho, legenda, linha, odontograma, painel, painelTratamento, recusa } from './pecas.js';
import { comDente, comecado, detalhe, lista, maiuscula, tipos, titulo } from './tratamentos.js';

const chaveDe = (m) => `${m.tipo}-${m.dente ?? ''}`;

// O que o dentista corrigiu à mão vale enquanto o app ler a mesma coisa no texto.
let id, ajustes, respostas, ajusteDoRetorno;

function motivo(r) {
  if (!r.tipo) return 'Revisão';
  return maiuscula(tipos[r.tipo].nome) + (r.dente ? ` do ${r.dente}` : '');
}

// Junta a leitura do texto com as correções e calcula como a ficha fica.
function calcula(p, texto) {
  const lido = ler(texto, pendentes(p));
  const perguntas = lido.duvidas.map((d) => ({ ...d, chave: d.trecho }));
  const mudancas = [];
  for (const t of lido.tratamentos) {
    if (t.dente && t.tipo !== 'implante' && !presente(p, t.dente)) perguntas.push({ tipo: t.tipo, chave: chaveDe(t), ausente: t.dente, feito: t.feito });
    else mudancas.push({ origem: chaveDe(t), ...t });
  }
  for (const q of perguntas) {
    const r = respostas[q.chave];
    if (r && !recusa(p, r.dente, r.tipo)) mudancas.push({ origem: `resposta ${q.chave}`, feito: q.feito ?? true, tipo: r.tipo, dente: r.dente });
    else q.aberta = true;
  }
  const depois = structuredClone(p), linhas = [], iguais = [];
  for (const m of mudancas) {
    const final = m.origem in ajustes ? ajustes[m.origem] && { origem: m.origem, ...ajustes[m.origem] } : m;
    if (!final) continue;
    const antes = final.dente ? marcas(depois, final.dente) : [];
    const t = aplica(depois, final);
    if (t) linhas.push({ m: final, t: structuredClone(t), antes, depois: final.dente ? marcas(depois, final.dente) : [{ tipo: 'limpeza', feito: true }] });
    else iguais.push(titulo(final));
  }
  let retorno = lido.retorno && { data: lido.retorno.data, motivo: motivo(lido.retorno), trecho: lido.retorno.trecho };
  if (retorno && ajusteDoRetorno !== undefined) retorno = ajusteDoRetorno;
  const plano = linhas.some((l) => l.t.preco !== undefined && l.t.feito) ? doPlano(depois) : null;
  return { perguntas, linhas, iguais, retorno, plano, depois, soTexto: lido.soTexto, total: linhas.length + (plano ? 1 : 0) + (retorno ? 1 : 0) };
}

function linhaDoTratamento(p, l, refaz) {
  const { t, m } = l, { nome, fim } = tipos[t.tipo];
  const estado = comecado(t) ? `, sessão ${t.sessoes.feitas} de ${t.sessoes.total}` : t.feito ? ` feit${fim}` : ' a fazer';
  const figura = e('span', { class: 'mudou' }, l.antes.length > 0 && [dente(t.dente, l.antes), icone('seta')], dente(t.dente ?? 11, l.depois));
  const mudar = t.dente && e('button', {
    type: 'button', class: 'botao texto', id: `mudar-${m.origem}`, 'aria-label': `Mudar ${titulo(t).toLowerCase()}`,
    on: { click: () => painelTratamento(p, { ...m, faces: t.faces, material: t.material }, {
      sub: 'O app leu isto no seu texto', usar: (novo) => { ajustes[m.origem] = novo; refaz(); }, tirar: () => { ajustes[m.origem] = null; refaz(); },
    }) },
  }, 'Mudar');
  return linha(figura, t.dente ? `${t.dente}, ${nome}${estado}` : `${maiuscula(nome)}${estado}`, detalhe(t), mudar);
}

function linhaDoPlano(plano, depois) {
  const mesmos = plano.every((t) => t.tipo === plano[0].tipo), feitos = plano.filter((t) => t.feito);
  const faltam = plano.filter((t) => !t.feito);
  const resto = !faltam.length ? 'Plano completo' : faltam.length > 1 ? `Faltam ${faltam.length} tratamentos` : `Falta ${faltam[0].dente ? `o ${faltam[0].dente}` : titulo(faltam[0]).toLowerCase()}${situacao(depois, faltam[0]) === 'Sem horário' ? ', sem horário' : ''}`;
  const figura = e('span', { class: 'mudou' }, [feitos.at(-1), faltam[0]].filter(Boolean).map(desenho));
  return linha(figura, `Plano de ${mesmos ? tipos[plano[0].tipo].plural : 'tratamento'}, ${feitos.length} de ${plano.length}`, resto);
}

function linhaDoRetorno(r, refaz) {
  const abre = () => {
    const data = e('input', { type: 'date', id: 'p-data', value: r.data, min: somaDias(hoje, 1) });
    const oque = e('input', { id: 'p-motivo', value: r.motivo, maxlength: 60, autocomplete: 'off' });
    const erro = e('p', { class: 'erro', role: 'alert' });
    const d = painel({ titulo: 'Retorno', sub: 'O app leu isto no seu texto', corpo: [campo('Para quê', oque), campo('Dia', data), erro,
      e('button', { type: 'button', class: 'botao texto', on: { click: () => { d.close(); ajusteDoRetorno = null; refaz(); } } }, 'Tirar esta mudança')], acao: 'Usar assim', aoUsar: () => {
      const valida = /^\d{4}-\d{2}-\d{2}$/.test(data.value) && dataValida(...data.value.split('-').map(Number));
      if (!valida || valida <= hoje) { erro.textContent = 'Escolha um dia depois de hoje.'; data.focus(); return false; }
      ajusteDoRetorno = { data: valida, motivo: oque.value.trim() || 'Revisão' };
      refaz();
      return true;
    } });
  };
  const figura = e('span', { class: 'mudou data' }, e('strong', {}, diaDoMes(r.data)), e('span', {}, mesCurto(r.data)));
  return linha(figura, `${r.motivo} em ${porExtenso(r.data)}`, r.trecho ? `De “${r.trecho}”` : 'Aparece em Retornos nesse dia', e('button', { type: 'button', class: 'botao texto', id: 'mudar-retorno', 'aria-label': 'Mudar retorno', on: { click: abre } }, 'Mudar'));
}

function pergunta(p, q, i, refaz) {
  const r = respostas[q.chave], opcoes = pendentes(p).filter((t) => t.dente && (!q.tipo || t.tipo === q.tipo) && presente(p, t.dente));
  const outro = r?.outro;
  const responde = (nova) => { respostas[q.chave] = nova; refaz(); };
  const numero = () => {
    const n = Number(document.getElementById(`outro-${i}`)?.value ?? 0);
    return { outro: true, dente: n, tipo: q.tipo ?? document.getElementById(`tipo-${i}`)?.value ?? 'restauracao', escrito: document.getElementById(`outro-${i}`)?.value ?? '' };
  };
  const recusado = outro && r.escrito.length > 1 ? recusa(p, r.dente, r.tipo) : '';
  return e('fieldset', { class: 'pergunta' },
    e('legend', {}, q.ausente ? e('span', {}, recusa(p, q.ausente)) : e('span', {}, 'Não achei o número do dente em ', e('strong', {}, `“${q.trecho}”`), '.'), 'Qual dente você tratou?'),
    opcoes.map((t) => e('label', { class: 'resposta' },
      e('input', { type: 'radio', name: `dente-${i}`, id: `r-${i}-${t.id}`, checked: Boolean(r && !outro && r.dente === t.dente && r.tipo === t.tipo), on: { change: () => responde({ dente: t.dente, tipo: t.tipo }) } }),
      desenho(t), e('span', { class: 'oque' }, e('strong', {}, `${t.dente}, ${tipos[t.tipo].nome}`), e('span', {}, situacao(p, t))))),
    e('label', { class: 'resposta' }, e('input', { type: 'radio', name: `dente-${i}`, id: `r-${i}-outro`, checked: Boolean(outro), on: { change: () => { responde(numero()); document.getElementById(`outro-${i}`)?.focus(); } } }),
      e('span', { class: 'oque' }, e('strong', {}, 'Outro dente'), !outro && e('span', {}, 'Digite o número'))),
    outro && e('div', { class: 'dois' },
      campo('Número do dente', e('input', { id: `outro-${i}`, inputmode: 'numeric', maxlength: 2, autocomplete: 'off', value: r.escrito, on: { input: () => responde(numero()) } })),
      !q.tipo && campo('Tratamento', (() => {
        const s = e('select', { id: `tipo-${i}`, on: { change: () => responde(numero()) } }, comDente.map((k) => e('option', { value: k }, maiuscula(tipos[k].nome))));
        s.value = r.tipo;
        return s;
      })())),
    recusado && e('p', { class: 'erro', role: 'alert' }, recusado));
}

// “Com anestesia” e “sem dor na saída” ficam só no texto do atendimento.
function sobra(trechos) {
  if (!trechos.length) return null;
  if (trechos.length > 3) return 'O resto fica só no texto do atendimento.';
  const citados = trechos.map((s, i) => `“${i ? s.charAt(0).toLowerCase() + s.slice(1) : maiuscula(s)}”`);
  return `${lista(citados)} ${citados.length > 1 ? 'ficam' : 'fica'} só no texto do atendimento.`;
}

export function telaAtendimento(qual) {
  if (id !== qual) { id = qual; ajustes = {}; respostas = {}; ajusteDoRetorno = undefined; }
  const p = paciente(id), c = consulta(id);
  const muda = e('section', { class: 'cartao' }), previsao = e('section', { class: 'cartao boca-toda so-pc' }), acoes = e('div', { class: 'salvar' });
  const area = e('textarea', { id: 'texto', maxlength: 2000, value: rascunho(id) ?? '', 'aria-describedby': 'dica' });
  const sai = () => { id = undefined; };

  const salva = (r) => {
    const mudancas = r ? r.linhas.map((l) => l.m) : [];
    const total = r?.total ?? 0;
    salvaAtendimento(qual, area.value.trim(), mudancas, r?.retorno && { data: r.retorno.data, motivo: r.retorno.motivo }, total > 1 ? `${total} mudanças salvas` : total ? '1 mudança salva' : 'Atendimento salvo');
    const n = mudancas.find((m) => m.dente)?.dente;
    if (n) escolhe(qual, n);
    sai();
    location.hash = `#paciente/${qual}`;
  };

  // Refaz só o lado da leitura, para o cursor não sair do texto.
  const refaz = () => {
    const foco = document.activeElement?.id, cursor = document.activeElement?.selectionStart;
    const texto = area.value, r = calcula(p, texto), aberta = r.perguntas.some((q) => q.aberta), vazio = !texto.trim();
    const nota = [sobra(r.soTexto), r.iguais.length > 0 && `${lista(r.iguais)}: já estava assim na ficha.`].filter(Boolean).join(' ');
    muda.replaceChildren(e('h2', {}, 'O que muda na ficha'),
      ...r.perguntas.map((q, i) => pergunta(p, q, i, refaz)),
      ...r.linhas.map((l) => linhaDoTratamento(p, l, refaz)),
      ...(r.plano ? [linhaDoPlano(r.plano, r.depois)] : []),
      ...(r.retorno ? [linhaDoRetorno(r.retorno, refaz)] : []),
      ...(!r.total && !r.perguntas.length ? [e('p', { class: 'vazio' }, vazio ? 'Aparece aqui enquanto você escreve.' : 'Nada muda na ficha. O texto entra nos atendimentos.')] : []),
      ...(nota && r.total + r.perguntas.length ? [e('p', { class: 'nota' }, nota)] : []));
    acoes.replaceChildren(
      e('button', { type: 'button', class: 'botao principal', id: 'salvar', disabled: vazio || aberta, on: { click: () => salva(r) } },
        aberta ? ['Escolha o dente', e('span', { class: 'so-pc' }, ' para salvar')] : r.total > 1 ? `Salvar as ${r.total} mudanças` : r.total ? 'Salvar a mudança' : 'Salvar o atendimento'),
      ...(r.total || aberta ? [e('button', { type: 'button', class: 'botao texto', id: 'so-texto', on: { click: () => salva(null) } }, 'Salvar só o texto')] : []));
    const n = r.linhas.find((l) => l.m.dente)?.m.dente;
    previsao.replaceChildren(e('div', { class: 'titulo' }, e('h2', {}, 'Como fica o odontograma'), legenda()), ...odontograma(r.depois, { denticao: p.denticao, escolhido: n }).filter(Boolean));
    const alvo = foco && foco !== 'texto' && document.getElementById(foco);
    if (alvo) { alvo.focus(); if (cursor != null && alvo.maxLength > 0) alvo.setSelectionRange(cursor, cursor); }
  };
  area.addEventListener('input', () => { guardaRascunho(qual, area.value); refaz(); });

  const exemplos = exemplosDe(id), usa = (texto) => { area.value = texto; guardaRascunho(qual, texto); refaz(); area.focus(); };
  refaz();
  return {
    aba: c && !c.registrado ? 'hoje' : 'pacientes', voltar: [`#paciente/${id}`, p.nome], antesDoTitulo: 'Atendimento de ', titulo: p.nome,
    sub: c && !c.registrado ? `Hoje às ${hora(c.inicio)}, ${c.oque.toLowerCase()}` : `Hoje, ${curta(hoje)}`,
    acoes, acoesNoFim: true,
    corpo: [
      e('div', { class: 'colunas' },
        e('section', { class: 'cartao escrever' }, e('label', { for: 'texto' }, 'O que você fez'), area,
          e('p', { id: 'dica' }, 'Escreva como fala. Número do dente, tratamento e prazo viram ficha.'),
          exemplos.length > 0 && e('p', { class: 'exemplos' }, e('button', { type: 'button', class: 'botao texto', on: { click: () => usa(exemplos[0]) } }, 'Usar um exemplo'),
            exemplos[1] && e('button', { type: 'button', class: 'botao texto', on: { click: () => usa(exemplos[1]) } }, 'Exemplo sem o número do dente'))),
        e('div', { class: 'cartao leitura' }, muda, acoes)),
      previsao,
    ],
  };
}
