// Pacientes inventados e o que se pode fazer com eles. Tudo fica na aba do navegador.
import { hoje } from './datas.js';
import { deLeite } from '../static/dente.js';
import { comecado, tipos, titulo } from './tratamentos.js';

const chave = 'ficha-do-dentista-1';

// `feito` é a data, 'antes' quando já vinha de trás, ou vazio quando está por fazer.
// `preco` só existe no que está no plano; `null` é um tratamento ainda sem preço.
const comeco = () => ({
  pacientes: {
    bianca: {
      nome: 'Bianca Torres', idade: 22, fone: '(11) 90000-0022', fim: 'a', proximo: ['Volta em 07/04'],
      tratamentos: [], atendimentos: [{ data: '2027-03-08', titulo: 'Aparelho', texto: 'Troca dos elásticos e do fio superior. Volta em 30 dias.' }],
    },
    caio: {
      nome: 'Caio Bastos', idade: 38, fone: '(11) 90000-0038', fim: 'o', proximo: ['Volta em 02/08'],
      tratamentos: [{ id: 'c1', tipo: 'restauracao', dente: 15, faces: ['oclusal', 'distal'], material: 'Resina', feito: '2027-02-02' }],
      atendimentos: [{ data: '2027-02-02', titulo: 'Restauração do 15', texto: 'Restaurei o 15 com resina, oclusal e distal. Volta em 6 meses.' }],
    },
    celia: {
      nome: 'Célia Prado', idade: 58, fone: '(11) 90000-0058', fim: 'a', proximo: ['Limpeza passou há 5 dias'], ausentes: [18, 28, 38, 48],
      tratamentos: [{ id: 'p1', tipo: 'coroa', dente: 36, material: 'Porcelana', feito: 'antes' }],
      atendimentos: [{ data: '2026-09-04', titulo: 'Limpeza', texto: 'Limpeza. Gengiva boa. Volta em 6 meses.' }],
    },
    davi: {
      nome: 'Davi Rocha', idade: 7, fone: '(11) 90000-0077', responsavel: ['com a mãe', 'Renata Rocha'], fim: 'o',
      denticao: 'mista', nascidos: [16, 26, 36, 46, 31, 41], ausentes: [51], notas: { 51: 'Caiu em janeiro.' }, plano: 'Enviado há 7 dias',
      tratamentos: [
        { id: 'd0', tipo: 'restauracao', dente: 75, faces: ['oclusal'], feito: '2026-09-14' },
        { id: 'd1', tipo: 'selante', dente: 46, preco: 90, situacao: 'Aprovado, hoje às 17:00' },
        { id: 'd2', tipo: 'selante', dente: 36, preco: 90, situacao: 'Esperando a resposta da mãe' },
        { id: 'd3', tipo: 'selante', dente: 26, preco: 90, situacao: 'Esperando a resposta da mãe' },
        { id: 'd4', tipo: 'selante', dente: 16, preco: 90, situacao: 'Esperando a resposta da mãe' },
      ],
      atendimentos: [
        { data: '2027-03-02', titulo: 'Avaliação', texto: 'Avaliação com a mãe. Sem cárie nova. Os quatro primeiros molares permanentes têm sulco fundo. Passei selante nos quatro.' },
        { data: '2026-09-14', titulo: 'Restauração do 75', texto: 'Restauração do 75, oclusal. Colaborou bem.' },
      ],
    },
    helena: {
      nome: 'Helena Prates', idade: 34, fone: '(11) 90000-0027', fim: 'a', ausentes: [18, 28, 38, 48],
      tratamentos: [
        { id: 'h0', tipo: 'restauracao', dente: 17, faces: ['oclusal'], feito: 'antes' },
        { id: 'h1', tipo: 'canal', dente: 46, feito: 'antes' },
        { id: 'h2', tipo: 'coroa', dente: 46, feito: 'antes' },
        { id: 'h3', tipo: 'restauracao', dente: 36, faces: ['oclusal', 'mesial'], preco: 260, situacao: 'Marcada para hoje' },
        { id: 'h4', tipo: 'restauracao', dente: 37, faces: ['oclusal'], preco: 260 },
      ],
      atendimentos: [{ data: '2027-02-22', titulo: 'Avaliação', texto: 'Avaliação. Cárie no 36 e no 37. Passei o plano e ela aprovou em 2 vezes.' }],
    },
    irene: {
      nome: 'Irene Campos', idade: 67, fone: '(11) 90000-0067', fim: 'a', atencao: ['Pressão alta', 'Medir antes de anestesiar.'],
      ausentes: [18, 28, 36, 37, 38, 46, 47, 48], proximo: ['11/03, 8:30', 'Prova da prótese'], tratamentos: [],
      atendimentos: [{ data: '2027-02-25', titulo: 'Moldagem', texto: 'Moldagem para a prótese de baixo. Pressão 14 por 9 antes de começar.' }],
    },
    marcelo: {
      nome: 'Marcelo Pinto', idade: 45, fone: '(11) 90000-0045', fim: 'o', ausentes: [18, 48], proximo: ['Volta em setembro'],
      tratamentos: [{ id: 'm1', tipo: 'limpeza', feito: hoje }],
      atendimentos: [{ data: hoje, titulo: 'Limpeza', texto: 'Limpeza. Tártaro nos dentes da frente de baixo. Volta em 6 meses.' }],
    },
    otavio: {
      nome: 'Otávio Reis', idade: 52, fone: '(11) 90000-0052', fim: 'o', proximo: ['Orçamento sem resposta'], plano: 'Enviado há 15 dias',
      tratamentos: [
        { id: 'o1', tipo: 'canal', dente: 24, preco: 980, situacao: 'Esperando a resposta' },
        { id: 'o2', tipo: 'coroa', dente: 24, preco: 1450, situacao: 'Esperando a resposta', depoisDe: 'o1' },
      ],
      atendimentos: [{ data: '2027-02-22', titulo: 'Avaliação', texto: 'Avaliação. O 24 quebrou e precisa de canal e coroa. Mandei o orçamento.' }],
    },
    sofia: { nome: 'Sofia Lemos', idade: 29, fone: '(11) 90000-0029', fim: 'a', tratamentos: [], atendimentos: [] },
    tiago: {
      nome: 'Tiago Nunes', idade: 41, fone: '(11) 90000-0041', fim: 'o', atencao: ['Alergia a penicilina', 'Toma losartana todo dia.'], alergia: true,
      ausentes: [18, 28, 48],
      tratamentos: [
        { id: 't0', tipo: 'restauracao', dente: 16, faces: ['oclusal'], feito: 'antes' },
        { id: 't1', tipo: 'restauracao', dente: 14, faces: ['oclusal', 'distal'], feito: 'antes' },
        { id: 't2', tipo: 'coroa', dente: 46, feito: 'antes' },
        { id: 't3', tipo: 'limpeza', feito: '2027-02-23', preco: 180 },
        { id: 't4', tipo: 'canal', dente: 26, preco: 980, sessoes: { feitas: 1, total: 2, desde: '2027-02-23' }, situacao: '1 de 2 sessões, segue hoje' },
        { id: 't5', tipo: 'coroa', dente: 26, preco: 1450, depoisDe: 't4' },
        { id: 't6', tipo: 'restauracao', dente: 36, faces: ['oclusal', 'mesial'], preco: 260 },
        { id: 't7', tipo: 'extracao', dente: 38, preco: 420 },
      ],
      ultima: 'Três condutos localizados, medicação e curativo. Falta fechar o canal.',
      atendimentos: [
        { data: '2027-02-23', titulo: 'Canal do 26', texto: 'Limpeza e começo do canal do 26. Três condutos localizados, medicação e curativo. Volta em duas semanas.' },
        { data: '2027-02-16', titulo: 'Avaliação', texto: 'Avaliação. Dor no 26 ao mastigar. Cárie no 36 e siso 38 para tirar. Passei o plano e ele aprovou em 4 vezes.' },
      ],
    },
  },
  dia: [
    { hora: '8:30', quem: 'marcelo', oque: 'Limpeza', tratamento: 'm1', atendido: true, registrado: true },
    { hora: '10:00', quem: 'helena', oque: 'Restauração do 36', tratamento: 'h3', atendido: true },
    { hora: '14:00', quem: 'tiago', oque: 'Canal do 26, segunda sessão', tratamento: 't4' },
    { hora: '15:30', quem: 'sofia', oque: 'Primeira consulta' },
    { hora: '17:00', quem: 'davi', oque: 'Selante do 46', tratamento: 'd1' },
  ],
  rascunhos: {},
});

const exemplos = {
  helena: ['Restaurei o 36 com resina, oclusal e mesial, com anestesia. Sem dor na saída. Volta em 6 meses para revisão.',
    'Fiz o de baixo que estava doendo, ficou bom. Ver de novo no mês que vem.'],
  tiago: ['Terminei o canal do 26, três condutos obturados. Volta em 15 dias para fazer a coroa do 26.'],
  davi: ['Selante no 46. Colaborou bem. Volta em 6 meses para revisão.'],
  sofia: ['Primeira consulta. Limpeza. Precisa restaurar o 14, oclusal. Volta semana que vem.'],
};
export const exemplosDe = (id) => exemplos[id] ?? [];

let estado = comeco();
try {
  const guardado = JSON.parse(sessionStorage.getItem(chave));
  if (guardado?.pacientes) estado = guardado;
} catch { /* sem armazenamento, a demonstração vale só até recarregar */ }

function guarda() {
  try { sessionStorage.setItem(chave, JSON.stringify(estado)); } catch { /* idem */ }
}

export const paciente = (id) => (Object.hasOwn(estado.pacientes, id) ? estado.pacientes[id] : undefined);
export const pacientes = () => Object.entries(estado.pacientes).map(([id, p]) => ({ id, ...p }));
export const dia = () => estado.dia;
export const consulta = (id) => estado.dia.find((c) => c.quem === id);
export const aviso = () => estado.aviso;
export const doPlano = (p) => p.tratamentos.filter((t) => t.preco !== undefined);
export const pendentes = (p) => p.tratamentos.filter((t) => !t.feito);
export const recomeca = () => { estado = comeco(); guarda(); };
export const rascunho = (id) => estado.rascunhos[id] ?? '';
export const guardaRascunho = (id, texto) => { estado.rascunhos[id] = texto; guarda(); };
export const fechaAviso = () => { delete estado.aviso; guarda(); };

// As marcas do odontograma saem dos tratamentos, para a ficha e o desenho nunca discordarem.
export function marcas(p, dente) {
  if (p.ausentes?.includes(dente)) return [{ tipo: 'ausente' }];
  const ordem = { coroa: 0, restauracao: 1, selante: 2, canal: 3, extracao: 4 };
  return p.tratamentos.filter((t) => t.dente === dente)
    .map((t) => ({ tipo: t.tipo, feito: Boolean(t.feito), faces: t.faces })).sort((a, b) => ordem[a.tipo] - ordem[b.tipo]);
}

export function situacao(p, t) {
  if (t.feito) return null;
  if (comecado(t)) return t.situacao ?? `${t.sessoes.feitas} de ${t.sessoes.total} sessões`;
  const antes = t.depoisDe && p.tratamentos.find((x) => x.id === t.depoisDe);
  if (t.situacao) return t.situacao;
  return antes && !antes.feito ? `Depois d${tipos[antes.tipo].fim} ${tipos[antes.tipo].nome}` : 'Sem horário';
}

// Aplica uma leitura à ficha. Devolve o tratamento que mudou, ou nada se já estava assim.
export function aplica(p, m) {
  const doDente = p.tratamentos.filter((t) => t.tipo === m.tipo && t.dente === m.dente);
  let t = doDente.find((x) => !x.feito);
  const novo = !t;
  if (novo && !m.feito && !m.comecou && doDente.some((x) => x.feito === hoje)) return null;
  t ??= { id: `n${p.tratamentos.length}-${m.tipo}-${m.dente ?? ''}`, tipo: m.tipo, ...(m.dente && { dente: m.dente }) };
  const antes = JSON.stringify(t);
  if (m.faces) t.faces = m.faces;
  if (m.material !== undefined) t.material = m.material;
  if (m.comecou || (m.feito && m.sessao && m.sessao < (t.sessoes?.total ?? m.sessao))) {
    const feitas = m.sessao ?? Math.max(1, t.sessoes?.feitas ?? 0);
    t.sessoes = { desde: hoje, ...t.sessoes, feitas, total: Math.max(t.sessoes?.total ?? 2, feitas + 1) };
    delete t.situacao;
  } else if (m.feito) {
    t.feito = hoje;
    delete t.situacao;
  }
  if (!novo && JSON.stringify(t) === antes) return null;
  if (novo) {
    if (!t.feito) t.preco = null; // passa a fazer parte do plano
    p.tratamentos.push(t);
  }
  return t;
}

// Guarda como estava antes, para o Desfazer. `muda` recebe o estado e pode alterá-lo.
function comDesfazer(id, texto, muda) {
  const { aviso: _, ...antes } = estado;
  const anterior = JSON.stringify(antes);
  muda(estado);
  estado.aviso = { quem: id, texto, anterior };
  guarda();
}

export function desfaz() {
  if (estado.aviso) estado = JSON.parse(estado.aviso.anterior);
  guarda();
}

export function salvaAtendimento(id, texto, mudancas, retorno, resumo) {
  comDesfazer(id, resumo, (s) => {
    const p = s.pacientes[id];
    const feitos = mudancas.map((m) => aplica(p, m)).filter(Boolean);
    const noDente = feitos.filter((t) => t.feito || comecado(t));
    const c = s.dia.find((x) => x.quem === id);
    p.atendimentos.unshift({ data: hoje, titulo: noDente.length ? titulo(noDente[0]) : c && !c.registrado ? c.oque.split(',')[0] : 'Atendimento', texto });
    if (retorno) p.retorno = retorno;
    if (c) Object.assign(c, { atendido: true, registrado: true });
    delete s.rascunhos[id];
  });
}

export function mudaTratamento(id, m) {
  comDesfazer(id, m.feito ? 'Marcado como feito' : 'Tratamento a fazer', (s) => aplica(s.pacientes[id], m));
}

export function nasceu(id, dente) {
  comDesfazer(id, `O ${dente} entrou no odontograma`, (s) => {
    const p = s.pacientes[id];
    p.nascidos.push(dente);
    p.ausentes = p.ausentes.filter((n) => n !== dente + 40);
  });
}

export const proximaConsulta = () => estado.dia.find((c) => !c.atendido);

// O dente está na boca? Na criança, o permanente toma o lugar do de leite.
export function presente(p, n) {
  if (p.ausentes?.includes(n) || p.tratamentos.some((t) => t.tipo === 'extracao' && t.dente === n && t.feito)) return false;
  if (!p.nascidos) return !deLeite(n);
  return deLeite(n) ? !p.nascidos.includes(n - 40) : p.nascidos.includes(n);
}
