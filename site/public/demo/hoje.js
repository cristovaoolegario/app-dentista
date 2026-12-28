// Hoje, na demonstração: as partes do dia, o que está atrasado no caixa e a nota do fim.
import { atrasadas, dia, nomeDaParcela, paciente, recomeca } from './dados.js';
import { haDias } from './datas.js';
import { faltaRegistrar, oDia, paraChamar, proximo } from './dia-de-hoje.js';
import { reais } from './dinheiro.js';
import { e } from './dom.js';
import { linha } from './pecas.js';

export function telaHoje(mostrar) {
  const faltam = dia().filter((c) => !c.atendido && c.situacao !== 'faltou').length, atraso = atrasadas();
  return {
    aba: 'hoje', titulo: 'Boa tarde, Dra. Lívia',
    sub: `Terça, 9 de março. ${faltam > 1 ? `Faltam ${faltam} pacientes` : faltam ? 'Falta 1 paciente' : 'Dia terminado'}.`,
    corpo: [
      proximo(),
      e('div', { class: 'colunas trocadas' }, oDia(),
        e('div', { class: 'cartao' }, faltaRegistrar(dia().filter((c) => c.atendido && !c.registrado)), paraChamar(mostrar),
          atraso.length > 0 && e('section', { class: 'so-pc' }, e('h2', {}, 'Pagamento atrasado'), atraso.map((x) => linha(null, `${paciente(x.quem).nome}, ${reais(x.valor)}`, `${nomeDaParcela(x)}, venceu ${haDias(x.vence)}`, e('a', { class: 'botao', href: '#caixa', 'aria-label': `Ver ${paciente(x.quem).nome} no caixa` }, 'Ver no caixa')))))),
      e('p', { class: 'demo' }, 'Demonstração com pacientes inventados. O que você mudar fica neste navegador e some quando fechar a aba.',
        e('span', {}, e('button', { type: 'button', class: 'botao texto', on: { click: () => { recomeca(); mostrar(); } } }, 'Começar de novo'), e('a', { href: '#passeio' }, 'Fazer o passeio guiado'), e('a', { href: '../' }, 'Voltar à apresentação'))),
    ],
  };
}
