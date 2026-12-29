// Escolhe a tela pelo endereço (#hoje, #agenda/2027-03-10, #paciente/tiago) e desenha-a.
import { painelMarcar, telaAgenda } from './agenda.js';
import { telaAtendimento } from './atendimento.js';
import { painelReceber, telaCaixa } from './caixa.js';
import { atrasadas, avisoEm, desfaz, documento, paciente, retornos } from './dados.js';
import { painelConsultorio, telaDocumento, telaDocumentos } from './documentos.js';
import { e, icone } from './dom.js';
import { telaFicha } from './ficha.js';
import { telaHoje } from './hoje.js';
import { telaMais } from './mais.js';
import { abrePasso, acompanha, atualizaPasseio } from './passeio.js';
import { telaPacientes } from './pacientes.js';
import { painelNovo, telaFolha, telaNovoPlano, telaPlano, telaPlanos } from './planos.js';
import { telaRetornos } from './retornos.js';
import { cabecalho } from './tela.js';

// No celular, planos, caixa e documentos ficam dentro de Mais.
const abas = [['hoje', 'casa', 'Hoje'], ['agenda', 'agenda', 'Agenda'], ['pacientes', 'pessoas', 'Pacientes'], ['planos', 'dente', 'Planos', 'so-pc'], ['retornos', 'retorno', 'Retornos'],
  ['caixa', 'caixa', 'Caixa', 'so-pc'], ['documentos', 'documento', 'Documentos', 'so-pc'], ['mais', 'mais', 'Mais', 'so-celular']];
let aqui;

function tela(endereco) {
  const [area, id, parte] = endereco.split('/');
  if (area === 'paciente' && paciente(id)) return parte === 'atendimento' ? telaAtendimento(id) : telaFicha(id, mostrar);
  if (area === 'plano' && paciente(id)) {
    if (parte === 'novo') return telaNovoPlano(id, mostrar);
    if (parte === 'folha') return telaFolha(id, mostrar, { cro: () => painelConsultorio(mostrar) });
    return telaPlano(id, mostrar, { receber: (i) => painelReceber(id, i, mostrar) });
  }
  if (area === 'documento' && (id === 'novo' || documento(id))) return telaDocumento(id, mostrar);
  switch (area) {
    case 'agenda': return telaAgenda(id, mostrar, (data) => painelMarcar({ quem: 'helena', data }, mostrar));
    case 'pacientes': case 'paciente': return telaPacientes();
    case 'planos': case 'plano': return telaPlanos(mostrar, { novo: painelNovo });
    case 'retornos': return telaRetornos(mostrar, (r) => painelMarcar({ rid: r.id }, mostrar));
    case 'caixa': return telaCaixa(mostrar);
    case 'documentos': case 'documento': return telaDocumentos(mostrar);
    case 'mais': return telaMais();
    default: return telaHoje(mostrar);
  }
}

function menu(aba) {
  const conta = { retornos: retornos().passou.length, caixa: atrasadas().length };
  const noMais = ['planos', 'caixa', 'documentos', 'mais'].includes(aba);
  return abas.map(([k, i, r, classe]) => e('a', { href: `#${k}`, class: classe, 'aria-current': k === aba || (k === 'mais' && noMais) ? 'page' : null }, icone(i), e('span', {}, r),
    conta[k] > 0 && e('span', { class: 'conta-do-menu so-pc' }, conta[k], e('span', { class: 'so-leitor' }, k === 'caixa' ? ' em atraso' : ' para chamar'))));
}

function mostrar() {
  const endereco = acompanha(location.hash.slice(1) || 'hoje', aqui === undefined), mudou = endereco !== aqui;
  if (!endereco) return;
  const foco = document.activeElement, alvo = foco?.id ? `#${CSS.escape(foco.id)}` : foco?.dataset?.dente ? `[data-dente="${foco.dataset.dente}"]` : null;
  const t = tela(endereco), a = avisoEm(endereco);
  const cabeca = cabecalho(t);
  document.title = `${t.antesDoTitulo ?? ''}${t.titulo} · Ficha do dentista`;
  document.body.dataset.acoes = String(Boolean(t.acoes));
  document.getElementById('menu').replaceChildren(...menu(t.aba));
  document.getElementById('tela').replaceChildren(
    cabeca,
    e('main', {}, a && e('div', { class: 'salvo', role: 'status' }, icone('certo'), e('span', {}, `${a.texto}`), e('button', { type: 'button', on: { click: () => { desfaz(); mostrar(); } } }, 'Desfazer')),
      t.corpo.filter(Boolean)));
  if (mudou && aqui !== undefined) {
    scrollTo(0, 0);
    cabeca.querySelector('h1').focus({ preventScroll: true });
  } else if (alvo) document.querySelector(alvo)?.focus({ preventScroll: true });
  aqui = endereco;
  atualizaPasseio();
  abrePasso();
}

addEventListener('hashchange', mostrar);
mostrar();
