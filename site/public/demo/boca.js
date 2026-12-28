// O que se sabe de cada dente, e o que uma leitura muda. Serve à demonstração e ao produto.
import { deLeite } from '../static/dente.js';
import { hoje } from './datas.js';
import { comecado, tabela } from './tratamentos.js';

export const pendentes = (p) => p.tratamentos.filter((t) => !t.feito && t.fase !== 'recusado');
const noDente = (t, dente) => t.dente === dente || Boolean(t.dentes?.includes(dente));

// As marcas do odontograma saem dos tratamentos, para a ficha e o desenho nunca discordarem.
export function marcas(p, dente) {
  const ts = p.tratamentos.filter((t) => noDente(t, dente) && t.fase !== 'recusado');
  if (p.ausentes?.includes(dente) && !ts.some((t) => t.tipo === 'implante')) return [{ tipo: 'ausente' }];
  if (!ts.length && p.porNascer && !deLeite(dente) && !p.nascidos.includes(dente)) return [{ tipo: 'ausente', porNascer: true }];
  const ordem = { implante: 0, coroa: 1, protese: 1, restauracao: 2, selante: 3, canal: 4, extracao: 5 };
  return ts.map((t) => ({ tipo: t.tipo === 'protese' ? 'coroa' : t.tipo, feito: Boolean(t.feito), faces: t.faces, nome: t.tipo }))
    .sort((a, b) => ordem[a.nome] - ordem[b.nome]);
}

// O dente está na boca? Na criança, o permanente toma o lugar do de leite. Com `porNascer`,
// tratar um permanente que não estava anotado quer dizer que ele já nasceu.
export function presente(p, n) {
  if (p.ausentes?.includes(n) || p.tratamentos.some((t) => t.tipo === 'extracao' && t.dente === n && t.feito)) return false;
  if (!p.nascidos) return !deLeite(n);
  if (p.porNascer && !deLeite(n)) return true;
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
  if (p.porNascer && m.dente && !deLeite(m.dente) && !p.nascidos.includes(m.dente)) p.nascidos.push(m.dente);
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
