// Lista de pacientes, com procura por nome ou telefone.
import { consulta, pacientes, pendentes } from './dados.js';
import { porExtenso, quando } from './datas.js';
import { e, icone } from './dom.js';
import { titulo } from './tratamentos.js';

// O que vem a seguir para esta pessoa: [em destaque, resto].
function proximo(p) {
  const c = consulta(p.id);
  if (c && !c.atendido) return [`Hoje, ${c.hora}`, c.oque];
  if (c && !c.registrado) return [`Atendid${p.fim} hoje`, 'Falta registrar'];
  const t = pendentes(p)[0];
  if (p.proximo && !p.retorno) return p.proximo;
  if (t) return [t.situacao ?? `${titulo(t)} por marcar`];
  if (p.retorno) return [`Volta em ${porExtenso(p.retorno.data)}`];
  return [];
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
