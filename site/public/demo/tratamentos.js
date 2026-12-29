// Nomes e frases dos tratamentos.
import { quando } from './datas.js';

// Preço de tabela e tempo de cadeira, em minutos.
export const tabela = {
  limpeza: { preco: 180, min: 60 }, restauracao: { preco: 260, min: 60 }, canal: { preco: 980, min: 90, sessoes: 2 },
  coroa: { preco: 1450, min: 120 }, extracao: { preco: 420, min: 90 }, implante: { preco: 4200, min: 120 },
  selante: { preco: 90, min: 45 }, protese: { preco: 1800, min: 120 },
};

// Os que não têm desenho nos dentes, como a avaliação: { nome, preco, min }. Só o produto os tem.
export const outros = [];
export const daTabela = (t) => (t.tipo === 'outro' ? outros.find((o) => o.nome.toLowerCase() === t.nome.toLowerCase()) ?? { min: 60 } : tabela[t.tipo]);

export const tipos = {
  restauracao: { nome: 'restauração', plural: 'restaurações', fim: 'a' },
  canal: { nome: 'canal', plural: 'canais', fim: 'o' },
  coroa: { nome: 'coroa', plural: 'coroas', fim: 'a' },
  extracao: { nome: 'extração', plural: 'extrações', fim: 'a' },
  selante: { nome: 'selante', plural: 'selantes', fim: 'o' },
  limpeza: { nome: 'limpeza', plural: 'limpezas', fim: 'a' },
  implante: { nome: 'implante', plural: 'implantes', fim: 'o' },
  protese: { nome: 'prótese', plural: 'próteses', fim: 'a' },
  outro: { nome: 'tratamento', plural: 'tratamentos', fim: 'o' },
};
export const comDente = ['restauracao', 'canal', 'coroa', 'extracao', 'implante', 'selante'];
export const comMaterial = ['restauracao', 'coroa'];
export const nomesDasFaces = ['oclusal', 'mesial', 'distal', 'vestibular', 'lingual'];

export const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const lista = (itens) => (itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`);
export const titulo = (t) => t.nome ?? maiuscula(tipos[t.tipo].nome) + (t.dente ? ` do ${t.dente}` : '');
export const feitoEm = (t) => `feit${tipos[t.tipo].fim} ${t.feito === 'antes' ? 'antes de chegar aqui' : quando(t.feito)}`;
export const comecado = (t) => !t.feito && t.sessoes?.feitas > 0;

// "Resina, faces oclusal e mesial"
export function detalhe(t) {
  const faces = t.faces?.length ? `face${t.faces.length > 1 ? 's' : ''} ${lista(t.faces)}` : '';
  return maiuscula([t.material, faces].filter(Boolean).join(', '));
}

export function frase(t) {
  const { nome, fim } = tipos[t.tipo];
  if (comecado(t)) {
    const faltam = t.sessoes.total - t.sessoes.feitas;
    return `${maiuscula(nome)} começad${fim} ${quando(t.sessoes.desde)}, ${faltam > 1 ? `faltam ${faltam} sessões` : 'falta uma sessão'}.`;
  }
  const faces = t.faces?.length ? `, ${lista(t.faces)}` : '';
  const base = maiuscula(nome) + (t.material ? ` em ${t.material.toLowerCase()}` : '') + faces;
  return t.feito ? `${base}. ${maiuscula(feitoEm(t))}.` : `${base}, a fazer.`;
}
