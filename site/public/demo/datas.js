// Datas como texto AAAA-MM-DD. A demonstração vive sempre no mesmo dia; no produto, a página diz qual é.
export const hoje = document.body?.dataset.hoje ?? '2027-03-09';
export const agora = Number(document.body?.dataset.agora ?? 13 * 60 + 40); // as horas são minutos desde a meia-noite

const meses = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const mesesSemAcento = meses.map((m) => m.replace('ç', 'c'));

const partes = (d) => d.split('-').map(Number);
const texto = (t) => new Date(t).toISOString().slice(0, 10);

export function dataValida(ano, mes, dia) {
  const d = new Date(Date.UTC(ano, mes - 1, dia));
  return d.getUTCMonth() === mes - 1 && d.getUTCDate() === dia ? texto(d) : null;
}

export function somaDias(d, n) {
  const [a, m, dia] = partes(d);
  return texto(Date.UTC(a, m - 1, dia + n));
}

// Um mês depois de 31 de janeiro é o último dia de fevereiro, não 3 de março.
export function somaMeses(d, n) {
  const [a, m, dia] = partes(d);
  const ultimo = new Date(Date.UTC(a, m + n, 0)).getUTCDate();
  return texto(Date.UTC(a, m - 1 + n, Math.min(dia, ultimo)));
}

export const curta = (d) => { const [, m, dia] = d.split('-'); return `${dia}/${m}`; };
export const completa = (d) => `${curta(d)}/${d.slice(0, 4)}`;
export const mesCurto = (d) => meses[partes(d)[1] - 1].slice(0, 3);
export const diaDoMes = (d) => partes(d)[2];

// "9 de setembro", com o ano só quando não é este.
export function porExtenso(d) {
  const [a, m, dia] = partes(d);
  return `${dia === 1 ? '1º' : dia} de ${meses[m - 1]}${a === partes(hoje)[0] ? '' : ` de ${a}`}`;
}

export function quando(d) {
  if (d === hoje) return 'hoje';
  if (d === somaDias(hoje, -1)) return 'ontem';
  if (d === somaDias(hoje, 1)) return 'amanhã';
  return `em ${d.slice(0, 4) === hoje.slice(0, 4) ? curta(d) : completa(d)}`;
}

export const hora = (m) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
export const mes = (d) => meses[partes(d)[1] - 1];
export const comAno = (d) => porExtenso(d).replace(/( de \d{4})?$/, ` de ${d.slice(0, 4)}`);
export const entre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);

const dias = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
const diaDaSemana = (d) => new Date(d).getUTCDay();
export const nomeDoDia = (d) => dias[diaDaSemana(d)];

// De segunda a sexta, ou a sábado se o consultório abrir. Nos dias seguintes, já mostra a semana que vem.
const comSabado = document.body?.dataset.sabado !== undefined;
export function semana(d) {
  const n = diaDaSemana(d), segunda = somaDias(d, n === 6 && !comSabado ? 2 : 1 - n);
  return (comSabado ? [0, 1, 2, 3, 4, 5] : [0, 1, 2, 3, 4]).map((i) => somaDias(segunda, i));
}
export const domingo = (d) => diaDaSemana(d) === 0;

// "8 a 12 de março" ou "29 de março a 2 de abril"
export function intervalo(a, b) {
  return `${mes(a) === mes(b) ? diaDoMes(a) : porExtenso(a)} a ${porExtenso(b)}`;
}

export function haDias(d) {
  const n = entre(d, hoje);
  if (n === 0) return 'hoje';
  return n > 0 ? `há ${n} dia${n > 1 ? 's' : ''}` : `em ${-n} dia${n < -1 ? 's' : ''}`;
}

export function daquiA(inicio) {
  const m = inicio - agora;
  if (m <= 0) return 'agora';
  if (m < 60) return `em ${m} minutos`;
  return `em ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}

export const maiusculo = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export const maiusculaDoMes = (d) => maiusculo(mes(d));
