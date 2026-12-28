// O estado da demonstração e tudo o que o muda. Vive na aba do navegador.
import { deLeite } from '../static/dente.js';
import { agora, hoje, hora, quando, somaDias, somaMeses } from './datas.js';
import { centavos, divide, reais, soma } from './dinheiro.js';
import { comeco } from './exemplos.js';
import { comecado, tabela, tipos, titulo } from './tratamentos.js';

const chave = 'ficha-do-dentista-2';

let estado = comeco();
try {
  const guardado = JSON.parse(sessionStorage.getItem(chave));
  if (guardado?.agenda) estado = guardado;
} catch { /* sem armazenamento, a demonstração vale só até recarregar */ }

function guarda() {
  try { sessionStorage.setItem(chave, JSON.stringify(estado)); } catch { /* idem */ }
}

export const recomeca = () => { estado = comeco(); guarda(); };
export const rascunho = (nome) => estado.rascunhos[nome];
export const guardaRascunho = (nome, valor) => { estado.rascunhos[nome] = valor; guarda(); };
export const largaRascunho = (nome) => { delete estado.rascunhos[nome]; guarda(); };

// O aviso com o Desfazer aparece na primeira tela que se abre depois da mudança, e some ao sair dela.
export function avisoEm(endereco) {
  if (!estado.aviso) return null;
  estado.aviso.em ??= endereco;
  if (estado.aviso.em !== endereco) delete estado.aviso;
  guarda();
  return estado.aviso;
}

function comDesfazer(texto, muda) {
  const { aviso: _, ...antes } = estado;
  const anterior = JSON.stringify(antes);
  const resposta = muda(estado);
  estado.aviso = { texto, anterior };
  guarda();
  return resposta;
}

// Para o passeio poder voltar ao que havia antes da última mudança.
export const antesDoAviso = () => estado.aviso?.anterior;
export const repoe = (texto) => { estado = JSON.parse(texto); guarda(); };

export function desfaz() {
  if (estado.aviso) estado = JSON.parse(estado.aviso.anterior);
  guarda();
}

const novoId = (s, letra) => `${letra}${++s.serie}-novo`;

/* Pacientes e odontograma */

export const paciente = (id) => (Object.hasOwn(estado.pacientes, id) ? estado.pacientes[id] : undefined);
export const pacientes = () => Object.values(estado.pacientes).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
export const pendentes = (p) => p.tratamentos.filter((t) => !t.feito && t.fase !== 'recusado');
const noDente = (t, dente) => t.dente === dente || Boolean(t.dentes?.includes(dente));

// As marcas do odontograma saem dos tratamentos, para a ficha e o desenho nunca discordarem.
export function marcas(p, dente) {
  const ts = p.tratamentos.filter((t) => noDente(t, dente) && t.fase !== 'recusado');
  if (p.ausentes?.includes(dente) && !ts.some((t) => t.tipo === 'implante')) return [{ tipo: 'ausente' }];
  const ordem = { implante: 0, coroa: 1, protese: 1, restauracao: 2, selante: 3, canal: 4, extracao: 5 };
  return ts.map((t) => ({ tipo: t.tipo === 'protese' ? 'coroa' : t.tipo, feito: Boolean(t.feito), faces: t.faces, nome: t.tipo }))
    .sort((a, b) => ordem[a.nome] - ordem[b.nome]);
}

// O dente está na boca? Na criança, o permanente toma o lugar do de leite.
export function presente(p, n) {
  if (p.ausentes?.includes(n) || p.tratamentos.some((t) => t.tipo === 'extracao' && t.dente === n && t.feito)) return false;
  if (!p.nascidos) return !deLeite(n);
  return deLeite(n) ? !p.nascidos.includes(n - 40) : p.nascidos.includes(n);
}

// Aplica uma leitura à ficha. Devolve o tratamento que mudou, ou nada se já estava assim.
export function aplica(p, m) {
  const doDente = p.tratamentos.filter((t) => t.tipo === m.tipo && t.dente === m.dente);
  let t = doDente.find((x) => !x.feito);
  const novo = !t;
  if (novo && !m.feito && !m.comecou && doDente.some((x) => x.feito === hoje)) return null;
  if (novo) {
    p.serie = (p.serie ?? 0) + 1;
    t = { id: `${p.id}-${p.serie}`, tipo: m.tipo, ...(m.dente && { dente: m.dente }) };
  }
  const antes = JSON.stringify(t);
  if (m.faces) t.faces = m.faces;
  if (m.material !== undefined) t.material = m.material;
  if (m.comecou || (m.feito && m.sessao && m.sessao < (t.sessoes?.total ?? m.sessao))) {
    const feitas = m.sessao ?? Math.max(1, t.sessoes?.feitas ?? 0);
    t.sessoes = { ...t.sessoes, desde: t.sessoes?.desde ?? hoje, feitas, total: Math.max(t.sessoes?.total ?? 2, feitas + 1) };
  } else if (m.feito) t.feito = hoje;
  if (t.feito) delete t.fase;
  if (!novo && JSON.stringify(t) === antes) return null;
  if (novo) {
    // O que apareceu agora por fazer entra no plano, com o preço da tabela, à espera de ir para o paciente.
    if (!t.feito && !comecado(t)) Object.assign(t, { preco: tabela[t.tipo].preco, fase: 'novo' });
    p.tratamentos.push(t);
  }
  return t;
}

export function mudaTratamento(id, m) {
  comDesfazer(m.feito ? 'Marcado como feito' : 'Tratamento a fazer', (s) => aplica(s.pacientes[id], m));
}

export function marcaFeito(id, qual, feito) {
  comDesfazer(feito ? 'Marcado como feito' : 'Voltou para a fazer', (s) => {
    const t = s.pacientes[id].tratamentos.find((x) => x.id === qual);
    if (feito) { t.feito = hoje; delete t.fase; }
    else delete t.feito;
  });
}

export function nasceu(id, dente) {
  comDesfazer(`O ${dente} entrou no odontograma`, (s) => {
    const p = s.pacientes[id];
    p.nascidos.push(dente);
    p.ausentes = p.ausentes.filter((n) => n !== dente + 40);
  });
}

export function salvaAtendimento(id, texto, mudancas, retorno, resumo) {
  comDesfazer(resumo, (s) => {
    const p = s.pacientes[id];
    const mudou = mudancas.map((m) => aplica(p, m)).filter(Boolean).filter((t) => t.feito || comecado(t));
    const c = s.agenda.find((x) => x.quem === id && x.data === hoje);
    p.atendimentos.unshift({ data: hoje, titulo: mudou.length ? titulo(mudou[0]) : c && !c.registrado ? c.oque.split(',')[0] : 'Atendimento', texto });
    delete p.ultima;
    if (mudou.some((t) => t.tipo === 'limpeza')) s.retornos = s.retornos.filter((r) => r.quem !== id || r.motivo !== 'Limpeza');
    if (retorno) s.retornos.push({ id: novoId(s, 'r'), quem: id, combinado: hoje, ...retorno });
    if (c) Object.assign(c, { atendido: true, registrado: true });
    delete s.rascunhos[id];
  });
}

/* Agenda */

export const abre = 8 * 60 + 30, fecha = 18 * 60, almoco = [12 * 60, 14 * 60];
const porHora = (a, b) => a.data.localeCompare(b.data) || a.inicio - b.inicio;
export const dia = (data = hoje) => estado.agenda.filter((c) => c.data === data).sort(porHora);
export const consulta = (id) => dia().find((c) => c.quem === id);
export const horario = (cid) => estado.agenda.find((c) => c.id === cid);
export const proximaConsulta = () => dia().find((c) => !c.atendido && c.situacao !== 'faltou');
const valem = () => estado.agenda.filter((c) => !c.registrado && c.situacao !== 'faltou').sort(porHora);
export const consultaDe = (tratamento) => valem().find((c) => c.tratamento === tratamento);
export const proximaDe = (id) => valem().find((c) => c.quem === id && c.data > hoje);
export const comHorario = () => valem().filter((c) => c.retorno && c.data > hoje);

// Horários em que cabem `min` minutos: as horas cheias ou, se nenhuma couber, o começo do intervalo livre.
export function livres(data, min, menos) {
  const ocupados = [almoco, ...dia(data).filter((c) => c.id !== menos && c.situacao !== 'faltou').map((c) => [c.inicio, c.inicio + c.min]), [fecha, fecha]].sort((a, b) => a[0] - b[0]);
  const achados = [];
  let de = data < hoje ? fecha : data === hoje ? Math.max(abre, Math.ceil(agora / 30) * 30) : abre;
  for (const [comeca, acaba] of ocupados) {
    if (comeca - de >= min) {
      const cheias = [];
      for (let i = Math.ceil(de / 60) * 60; i + min <= comeca; i += 60) cheias.push(i);
      achados.push(...(cheias.length ? cheias : [de]));
    }
    de = Math.max(de, acaba);
  }
  return achados;
}

const as = (data, inicio) => `${quando(data).replace(/^em /, 'dia ')}, às ${hora(inicio)}`;

export function marca({ quem, oque, tratamento, data, inicio, min, retorno }) {
  return comDesfazer(`${paciente(quem).nome}: horário marcado para ${as(data, inicio)}`, (s) => {
    const c = { id: novoId(s, 'a'), situacao: 'marcado', quem, oque, tratamento, data, inicio, min };
    if (retorno) {
      c.retorno = hoje;
      s.retornos = s.retornos.filter((r) => r.id !== retorno);
    }
    s.agenda.push(c);
    return c.id;
  });
}

export function muda(cid, data, inicio) {
  comDesfazer(`Horário mudado para ${as(data, inicio)}`, (s) => Object.assign(s.agenda.find((c) => c.id === cid), { data, inicio, situacao: 'marcado' }));
}

export function desmarca(cid, voltar) {
  comDesfazer('Horário desmarcado', (s) => {
    const c = s.agenda.find((x) => x.id === cid);
    s.agenda = s.agenda.filter((x) => x !== c);
    if (voltar) s.retornos.push({ id: novoId(s, 'r'), quem: c.quem, motivo: c.oque, tratamento: c.tratamento, min: c.min, data: c.data, porque: 'Desmarcado' });
  });
}

export function situa(cid, situacao) {
  const c = horario(cid);
  comDesfazer({ marcado: 'Marcado', confirmou: 'Confirmou', chegou: 'Chegou', faltou: 'Não veio. Foi para Retornos' }[situacao], (s) => {
    s.agenda.find((x) => x.id === cid).situacao = situacao;
    s.retornos = s.retornos.filter((r) => r.falta !== cid);
    if (situacao === 'faltou') s.retornos.push({ id: novoId(s, 'r'), quem: c.quem, motivo: c.oque, tratamento: c.tratamento, min: c.min, data: c.data, falta: cid, porque: 'Não veio' });
  });
}

/* Retornos */

const emOrdem = (a, b) => a.data.localeCompare(b.data);
export const retorno = (rid) => estado.retornos.find((r) => r.id === rid);
export const retornoDe = (id) => estado.retornos.filter((r) => r.quem === id).sort(emOrdem)[0];
export function retornos() {
  const todos = [...estado.retornos].sort(emOrdem), limite = somaDias(hoje, 30);
  return { passou: todos.filter((r) => r.data <= hoje), logo: todos.filter((r) => r.data > hoje && r.data <= limite), depois: todos.filter((r) => r.data > limite) };
}

const semWhats = 'Na demonstração, o WhatsApp não abre. A mensagem conta como enviada';
export const chamou = (rid) => comDesfazer(semWhats, (s) => { if (rid) s.retornos.find((r) => r.id === rid).mensagem = hoje; });

/* Planos */

export const doPlano = (p) => p.tratamentos.filter((t) => t.preco !== undefined && t.fase !== 'recusado');
export const naFase = (p, fase) => doPlano(p).filter((t) => t.fase === fase);
export const aprovados = (p) => naFase(p, undefined);
export const total = (p) => (centavos(soma(aprovados(p))) - centavos(p.plano?.desconto ?? 0)) / 100;

export function situacao(p, t) {
  if (t.feito) return null;
  const c = consultaDe(t.id), { nome: _, fim } = tipos[t.tipo];
  if (c?.atendido) return 'Falta registrar o de hoje';
  if (comecado(t)) return `${t.sessoes.feitas} de ${t.sessoes.total} sessões${c ? `, segue ${quando(c.data)}` : ''}`;
  if (c) return `Marcad${fim} para ${as(c.data, c.inicio).replace(',', '')}`;
  if (t.fase) return { novo: 'Ainda não enviado', enviado: `Esperando a resposta${p.responsavel ? p.responsavel[0].replace('com a', ' da').replace('com o', ' do') : ''}`, recusado: 'Não quis por enquanto' }[t.fase];
  const antes = t.depoisDe && p.tratamentos.find((x) => x.id === t.depoisDe);
  return antes && !antes.feito ? `Depois d${tipos[antes.tipo].fim} ${tipos[antes.tipo].nome}` : 'Sem horário';
}

export const porMarcar = (p) => aprovados(p).filter((t) => !t.feito && !consultaDe(t.id));

// Troca o que ainda não foi aprovado pelo que está no rascunho.
export function salvaPlano(id, { itens, desconto, parcelas }, fase) {
  comDesfazer(fase === 'enviado' ? semWhats : 'Plano guardado', (s) => {
    const p = s.pacientes[id];
    p.tratamentos = p.tratamentos.filter((t) => t.feito || !['novo', 'enviado'].includes(t.fase));
    for (const { tipo, dente, faces, preco } of itens) {
      p.serie = (p.serie ?? 0) + 1;
      p.tratamentos.push({ id: `${id}-${p.serie}`, tipo, dente, faces, preco, fase, ...(tabela[tipo].sessoes && { sessoes: { feitas: 0, total: tabela[tipo].sessoes } }) });
    }
    for (const t of p.tratamentos) {
      const canal = t.tipo === 'coroa' && t.fase && p.tratamentos.find((x) => x.tipo === 'canal' && x.dente === t.dente && !x.feito);
      if (canal) t.depoisDe = canal.id;
    }
    p.plano = { parcelas: [], ...p.plano, proposta: { desconto, parcelas }, ...(fase === 'enviado' && { enviado: hoje }) };
    delete p.plano.pensando;
    delete s.rascunhos[`plano ${id}`];
  });
}

export function responde(id, resposta, { desconto = 0, parcelas = 1 } = {}) {
  const textos = { aprovou: 'Plano aprovado', pensar: 'Anotado: vai pensar', recusou: 'Anotado: não quer por enquanto' };
  comDesfazer(textos[resposta], (s) => {
    const p = s.pacientes[id], ts = naFase(p, 'enviado');
    if (resposta === 'pensar') { p.plano.pensando = hoje; return; }
    delete p.plano.pensando;
    delete p.plano.proposta;
    if (resposta === 'recusou') { for (const t of ts) t.fase = 'recusado'; return; }
    const valor = (centavos(soma(ts)) - centavos(desconto)) / 100;
    for (const t of ts) delete t.fase;
    p.plano.aprovado = hoje;
    p.plano.desconto = (centavos(p.plano.desconto ?? 0) + centavos(desconto)) / 100;
    p.plano.parcelas.push(...divide(valor, parcelas).map((v, i) => ({ n: i + 1, de: parcelas, valor: v, vence: somaMeses(hoje, i + 1) })));
  });
}

/* Caixa */

export const nomeDaParcela = (x) => (x.de === 1 ? 'Pagamento único' : `Parcela ${x.n} de ${x.de}`);
export const parcelaDe = (id, i) => paciente(id)?.plano?.parcelas[i];

export function aReceber() {
  const fim = `${hoje.slice(0, 7)}-31`;
  return pacientes().flatMap((p) => (p.plano?.parcelas ?? []).map((x, i) => ({ ...x, i, quem: p.id }))).filter((x) => !x.paga && x.vence <= fim)
    .sort((a, b) => a.vence.localeCompare(b.vence));
}
export const atrasadas = () => aReceber().filter((x) => x.vence < hoje);
export const recebidos = () => estado.recebidos.filter((r) => r.data.slice(0, 7) === hoje.slice(0, 7)).sort((a, b) => b.data.localeCompare(a.data));

export function recebe(id, i, { valor, como, data }) {
  comDesfazer(`${reais(valor)} de ${paciente(id).nome} no caixa`, (s) => {
    const p = s.pacientes[id], x = p.plano.parcelas[i], falta = centavos(x.valor) - centavos(valor);
    s.recebidos.unshift({ quem: id, nome: p.nome, ref: nomeDaParcela(x), data, como, valor });
    if (falta > 0) Object.assign(x, { valor: falta / 100, parcial: true });
    else x.paga = { data, como };
  });
}

export function anota(pagamento) {
  comDesfazer(`${reais(pagamento.valor)} no caixa`, (s) => s.recebidos.unshift(pagamento));
}

/* Documentos */

export const documentos = () => [...estado.documentos].sort((a, b) => b.data.localeCompare(a.data));
export const documento = (did) => estado.documentos.find((d) => d.id === did);
export const consultorio = () => estado.consultorio;
export const temCRO = () => /\d{2}/.test(estado.consultorio.cro);
export const mudaConsultorio = (dados) => { Object.assign(estado.consultorio, dados); guarda(); };

export function salvaDocumento(d, nomeDoRascunho) {
  return comDesfazer('Documento guardado', (s) => {
    const { id = novoId(s, 'doc'), ...resto } = d, velho = s.documentos.find((x) => x.id === id);
    if (velho) Object.assign(velho, resto);
    else s.documentos.unshift({ id, data: hoje, ...resto });
    delete s.rascunhos[nomeDoRascunho];
    return id;
  });
}

