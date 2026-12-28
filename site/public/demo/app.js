// Escolhe a tela pelo endereço (#hoje, #pacientes, #paciente/tiago) e desenha-a.
import { telaAtendimento } from './atendimento.js';
import { fechaAviso, paciente } from './dados.js';
import { e, icone } from './dom.js';
import { telaFicha } from './ficha.js';
import { telaHoje } from './hoje.js';
import { telaPacientes } from './pacientes.js';

const abas = [['hoje', 'casa', 'Hoje'], ['pacientes', 'pessoas', 'Pacientes']];
let aqui;

function tela(endereco) {
  const [area, id, parte] = endereco.split('/');
  if (area === 'paciente' && paciente(id)) return parte === 'atendimento' ? telaAtendimento(id) : telaFicha(id, mostrar);
  return area === 'pacientes' ? telaPacientes() : telaHoje(mostrar);
}

function mostrar() {
  const endereco = location.hash.slice(1) || 'hoje', mudou = endereco !== aqui;
  if (mudou && aqui?.startsWith('paciente/') && !aqui.endsWith('/atendimento')) fechaAviso();
  const foco = document.activeElement, alvo = foco?.id ? `#${CSS.escape(foco.id)}` : foco?.dataset?.dente ? `[data-dente="${foco.dataset.dente}"]` : null;
  const t = tela(endereco), titulo = e('h1', { tabindex: -1 }, t.antesDoTitulo && e('span', { class: 'so-pc' }, t.antesDoTitulo), t.titulo);
  document.title = `${t.antesDoTitulo ?? ''}${t.titulo} · Ficha do dentista`;
  document.body.dataset.acoes = String(Boolean(t.acoes));
  document.getElementById('menu').replaceChildren(...abas.map(([k, i, r]) => e('a', { href: `#${k}`, 'aria-current': k === t.aba ? 'page' : null }, icone(i), r)));
  document.getElementById('tela').replaceChildren(
    e('header', { class: 'cabeca' },
      t.voltar && e('a', { class: 'voltar', href: t.voltar[0], 'aria-label': `Voltar para ${t.voltar[1]}` }, icone('volta'), e('span', { class: 'so-pc' }, t.voltar[1])),
      e('div', { class: 'nome' }, titulo, e('p', {}, t.sub, t.subPC && e('span', { class: 'so-pc' }, t.subPC))),
      !t.acoesNoFim && t.acoes && e('div', { class: 'acoes' }, t.acoes)),
    e('main', {}, t.corpo.filter(Boolean)));
  if (mudou && aqui !== undefined) {
    scrollTo(0, 0);
    titulo.focus({ preventScroll: true });
  } else if (alvo) document.querySelector(alvo)?.focus({ preventScroll: true });
  aqui = endereco;
}

addEventListener('hashchange', mostrar);
mostrar();
