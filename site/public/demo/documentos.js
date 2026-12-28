// Atestado, declaração, orientações, termo, encaminhamento e recibo, com os dados da ficha.
// São modelos: o dentista lê e responde pelo que assina.
import { pendentes } from './boca.js';
import { consulta, consultorio, documento, documentos, guardaRascunho, mudaConsultorio, paciente, rascunho, salvaDocumento, temCRO, pessoas } from './dados.js';
import { comAno, dataValida, hoje, hora, porExtenso, quando } from './datas.js';
import { extenso, leReais, reais, reaisPorExtenso } from './dinheiro.js';
import { e, icone } from './dom.js';
import { caixinha, campo, linha, listaDe, painel } from './pecas.js';
import { maiuscula, titulo } from './tratamentos.js';

const data = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && dataValida(...s.split('-').map(Number)) ? s : null);
const cuidados = {
  canal: 'A região pode ficar dolorida por alguns dias.\nNão mastigue desse lado enquanto o dente não estiver restaurado.\nSe o curativo cair, o rosto inchar ou tiver febre, ligue para o consultório.',
  extração: 'Morda a gaze por 30 minutos.\nHoje, não faça bochecho, não cuspa com força e não use canudo.\nComa alimentos frios e macios.\nSe o sangramento não parar, a dor aumentar ou tiver febre, ligue para o consultório.',
  restauração: 'Espere passar a anestesia antes de comer, para não morder a boca.\nO dente pode ficar sensível ao frio por alguns dias.\nSe a mordida ficar alta, ligue para ajustar.',
  limpeza: 'A gengiva pode ficar sensível hoje.\nPasse o fio dental todo dia, mesmo se sangrar um pouco no começo.',
};

// Cada texto recebe o que falta preencher como { falta }, que aparece marcado e trava a impressão.
const falta = (f) => ({ falta: f });
const modelos = {
  atestado: {
    nome: 'Atestado', titulo: 'Atestado odontológico',
    campos: () => [['dias', 'Dias', 'number'], ['inicio', 'A partir de', 'date'], ['autorizou', (p) => `${p.fim === 'a' ? 'A' : 'O'} paciente autorizou o CID no atestado`, 'caixa'], ['cid', 'CID', 'text', (c) => c.autorizou]],
    comeco: () => ({ dias: '1', inicio: hoje }),
    texto: (p, c) => {
      const n = Number(c.dias);
      return [['Atesto que ', p.nome, ' esteve em atendimento odontológico nesta data e precisa de afastamento das suas atividades por ', Number.isInteger(n) && n > 0 && n < 366 ? `${n} (${extenso(n)}) dia${n > 1 ? 's' : ''}` : falta('dias'), ', a partir de ', data(c.inicio) ? comAno(c.inicio) : falta('dia'), '.'],
        ...(c.autorizou ? [['CID ', c.cid?.trim() || falta('código'), `, informado com autorização d${p.fim} paciente.`]] : [])];
    },
  },
  declaracao: {
    nome: 'Declaração de comparecimento', titulo: 'Declaração de comparecimento',
    campos: () => [['inicio', 'Dia', 'date'], ['das', 'Das', 'time'], ['as', 'Às', 'time']],
    comeco: (p) => { const c = consulta(p.id), h = (m) => hora(m).padStart(5, '0'); return { inicio: hoje, das: c ? h(c.inicio) : '', as: c ? h(c.inicio + c.min) : '' }; },
    texto: (p, c) => [['Declaro que ', p.nome, ' esteve neste consultório em ', data(c.inicio) ? comAno(c.inicio) : falta('dia'), ', das ', c.das || falta('entrada'), ' às ', c.as && (!c.das || c.as > c.das) ? c.as : falta('saída'), ', para atendimento odontológico.']],
  },
  orientacoes: {
    nome: 'Orientações depois do procedimento', titulo: (c) => `Orientações depois d${c.depois === 'canal' ? 'o' : 'a'} ${c.depois}`,
    campos: () => [['depois', 'Procedimento', Object.keys(cuidados).map((k) => [k, maiuscula(k)])], ['texto', 'Orientações', 'area']],
    comeco: () => ({ depois: 'canal', texto: cuidados.canal }),
    texto: (p, c) => [['Para ', p.nome, '.'], ...((c.texto ?? cuidados[c.depois]).split('\n').filter((x) => x.trim()).map((x) => [x]))],
  },
  termo: {
    nome: 'Termo de consentimento', titulo: 'Termo de consentimento', assina: true,
    campos: () => [['oque', 'Tratamento', 'text'], ['riscos', 'Riscos que você explicou', 'area']],
    comeco: (p) => ({ oque: titulo(pendentes(p)[0] ?? { tipo: 'limpeza' }).toLowerCase(), riscos: '' }),
    texto: (p, c) => [[p.responsavel ? `Eu, ${p.responsavel[1]}, responsável por ${p.nome}, fui informada` : `Eu, ${p.nome}, fui informad${p.fim}`, ' pela Dra. Lívia Moura sobre o tratamento: ', c.oque?.trim() || falta('tratamento'), '.'],
      ['Os riscos explicados foram: ', c.riscos?.trim() || falta('riscos'), '.'],
      ['Conheci as outras opções, tirei as minhas dúvidas e autorizo o tratamento. Posso mudar de ideia antes de ele começar.']],
  },
  encaminhamento: {
    nome: 'Encaminhamento', titulo: 'Encaminhamento',
    campos: () => [['para', 'Para quem', 'text'], ['motivo', 'Motivo', 'area']],
    comeco: () => ({ para: '', motivo: '' }),
    texto: (p, c) => [['Para: ', c.para?.trim() || falta('especialidade ou colega')], ['Encaminho ', p.nome, `, de ${p.idade} anos, para avaliação.`], ['Motivo: ', c.motivo?.trim() || falta('motivo')], ...(p.atencao ? [[`Atenção: ${p.atencao[0].toLowerCase()}.`]] : [])],
  },
  recibo: {
    nome: 'Recibo', titulo: 'Recibo',
    campos: () => [['valor', 'Valor', 'text'], ['quando', 'Recebido em', 'date'], ['ref', 'Referente a', 'text']],
    comeco: () => ({ valor: '', quando: hoje, ref: '' }),
    texto: (p, c) => { const v = leReais(c.valor ?? ''); return [['Recebi de ', p.responsavel?.[1] ?? p.nome, ' a quantia de ', v ? `${reais(v)} (${reaisPorExtenso(v)})` : falta('valor'), ', referente a ', c.ref?.trim() || falta('serviço'), ', em ', data(c.quando) ? comAno(c.quando) : falta('dia'), '.']]; },
  },
};
const tituloDe = (d) => { const t = modelos[d.tipo].titulo; return typeof t === 'function' ? t(d.campos) : t; };

export function novoRecibo({ quem, valor, ref, quando: dia }) {
  guardaRascunho('documento', { tipo: 'recibo', quem, campos: { valor: reais(valor), ref, quando: dia } });
  location.hash = '#documento/novo';
}

export function novoDocumento(quem) {
  guardaRascunho('documento', { tipo: 'atestado', quem, campos: modelos.atestado.comeco() });
  location.hash = '#documento/novo';
}

const camposDoConsultorio = [['cro', 'CRO, número e estado', 30], ['endereco', 'Endereço', 120], ['cidade', 'Cidade', 60]];

export function painelConsultorio(mostrar) {
  const c = consultorio(), entradas = camposDoConsultorio.map(([k, r, max]) => campo(r, e('input', { id: `p-${k}`, maxlength: max, autocomplete: 'off', value: c[k] })));
  const erro = e('p', { class: 'erro', role: 'alert' });
  const d = painel({ titulo: 'Dados do consultório', sub: 'Saem em todos os documentos.', acao: 'Salvar', corpo: [entradas[0], erro, entradas[1], entradas[2]],
    aoUsar: () => {
      const v = Object.fromEntries(camposDoConsultorio.map(([k]) => [k, d.querySelector(`#p-${k}`).value.trim()]));
      if (!/\d{2}/.test(v.cro)) { erro.textContent = 'Escreva o número do CRO.'; d.querySelector('#p-cro').focus(); return false; }
      mudaConsultorio(v);
      mostrar();
      return true;
    } });
}

export function telaDocumentos(mostrar) {
  const todos = documentos();
  return {
    aba: 'documentos', voltar: ['#mais', 'Mais', 'so-celular'], titulo: 'Documentos', sub: 'Tudo o que você já escreveu, do mais novo para o mais antigo.', subCelular: `${todos.length} ${temCRO() ? `guardado${todos.length > 1 ? 's' : ''}` : 'esperando o seu CRO'}`,
    botoes: e('button', { type: 'button', class: 'botao principal', id: 'novo-documento', on: { click: () => novoDocumento('helena') } }, e('span', {}, 'Novo', e('span', { class: 'so-pc' }, ' documento'))),
    corpo: [
      !temCRO() && e('div', { class: 'cartao quente faixa-de-aviso' }, e('p', {}, e('strong', {}, 'Falta o seu CRO.'), ` Os ${todos.length} documentos abaixo esperam por ele para serem impressos.`), e('button', { type: 'button', class: 'botao', id: 'cro', on: { click: () => painelConsultorio(mostrar) } }, 'Preencher o CRO')),
      e('section', { class: 'cartao' }, todos.map((d) => {
        const v = d.tipo === 'recibo' && leReais(d.campos.valor ?? ''), nome = v ? `Recibo de ${reais(v)}` : d.tipo === 'orientacoes' ? tituloDe(d) : modelos[d.tipo].nome;
        return linha(icone('documento'), nome, `${paciente(d.quem).nome}, ${quando(d.data).replace('em ', '')}`, e('a', { class: 'botao', href: `#documento/${d.id}`, 'aria-label': `Abrir ${nome.toLowerCase()} de ${paciente(d.quem).nome}` }, 'Abrir'));
      })),
    ],
  };
}

export function telaDocumento(did, mostrar) {
  const guardado = documento(did);
  const nomeDoRascunho = guardado ? `documento ${did}` : 'documento';
  const d = rascunho(nomeDoRascunho) ?? (guardado && structuredClone(guardado)) ?? { tipo: 'atestado', quem: 'helena', campos: modelos.atestado.comeco() };
  const form = e('section', { class: 'cartao formulario' }), folha = e('article', { class: 'folha', 'aria-label': 'Como fica o documento' }), acoes = e('div', { class: 'botoes' });
  const faltava = !temCRO();

  const refazFolha = () => {
    const p = paciente(d.quem), m = modelos[d.tipo], c = consultorio(), cro = temCRO(), trechos = m.texto(p, d.campos);
    const incompleto = trechos.flat().some((x) => x.falta);
    guardaRascunho(nomeDoRascunho, d);
    folha.replaceChildren(
      e('header', {}, e('p', {}, e('strong', {}, 'Lívia Moura Odontologia'), e('span', { class: c.endereco ? null : 'falta' }, c.endereco || 'Endereço por preencher'))),
      e('h2', {}, tituloDe(d)), ...trechos.map((partes) => e('p', {}, partes.map((x) => (x.falta ? e('span', { class: 'falta' }, `${x.falta} por preencher`) : x)))),
      e('p', {}, c.cidade ? `${c.cidade}, ` : e('span', { class: 'falta' }, 'cidade por preencher'), c.cidade ? '' : ', ', comAno(guardado?.data ?? hoje)),
      e('footer', {}, m.assina && e('p', {}, p.responsavel?.[1] ?? p.nome), e('p', {}, 'Dra. Lívia Moura', cro ? e('span', {}, `CRO ${c.cro.replace(/^cro\s*/i, '')}`) : e('span', { class: 'falta' }, 'CRO por preencher'))));
    acoes.replaceChildren(
      e('button', { type: 'button', class: 'botao', id: 'guardar', on: { click: () => { salvaDocumento(d, nomeDoRascunho); location.hash = '#documentos'; } } }, e('span', {}, 'Guardar', e('span', { class: 'so-pc' }, ' na ficha'))),
      e('button', { type: 'button', class: 'botao principal', id: 'imprimir', disabled: !cro || incompleto, on: { click: () => print() } }, cro ? (incompleto ? 'Falta preencher' : 'Imprimir') : 'Preencha o CRO para imprimir'));
  };

  const refazForm = () => {
    const p = paciente(d.quem), m = modelos[d.tipo];
    const muda = (k, v) => { d.campos[k] = v; if (k === 'depois') d.campos.texto = cuidados[v]; refazFolha(); };
    const tipo = listaDe('tipo', Object.entries(modelos).map(([k, x]) => [k, x.nome]), d.tipo), quem = listaDe('quem', pessoas(), d.quem);
    tipo.addEventListener('change', () => { d.tipo = tipo.value; d.campos = modelos[d.tipo].comeco(p); refazForm(); document.getElementById('tipo').focus(); });
    quem.addEventListener('change', () => { d.quem = quem.value; if (['declaracao', 'termo'].includes(d.tipo)) d.campos = m.comeco(paciente(d.quem)); refazForm(); document.getElementById('quem').focus(); });
    const entradas = m.campos().filter(([, , , se]) => !se || se(d.campos)).map(([k, rotulo, forma]) => {
      const texto = typeof rotulo === 'function' ? rotulo(p) : rotulo;
      if (forma === 'caixa') { const c = caixinha(`c-${k}`, texto, d.campos[k]); c.addEventListener('change', (ev) => { d.campos[k] = ev.target.checked; refazForm(); document.getElementById(`c-${k}`).focus(); }); return c; }
      if (Array.isArray(forma)) { const s = listaDe(`c-${k}`, forma, d.campos[k]); s.addEventListener('change', () => { muda(k, s.value); refazForm(); document.getElementById(`c-${k}`).focus(); }); return campo(texto, s); }
      const valor = d.campos[k] ?? (k === 'texto' ? cuidados[d.campos.depois] : ''), props = { id: `c-${k}`, value: valor, on: { input: (ev) => muda(k, ev.target.value) } };
      return campo(texto, forma === 'area' ? e('textarea', { ...props, maxlength: 1500 }) : e('input', { ...props, type: forma, maxlength: 120, min: forma === 'number' ? 1 : null, max: forma === 'number' ? 365 : null, autocomplete: 'off' }));
    });
    const c = consultorio();
    form.replaceChildren(campo('Documento', tipo), campo('Paciente', quem), ...entradas,
      faltava ? e('div', { class: 'quente faltando' }, e('p', {}, e('strong', {}, 'Falta o seu CRO.'), ' Ele sai em todos os documentos.'),
        camposDoConsultorio.map(([k, r, max]) => campo(r, e('input', { id: `d-${k}`, maxlength: max, autocomplete: 'off', value: c[k], on: { input: (ev) => { mudaConsultorio({ [k]: ev.target.value.trim() }); refazFolha(); } } }))))
        : e('button', { type: 'button', class: 'botao texto', id: 'consultorio', on: { click: () => painelConsultorio(mostrar) } }, 'Mudar os dados do consultório'));
    refazFolha();
  };
  refazForm();
  return {
    aba: 'documentos', voltar: ['#documentos', 'Documentos'], titulo: guardado ? tituloDe(d) : 'Novo documento', sub: guardado ? `${paciente(d.quem).nome}, ${porExtenso(guardado.data)}` : 'O texto muda enquanto você preenche.',
    acoes, corpo: [e('div', { class: 'com-folha' }, form, folha)],
  };
}
