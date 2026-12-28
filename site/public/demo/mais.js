// O resto do menu, no celular.
import { atrasadas, documentos, temCRO } from './dados.js';
import { e, icone } from './dom.js';
import { esperando } from './planos.js';

export function telaMais() {
  const atraso = atrasadas().length, espera = esperando(), n = documentos().length;
  return {
    aba: 'mais', titulo: 'Lívia Moura', sub: 'Odontologia, sala 12',
    corpo: [e('nav', { class: 'cartao lista-do-menu', 'aria-label': 'Mais' }, [
      ['planos', 'dente', 'Planos', espera ? `${espera} esperando resposta` : 'Nada esperando resposta'],
      ['caixa', 'caixa', 'Caixa', atraso ? `${atraso} pagamento${atraso > 1 ? 's' : ''} atrasado${atraso > 1 ? 's' : ''}` : 'Nenhum atraso'],
      ['documentos', 'documento', 'Documentos', temCRO() ? `${n} guardados` : `${n} esperando o seu CRO`],
    ].map(([k, i, nome, sub]) => e('a', { class: 'linha', href: `#${k}` }, icone(i), e('span', { class: 'oque' }, e('strong', {}, nome), e('span', {}, sub)), icone('segue'))))],
  };
}
