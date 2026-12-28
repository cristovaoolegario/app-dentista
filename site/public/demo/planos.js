// Planos de tratamento: a lista, a resposta do paciente, um plano, um plano novo e a folha.
import { existe, nome } from '../static/dente.js';
import { presente } from './boca.js';
import { painelMarcar } from './agenda.js';
import { aprovados, consultaDe, doPlano, guardaRascunho, largaRascunho, marcaFeito, naFase, nomeDaParcela, paciente, pacientes, porMarcar, chamou, rascunho, responde, salvaPlano, situacao, temCRO, consultorio, total, pessoas } from './dados.js';
import { comAno, completa, curta, diaDoMes, haDias, hoje, mes, nomeDoDia, quando, semana, somaMeses } from './datas.js';
import { centavos, emParcelas, leReais, reais, soma } from './dinheiro.js';
import { painelConsultorio } from './documentos.js';
import { painelReceber } from './caixa.js';
import { e, icone } from './dom.js';
import { abreMensagem, textoPergunta, textoPlano } from './mensagem.js';
import { campo, comNumero, desenho, escolha, escolhido, legenda, linha, listaDe, odontograma, painel } from './pecas.js';
import { comDente, feitoEm, lista, maiuscula, tabela, tipos, titulo } from './tratamentos.js';

const primeira = (id) => id && location.assign(`#${id}`);
const abertos = (ts) => ts.filter((t) => !t.feito);

// "Restaurações", "Canal, coroa e extração" ou o nome do único tratamento
function nomeDoPlano(ts) {
  if (ts.length === 1) return titulo(ts[0]);
  const quais = [...new Set(ts.map((t) => t.tipo))];
  return maiuscula(quais.length === 1 ? tipos[quais[0]].plural : lista(quais.map((k) => tipos[k].nome)));
}

const figuras = (ts) => {
  const porDente = [...new Map(ts.flatMap((t) => (t.dentes ?? [t.dente]).filter(Boolean).map((d) => [d, d]))).keys()].sort((a, b) => a - b);
  return e('div', { class: 'figuras' }, porDente.map((d) => {
    const deste = ts.filter((t) => t.dente === d || t.dentes?.includes(d));
    return comNumero({ ...deste[0], dente: d, tipo: deste[0].tipo === 'protese' ? 'coroa' : deste[0].tipo, junto: deste });
  }));
};

function andamento(p, ts) {
  const c = abertos(ts).map((t) => consultaDe(t.id)).filter(Boolean).sort((a, b) => a.data.localeCompare(b.data))[0];
  if (c?.atendido) return 'Falta registrar o de hoje';
  const feitos = ts.length - abertos(ts).length;
  return `${ts.length === 1 && abertos(ts)[0].sessoes?.feitas ? situacao(p, ts[0]).split(',')[0] : feitos ? `${feitos} de ${ts.length} feitos` : `${ts.length} a fazer`}${c ? `, segue ${semana(hoje).includes(c.data) && c.data > hoje ? `na ${nomeDoDia(c.data)}` : quando(c.data)}` : ''}`;
}

// Cada paciente aparece uma vez só, na parte em que há algo a fazer primeiro.
function partes() {
  const r = { novo: [], espera: [], semHorario: [], anda: [] };
  for (const p of pacientes()) {
    const ok = aprovados(p), novos = naFase(p, 'novo'), enviados = naFase(p, 'enviado');
    if (enviados.length) r.espera.push([p, enviados]);
    else if (novos.length) r.novo.push([p, novos]);
    else if (abertos(ok).length && ok.every((t) => !t.feito && !t.sessoes?.feitas && !consultaDe(t.id))) r.semHorario.push([p, ok]);
    else if (abertos(ok).length) r.anda.push([p, ok]);
  }
  r.espera.sort((a, b) => a[0].plano.enviado.localeCompare(b[0].plano.enviado));
  // Em andamento, primeiro quem tem o horário mais perto.
  const proximo = (ts) => ts.map((t) => consultaDe(t.id)).filter((c) => c && !c.registrado).map((c) => `${c.data} ${String(c.inicio).padStart(4, '0')}`).sort()[0] ?? '9';
  r.anda.sort((a, b) => proximo(abertos(a[1])).localeCompare(proximo(abertos(b[1]))));
  return r;
}
export const esperando = () => partes().espera.length;

const registro = (p, ts, valor, sub, ...botoes) => e('div', { class: 'registro com-figuras' },
  e('div', { class: 'oque' }, e('a', { href: `#plano/${p.id}` }, p.nome), e('span', {}, nomeDoPlano(abertos(ts)))), figuras(abertos(ts)),
  e('div', { class: 'oque' }, e('strong', {}, valor), e('span', {}, sub)), e('div', { class: 'botoes' }, botoes));

export function telaPlanos(mostrar) {
  const { novo, espera, semHorario, anda } = partes();
  const somaDe = (x) => reais(soma(x.flatMap(([, ts]) => ts)));
  const parte = (nomeDaParte, linhas) => linhas.length > 0 && e('section', {}, e('h2', {}, nomeDaParte), linhas);
  const perguntar = (p) => abreMensagem({ quem: p.id, titulo: `Perguntar a ${p.nome}`, texto: textoPergunta(p), aoEnviar: () => { chamou(); mostrar(); } });
  return {
    aba: 'planos', voltar: ['#mais', 'Mais', 'so-celular'], titulo: 'Planos de tratamento', tituloCelular: 'Planos',
    sub: [espera.length > 0 && `${somaDe(espera)} esperando resposta`, semHorario.length > 0 && `${reais(semHorario.reduce((t, [p]) => t + total(p), 0))} aprovados sem horário`].filter(Boolean).join(' e ') + (espera.length || semHorario.length ? '.' : 'Nada esperando resposta.'),
    subCelular: espera.length ? `${somaDe(espera)} esperando resposta` : 'Nada esperando resposta',
    botoes: e('button', { type: 'button', class: 'botao principal', id: 'novo-plano', on: { click: painelNovo } }, e('span', {}, 'Novo', e('span', { class: 'so-pc' }, ' plano'))),
    corpo: [e('div', { class: 'cartao' },
      parte('Ainda não enviado', novo.map(([p, ts]) => registro(p, ts, reais(soma(ts)), 'O paciente ainda não viu', e('a', { class: 'botao', href: `#plano/${p.id}/novo` }, 'Rever e mandar')))),
      parte('Esperando resposta', espera.map(([p, ts]) => registro(p, ts, reais(soma(ts)), p.plano.pensando ? `Vai pensar, disse ${quando(p.plano.pensando)}` : `Enviado ${haDias(p.plano.enviado)}`,
        e('button', { type: 'button', class: 'botao texto', id: `resposta-${p.id}`, 'aria-label': `${p.nome} respondeu`, on: { click: () => painelResposta(p.id, mostrar) } }, 'Respondeu'),
        e('button', { type: 'button', class: 'botao chamar', id: `perguntar-${p.id}`, 'aria-label': `Perguntar a ${p.nome}`, on: { click: () => perguntar(p) } }, icone('conversa'), 'Perguntar')))),
      parte('Aprovado, sem horário', semHorario.map(([p, ts]) => registro(p, ts, reais(total(p)), `Aprovado ${haDias(p.plano.aprovado)}`,
        e('button', { type: 'button', class: 'botao', id: `marcar-${p.id}`, 'aria-label': `Marcar horário para ${p.nome}`, on: { click: () => painelMarcar({ quem: p.id }, mostrar) } }, 'Marcar horário')))),
      parte('Em andamento', anda.map(([p, ts]) => {
        const vezes = Math.max(1, ...(p.plano?.parcelas ?? []).map((x) => x.de)), falta = andamento(p, ts);
        return registro(p, ts, `${reais(total(p))}${vezes > 1 ? ` em ${vezes}x` : ''}`, falta, falta.startsWith('Falta registrar')
          ? e('a', { class: 'botao', href: `#paciente/${p.id}/atendimento`, 'aria-label': `Registrar ${p.nome}` }, 'Registrar') : e('a', { class: 'botao', href: `#plano/${p.id}`, 'aria-label': `Abrir o plano de ${p.nome}` }, 'Abrir'));
      })))],
  };
}

function painelNovo() {
  const quem = listaDe('p-quem', pessoas(), 'marcelo');
  painel({ titulo: 'Novo plano', sub: 'Escolha para quem é.', acao: 'Escolher os tratamentos', corpo: [campo('Paciente', quem)], aoUsar: () => primeira(`plano/${quem.value}/novo`) });
}

const parcelasPossiveis = [1, 2, 3, 4, 5, 6, 10, 12].map((n) => [String(n), n === 1 ? 'À vista' : String(n)]);

// Desconto e parcelas, com a conta refeita a cada letra.
function valores(bruto, { desconto = '', parcelas = 1 }, aoMudar) {
  const d = e('input', { id: 'p-desconto', inputmode: 'decimal', autocomplete: 'off', maxlength: 14, value: desconto, placeholder: 'R$ 0,00', 'aria-describedby': 'p-conta' });
  const n = listaDe('p-parcelas', parcelasPossiveis, String(parcelas));
  const conta = e('div', { id: 'p-conta', 'aria-live': 'polite' });
  const le = () => {
    const desc = d.value.trim() ? leReais(d.value) : 0, b = bruto();
    return { desconto: desc, parcelas: Number(n.value), texto: d.value, bruto: b, final: desc !== null && desc < b ? (centavos(b) - centavos(desc)) / 100 : null };
  };
  const refaz = () => { const v = le(); d.setAttribute('aria-invalid', String(v.bruto > 0 && v.final === null)); aoMudar(v, conta); };
  for (const x of [d, n]) x.addEventListener('input', refaz);
  return { campos: e('div', { class: 'dois iguais' }, campo('Desconto', d), campo('Parcelas', n)), conta, le, refaz };
}
const erroDoDesconto = () => e('p', { class: 'erro' }, 'O desconto tem de ser um valor menor que o total.');

export function painelResposta(id, mostrar) {
  const p = paciente(id), ts = naFase(p, 'enviado'), proposta = p.plano.proposta ?? {};
  const depois = (marcar) => {
    const v = val.le(), disse = escolhido(d, 'disse');
    if (disse === 'aprovou' && v.final === null) return false;
    if (disse === 'mudar') { primeira(`plano/${id}/novo`); return true; }
    responde(id, disse, v);
    mostrar();
    return marcar && disse === 'aprovou' ? () => painelMarcar({ quem: id }, mostrar) : true;
  };
  const so = e('button', { type: 'button', class: 'botao', id: 'p-so-aprovar', on: { click: () => { if (depois(false) !== false) d.close(); } } }, 'Só aprovar');
  const val = valores(() => soma(ts), { desconto: proposta.desconto ? reais(proposta.desconto) : '', parcelas: proposta.parcelas ?? 1 }, (v, conta) => {
    conta.replaceChildren(...(v.final === null ? [erroDoDesconto()] : [e('strong', {}, emParcelas(v.final, v.parcelas)), e('p', { class: 'dica' }, `${v.parcelas > 1 ? 'A primeira vence' : 'Vence'} em ${curta(somaMeses(hoje, 1))}`)]));
  });
  const aprovar = e('div', { class: 'grupo' }, val.campos, val.conta);
  const d = painel({
    titulo: `Resposta de ${p.nome}`, sub: p.fone, acao: 'Aprovar e marcar horário', extra: so, aoUsar: () => depois(true),
    corpo: [e('div', { class: 'resumo' }, e('span', { class: 'figura' }, desenho(ts[0])), e('p', {}, e('strong', {}, nomeDoPlano(ts)), e('span', {}, `Enviado em ${curta(p.plano.enviado)}, ${haDias(p.plano.enviado)}`)), e('strong', { class: 'preco' }, reais(soma(ts)))),
      escolha(`O que el${p.responsavel ? 'a' : p.fim === 'o' ? 'e' : 'a'} disse`, 'disse', [['aprovou', 'Aprovou'], ['mudar', 'Quer mudar algo'], ['recusou', 'Não quer'], ['pensar', 'Vai pensar']], 'aprovou'), aprovar],
  });
  d.addEventListener('change', () => {
    const disse = escolhido(d, 'disse');
    aprovar.hidden = so.hidden = disse !== 'aprovou';
    d.botao.textContent = { aprovou: 'Aprovar e marcar horário', mudar: 'Mudar o plano', recusou: 'Anotar que não quer', pensar: 'Anotar que vai pensar' }[disse];
  });
  val.refaz();
}

/* Um plano */

export function telaPlano(id, mostrar) {
  const p = paciente(id), itens = doPlano(p), ok = aprovados(p), espera = naFase(p, 'enviado'), novos = naFase(p, 'novo');
  const feitos = itens.filter((t) => t.feito).length, parcelas = p.plano?.parcelas ?? [], desconto = p.plano?.desconto ?? 0;
  const estado = p.plano?.aprovado && ok.length ? `Aprovado em ${completa(p.plano.aprovado)}.` : espera.length ? `Enviado em ${completa(p.plano.enviado)}.` : '';
  const manda = () => {
    const quais = ok.length ? ok : itens, proposta = p.plano?.proposta ?? {};
    abreMensagem({
      quem: id, titulo: `Mandar para ${p.nome}`, aoEnviar: () => { chamou(); mostrar(); },
      texto: (comPrecos) => textoPlano(p, quais, { desconto: ok.length ? desconto : proposta.desconto, parcelas: ok.length ? Math.max(1, ...parcelas.map((x) => x.de)) : proposta.parcelas, comPrecos }),
    });
  };
  const dentes = new Set(itens.flatMap((t) => t.dentes ?? [t.dente]).filter(Boolean));
  const conta = (rotulo, valor, classe) => e('div', { class: `conta ${classe ?? ''}` }, e('span', {}, rotulo), e('span', {}, reais(valor)));
  return {
    aba: 'planos', voltar: ['#planos', 'Planos'], titulo: `Plano de ${p.nome}`, sub: `${estado} ${itens.length ? `${feitos} de ${itens.length} feitos.` : 'Nada no plano ainda.'}`.trim(),
    acoes: itens.length ? [e('a', { class: 'botao', href: `#plano/${id}/folha` }, 'Imprimir'), e('button', { type: 'button', class: 'botao principal verde', id: 'mandar', on: { click: manda } }, icone('conversa'), 'Mandar no WhatsApp')]
      : e('a', { class: 'botao principal', href: `#plano/${id}/novo` }, 'Escolher os tratamentos'),
    corpo: [
      novos.length > 0 && e('p', { class: 'cartao quente faixa-de-aviso' }, e('span', {}, `${reais(soma(novos))} ainda não ${novos.length > 1 ? 'foram enviados' : 'foi enviado'} para o paciente.`), e('a', { class: 'botao', href: `#plano/${id}/novo` }, 'Rever e mandar')),
      espera.length > 0 && e('p', { class: 'cartao quente faixa-de-aviso' }, e('span', {}, `${reais(soma(espera))} esperando resposta.`), e('button', { type: 'button', class: 'botao', id: `resposta-${id}`, on: { click: () => painelResposta(id, mostrar) } }, 'Respondeu')),
      dentes.size > 0 && e('section', { class: 'cartao boca-toda so-pc' }, e('div', { class: 'titulo' }, e('h2', {}, 'Dentes deste plano'), legenda()), odontograma(p, { denticao: p.denticao, so: dentes })),
      itens.length > 0 && e('div', { class: 'colunas' },
        e('section', { class: 'cartao' }, e('h2', {}, 'Tratamentos'), itens.map((t) => e('label', { class: 'linha' },
          e('input', { type: 'checkbox', class: 'feito', id: `feito-${t.id}`, checked: Boolean(t.feito), 'aria-label': `${titulo(t)}, feito`, on: { change: (ev) => { marcaFeito(id, t.id, ev.target.checked); mostrar(); } } }),
          e('span', { class: 'figura' }, desenho(t)), e('span', { class: 'oque' }, e('strong', {}, titulo(t)), e('span', {}, t.feito ? maiuscula(feitoEm(t)) : situacao(p, t))), e('strong', { class: 'preco' }, reais(t.preco)))),
        porMarcar(p).length > 0 && e('button', { type: 'button', class: 'botao texto', id: 'marcar', on: { click: () => painelMarcar({ quem: id }, mostrar) } }, 'Marcar horário')),
        ok.length > 0 && e('section', { class: 'cartao' }, e('h2', {}, 'Valor'), conta('Tratamentos', soma(ok)), desconto > 0 && conta('Desconto', desconto), conta('Total', total(p), 'total'),
          parcelas.map((x, i) => linha(null, nomeDaParcela(x), x.paga ? `Pag${x.de === 1 ? 'o' : 'a'} ${quando(x.paga.data)}, ${x.paga.como}` : `${x.vence < hoje ? `Venceu ${haDias(x.vence)}` : `Vence ${quando(x.vence)}`}, ${x.parcial ? 'faltam ' : ''}${reais(x.valor)}`,
            x.paga ? e('span', { class: 'etiqueta paga' }, x.de === 1 ? 'Pago' : 'Paga') : e('button', { type: 'button', class: 'botao', id: `receber-${i}`, 'aria-label': `Receber ${nomeDaParcela(x).toLowerCase()}`, on: { click: () => painelReceber(id, i, mostrar) } }, 'Receber'))))),
    ],
  };
}

/* Plano novo */

const vista = {};

export function telaNovoPlano(id, mostrar) {
  const p = paciente(id), nomeDoRascunho = `plano ${id}`;
  const propostos = p.tratamentos.filter((t) => !t.feito && ['novo', 'enviado'].includes(t.fase));
  const r = rascunho(nomeDoRascunho) ?? {
    itens: propostos.map(({ tipo, dente, faces, preco }) => ({ tipo, dente, faces, preco })),
    desconto: p.plano?.proposta?.desconto ? reais(p.plano.proposta.desconto) : '', parcelas: p.plano?.proposta?.parcelas ?? 1,
  };
  const guarda = () => guardaRascunho(nomeDoRascunho, r);
  const semPropostos = { ...p, tratamentos: p.tratamentos.filter((t) => !propostos.includes(t)) };
  const comRascunho = { ...semPropostos, tratamentos: [...semPropostos.tratamentos, ...r.itens.map((t, i) => ({ id: `r${i}`, ...t }))] };
  if (vista.id !== id) Object.assign(vista, { id, dente: r.itens.find((t) => t.dente)?.dente ?? 14, quadrante: null });
  if (!presente(p, vista.dente) && !p.ausentes?.includes(vista.dente)) vista.dente = 16;
  vista.quadrante ??= ((Math.floor(vista.dente / 10) - 1) % 4) + 1;
  const n = vista.dente, tem = (tipo, dente) => r.itens.findIndex((t) => t.tipo === tipo && t.dente === dente);
  const troca = (tipo, dente) => {
    const i = tem(tipo, dente);
    if (i >= 0) r.itens.splice(i, 1);
    else r.itens.push({ tipo, dente, preco: tabela[tipo].preco, ...(tipo === 'restauracao' && { faces: ['oclusal'] }) });
    guarda();
    mostrar();
  };
  const escolhe = (tipo) => {
    const jaTem = semPropostos.tratamentos.some((t) => t.tipo === tipo && t.dente === n && !t.feito), pode = !jaTem && (tipo === 'implante' ? n < 50 : presente(p, n));
    return e('button', { type: 'button', id: `t-${tipo}`, 'aria-pressed': String(tem(tipo, n) >= 0), disabled: !pode, on: { click: () => troca(tipo, n) } }, desenho({ tipo, dente: n }), maiuscula(tipos[tipo].nome));
  };
  const botoes = e('div', { class: 'salvar' });
  const val = valores(() => soma(r.itens), r, (v, conta) => {
    Object.assign(r, { desconto: v.texto, parcelas: v.parcelas });
    guarda();
    const vale = v.final !== null && r.itens.length > 0;
    conta.replaceChildren(...(r.itens.length && v.final === null ? [erroDoDesconto()] : [e('div', { class: 'conta' }, e('span', {}, 'Tratamentos'), e('span', {}, reais(v.bruto))),
      e('div', { class: 'conta total' }, e('span', {}, 'Total'), e('span', {}, reais(v.final ?? 0))), v.parcelas > 1 && vale && e('p', { class: 'dica' }, emParcelas(v.final, v.parcelas))].filter(Boolean)));
    botoes.replaceChildren(
      e('button', { type: 'button', class: 'botao principal verde', id: 'mandar', disabled: !vale, on: { click: () => abreMensagem({
        quem: id, titulo: `Mandar para ${p.nome}`, texto: (comPrecos) => textoPlano(p, r.itens, { desconto: v.desconto, parcelas: v.parcelas, comPrecos }),
        aoEnviar: () => { salvaPlano(id, { itens: r.itens, desconto: v.desconto, parcelas: v.parcelas }, 'enviado'); primeira('planos'); },
      }) } }, icone('conversa'), 'Mandar no WhatsApp'),
      e('button', { type: 'button', class: 'botao texto', id: 'guardar', disabled: !vale, on: { click: () => { salvaPlano(id, { itens: r.itens, desconto: v.desconto, parcelas: v.parcelas }, 'novo'); primeira('planos'); } } }, e('span', {}, 'Guardar', e('span', { class: 'so-pc' }, ' sem mandar'))));
  });
  val.refaz();
  const temLimpeza = tem('limpeza', undefined) >= 0;
  return {
    aba: 'planos', voltar: ['#planos', 'Planos'], titulo: `Plano de ${p.nome}`, sub: 'Toque no dente e escolha o tratamento. O preço vem da sua tabela.', subCelular: 'Toque no dente e escolha',
    acoes: botoes, acoesNoFim: true,
    corpo: [
      e('section', { class: 'cartao boca-toda' }, e('div', { class: 'titulo' }, e('h2', {}, 'Odontograma'), legenda()),
        odontograma(comRascunho, { denticao: p.denticao, escolhido: n, quadrante: vista.quadrante, escolher: (d) => { vista.dente = d; mostrar(); }, verQuadrante: (q) => { vista.quadrante = q; mostrar(); } }),
        e('div', { class: 'detalhe em-pe' }, e('h3', {}, `${n}, ${existe(n) ? nome(n) : ''}`), e('div', { class: 'tratamentos', role: 'group', 'aria-label': `Tratamentos do ${n}` }, comDente.map(escolhe)))),
      e('div', { class: 'colunas' },
        e('section', { class: 'cartao' }, e('div', { class: 'titulo' }, e('h2', {}, 'No plano'), !temLimpeza && e('button', { type: 'button', class: 'botao texto', id: 'limpeza', on: { click: () => troca('limpeza') } }, 'Pôr uma limpeza')),
          r.itens.map((t, i) => linha(e('span', { class: 'figura' }, desenho(t)), titulo(t), t.tipo === 'coroa' && tem('canal', t.dente) >= 0 ? 'Depois do canal' : tabela[t.tipo].sessoes ? `${tabela[t.tipo].sessoes} sessões` : '1 sessão', [e('strong', { class: 'preco' }, reais(t.preco)),
            e('button', { type: 'button', class: 'fechar', id: `tirar-${i}`, 'aria-label': `Tirar ${titulo(t).toLowerCase()}`, on: { click: () => troca(t.tipo, t.dente) } }, icone('fechar'))])),
          !r.itens.length && e('p', { class: 'vazio' }, 'Nada ainda. Escolha um dente e um tratamento.'),
          propostos.length > 0 && e('button', { type: 'button', class: 'botao texto', id: 'como-estava', on: { click: () => { largaRascunho(nomeDoRascunho); mostrar(); } } }, 'Voltar ao que estava')),
        e('section', { class: 'cartao valores' }, e('h2', {}, 'Valor'), val.campos, val.conta, botoes)),
    ],
  };
}

/* A folha que o paciente leva para casa */

const naFolha = { odontograma: true, precos: true, parcelas: true, assinar: true };

export function telaFolha(id, mostrar) {
  const p = paciente(id), itens = aprovados(p).length ? aprovados(p) : doPlano(p), aprovado = aprovados(p).length > 0;
  const proposta = aprovado ? {} : p.plano?.proposta ?? {}, desconto = aprovado ? p.plano?.desconto ?? 0 : proposta.desconto ?? 0;
  const final = (centavos(soma(itens)) - centavos(desconto)) / 100, parcelas = p.plano?.parcelas ?? [], dados = consultorio();
  const textoParcelas = parcelas.length > 1 && parcelas.every((x) => x.de === parcelas.length && diaDoMes(x.vence) === diaDoMes(parcelas[0].vence))
    ? `${emParcelas(final, parcelas.length)}, todo dia ${diaDoMes(parcelas[0].vence)}, a partir de ${mes(parcelas[0].vence)}.` : aprovado && parcelas.length ? parcelas.map((x) => `${reais(x.valor)} em ${completa(x.paga?.data ?? x.vence)}`).join(', ') : `${emParcelas(final, proposta.parcelas ?? 1)}.`;
  const caixa = (k, rotulo) => e('label', { class: 'opcao' }, e('input', { type: 'checkbox', id: `folha-${k}`, checked: naFolha[k], on: { change: (ev) => { naFolha[k] = ev.target.checked; mostrar(); } } }), rotulo);
  const cro = temCRO();
  return {
    aba: 'planos', voltar: [`#plano/${id}`, `Plano de ${p.nome}`], titulo: 'Folha do plano', sub: `É esta folha que ${p.nome} leva para casa.`,
    acoes: cro ? e('button', { type: 'button', class: 'botao principal', id: 'imprimir', on: { click: () => print() } }, 'Imprimir') : e('button', { type: 'button', class: 'botao principal', id: 'cro', on: { click: () => painelConsultorio(mostrar) } }, 'Preencher o CRO'),
    corpo: [e('div', { class: 'com-folha' },
      e('section', { class: 'cartao' }, e('fieldset', {}, e('legend', {}, 'O que sai na folha'), e('div', { class: 'opcoes empilhadas' }, caixa('odontograma', 'Odontograma'), caixa('precos', 'Preço de cada item'), caixa('parcelas', 'Parcelas'), caixa('assinar', 'Lugar para assinar'))),
        !cro && e('p', { class: 'alerta' }, icone('atencao'), 'Sem o CRO, a folha não pode ser impressa.')),
      e('article', { class: 'folha', 'aria-label': 'Folha do plano' },
        e('header', {}, e('p', {}, e('strong', {}, 'Lívia Moura Odontologia'), e('span', { class: dados.endereco ? null : 'falta' }, dados.endereco || 'Endereço por preencher')), e('p', {}, p.nome, e('span', {}, comAno(hoje)))),
        e('h2', {}, 'Plano de tratamento'),
        naFolha.odontograma && [odontograma(p, { denticao: p.denticao, so: new Set(itens.flatMap((t) => t.dentes ?? [t.dente]).filter(Boolean)) }), legenda()],
        e('div', { class: 'itens' }, itens.map((t) => linha(e('span', { class: 'figura' }, desenho(t)), titulo(t), t.feito ? maiuscula(feitoEm(t)) : t.sessoes ? `${t.sessoes.total} sessões${t.sessoes.feitas ? `, ${t.sessoes.feitas} feita${t.sessoes.feitas > 1 ? 's' : ''}` : ''}` : '1 sessão', naFolha.precos && reais(t.preco)))),
        desconto > 0 && e('div', { class: 'conta' }, e('span', {}, 'Desconto'), e('span', {}, reais(desconto))), e('div', { class: 'conta total' }, e('span', {}, 'Total'), e('span', {}, reais(final))),
        naFolha.parcelas && e('p', {}, textoParcelas),
        e('footer', {}, naFolha.assinar && e('p', {}, p.responsavel?.[1] ?? p.nome, e('span', {}, 'De acordo com o plano')), e('p', {}, 'Dra. Lívia Moura', cro ? e('span', {}, `CRO ${dados.cro.replace(/^cro\s*/i, '')}`) : e('span', { class: 'falta' }, 'CRO por preencher')))))],
  };
}
