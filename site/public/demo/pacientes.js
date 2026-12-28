// Lista de pacientes, com procura por nome ou telefone.
import { consulta, naFase, pacientes, porMarcar, proximaDe, retornoDe } from './dados.js';
import { curta, haDias, hoje, hora, porExtenso, quando, somaDias } from './datas.js';
import { e, icone } from './dom.js';
import { titulo } from './tratamentos.js';

// O que vem a seguir para esta pessoa: [em destaque, resto].
function proximo(p) {
  const c = consulta(p.id);
  if (c && !c.atendido && c.situacao !== 'faltou') return [`Hoje, ${hora(c.inicio)}`, c.oque];
  if (c?.atendido && !c.registrado) return [`Atendid${p.fim} hoje`, 'Falta registrar'];
  const marcada = proximaDe(p.id), r = retornoDe(p.id), [t] = porMarcar(p);
  if (marcada) return [`${curta(marcada.data)}, ${hora(marcada.inicio)}`, marcada.oque];
  if (naFase(p, 'enviado').length) return ['Orçamento sem resposta'];
  if (r?.data <= hoje) return [`${r.motivo} ${r.porque ? r.porque.toLowerCase() : 'passou'} ${haDias(r.data)}`];
  if (r?.data <= somaDias(hoje, 30)) return [`Volta em ${porExtenso(r.data)}`];
  if (t) return [`${titulo(t)} por marcar`];
  return r ? [`Volta em ${porExtenso(r.data)}`] : [];
}

const simples = (s) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');

let procura = '';

export function telaPacientes() {
  const todos = pacientes();
  const corpo = e('tbody'), vazio = e('p', { class: 'vazio', role: 'status' });
  const mostra = () => {
    const nome = simples(procura.trim()), fone = procura.replace(/\D/g, '');
    const achados = todos.filter((p) => simples(p.nome).includes(nome) || (fone && p.fone.replace(/\D/g, '').includes(fone)));
    corpo.replaceChildren(...achados.map((p) => {
      const u = p.atendimentos[0], [forte, resto] = proximo(p);
      return e('tr', {},
        e('td', {}, e('a', { href: `#paciente/${p.id}` }, p.nome), e('span', {}, `${p.idade} anos`)),
        e('td', {}, p.atencao && e('span', { class: 'etiqueta' }, p.atencao[0])),
        e('td', {}, u && `${u.titulo}, ${quando(u.data).replace(/^em /, '')}`),
        e('td', {}, forte && e('strong', {}, forte), resto && e('span', {}, resto)),
        e('td', { class: 'segue' }, icone('segue')));
    }));
    vazio.textContent = achados.length ? '' : 'Ninguém com esse nome ou telefone.';
    corpo.parentElement.hidden = !achados.length;
  };
  const tabela = e('table', {}, e('thead', {}, e('tr', {}, ['Paciente', 'Atenção', 'Último atendimento', 'Próximo'].map((t) => e('th', { scope: 'col' }, t)), e('td', { class: 'segue' }))), corpo);
  mostra();
  return {
    aba: 'pacientes', titulo: 'Pacientes', sub: `${todos.length} fichas`,
    corpo: [
      e('label', { class: 'campo procura' }, 'Procurar por nome ou telefone', e('input', { type: 'search', id: 'procura', value: procura, autocomplete: 'off', on: { input: (ev) => { procura = ev.target.value; mostra(); } } })),
      e('section', { class: 'cartao tabela' }, tabela, vazio),
    ],
  };
}
