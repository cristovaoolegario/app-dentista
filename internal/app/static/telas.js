// As telas com agenda: Hoje, Agenda e Retornos. O desenho é o da demonstração; aqui escolhe-se a tela, o aviso e o
// painel que a página traz aberto.
import { avisaQue, painelHorario, painelMarcar, telaAgenda } from './agenda.js';
import { achados, feito, horario, paciente, pedido, retorno, semRegistro } from './dados.js';
import { hora, hoje, quando } from './datas.js';
import { faltaRegistrar, oDia, paraChamar, proximo } from './dia-de-hoje.js';
import { e, icone } from './dom.js';
import { daAgenda } from './enderecos.js';
import { campo, linha, painel } from './pecas.js';
import { telaRetornos } from './retornos.js';
import { cabecalho } from './tela.js';

const qual = document.body.dataset.tela;
const as = (c) => `${quando(c.data).replace(/^em /, 'dia ')} às ${hora(c.inicio)}`;
const avisos = {
  marcou: (c) => `${paciente(c.quem).nome}: horário marcado para ${as(c)}`, mudou: (c) => `${paciente(c.quem).nome}: horário mudado para ${as(c)}`,
  desmarcou: (c) => `${paciente(c.quem).nome}: horário de ${as(c)} desmarcado`, chamou: () => 'Anotado: mensagem aberta no WhatsApp hoje',
  situou: (c) => `${paciente(c.quem).nome}: ${{ marcado: 'marcado', confirmou: 'confirmou', chegou: 'chegou', faltou: 'não veio. Foi para Retornos' }[c.situacao]}`,
};
const aviso = () => feito && e('p', { class: 'salvo', role: 'status' }, icone('certo'), e('span', {}, avisos[feito.tipo](feito.horario)));

// Primeiro escolhe-se quem: procura-se por nome ou telefone, ou cria-se a ficha.
function painelQuem(data) {
  const para = (id) => `/agenda?${new URLSearchParams({ dia: data, marcar: id })}`;
  const procura = e('input', { type: 'search', id: 'p-procura', value: pedido.procura ?? '', maxlength: 120, autocomplete: 'off' });
  painel({
    titulo: 'Marcar horário', sub: 'Primeiro, quem vem',
    corpo: [
      e('div', {}, e('label', { class: 'campo', for: 'p-procura' }, 'Procurar por nome ou telefone'), e('div', { class: 'com-botao' }, procura, e('button', { class: 'botao' }, 'Procurar'))),
      e('div', {}, achados.map((p) => linha(null, p.nome, p.sub, e('a', { class: 'botao', href: para(p.id), 'aria-label': `Escolher ${p.nome}` }, 'Escolher'))),
        !achados.length && e('p', { class: 'vazio', role: 'status' }, pedido.procura ? 'Ninguém com esse nome ou telefone.' : 'Nenhuma ficha ainda.')),
      e('p', {}, e('a', { class: 'botao texto', href: '/pacientes/nova?marcar' }, 'É alguém novo: criar a ficha')),
    ],
    aoUsar: () => { location.href = `/agenda?${new URLSearchParams({ dia: data, marcar: '', procura: procura.value })}`; return false; },
  });
}
const marca = (id, rid, data) => painelMarcar({ quem: id, rid, data, trocar: () => painelQuem(data) }, mostrar);

const telas = {
  agenda: () => telaAgenda(pedido.dia, mostrar, painelQuem),
  retornos: () => telaRetornos(mostrar, (r) => { location.href = `/agenda?${new URLSearchParams({ marcar: r.quem, retorno: r.id })}`; }, 'Quem combinou voltar, não veio ou desmarcou.'),
};

function mostrar() {
  const foco = document.activeElement?.id;
  if (qual === 'hoje') {
    document.getElementById('o-dia').replaceChildren(...[aviso(), proximo(),
      e('div', { class: 'colunas trocadas' }, oDia(), e('div', { class: 'cartao' }, faltaRegistrar(semRegistro()), paraChamar(mostrar)))].filter(Boolean));
  } else {
    const t = telas[qual]();
    document.title = `${t.titulo} · Ficha do dentista`;
    document.getElementById('tela').replaceChildren(cabecalho(t), e('main', {}, aviso(), t.corpo));
  }
  if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
}

mostrar();

if (qual === 'agenda') {
  // O endereço fica só com o dia: recarregar não repete o aviso nem reabre o painel.
  history.replaceState(null, '', pedido.dia === hoje ? '/agenda' : daAgenda(pedido.dia));
  if (feito && pedido.avisar) avisaQue(feito.tipo, feito.horario, mostrar);
  else if (pedido.paciente) marca(pedido.paciente, retorno(pedido.retorno)?.id, pedido.dia);
  else if (pedido.marcar) painelQuem(pedido.dia);
  else if (horario(pedido.horario)) painelHorario(pedido.horario, mostrar);
  const aberto = document.querySelector('dialog');
  if (pedido.ocupado) aberto?.querySelector('.campos').prepend(e('p', { class: 'alerta', role: 'alert' }, icone('atencao'), e('span', {}, e('strong', {}, 'Nada mudou.'), ' Esse horário já é de outro paciente.')));
  // Mudou a situação e a página voltou: o teclado continua onde estava.
  if (feito?.tipo === 'situou') aberto?.querySelector('[name=situacao]:checked')?.focus();
} else if (feito) history.replaceState(null, '', location.pathname);

// A página aberta envelhece: a cada cinco minutos volta a pedir o dia, se ninguém estiver a meio de alguma coisa.
const aberta = Date.now();
function renova() {
  if (document.visibilityState === 'visible' && Date.now() - aberta > 5 * 60_000 && !document.querySelector('dialog')) location.reload();
}
setInterval(renova, 60_000);
document.addEventListener('visibilitychange', renova);
