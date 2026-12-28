// Datas como texto AAAA-MM-DD. A demonstração vive sempre no mesmo dia.
export const hoje = '2027-03-09';
export const agora = '13:40';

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
  return `em ${d.slice(0, 4) === hoje.slice(0, 4) ? curta(d) : completa(d)}`;
}

const minutos = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };

export function daquiA(hora) {
  const m = minutos(hora) - minutos(agora);
  if (m <= 0) return 'agora';
  if (m < 60) return `em ${m} minutos`;
  return `em ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
}
