// Dinheiro: as contas são feitas em centavos, para as parcelas somarem sempre o total.
export const reais = (n) => n.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }).replace(/\s/g, '\u00a0');
export const precoDe = (n) => (n ? reais(n) : 'Sem cobrança');
export const centavos = (n) => Math.round(n * 100);
export const soma = (itens) => itens.reduce((t, x) => t + centavos(x.preco ?? x.valor ?? 0), 0) / 100;

// Lê "R$ 1.234,56", "1234,5" e "90". Devolve null se não for um valor.
export function leReais(texto) {
  let s = texto.replace(/R\$|\s/g, '');
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$|^\d+,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.');
  else if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n < 1_000_000 ? n : null;
}

// Divide em n parcelas; o centavo que sobra vai na última.
export function divide(valor, n) {
  const total = centavos(valor), base = Math.floor(total / n);
  return Array.from({ length: n }, (_, i) => (i === n - 1 ? total - base * (n - 1) : base) / 100);
}

export function emParcelas(valor, n) {
  if (n === 1) return `${reais(valor)} à vista`;
  const v = divide(valor, n);
  return `${n} parcelas de ${reais(v[0])}${v[0] === v.at(-1) ? '' : `, a última de ${reais(v.at(-1))}`}`;
}

const ate19 = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
const dezenas = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const centenas = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];

function ate999(n) {
  if (n === 100) return 'cem';
  const d = n % 100;
  return [centenas[Math.floor(n / 100)], d < 20 ? ate19[d] : [dezenas[Math.floor(d / 10)], ate19[d % 10]].filter(Boolean).join(' e ')].filter(Boolean).join(' e ');
}

export function extenso(n) {
  const mil = Math.floor(n / 1000), resto = n % 1000;
  const milhar = mil ? (mil === 1 ? 'mil' : `${ate999(mil)} mil`) : '';
  if (!milhar) return ate999(resto) || 'zero';
  return resto ? `${milhar}${resto < 100 || resto % 100 === 0 ? ' e ' : ' '}${ate999(resto)}` : milhar;
}

export function reaisPorExtenso(valor) {
  const total = centavos(valor), r = Math.floor(total / 100), c = total % 100;
  return [r && `${extenso(r)} ${r === 1 ? 'real' : 'reais'}`, c && `${extenso(c)} ${c === 1 ? 'centavo' : 'centavos'}`].filter(Boolean).join(' e ') || 'zero real';
}
