// A ficha: odontograma, plano, retorno e atendimentos.
import { dente, deLeite, nome } from '../static/dente.js';
import { painelMarcar } from './agenda.js';
import { consulta, doPlano, marcas, mudaTratamento, nasceu, naFase, paciente, porMarcar, retornoDe, situacao } from './dados.js';
import { completa, haDias, hoje, porExtenso, quando } from './datas.js';
import { reais } from './dinheiro.js';
import { novoDocumento } from './documentos.js';
import { e, icone } from './dom.js';
import { desenho, legenda, linha, odontograma, painelTratamento } from './pecas.js';
import { comecado, feitoEm, frase, maiuscula, tipos, titulo } from './tratamentos.js';

const quadranteDe = (n) => ((Math.floor(n / 10) - 1) % 4) + 1;

let vista = {};
export const escolhe = (id, n) => { vista = { id, dente: n, quadrante: quadranteDe(n) }; };

function comeca(id, p) {
  const doDia = p.tratamentos.find((t) => t.id === consulta(id)?.tratamento && t.dente);
  escolhe(id, (doDia ?? p.tratamentos.find((t) => t.dente && !t.feito) ?? p.tratamentos.find((t) => t.dente))?.dente ?? 11);
}

function detalheDoDente(id, p, n, mostrar) {
  const ts = p.tratamentos.filter((t) => t.dente === n), falta = ts.find((t) => !t.feito);
  const extraido = ts.some((t) => t.tipo === 'extracao' && t.feito), ausente = p.ausentes?.includes(n) || extraido;
  const permanente = deLeite(n) && ausente && p.nascidos && !p.nascidos.includes(n - 40) ? n - 40 : 0;
  const textos = ts.filter((t) => !(falta && comecado(falta) && t !== falta && !t.feito)).map(frase);
  const seguintes = falta && comecado(falta) ? ts.filter((t) => t !== falta && !t.feito).map((t) => tipos[t.tipo].nome) : [];
  if (seguintes.length) textos.push(`Depois, ${seguintes.join(' e ')}.`);
  if (p.notas?.[n]) textos.push(p.notas[n]);
  if (permanente) textos.push(`Quando o ${permanente} nascer, ele toma este lugar.`);
  if (!textos.length) textos.push(ausente ? 'Dente ausente.' : 'Sem marcação.');
  const abre = () => painelTratamento(p, { dente: n, tipo: 'restauracao', feito: false }, { sub: `Na ficha de ${p.nome}`, usar: (m) => { mudaTratamento(id, m); escolhe(id, m.dente); mostrar(); } });
  return e('div', { class: 'detalhe' }, e('div', { class: 'figura' }, dente(n, marcas(p, n))),
    e('div', { class: 'oque', 'aria-live': 'polite' }, e('h3', {}, `${n}, ${nome(n)}`), e('p', {}, textos.join(' '))),
    e('div', { class: 'botoes' },
      falta && e('button', { type: 'button', class: 'botao', id: 'feito', on: { click: () => { mudaTratamento(id, { tipo: falta.tipo, dente: n, feito: true }); mostrar(); } } }, `Marcar ${tipos[falta.tipo].nome} como feit${tipos[falta.tipo].fim}`),
      permanente > 0 && e('button', { type: 'button', class: 'botao', id: 'nasceu', on: { click: () => { nasceu(id, permanente); escolhe(id, permanente); mostrar(); } } }, `O ${permanente} nasceu`),
      !ausente && e('button', { type: 'button', class: 'botao texto', id: 'outro', on: { click: abre } }, ts.length ? 'Outro tratamento' : 'Pôr um tratamento')));
}

export function telaFicha(id, mostrar) {
  const p = paciente(id), volta = retornoDe(id), enviado = naFase(paciente(id), 'enviado').length > 0;
  if (vista.id !== id) comeca(id, p);
  const denticao = vista.denticao ?? p.denticao ?? 'adulto';
  const plano = doPlano(p), feitos = plano.filter((t) => t.feito).length;
  const muda = (nova) => { Object.assign(vista, nova); mostrar(); };
  return {
    aba: 'pacientes', voltar: ['#pacientes', 'Pacientes'], titulo: p.nome,
    sub: [`${p.idade} anos`, p.responsavel?.[0] ?? 'particular'].join(', '), subPC: `, ${p.responsavel ? `${p.responsavel[1]}, ` : ''}${p.fone}`,
    acoes: e('a', { class: 'botao principal', href: `#paciente/${id}/atendimento` }, icone('lapis'), 'Registrar atendimento'),
    corpo: [
      p.atencao && e('p', { class: 'alerta' }, icone('atencao'), e('span', {}, e('strong', {}, `${p.atencao[0]}.`), ` ${p.atencao[1]}`)),
      e('section', { class: 'cartao boca-toda' },
        e('div', { class: 'titulo' }, e('h2', {}, 'Odontograma'), legenda(),
          e('div', { class: 'denticao', role: 'group', 'aria-label': 'Dentição' }, [['leite', 'De leite'], ['mista', 'Mista'], ['adulto', 'Adulto']].map(([k, r]) =>
            e('button', { type: 'button', id: `d-${k}`, 'aria-pressed': String(k === denticao), on: { click: () => muda({ denticao: k }) } }, r)))),
        odontograma(p, { denticao, escolhido: vista.dente, quadrante: vista.quadrante, escolher: (n) => muda({ dente: n, quadrante: quadranteDe(n) }), verQuadrante: (q) => muda({ quadrante: q }) }),
        detalheDoDente(id, p, vista.dente, mostrar)),
      e('div', { class: 'colunas' },
        e('div', { class: 'cartao' },
          e('section', {}, e('div', { class: 'titulo' }, e('h2', {}, 'Plano de tratamento'), plano.length > 0 && e('span', {}, feitos ? `${feitos} de ${plano.length} feitos` : enviado ? `Enviado ${haDias(p.plano.enviado)}` : `${plano.length} a fazer`)),
            plano.map((t) => linha(e('span', { class: 'figura' }, desenho(t)), titulo(t), t.feito ? maiuscula(feitoEm(t)) : situacao(p, t), e('strong', { class: 'preco' }, reais(t.preco)))),
            !plano.length && e('p', { class: 'vazio' }, 'Nenhum tratamento no plano.'),
            e('div', { class: 'botoes ver' }, e('a', { class: 'botao texto', href: plano.length ? `#plano/${id}` : `#plano/${id}/novo` }, plano.length ? 'Ver o plano' : 'Fazer um plano'),
              porMarcar(p).length > 0 && e('button', { type: 'button', class: 'botao texto', id: 'marcar', on: { click: () => painelMarcar({ quem: id }, mostrar) } }, 'Marcar horário'))),
          volta && e('section', {}, e('h2', {}, 'Retorno'), linha(null, `${volta.motivo} em ${porExtenso(volta.data)}`, volta.combinado ? `Combinado no atendimento de ${quando(volta.combinado)}` : volta.data <= hoje ? `Passou ${haDias(volta.data)}` : maiuscula(haDias(volta.data)), e('button', { type: 'button', class: 'botao texto', id: 'marcar-retorno', 'aria-label': `Marcar ${volta.motivo.toLowerCase()}`, on: { click: () => painelMarcar({ rid: volta.id }, mostrar) } }, 'Marcar')))),
        e('section', { class: 'cartao' }, e('h2', {}, 'Atendimentos'),
          p.atendimentos.map((x) => e('article', { class: 'atendimento' }, e('strong', {}, completa(x.data)), e('p', {}, x.texto))),
          !p.atendimentos.length && e('p', { class: 'vazio' }, 'Primeira consulta. O que você registrar aparece aqui.'),
          e('p', { class: 'botoes ver' }, e('button', { type: 'button', class: 'botao texto', id: 'documento', on: { click: () => novoDocumento(id) } }, 'Escrever um documento')))),
    ],
  };
}
