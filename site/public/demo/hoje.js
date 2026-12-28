// Hoje: quem é o próximo, o dia inteiro e o que ficou por registrar.
import { dente } from '../static/dente.js';
import { dia, marcas, paciente, proximaConsulta, recomeca } from './dados.js';
import { curta, daquiA } from './datas.js';
import { e, icone } from './dom.js';
import { desenho, linha } from './pecas.js';

function proximo(c) {
  if (!c) return e('section', { class: 'proximo' }, e('p', {}, 'Você já atendeu todo mundo hoje.'));
  const p = paciente(c.quem), t = p.tratamentos.find((x) => x.id === c.tratamento), ultimo = p.atendimentos[0];
  return e('section', { class: 'proximo', 'aria-label': 'Próximo paciente' },
    t && e('div', { class: 'grande' }, dente(t.dente ?? 11, t.dente ? marcas(p, t.dente) : [t])),
    e('div', { class: 'quem' },
      e('p', { class: 'hora' }, `${c.hora}, ${daquiA(c.hora)}`),
      e('h2', {}, e('a', { href: `#paciente/${c.quem}` }, p.nome)),
      e('p', {}, c.oque),
      p.atencao && e('p', { class: 'etiqueta' }, icone('atencao'), p.atencao[0])),
    ultimo && e('div', { class: 'ultima' }, e('strong', {}, `Na última vez, em ${curta(ultimo.data)}`), e('p', {}, p.ultima ?? ultimo.texto)),
    e('a', { class: 'botao principal', href: `#paciente/${c.quem}` }, 'Abrir a ficha'));
}

export function telaHoje(mostrar) {
  const faltam = dia().filter((c) => !c.atendido).length;
  const registrar = dia().filter((c) => c.atendido && !c.registrado);
  return {
    aba: 'hoje', titulo: 'Boa tarde, Dra. Lívia',
    sub: `Terça, 9 de março. ${faltam > 1 ? `Faltam ${faltam} pacientes` : faltam ? 'Falta 1 paciente' : 'Dia terminado'}.`,
    corpo: [
      proximo(proximaConsulta()),
      e('div', { class: 'colunas trocadas' },
        e('section', { class: 'cartao' }, e('h2', {}, 'O dia'), dia().map((c) => {
          const p = paciente(c.quem), t = p.tratamentos.find((x) => x.id === c.tratamento);
          return e('div', { class: 'linha hora-do-dia', 'data-passou': Boolean(c.atendido) },
            e('strong', {}, c.hora), e('span', { class: 'figura' }, t && desenho(t)),
            e('div', { class: 'oque' }, e('a', { href: `#paciente/${c.quem}` }, p.nome + (p.idade < 14 ? `, ${p.idade} anos` : '')), e('span', {}, c.oque + (c.atendido ? `, atendid${p.fim}` : ''))),
            p.alergia && e('span', { class: 'etiqueta' }, 'Alergia'));
        })),
        e('section', { class: 'cartao' }, e('h2', {}, 'Falta registrar'),
          registrar.map((c) => linha(null, paciente(c.quem).nome, `Hoje às ${c.hora}, ${c.oque.toLowerCase()}`, e('a', { class: 'botao', href: `#paciente/${c.quem}/atendimento`, 'aria-label': `Registrar ${paciente(c.quem).nome}` }, 'Registrar'))),
          !registrar.length && e('p', { class: 'vazio' }, 'Tudo registrado.'))),
      e('p', { class: 'demo' }, 'Demonstração com pacientes inventados. O que você mudar fica neste navegador e some quando fechar a aba.',
        e('span', {}, e('button', { type: 'button', class: 'botao texto', on: { click: () => { recomeca(); mostrar(); } } }, 'Começar de novo'), e('a', { href: '../' }, 'Voltar à apresentação'))),
    ],
  };
}
