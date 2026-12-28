// Desenha os dentes da apresentação: o odontograma da Helena e o plano de exemplo.
import { dente, direitaDoPaciente, faces, inferior } from './static/dente.js';

const helena = {
  17: [{ tipo: 'restauracao', feito: true }],
  18: [{ tipo: 'ausente' }],
  28: [{ tipo: 'ausente' }],
  36: [{ tipo: 'restauracao', feito: true, faces: ['oclusal', 'mesial'] }],
  37: [{ tipo: 'restauracao', feito: false }],
  38: [{ tipo: 'ausente' }],
  46: [{ tipo: 'coroa', feito: true }, { tipo: 'canal', feito: true }],
  48: [{ tipo: 'ausente' }],
};

const oito = [1, 2, 3, 4, 5, 6, 7, 8];
const arcadas = [
  [...oito.toReversed().map((d) => 10 + d), ...oito.map((d) => 20 + d)],
  [...oito.toReversed().map((d) => 40 + d), ...oito.map((d) => 30 + d)],
];

for (const arcada of arcadas) {
  const linha = document.createElement('div');
  linha.className = 'arcada';
  for (const n of arcada) {
    const marcas = helena[n] ?? [];
    const casa = document.createElement('div'), numero = document.createElement('span');
    casa.className = 'casa';
    casa.dataset.dente = n;
    casa.classList.toggle('direita', direitaDoPaciente(n));
    casa.classList.toggle('com-marca', marcas.length > 0);
    casa.classList.toggle('agora', n === 36);
    numero.textContent = n;
    const partes = [dente(n, marcas), numero, faces(n, marcas)];
    casa.append(...(inferior(n) ? partes.reverse() : partes));
    linha.append(casa);
  }
  document.getElementById('odontograma').append(linha);
}

for (const lugar of document.querySelectorAll('[data-plano]')) {
  const [n, tipo, feito] = lugar.dataset.plano.split(' ');
  lugar.append(dente(Number(n), [{ tipo, feito: feito === 'feito' }]));
}
