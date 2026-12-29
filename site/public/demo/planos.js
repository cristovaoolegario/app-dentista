// Planos de tratamento: a lista, a resposta do paciente, um plano, um plano novo e a folha.
import { existe, nome } from '../static/dente.js';
import { presente } from './boca.js';
import { painelMarcar } from './agenda.js';
import { abertos, aprovados, doPlano, naFase, nomeDaParcela, total } from './contas.js';
import { assinatura, chamou, consultaDe, consultorio, guardaRascunho, largaRascunho, marcaFeito, paciente, pacientes, pessoas, porMarcar, porRegistrar, rascunho, real, responde, salvaPlano, situacao, temCRO } from './dados.js';
import { comAno, completa, curta, diaDoMes, haDias, hoje, mes, nomeDoDia, quando, semana, somaMeses } from './datas.js';
import { centavos, emParcelas, leReais, precoDe, reais, soma } from './dinheiro.js';
import { e, icone } from './dom.js';
import { dosPlanos, folhaDe, mais, novoPlano, paraRegistrar, planoDe } from './enderecos.js';
import { abreMensagem, textoPergunta, textoPlano } from './mensagem.js';
import { campo, comNumero, desenho, escolha, escolhido, legenda, linha, listaDe, odontograma, painel } from './pecas.js';
import { comDente, daTabela, feitoEm, lista, maiuscula, outros, tabela, tipos, titulo } from './tratamentos.js';

const vai = (endereco) => location.assign(endereco);
const minuscula = (s) => s.charAt(0).toLowerCase() + s.slice(1);

// "Restaurações", "Canal, coroa e extração" ou o nome do único tratamento
export function nomeDoPlano(ts) {
  if (ts.length === 1) return titulo(ts[0]);
  const quais = [...new Set(ts.map((t) => (t.tipo === 'outro' ? minuscula(t.nome) : tipos[t.tipo].nome)))];
  return maiuscula(quais.length === 1 && ts[0].tipo !== 'outro' ? tipos[ts[0].tipo].plural : lista(quais));
}

const figuras = (ts) => {
  const porDente = [...new Map(ts.flatMap((t) => (t.dentes ?? [t.dente]).filter(Boolean).map((d) => [d, d]))).keys()].sort((a, b) => a - b);
  return e('div', { class: 'figuras' }, porDente.map((d) => {
    const deste = ts.filter((t) => t.dente === d || t.dentes?.includes(d));
    return comNumero({ ...deste[0], dente: d, tipo: deste[0].tipo === 'protese' ? 'coroa' : deste[0].tipo, junto: deste });
  }));
};

// O horário mais perto deste plano, e em que pé ele está.
function andamento(p, ts) {
  const c = abertos(ts).map((t) => consultaDe(t.id)).filter(Boolean).sort((a, b) => a.data.localeCompare(b.data))[0];
  if (c && porRegistrar(c)) return { c, falta: true, texto: `Falta registrar o de ${c.data === hoje ? 'hoje' : quando(c.data).replace(/^em /, '')}` };
  const feitos = ts.length - abertos(ts).length;
  const texto = `${ts.length === 1 && abertos(ts)[0].sessoes?.feitas ? situacao(p, ts[0]).split(',')[0] : feitos ? `${feitos} de ${ts.length} feitos` : `${ts.length} a fazer`}${c ? `, segue ${semana(hoje).includes(c.data) && c.data > hoje ? `na ${nomeDoDia(c.data)}` : quando(c.data)}` : ''}`;
  return { c, texto };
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
  e('div', { class: 'oque' }, e('a', { href: planoDe(p.id) }, p.nome), e('span', {}, nomeDoPlano(abertos(ts)))), figuras(abertos(ts)),
  e('div', { class: 'oque' }, e('strong', {}, valor), e('span', {}, sub)), e('div', { class: 'botoes' }, botoes));

// `novo` abre a escolha de para quem é; `tabela` é o endereço da tabela de preços, onde ela existe.
export function telaPlanos(mostrar, { novo: abreNovo, tabela: daTabelaDePrecos }) {
  const { novo, espera, semHorario, anda } = partes();
  const somaDe = (x) => reais(soma(x.flatMap(([, ts]) => ts)));
  const parte = (nomeDaParte, linhas) => linhas.length > 0 && e('section', {}, e('h2', {}, nomeDaParte), linhas);
  const perguntar = (p) => abreMensagem({ quem: p.id, titulo: `Perguntar a ${p.nome}`, texto: textoPergunta(p), aoEnviar: (t) => { chamou(undefined, p, t); mostrar(); } });
  const respondeu = (p) => e('button', { type: 'button', class: 'botao texto', id: `resposta-${p.id}`, 'aria-label': `${p.nome} respondeu`, on: { click: () => painelResposta(p.id, mostrar) } }, 'Respondeu');
  const nada = !novo.length && !espera.length && !semHorario.length && !anda.length;
  return {
    aba: 'planos', voltar: [mais, 'Mais', 'so-celular'], titulo: 'Planos de tratamento', tituloCelular: 'Planos',
    sub: [espera.length > 0 && `${somaDe(espera)} esperando resposta`, semHorario.length > 0 && `${reais(semHorario.reduce((t, [p]) => t + total(p), 0))} aprovados sem horário`].filter(Boolean).join(' e ') + (espera.length || semHorario.length ? '.' : 'Nada esperando resposta.'),
    subCelular: espera.length ? `${somaDe(espera)} esperando resposta` : 'Nada esperando resposta',
    botoes: [daTabelaDePrecos && e('a', { class: 'botao so-pc', href: daTabelaDePrecos }, 'Tabela de preços'),
      e('button', { type: 'button', class: 'botao principal', id: 'novo-plano', on: { click: () => abreNovo() } }, e('span', {}, 'Novo', e('span', { class: 'so-pc' }, ' plano')))],
    corpo: [e('div', { class: 'cartao' },
      parte('Ainda não enviado', novo.map(([p, ts]) => registro(p, ts, reais(soma(ts)), 'O paciente ainda não viu', real && respondeu(p), e('a', { class: 'botao', href: novoPlano(p.id), 'aria-label': `Rever e mandar o de ${p.nome}` }, 'Rever e mandar')))),
      parte('Esperando resposta', espera.map(([p, ts]) => registro(p, ts, reais(soma(ts)), p.plano.pensando ? `Vai pensar, disse ${quando(p.plano.pensando)}` : `Enviado ${haDias(p.plano.enviado)}`,
        respondeu(p),
        e('button', { type: 'button', class: 'botao chamar', id: `perguntar-${p.id}`, 'aria-label': `Perguntar a ${p.nome}`, on: { click: () => perguntar(p) } }, icone('conversa'), 'Perguntar')))),
      parte('Aprovado, sem horário', semHorario.map(([p, ts]) => registro(p, ts, reais(total(p)), `Aprovado ${haDias(p.plano.aprovado)}`,
        e('button', { type: 'button', class: 'botao', id: `marcar-${p.id}`, 'aria-label': `Marcar horário para ${p.nome}`, on: { click: () => painelMarcar({ quem: p.id }, mostrar) } }, 'Marcar horário')))),
      parte('Em andamento', anda.map(([p, ts]) => {
        const vezes = Math.max(1, ...(p.plano?.parcelas ?? []).map((x) => x.de)), a = andamento(p, ts);
        return registro(p, ts, `${reais(total(p))}${vezes > 1 ? ` em ${vezes}x` : ''}`, a.texto, a.falta
          ? e('a', { class: 'botao', href: paraRegistrar(a.c), 'aria-label': `Registrar ${p.nome}` }, 'Registrar') : e('a', { class: 'botao', href: planoDe(p.id), 'aria-label': `Abrir o plano de ${p.nome}` }, 'Abrir'));
      })),
      nada && e('p', { class: 'vazio' }, 'Nenhum plano por agora. O que você marcar a fazer numa ficha pode virar um plano com preço.'))],
  };
}

export function painelNovo() {
  const quem = listaDe('p-quem', pessoas(), 'marcelo');
  painel({ titulo: 'Novo plano', sub: 'Escolha para quem é.', acao: 'Escolher os tratamentos', corpo: [campo('Paciente', quem)], aoUsar: () => vai(novoPlano(quem.value)) });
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
  const p = paciente(id), enviado = naFase(p, 'enviado').length > 0, ts = naFase(p, enviado ? 'enviado' : 'novo'), proposta = p.plano.proposta ?? {};
  const depois = (marcar) => {
    const v = val.le(), disse = escolhido(d, 'disse');
    if (disse === 'aprovou' && v.final === null) return false;
    if (disse === 'mudar') { vai(novoPlano(id)); return true; }
    if (!responde(id, disse, v, marcar && disse === 'aprovou')) return true; // no produto, abre-se outra página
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
    corpo: [e('div', { class: 'resumo' }, e('span', { class: 'figura' }, desenho(ts[0])), e('p', {}, e('strong', {}, nomeDoPlano(ts)), e('span', {}, enviado ? `Enviado em ${curta(p.plano.enviado)}, ${haDias(p.plano.enviado)}` : 'Ainda não enviado')), e('strong', { class: 'preco' }, reais(soma(ts)))),
      escolha(real ? 'Qual foi a resposta' : `O que el${p.responsavel ? 'a' : p.fim === 'o' ? 'e' : 'a'} disse`, 'disse', [['aprovou', 'Aprovou'], ['mudar', 'Quer mudar algo'], ['recusou', 'Não quer'], ['pensar', 'Vai pensar']], 'aprovou'), aprovar],
  });
  d.addEventListener('change', () => {
    const disse = escolhido(d, 'disse');
    aprovar.hidden = so.hidden = disse !== 'aprovou';
    d.botao.textContent = { aprovou: 'Aprovar e marcar horário', mudar: 'Mudar o plano', recusou: 'Anotar que não quer', pensar: 'Anotar que vai pensar' }[disse];
  });
  val.refaz();
}

/* Um plano */

// `receber` anota o pagamento de uma parcela; `reabrir` desfaz a aprovação; `anteriores` são os planos que já acabaram.
export function telaPlano(id, mostrar, { receber, reabrir, anteriores } = {}) {
  const p = paciente(id), itens = doPlano(p), ok = aprovados(p), espera = naFase(p, 'enviado'), novos = naFase(p, 'novo');
  const feitos = itens.filter((t) => t.feito).length, parcelas = p.plano?.parcelas ?? [], desconto = p.plano?.desconto ?? 0;
  const estado = p.plano?.aprovado && ok.length ? `Aprovado em ${completa(p.plano.aprovado)}.` : espera.length ? `Enviado em ${completa(p.plano.enviado)}.` : '';
  const manda = () => {
    const quais = ok.length ? ok : itens, proposta = p.plano?.proposta ?? {};
    abreMensagem({
      quem: id, titulo: `Mandar para ${p.nome}`, aoEnviar: (t) => { chamou(undefined, p, t); mostrar(); },
      texto: (comPrecos) => textoPlano(p, quais, { desconto: ok.length ? desconto : proposta.desconto, parcelas: ok.length ? Math.max(1, ...parcelas.map((x) => x.de)) : proposta.parcelas, comPrecos }),
    });
  };
  const dentes = new Set(itens.flatMap((t) => t.dentes ?? [t.dente]).filter(Boolean));
  const conta = (rotulo, valor, classe) => e('div', { class: `conta ${classe ?? ''}` }, e('span', {}, rotulo), e('span', {}, reais(valor)));
  const vencimento = (x) => (x.vence < hoje ? `Venceu ${haDias(x.vence)}` : `Vence ${quando(x.vence)}`);
  return {
    aba: 'planos', voltar: [dosPlanos, 'Planos'], titulo: `Plano de ${p.nome}`, sub: `${estado} ${itens.length ? `${feitos} de ${itens.length} feitos.` : 'Nada no plano ainda.'}`.trim(),
    acoes: itens.length ? [e('a', { class: 'botao', href: folhaDe(id) }, 'Imprimir'), (ok.length > 0 || !novos.length) && e('button', { type: 'button', class: 'botao principal verde', id: 'mandar', on: { click: manda } }, icone('conversa'), 'Mandar no WhatsApp')]
      : e('a', { class: 'botao principal', href: novoPlano(id) }, 'Escolher os tratamentos'),
    corpo: [
      novos.length > 0 && e('p', { class: 'cartao quente faixa-de-aviso' }, e('span', {}, `${reais(soma(novos))} ainda não ${novos.length > 1 ? 'foram enviados' : 'foi enviado'} para o paciente.`), e('span', { class: 'botoes' }, real && e('button', { type: 'button', class: 'botao texto', id: `resposta-${id}`, on: { click: () => painelResposta(id, mostrar) } }, 'Respondeu'), e('a', { class: 'botao', href: novoPlano(id) }, 'Rever e mandar'))),
      espera.length > 0 && e('p', { class: 'cartao quente faixa-de-aviso' }, e('span', {}, `${reais(soma(espera))} esperando resposta.`), e('button', { type: 'button', class: 'botao', id: `resposta-${id}`, on: { click: () => painelResposta(id, mostrar) } }, 'Respondeu')),
      dentes.size > 0 && e('section', { class: 'cartao boca-toda so-pc' }, e('div', { class: 'titulo' }, e('h2', {}, 'Dentes deste plano'), legenda()), odontograma(p, { denticao: p.denticao, so: dentes })),
      itens.length > 0 && e('div', { class: 'colunas' },
        e('section', { class: 'cartao' }, e('h2', {}, 'Tratamentos'), itens.map((t) => e('label', { class: 'linha' },
          e('input', { type: 'checkbox', class: 'feito', id: `feito-${t.id}`, checked: Boolean(t.feito), disabled: t.tirado, 'aria-label': `${titulo(t)}, feito`, on: { change: (ev) => { marcaFeito(id, t.id, ev.target.checked); mostrar(); } } }),
          e('span', { class: 'figura' }, desenho(t)), e('span', { class: 'oque' }, e('strong', {}, titulo(t)), e('span', {}, t.feito ? maiuscula(feitoEm(t)) : situacao(p, t))), e('strong', { class: 'preco' }, precoDe(t.preco)))),
        porMarcar(p).some((t) => t.preco !== undefined && !t.fase) && e('button', { type: 'button', class: 'botao texto', id: 'marcar', on: { click: () => painelMarcar({ quem: id }, mostrar) } }, 'Marcar horário')),
        ok.length > 0 && e('section', { class: 'cartao' }, e('h2', {}, 'Valor'), conta('Tratamentos', soma(ok)), desconto > 0 && conta('Desconto', desconto), conta('Total', total(p), 'total'),
          parcelas.map((x, i) => linha(null, nomeDaParcela(x), x.paga ? `Pag${x.de === 1 ? 'o' : 'a'} ${quando(x.paga.data)}, ${x.paga.como}` : `${vencimento(x)}, ${x.parcial ? 'faltam ' : ''}${reais(x.valor)}`,
            x.paga ? e('span', { class: 'etiqueta paga' }, x.de === 1 ? 'Pago' : 'Paga') : receber && e('button', { type: 'button', class: 'botao', id: `receber-${i}`, 'aria-label': `Receber ${nomeDaParcela(x).toLowerCase()}`, on: { click: () => receber(i) } }, 'Receber'))),
          reabrir && ok.length > 0 && !espera.length && !novos.length && e('p', { class: 'ver' }, e('button', { type: 'button', class: 'botao texto', id: 'reabrir', on: { click: reabrir } }, 'Desfazer a aprovação')))),
      anteriores?.length > 0 && e('section', { class: 'cartao' }, e('h2', {}, 'Planos anteriores'), anteriores.map((x) => linha(null, x.nome, x.sub, e('strong', { class: 'preco' }, reais(x.valor))))),
    ],
  };
}

/* Plano novo */

const vista = {};

export function telaNovoPlano(id, mostrar) {
  const p = paciente(id), nomeDoRascunho = `plano ${id}`;
  // Num plano novo do produto, entra logo o que a ficha já tem a fazer.
  const naProposta = p.tratamentos.filter((t) => ['novo', 'enviado'].includes(t.fase)), soltos = real ? p.tratamentos.filter((t) => !t.feito && t.preco === undefined) : [];
  const propostos = naProposta.length ? naProposta : soltos.map((t) => ({ ...t, preco: daTabela(t).preco ?? 0 }));
  const r = rascunho(nomeDoRascunho) ?? {
    itens: propostos.map(({ tipo, dente, faces, preco, ...t }) => ({ tipo, dente, faces, preco, ...(real && { id: t.id, nome: t.nome, feito: t.feito }) })),
    desconto: p.plano?.proposta?.desconto ? reais(p.plano.proposta.desconto) : '', parcelas: p.plano?.proposta?.parcelas ?? 1,
  };
  const guarda = () => guardaRascunho(nomeDoRascunho, r);
  const semPropostos = { ...p, tratamentos: p.tratamentos.filter((t) => !naProposta.includes(t) && !r.itens.some((x) => x.id === t.id)) };
  const comRascunho = { ...semPropostos, tratamentos: [...semPropostos.tratamentos, ...r.itens.map((t, i) => ({ ...t, id: t.id ?? `r${i}` }))] };
  if (vista.id !== id) Object.assign(vista, { id, dente: r.itens.find((t) => t.dente)?.dente ?? 14, quadrante: null });
  if (!presente(p, vista.dente) && !p.ausentes?.includes(vista.dente)) vista.dente = 16;
  vista.quadrante ??= ((Math.floor(vista.dente / 10) - 1) % 4) + 1;
  const n = vista.dente, tem = (tipo, dente, nome) => r.itens.findIndex((t) => t.tipo === tipo && t.dente === dente && t.nome === nome);
  const tira = (i) => { r.itens.splice(i, 1); guarda(); mostrar(); };
  const troca = (tipo, dente) => {
    const i = tem(tipo, dente);
    if (i >= 0) { tira(i); return; }
    const solto = soltos.find((t) => t.tipo === tipo && t.dente === dente);
    r.itens.push({ tipo, dente, preco: tabela[tipo].preco, ...(tipo === 'restauracao' && { faces: ['oclusal'] }), ...(solto && { id: solto.id, faces: solto.faces }) });
    guarda();
    mostrar();
  };
  const escolhe = (tipo) => {
    const jaTem = semPropostos.tratamentos.some((t) => t.tipo === tipo && t.dente === n && !t.feito && !soltos.includes(t)), pode = !jaTem && (tipo === 'implante' ? n < 50 : presente(p, n));
    return e('button', { type: 'button', id: `t-${tipo}`, 'aria-pressed': String(tem(tipo, n) >= 0), disabled: !pode, on: { click: () => troca(tipo, n) } }, desenho({ tipo, dente: n }), maiuscula(tipos[tipo].nome));
  };
  const botoes = e('div', { class: 'salvar' });
  const val = valores(() => soma(r.itens), r, (v, conta) => {
    Object.assign(r, { desconto: v.texto, parcelas: v.parcelas });
    guarda();
    const vale = v.final !== null && r.itens.length > 0;
    conta.replaceChildren(...(r.itens.length && v.final === null ? [v.bruto ? erroDoDesconto() : e('p', { class: 'dica' }, 'Um plano precisa de ter algum valor.')] : [e('div', { class: 'conta' }, e('span', {}, 'Tratamentos'), e('span', {}, reais(v.bruto))),
      e('div', { class: 'conta total' }, e('span', {}, 'Total'), e('span', {}, reais(v.final ?? 0))), v.parcelas > 1 && vale && e('p', { class: 'dica' }, emParcelas(v.final, v.parcelas))].filter(Boolean)));
    const salva = (fase, texto) => { if (salvaPlano(id, { itens: r.itens, desconto: v.desconto, parcelas: v.parcelas }, fase, texto)) vai(dosPlanos); };
    botoes.replaceChildren(
      e('button', { type: 'button', class: 'botao principal verde', id: 'mandar', disabled: !vale, on: { click: () => abreMensagem({
        quem: id, titulo: `Mandar para ${p.nome}`, texto: (comPrecos) => textoPlano(p, r.itens, { desconto: v.desconto, parcelas: v.parcelas, comPrecos }),
        aoEnviar: (t) => salva('enviado', t),
      }) } }, icone('conversa'), 'Mandar no WhatsApp'),
      e('button', { type: 'button', class: 'botao texto', id: 'guardar', disabled: !vale, on: { click: () => salva('novo') } }, e('span', {}, 'Guardar', e('span', { class: 'so-pc' }, ' sem mandar'))));
  });
  val.refaz();
  const temLimpeza = tem('limpeza', undefined) >= 0;
  return {
    aba: 'planos', voltar: [dosPlanos, 'Planos'], titulo: `Plano de ${p.nome}`, sub: 'Toque no dente e escolha o tratamento. O preço vem da sua tabela.', subCelular: 'Toque no dente e escolha',
    acoes: botoes, acoesNoFim: true,
    corpo: [
      e('section', { class: 'cartao boca-toda' }, e('div', { class: 'titulo' }, e('h2', {}, 'Odontograma'), legenda()),
        odontograma(comRascunho, { denticao: p.denticao, escolhido: n, quadrante: vista.quadrante, escolher: (d) => { vista.dente = d; mostrar(); }, verQuadrante: (q) => { vista.quadrante = q; mostrar(); } }),
        e('div', { class: 'detalhe em-pe' }, e('h3', {}, `${n}, ${existe(n) ? nome(n) : ''}`), e('div', { class: 'tratamentos', role: 'group', 'aria-label': `Tratamentos do ${n}` }, comDente.map(escolhe)))),
      e('div', { class: 'colunas' },
        e('section', { class: 'cartao' }, e('div', { class: 'titulo' }, e('h2', {}, 'No plano'), real ? e('button', { type: 'button', class: 'botao texto', id: 'sem-dente', on: { click: () => semDente((t) => { const solto = soltos.find((x) => x.tipo === t.tipo && x.nome === t.nome); r.itens.push({ ...t, ...(solto && { id: solto.id }) }); guarda(); mostrar(); }, (t) => tem(t.tipo, undefined, t.nome) >= 0) } }, 'Tratamento sem dente')
          : !temLimpeza && e('button', { type: 'button', class: 'botao texto', id: 'limpeza', on: { click: () => troca('limpeza') } }, 'Pôr uma limpeza')),
          r.itens.map((t, i) => linha(e('span', { class: 'figura' }, desenho(t)), titulo(t), t.feito ? maiuscula(feitoEm(t)) : t.tipo === 'coroa' && tem('canal', t.dente) >= 0 ? 'Depois do canal' : daTabela(t).sessoes ? `${daTabela(t).sessoes} sessões` : '1 sessão', [e('strong', { class: 'preco' }, precoDe(t.preco)),
            e('button', { type: 'button', class: 'fechar', id: `tirar-${i}`, 'aria-label': `Tirar ${titulo(t).toLowerCase()}`, on: { click: () => tira(i) } }, icone('fechar'))])),
          !r.itens.length && e('p', { class: 'vazio' }, 'Nada ainda. Escolha um dente e um tratamento.'),
          propostos.length > 0 && e('button', { type: 'button', class: 'botao texto', id: 'como-estava', on: { click: () => { largaRascunho(nomeDoRascunho); mostrar(); } } }, 'Voltar ao que estava')),
        e('section', { class: 'cartao valores' }, e('h2', {}, 'Valor'), val.campos, val.conta, botoes)),
    ],
  };
}

// O que não se marca num dente: a limpeza e o que mais houver na tabela.
function semDente(usar, jaEsta) {
  const opcoes = [{ tipo: 'limpeza', preco: tabela.limpeza.preco }, ...outros.map((o) => ({ tipo: 'outro', nome: o.nome, preco: o.preco }))].filter((t) => !jaEsta(t));
  const d = painel({
    titulo: 'Tratamento sem dente', sub: 'O preço vem da sua tabela.', acao: opcoes.length > 0 && 'Pôr no plano',
    corpo: opcoes.length ? e('fieldset', {}, e('legend', {}, 'Qual'), opcoes.map((t, i) => e('label', { class: 'resposta' }, e('input', { type: 'radio', name: 'qual', value: String(i), checked: !i }), e('span', { class: 'oque' }, e('strong', {}, titulo(t)), e('span', {}, precoDe(t.preco)))))) : e('p', { class: 'vazio' }, 'Já estão todos no plano.'),
    aoUsar: () => { usar(opcoes[escolhido(d, 'qual')]); return true; },
  });
}

/* A folha que o paciente leva para casa */

const naFolha = { odontograma: true, precos: true, parcelas: true, assinar: true };

// `cro` leva a quem falta preencher o CRO.
export function telaFolha(id, mostrar, { cro: preencher }) {
  const p = paciente(id), itens = aprovados(p).length ? aprovados(p) : doPlano(p), aprovado = aprovados(p).length > 0;
  const proposta = aprovado ? {} : p.plano?.proposta ?? {}, desconto = aprovado ? p.plano?.desconto ?? 0 : proposta.desconto ?? 0;
  const final = (centavos(soma(itens)) - centavos(desconto)) / 100, parcelas = p.plano?.parcelas ?? [], dados = consultorio();
  const textoParcelas = parcelas.length > 1 && parcelas.every((x) => x.de === parcelas.length && diaDoMes(x.vence) === diaDoMes(parcelas[0].vence))
    ? `${emParcelas(final, parcelas.length)}, todo dia ${diaDoMes(parcelas[0].vence)}, a partir de ${mes(parcelas[0].vence)}.` : aprovado && parcelas.length ? parcelas.map((x) => `${reais(x.valor)} em ${completa(x.paga?.data ?? x.vence)}`).join(', ') : `${emParcelas(final, proposta.parcelas ?? 1)}.`;
  const caixa = (k, rotulo) => e('label', { class: 'opcao' }, e('input', { type: 'checkbox', id: `folha-${k}`, checked: naFolha[k], on: { change: (ev) => { naFolha[k] = ev.target.checked; mostrar(); } } }), rotulo);
  const cro = temCRO();
  return {
    aba: 'planos', voltar: [planoDe(id), `Plano de ${p.nome}`], titulo: 'Folha do plano', sub: `É esta folha que ${p.nome} leva para casa.`,
    acoes: cro ? e('button', { type: 'button', class: 'botao principal', id: 'imprimir', on: { click: () => print() } }, 'Imprimir') : e('button', { type: 'button', class: 'botao principal', id: 'cro', on: { click: preencher } }, 'Preencher o CRO'),
    corpo: [e('div', { class: 'com-folha' },
      e('section', { class: 'cartao' }, e('fieldset', {}, e('legend', {}, 'O que sai na folha'), e('div', { class: 'opcoes empilhadas' }, caixa('odontograma', 'Odontograma'), caixa('precos', 'Preço de cada item'), caixa('parcelas', 'Parcelas'), caixa('assinar', 'Lugar para assinar'))),
        !cro && e('p', { class: 'alerta' }, icone('atencao'), 'Sem o CRO, a folha não pode ser impressa.')),
      e('article', { class: 'folha', 'aria-label': 'Folha do plano' },
        e('header', {}, e('p', {}, e('strong', {}, assinatura.consultorio), e('span', { class: dados.endereco ? null : 'falta' }, dados.endereco || 'Endereço por preencher')), e('p', {}, p.nome, e('span', {}, comAno(hoje)))),
        e('h2', {}, 'Plano de tratamento'),
        naFolha.odontograma && [odontograma(p, { denticao: p.denticao, so: new Set(itens.flatMap((t) => t.dentes ?? [t.dente]).filter(Boolean)) }), legenda()],
        e('div', { class: 'itens' }, itens.map((t) => linha(e('span', { class: 'figura' }, desenho(t)), titulo(t), t.tirado ? 'Não vai ser feito' : t.feito ? maiuscula(feitoEm(t)) : (t.sessoes ?? daTabela(t)?.sessoes) ? `${t.sessoes?.total ?? daTabela(t).sessoes} sessões${t.sessoes?.feitas ? `, ${t.sessoes.feitas} feita${t.sessoes.feitas > 1 ? 's' : ''}` : ''}` : '1 sessão', naFolha.precos && precoDe(t.preco)))),
        desconto > 0 && e('div', { class: 'conta' }, e('span', {}, 'Desconto'), e('span', {}, reais(desconto))), e('div', { class: 'conta total' }, e('span', {}, 'Total'), e('span', {}, reais(final))),
        naFolha.parcelas && e('p', {}, textoParcelas),
        e('footer', {}, naFolha.assinar && e('p', {}, p.responsavel?.[1] ?? p.nome, e('span', {}, 'De acordo com o plano')), e('p', {}, assinatura.nome, cro ? e('span', {}, `CRO ${dados.cro.replace(/^cro\s*/i, '')}`) : e('span', { class: 'falta' }, 'CRO por preencher')))))],
  };
}
