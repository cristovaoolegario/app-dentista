// O cabeçalho de uma tela, com o que muda entre o computador e o celular.
import { e, icone } from './dom.js';

const dois = (pc, celular) => (celular ? [e('span', { class: 'so-pc' }, pc), e('span', { class: 'so-celular' }, celular)] : pc);

export function cabecalho(t) {
  const titulo = e('h1', { tabindex: -1 }, t.antesDoTitulo && e('span', { class: 'so-pc' }, t.antesDoTitulo), dois(t.titulo, t.tituloCelular));
  return e('header', { class: 'cabeca' },
    t.voltar && e('a', { class: `voltar ${t.voltar[2] ?? ''}`, href: t.voltar[0], 'aria-label': `Voltar para ${t.voltar[1]}` }, icone('volta'), e('span', { class: 'so-pc' }, t.voltar[1])),
    e('div', { class: 'nome' }, titulo, e('p', {}, dois(t.sub, t.subCelular), t.subPC && e('span', { class: 'so-pc' }, t.subPC))),
    t.botoes, !t.acoesNoFim && t.acoes && e('div', { class: 'acoes' }, t.acoes), t.faixa);
}
