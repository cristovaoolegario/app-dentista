// Nomes e frases dos tratamentos.
import { quando } from './datas.js';

export const tipos = {
  restauracao: { nome: 'restauração', plural: 'restaurações', fim: 'a' },
  canal: { nome: 'canal', plural: 'canais', fim: 'o' },
  coroa: { nome: 'coroa', plural: 'coroas', fim: 'a' },
  extracao: { nome: 'extração', plural: 'extrações', fim: 'a' },
  selante: { nome: 'selante', plural: 'selantes', fim: 'o' },
  limpeza: { nome: 'limpeza', plural: 'limpezas', fim: 'a' },
};
export const comDente = ['restauracao', 'canal', 'coroa', 'extracao', 'selante'];
export const comMaterial = ['restauracao', 'coroa'];
export const nomesDasFaces = ['oclusal', 'mesial', 'distal', 'vestibular', 'lingual'];

export const maiuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const lista = (itens) => (itens.length < 2 ? itens.join('') : `${itens.slice(0, -1).join(', ')} e ${itens.at(-1)}`);
export const titulo = (t) => maiuscula(tipos[t.tipo].nome) + (t.dente ? ` do ${t.dente}` : '');
export const feitoEm = (t) => `feit${tipos[t.tipo].fim}${t.feito === 'antes' ? '' : ` ${quando(t.feito)}`}`;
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
