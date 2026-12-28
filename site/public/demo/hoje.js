// Hoje: quem é o próximo, o dia inteiro e o que ficou por registrar.
import { dente } from '../static/dente.js';
import { marcas } from './boca.js';
import { estadoDe } from './agenda.js';
import { atrasadas, dia, nomeDaParcela, paciente, proximaConsulta, recomeca, retornos } from './dados.js';
import { curta, daquiA, haDias, hora } from './datas.js';
import { reais } from './dinheiro.js';
import { e, icone } from './dom.js';
import { desenho, linha } from './pecas.js';
import { botaoChamar } from './retornos.js';

function proximo(c) {
  if (!c) return e('section', { class: 'proximo' }, e('p', {}, 'Você já atendeu todo mundo hoje.'));
  const p = paciente(c.quem), t = p.tratamentos.find((x) => x.id === c.tratamento), ultimo = p.atendimentos[0];
  return e('section', { class: 'proximo', 'aria-label': 'Próximo paciente' },
    t && e('div', { class: 'grande' }, dente(t.dente ?? 11, t.dente ? marcas(p, t.dente) : [t])),
    e('div', { class: 'quem' },
      e('p', { class: 'hora' }, `${hora(c.inicio)}, ${daquiA(c.inicio)}`),
      e('h2', {}, e('a', { href: `#paciente/${c.quem}` }, p.nome)),
      e('p', {}, c.oque),
      p.atencao && e('p', { class: 'etiqueta' }, icone('atencao'), p.atencao[0])),
    ultimo && e('div', { class: 'ultima' }, e('strong', {}, `Na última vez, em ${curta(ultimo.data)}`), e('p', {}, p.ultima ?? ultimo.texto)),
    e('a', { class: 'botao principal', href: `#paciente/${c.quem}` }, 'Abrir a ficha'));
}

export function telaHoje(mostrar) {
  const faltam = dia().filter((c) => !c.atendido && c.situacao !== 'faltou').length, { passou } = retornos(), atraso = atrasadas();
  const registrar = dia().filter((c) => c.atendido && !c.registrado);
  return {
    aba: 'hoje', titulo: 'Boa tarde, Dra. Lívia',
    sub: `Terça, 9 de março. ${faltam > 1 ? `Faltam ${faltam} pacientes` : faltam ? 'Falta 1 paciente' : 'Dia terminado'}.`,
    corpo: [
      proximo(proximaConsulta()),
      e('div', { class: 'colunas trocadas' },
        e('section', { class: 'cartao' }, e('h2', {}, 'O dia'), dia().map((c) => {
          const p = paciente(c.quem), t = p.tratamentos.find((x) => x.id === c.tratamento);
          return e('div', { class: 'linha hora-do-dia', 'data-passou': String(Boolean(c.atendido)) },
            e('strong', {}, hora(c.inicio)), e('span', { class: 'figura' }, t && desenho(t)),
            e('div', { class: 'oque' }, e('a', { href: `#paciente/${c.quem}` }, p.nome + (p.idade < 14 ? `, ${p.idade} anos` : '')), e('span', {}, c.oque + (estadoDe(c) ? `, ${estadoDe(c)}` : ''))),
            p.alergia && e('span', { class: 'etiqueta' }, 'Alergia'));
        }), e('p', { class: 'ver' }, e('a', { href: '#agenda' }, 'Ver a semana'))),
        e('div', { class: 'cartao' }, e('section', {}, e('h2', {}, 'Falta registrar'),
          registrar.map((c) => linha(null, paciente(c.quem).nome, `Hoje às ${hora(c.inicio)}, ${c.oque.toLowerCase()}`, e('a', { class: 'botao', href: `#paciente/${c.quem}/atendimento`, 'aria-label': `Registrar ${paciente(c.quem).nome}` }, 'Registrar'))),
          !registrar.length && e('p', { class: 'vazio' }, 'Tudo registrado.')),
          passou.length > 0 && e('section', {}, e('h2', {}, 'Para chamar de volta'), passou.map((r) => linha(null, e('a', { href: `#paciente/${r.quem}` }, paciente(r.quem).nome), `${r.motivo}, ${r.porque ? r.porque.toLowerCase() : 'passou'} ${haDias(r.data)}`, botaoChamar(r, mostrar))), e('p', { class: 'ver' }, e('a', { href: '#retornos' }, 'Ver os retornos'))),
          atraso.length > 0 && e('section', { class: 'so-pc' }, e('h2', {}, 'Pagamento atrasado'), atraso.map((x) => linha(null, `${paciente(x.quem).nome}, ${reais(x.valor)}`, `${nomeDaParcela(x)}, venceu ${haDias(x.vence)}`, e('a', { class: 'botao', href: '#caixa', 'aria-label': `Ver ${paciente(x.quem).nome} no caixa` }, 'Ver no caixa')))))),
      e('p', { class: 'demo' }, 'Demonstração com pacientes inventados. O que você mudar fica neste navegador e some quando fechar a aba.',
        e('span', {}, e('button', { type: 'button', class: 'botao texto', on: { click: () => { recomeca(); mostrar(); } } }, 'Começar de novo'), e('a', { href: '#passeio' }, 'Fazer o passeio guiado'), e('a', { href: '../' }, 'Voltar à apresentação'))),
    ],
  };
}
