// As partes da tela Hoje: quem é o próximo, o dia inteiro, o que falta registrar e quem chamar de volta.
import { dente } from '../static/dente.js';
import { anos, estadoDe } from './agenda.js';
import { marcas } from './boca.js';
import { dia, paciente, proximaConsulta, retornos } from './dados.js';
import { curta, daquiA, haDias, hoje, hora, maiusculo, quando } from './datas.js';
import { e, icone } from './dom.js';
import { agendaDeHoje, dosRetornos, doPaciente, paraRegistrar } from './enderecos.js';
import { desenho, linha } from './pecas.js';
import { botaoChamar } from './retornos.js';

export function proximo() {
  const c = proximaConsulta();
  if (!c) return e('section', { class: 'proximo' }, e('p', {}, dia().length ? 'Você já atendeu todo mundo hoje.' : 'Ninguém marcado para hoje.'));
  const p = paciente(c.quem), t = p.tratamentos.find((x) => x.id === c.tratamento), ultimo = p.atendimentos[0];
  return e('section', { class: 'proximo', 'aria-label': 'Próximo paciente' },
    t && e('div', { class: 'grande' }, dente(t.dente ?? 11, t.dente ? marcas(p, t.dente) : [t])),
    e('div', { class: 'quem' },
      e('p', { class: 'hora' }, `${hora(c.inicio)}, ${daquiA(c.inicio)}`),
      e('h2', {}, e('a', { href: doPaciente(c.quem) }, p.nome)),
      e('p', {}, c.oque),
      p.atencao && e('p', { class: 'etiqueta' }, icone('atencao'), p.atencao[0])),
    ultimo && e('div', { class: 'ultima' }, e('strong', {}, `Na última vez, em ${curta(ultimo.data)}`), e('p', {}, p.ultima ?? ultimo.texto)),
    e('a', { class: 'botao principal', href: doPaciente(c.quem) }, 'Abrir a ficha'));
}

export const oDia = () => e('section', { class: 'cartao' }, e('h2', {}, 'O dia'), dia().map((c) => {
  const p = paciente(c.quem), t = p.tratamentos.find((x) => x.id === c.tratamento), estado = estadoDe(c);
  return e('div', { class: 'linha hora-do-dia', 'data-passou': String(Boolean(c.atendido)) },
    e('strong', {}, hora(c.inicio)), e('span', { class: 'figura' }, t && desenho(t)),
    e('div', { class: 'oque' }, e('a', { href: doPaciente(c.quem) }, p.nome + (p.idade < 14 ? `, ${anos(p)}` : '')), e('span', {}, c.oque + (estado ? `, ${estado}` : ''))),
    p.alergia && e('span', { class: 'etiqueta' }, 'Alergia'));
}), !dia().length && e('p', { class: 'vazio' }, 'Nenhum horário marcado.'), e('p', { class: 'ver' }, e('a', { href: agendaDeHoje }, 'Ver a semana')));

export function faltaRegistrar(lista) {
  const mostra = lista.slice(0, 6);
  return e('section', {}, e('h2', {}, 'Falta registrar'),
    mostra.map((c) => linha(null, paciente(c.quem).nome, `${c.data === hoje ? `Hoje às ${hora(c.inicio)}` : maiusculo(quando(c.data))}, ${c.oque.charAt(0).toLowerCase()}${c.oque.slice(1)}`,
      e('a', { class: 'botao', href: paraRegistrar(c), 'aria-label': `Registrar ${paciente(c.quem).nome}` }, 'Registrar'))),
    lista.length > mostra.length && e('p', { class: 'vazio' }, `E mais ${lista.length - mostra.length} nos últimos dias.`),
    !lista.length && e('p', { class: 'vazio' }, 'Tudo registrado.'));
}

export function paraChamar(mostrar) {
  const { passou } = retornos();
  return passou.length > 0 && e('section', {}, e('h2', {}, 'Para chamar de volta'), passou.map((r) => linha(null, e('a', { href: doPaciente(r.quem) }, paciente(r.quem).nome),
    `${r.motivo}, ${r.porque ? r.porque.toLowerCase() : 'passou'} ${haDias(r.data)}`, botaoChamar(r, mostrar))), e('p', { class: 'ver' }, e('a', { href: dosRetornos }, 'Ver os retornos')));
}
