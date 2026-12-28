// Como a demonstração começa: consultório e pacientes inventados, na terça, 9 de março de 2027.
import { hoje, somaDias } from './datas.js';
import { tabela } from './tratamentos.js';

const seg = somaDias(hoje, -1), qua = somaDias(hoje, 1), qui = somaDias(hoje, 2), sex = somaDias(hoje, 3);
const h = (horas, min = 0) => horas * 60 + min;
const parcela = (n, de, valor, vence, paga) => ({ n, de, valor, vence, ...(paga && { paga: { data: vence, como: paga } }) });
const preco = (tipo) => tabela[tipo].preco;

// `feito` é a data, 'antes' quando já vinha de trás, ou vazio quando está por fazer.
// `preco` só existe no que está no plano. `fase` diz se o paciente ainda não aprovou:
// 'novo' (por mandar), 'enviado' (sem resposta) ou 'recusado'.
const pacientes = () => ({
  alice: {
    nome: 'Alice Teles', idade: 48, fone: '(11) 90000-0048', fim: 'a',
    tratamentos: [{ id: 'al1', tipo: 'restauracao', dente: 24, faces: ['oclusal'], preco: preco('restauracao') }],
    plano: { aprovado: '2027-02-18', parcelas: [parcela(1, 1, 260, '2027-02-18', 'Pix')] },
    atendimentos: [{ data: '2027-02-18', titulo: 'Avaliação', texto: 'Avaliação. Cárie no 24. Pagou na hora.' }],
  },
  bianca: {
    nome: 'Bianca Torres', idade: 22, fone: '(11) 90000-0022', fim: 'a',
    tratamentos: [24, 25].map((dente) => ({ id: `b${dente}`, tipo: 'restauracao', dente, faces: ['oclusal'], preco: preco('restauracao') })),
    plano: { aprovado: '2027-03-05', parcelas: [parcela(1, 1, 520, '2027-04-05')] },
    atendimentos: [{ data: seg, titulo: 'Aparelho', texto: 'Troca dos elásticos e do fio superior. Cárie no 24 e no 25, para restaurar. Volta em 30 dias.' }],
  },
  caio: {
    nome: 'Caio Bastos', idade: 38, fone: '(11) 90000-0038', fim: 'o',
    tratamentos: [{ id: 'c1', tipo: 'restauracao', dente: 15, faces: ['oclusal', 'distal'], material: 'Resina', feito: '2027-02-02' }],
    atendimentos: [{ data: '2027-02-02', titulo: 'Restauração do 15', texto: 'Restaurei o 15 com resina, oclusal e distal. Volta em 6 meses.' }],
  },
  celia: {
    nome: 'Célia Prado', idade: 58, fone: '(11) 90000-0058', fim: 'a', ausentes: [18, 28, 38, 48],
    tratamentos: [{ id: 'p1', tipo: 'coroa', dente: 36, material: 'Porcelana', feito: 'antes' }],
    atendimentos: [{ data: '2026-09-04', titulo: 'Limpeza', texto: 'Limpeza. Gengiva boa. Volta em 6 meses.' }],
  },
  clara: {
    nome: 'Clara Melo', idade: 51, fone: '(11) 90000-0051', fim: 'a',
    tratamentos: [{ id: 'cl1', tipo: 'canal', dente: 11, feito: 'antes' }, { id: 'cl2', tipo: 'coroa', dente: 11, material: 'Porcelana', feito: seg }],
    atendimentos: [{ data: seg, titulo: 'Coroa do 11', texto: 'Coroa do 11 em porcelana, cimentada. Mordida conferida. Volta em 4 semanas para revisão.' }],
  },
  davi: {
    nome: 'Davi Rocha', idade: 7, fone: '(11) 90000-0077', responsavel: ['com a mãe', 'Renata Rocha'], fim: 'o',
    denticao: 'mista', nascidos: [16, 26, 36, 46, 31, 41], ausentes: [51], notas: { 51: 'Caiu em janeiro.' },
    tratamentos: [
      { id: 'd0', tipo: 'restauracao', dente: 75, faces: ['oclusal'], feito: '2026-09-14' },
      { id: 'd1', tipo: 'selante', dente: 46, preco: preco('selante') },
      ...[36, 26, 16].map((dente) => ({ id: `d${dente}`, tipo: 'selante', dente, preco: preco('selante'), fase: 'enviado' })),
    ],
    plano: { enviado: '2027-03-02', aprovado: '2027-03-02', parcelas: [parcela(1, 1, 90, '2027-04-09')] },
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
      { id: 'h3', tipo: 'restauracao', dente: 36, faces: ['oclusal', 'mesial'], preco: preco('restauracao') },
      { id: 'h4', tipo: 'restauracao', dente: 37, faces: ['oclusal'], preco: preco('restauracao') },
    ],
    plano: { aprovado: '2027-02-22', parcelas: [parcela(1, 2, 260, '2027-03-01', 'Pix'), parcela(2, 2, 260, hoje)] },
    atendimentos: [{ data: '2027-02-22', titulo: 'Avaliação', texto: 'Avaliação. Cárie no 36 e no 37. Passei o plano e ela aprovou em 2 vezes.' }],
  },
  irene: {
    nome: 'Irene Campos', idade: 67, fone: '(11) 90000-0018', fim: 'a', atencao: ['Pressão alta', 'Medir antes de anestesiar.'],
    ausentes: [18, 28, 38, 48],
    tratamentos: [{ id: 'i1', tipo: 'protese', nome: 'Prótese de cima', dentes: [14, 15, 16], preco: preco('protese'), sessoes: { feitas: 1, total: 3, desde: '2027-02-25' } }],
    plano: { aprovado: '2027-02-05', parcelas: [parcela(1, 3, 600, '2027-02-05', 'Cartão'), parcela(2, 3, 600, '2027-03-05'), parcela(3, 3, 600, '2027-04-05')] },
    atendimentos: [{ data: '2027-02-25', titulo: 'Moldagem', texto: 'Moldagem para a prótese de cima. Pressão 14 por 9 antes de começar.' }],
  },
  ivo: {
    nome: 'Ivo Sales', idade: 26, fone: '(11) 90000-0026', fim: 'o',
    tratamentos: [{ id: 'iv1', tipo: 'extracao', dente: 48, preco: preco('extracao') }],
    plano: { aprovado: '2027-02-24', parcelas: [parcela(1, 1, 420, '2027-02-24', 'Pix')] },
    atendimentos: [{ data: '2027-02-24', titulo: 'Avaliação', texto: 'Avaliação. Siso 48 inclinado, para tirar. Pagou na hora.' }],
  },
  leo: {
    nome: 'Leo Barros', idade: 16, fone: '(11) 90000-0016', fim: 'o', tratamentos: [],
    atendimentos: [{ data: '2027-02-11', titulo: 'Aparelho', texto: 'Manutenção do aparelho. Volta em 30 dias.' }],
  },
  marcelo: {
    nome: 'Marcelo Pinto', idade: 45, fone: '(11) 90000-0045', fim: 'o', ausentes: [18, 38, 48],
    tratamentos: [
      { id: 'm1', tipo: 'limpeza', feito: hoje },
      { id: 'm2', tipo: 'restauracao', dente: 47, faces: ['oclusal', 'distal'], feito: 'antes' },
      { id: 'm3', tipo: 'restauracao', dente: 36, faces: ['oclusal'], feito: 'antes' },
    ],
    atendimentos: [{ data: hoje, titulo: 'Limpeza', texto: 'Limpeza. Tártaro nos dentes da frente de baixo. Volta em 6 meses.' }],
  },
  nina: {
    nome: 'Nina Duarte', idade: 31, fone: '(11) 90000-0031', fim: 'a',
    tratamentos: [{ id: 'n1', tipo: 'restauracao', dente: 26, faces: ['oclusal'], material: 'Resina', feito: '2026-09-10' }],
    atendimentos: [{ data: '2026-09-10', titulo: 'Restauração do 26', texto: 'Restaurei o 26 com resina, oclusal. Volta em 6 meses para revisão.' }],
  },
  otavio: {
    nome: 'Otávio Reis', idade: 52, fone: '(11) 90000-0052', fim: 'o', ausentes: [46],
    tratamentos: [{ id: 'o1', tipo: 'implante', dente: 46, preco: preco('implante'), fase: 'enviado' }],
    plano: { enviado: '2027-02-22', parcelas: [], proposta: { desconto: 0, parcelas: 6 } },
    atendimentos: [{ data: '2027-02-22', titulo: 'Avaliação', texto: 'Avaliação. Perdeu o 46 há dois anos e quer pôr implante. Mandei o orçamento.' }],
  },
  otto: {
    nome: 'Otto Farias', idade: 39, fone: '(11) 90000-0039', fim: 'o',
    tratamentos: [{ id: 'ot1', tipo: 'restauracao', dente: 15, faces: ['oclusal'], material: 'Resina', feito: seg }],
    atendimentos: [{ data: seg, titulo: 'Restauração do 15', texto: 'Restaurei o 15 com resina, oclusal. Volta em 6 meses.' }],
  },
  rui: {
    nome: 'Rui Castro', idade: 44, fone: '(11) 90000-0044', fim: 'o', tratamentos: [],
    atendimentos: [{ data: '2026-09-08', titulo: 'Limpeza', texto: 'Limpeza. Volta em 6 meses.' }],
  },
  sofia: { nome: 'Sofia Lemos', idade: 29, fone: '(11) 90000-0029', fim: 'a', tratamentos: [], atendimentos: [] },
  tiago: {
    nome: 'Tiago Nunes', idade: 41, fone: '(11) 90000-0041', fim: 'o', atencao: ['Alergia a penicilina', 'Toma losartana todo dia.'], alergia: true,
    ausentes: [18, 28, 48],
    tratamentos: [
      { id: 't0', tipo: 'restauracao', dente: 16, faces: ['oclusal'], feito: 'antes' },
      { id: 't1', tipo: 'restauracao', dente: 14, faces: ['oclusal', 'distal'], feito: 'antes' },
      { id: 't2', tipo: 'coroa', dente: 46, feito: 'antes' },
      { id: 't3', tipo: 'limpeza', feito: '2027-02-23', preco: preco('limpeza') },
      { id: 't4', tipo: 'canal', dente: 26, preco: preco('canal'), sessoes: { feitas: 1, total: 2, desde: '2027-02-23' } },
      { id: 't5', tipo: 'coroa', dente: 26, preco: preco('coroa'), depoisDe: 't4' },
      { id: 't6', tipo: 'restauracao', dente: 36, faces: ['oclusal', 'mesial'], preco: preco('restauracao') },
      { id: 't7', tipo: 'extracao', dente: 38, preco: preco('extracao') },
    ],
    plano: {
      aprovado: '2027-02-16', desconto: 90,
      parcelas: [parcela(1, 4, 800, '2027-02-23', 'Pix'), parcela(2, 4, 800, '2027-03-23'), parcela(3, 4, 800, '2027-04-23'), parcela(4, 4, 800, '2027-05-23')],
    },
    ultima: 'Três condutos localizados, medicação e curativo. Falta fechar o canal.',
    atendimentos: [
      { data: '2027-02-23', titulo: 'Canal do 26', texto: 'Limpeza e começo do canal do 26. Três condutos localizados, medicação e curativo. Volta em duas semanas.' },
      { data: '2027-02-16', titulo: 'Avaliação', texto: 'Avaliação. Dor no 26 ao mastigar. Cárie no 36 e siso 38 para tirar. Passei o plano e ele aprovou em 4 vezes.' },
    ],
  },
});

const feita = { atendido: true, registrado: true };
const agenda = () => [
  { data: seg, inicio: h(8, 30), min: 60, quem: 'bianca', oque: 'Aparelho', ...feita },
  { data: seg, inicio: h(10), min: 60, quem: 'otto', oque: 'Restauração do 15', tratamento: 'ot1', ...feita },
  { data: seg, inicio: h(14), min: 120, quem: 'clara', oque: 'Coroa do 11', tratamento: 'cl2', ...feita },
  { data: hoje, inicio: h(8, 30), min: 60, quem: 'marcelo', oque: 'Limpeza', tratamento: 'm1', ...feita },
  { data: hoje, inicio: h(10), min: 90, quem: 'helena', oque: 'Restauração do 36', tratamento: 'h3', atendido: true },
  { data: hoje, inicio: h(14), min: 90, quem: 'tiago', oque: 'Canal do 26, segunda sessão', tratamento: 't4', situacao: 'confirmou' },
  { data: hoje, inicio: h(15, 30), min: 60, quem: 'sofia', oque: 'Primeira consulta' },
  { data: hoje, inicio: h(17), min: 45, quem: 'davi', oque: 'Selante do 46', tratamento: 'd1' },
  { data: qua, inicio: h(9), min: 60, quem: 'rui', oque: 'Limpeza', retorno: '2027-03-01' },
  { data: qua, inicio: h(11), min: 60, quem: 'nina', oque: 'Revisão' },
  { data: qui, inicio: h(8, 30), min: 120, quem: 'irene', oque: 'Prova da prótese', tratamento: 'i1' },
  { data: qui, inicio: h(14), min: 60, quem: 'leo', oque: 'Manutenção do aparelho', retorno: '2027-02-11' },
  { data: qui, inicio: h(16), min: 60, quem: 'alice', oque: 'Restauração do 24', tratamento: 'al1' },
  { data: sex, inicio: h(9), min: 90, quem: 'ivo', oque: 'Extração do 48', tratamento: 'iv1' },
].map((c, i) => ({ id: `a${i}`, situacao: 'marcado', ...c }));

const retornos = () => [
  { quem: 'otavio', motivo: 'Limpeza', data: '2027-02-26' },
  { quem: 'celia', motivo: 'Limpeza', data: '2027-03-04', mensagem: '2027-03-05' },
  { quem: 'clara', motivo: 'Revisão da coroa do 11', data: '2027-04-05' },
  { quem: 'bianca', motivo: 'Manutenção do aparelho', data: '2027-04-07' },
  { quem: 'caio', motivo: 'Revisão', data: '2027-08-02' },
  { quem: 'otto', motivo: 'Revisão', data: '2027-09-08' },
  { quem: 'marcelo', motivo: 'Limpeza', data: '2027-09-09' },
].map((r, i) => ({ id: `r${i}`, ...r }));

export function comeco() {
  const ps = pacientes();
  for (const [id, p] of Object.entries(ps)) p.id = id;
  return {
    pacientes: ps, agenda: agenda(), retornos: retornos(), rascunhos: {}, serie: 0,
    recebidos: [
      { quem: 'marcelo', nome: 'Marcelo Pinto', ref: 'Limpeza', data: hoje, como: 'Cartão', valor: 180 },
      { quem: 'bianca', nome: 'Bianca Torres', ref: 'Aparelho', data: seg, como: 'Pix', valor: 190 },
      { nome: 'Repasse do convênio', ref: '', data: '2027-03-05', como: 'Transferência', valor: 1240 },
      { quem: 'helena', nome: 'Helena Prates', ref: 'Parcela 1 de 2', data: '2027-03-01', como: 'Pix', valor: 260 },
    ],
    documentos: [
      { id: 'doc1', tipo: 'atestado', quem: 'helena', data: hoje, campos: { dias: '1', inicio: hoje } },
      { id: 'doc2', tipo: 'recibo', quem: 'marcelo', data: hoje, campos: { valor: 'R$ 180,00', ref: 'limpeza', quando: hoje } },
      { id: 'doc3', tipo: 'orientacoes', quem: 'tiago', data: '2027-02-23', campos: { depois: 'canal' } },
    ],
    consultorio: { cro: '', endereco: '', cidade: '' },
  };
}

const textos = {
  helena: ['Restaurei o 36 com resina, oclusal e mesial, com anestesia. Sem dor na saída. Volta em 6 meses para revisão.',
    'Fiz o de baixo que estava doendo, ficou bom. Ver de novo no mês que vem.'],
  tiago: ['Terminei o canal do 26, três condutos obturados. Volta em 15 dias para fazer a coroa do 26.'],
  davi: ['Selante no 46. Colaborou bem. Volta em 6 meses para revisão.'],
  sofia: ['Primeira consulta. Limpeza. Precisa restaurar o 14, oclusal. Volta semana que vem.'],
};
export const exemplosDe = (id) => textos[id] ?? [];
