// Desenha dentes pelo número da FDI (11 a 48 e, de leite, 51 a 85).
// Uma marca é { tipo, feito, faces }: vermelho é o que falta fazer, azul o que está feito.

const formas = {
  incisivo: {
    raiz: 'M14 42C14 26 17 9 20 5C23 9 26 26 26 42Z',
    coroa: 'M12.5 41Q20 37 27.5 41L29.5 60Q29.5 66 24.5 66L15.5 66Q10.5 66 10.5 60Z',
  },
  canino: {
    raiz: 'M13.5 42C13.5 24 17 6 20 2C23 6 26.5 24 26.5 42Z',
    coroa: 'M12 41Q20 36.5 28 41C30.5 48 30 56 26.5 60.5L20 67.5L13.5 60.5C10 56 9.5 48 12 41Z',
  },
  premolar: {
    raiz: 'M12.5 43C13 26 16.5 9 20 5C23.5 9 27 26 27.5 43Z',
    coroa: 'M10.5 42Q20 37 29.5 42C33 50 32 60 29 65Q24.5 67.5 20 63.5Q15.5 67.5 11 65C8 60 7 50 10.5 42Z',
  },
  molar: {
    raiz: 'M7.5 43C6.5 27 8 11 11.5 6C15.5 11 17.5 24 19 34L21 34C22.5 24 24.5 11 28.5 6C32 11 33.5 27 32.5 43Z',
    coroa: 'M7 42Q20 36.5 33 42C37 50 36 60 33 65Q28 68.5 24 64.5Q20 67.5 16 64.5Q12 68.5 7 65C4 60 3 50 7 42Z',
  },
};

// O que cada procedimento acrescenta por cima do dente. A coroa e a limpeza pintam a própria coroa.
const tracos = {
  canal: 'M12 15C12.5 28 14 38 17 49M28 15C27.5 28 26 38 23 49',
  canalUnico: 'M20 14V49',
  extracao: 'M7 8L33 64M33 8L7 64',
  selante: 'M13 55q3.5-4 7 0t7 0',
  implante: 'M20 10V40M14 16h12M13.5 22h13M13 28h14M13 34h14',
};

const lados = {
  cima: 'M2 2H26L19 9H9Z',
  baixo: 'M2 26H26L19 19H9Z',
  esquerda: 'M2 2V26L9 19V9Z',
  direita: 'M26 2V26L19 19V9Z',
  meio: 'M9 9H19V19H9Z',
};

export const quadrante = (n) => ((Math.floor(n / 10) - 1) % 4) + 1;
export const deLeite = (n) => n > 50;
export const inferior = (n) => quadrante(n) > 2;
// O odontograma vê-se de frente: a direita do paciente fica à esquerda da tela.
export const direitaDoPaciente = (n) => quadrante(n) === 1 || quadrante(n) === 4;

export const existe = (n) => Number.isInteger(n) && n > 10 && n < 90 && n % 10 > 0 && n % 10 <= (deLeite(n) ? 5 : 8);

const nomes = ['incisivo central', 'incisivo lateral', 'canino', 'primeiro pré-molar', 'segundo pré-molar', 'primeiro molar', 'segundo molar', 'terceiro molar'];

export function nome(n) {
  const d = n % 10, base = deLeite(n) && d > 3 ? nomes[d + 1] : nomes[d - 1];
  return `${base} ${inferior(n) ? 'inferior' : 'superior'} ${direitaDoPaciente(n) ? 'direito' : 'esquerdo'}${deLeite(n) ? ' de leite' : ''}`;
}

function forma(n) {
  const d = n % 10;
  if (d < 3) return 'incisivo';
  if (d === 3) return 'canino';
  return d < 6 && !deLeite(n) ? 'premolar' : 'molar';
}

// Em que lado do quadrado fica cada face: a mesial olha para o meio da boca e a vestibular para fora.
function lado(n, face) {
  switch (face) {
    case 'mesial': return direitaDoPaciente(n) ? 'direita' : 'esquerda';
    case 'distal': return direitaDoPaciente(n) ? 'esquerda' : 'direita';
    case 'vestibular': return inferior(n) ? 'baixo' : 'cima';
    case 'lingual': return inferior(n) ? 'cima' : 'baixo';
    default: return 'meio';
  }
}

function no(nome, atributos) {
  const e = document.createElementNS('http://www.w3.org/2000/svg', nome);
  for (const [k, v] of Object.entries(atributos)) e.setAttribute(k, v);
  return e;
}

const caminho = (d, classe) => no('path', { d, class: classe });
const estado = (marca) => (marca.feito ? 'feito' : 'fazer');

export function dente(n, marcas = []) {
  const svg = no('svg', { viewBox: '0 0 40 70', class: 'dente', 'aria-hidden': 'true' });
  const g = no('g', inferior(n) ? { transform: 'matrix(1 0 0 -1 0 70)' } : {});
  const tem = (tipo) => marcas.find((m) => m.tipo === tipo);
  const { raiz, coroa } = formas[forma(n)];
  svg.append(g);
  if (tem('ausente') || tem('extracao')?.feito) {
    g.append(caminho(raiz, 'ausente'), caminho(coroa, 'ausente'));
    return svg;
  }
  const implante = tem('implante'), pintada = tem('coroa') ?? tem('limpeza') ?? (implante && { ...implante, tipo: 'coroa' });
  g.append(implante ? caminho(tracos.implante, `implante ${estado(implante)}`) : caminho(raiz, 'raiz'), caminho(coroa, pintada ? `${pintada.tipo} ${estado(pintada)}` : 'coroa-sa'));
  for (const m of marcas) {
    if (m.tipo === 'restauracao') g.append(no('circle', { cx: 20, cy: 54, r: 5.5, class: `restauracao ${estado(m)}` }));
    if (m.tipo === 'canal') g.append(caminho(forma(n) === 'molar' ? tracos.canal : tracos.canalUnico, `canal ${estado(m)}`));
    if (m.tipo === 'extracao') g.append(caminho(tracos.extracao, `extracao ${estado(m)}`));
    if (m.tipo === 'selante') g.append(caminho(tracos.selante, `selante ${estado(m)}`));
  }
  return svg;
}

// O quadrado com as cinco faces. Uma restauração sem faces indicadas conta como oclusal.
export function faces(n, marcas = []) {
  const svg = no('svg', { viewBox: '0 0 28 28', class: 'faces', 'aria-hidden': 'true' });
  for (const d of Object.values(lados)) svg.append(caminho(d, 'face'));
  for (const m of marcas) {
    if (m.tipo !== 'restauracao') continue;
    for (const f of m.faces ?? ['oclusal']) svg.append(caminho(lados[lado(n, f)], `face ${estado(m)}`));
  }
  return svg;
}
