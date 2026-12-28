// Quem está na hora de voltar, com a mensagem pronta. `marcar` recebe o retorno e abre a agenda para ele.
import { chamou, comHorario, naFase, paciente, retorno, retornos } from './dados.js';
import { curta, haDias, hoje, hora, nomeDoDia, quando } from './datas.js';
import { e, icone } from './dom.js';
import { daAgenda, doPaciente } from './enderecos.js';
import { abreMensagem, textoRetorno } from './mensagem.js';
import { maiuscula, titulo } from './tratamentos.js';

export function chama(rid, mostrar) {
  const r = retorno(rid), p = paciente(r.quem), orcamento = naFase(p, 'enviado');
  abreMensagem({
    quem: r.quem, titulo: `Chamar ${p.nome}`, texto: textoRetorno(r), oferecer: true, aoEnviar: (texto) => { chamou(rid, p, texto); mostrar(); },
    nota: orcamento.length > 0 && `El${p.fim === 'o' ? 'e' : 'a'} também tem um orçamento sem resposta: ${titulo(orcamento[0]).toLowerCase()}${orcamento.length > 1 ? ' e outros' : ''}, enviado ${haDias(p.plano.enviado)}.`,
  });
}

export const botaoChamar = (r, mostrar) => e('button', { type: 'button', class: 'botao chamar', id: `chamar-${r.id}`, 'aria-label': `Chamar ${paciente(r.quem).nome}`, on: { click: () => chama(r.id, mostrar) } }, icone('conversa'), 'Chamar');

function linha(r, mostrar, marcar) {
  const p = paciente(r.quem), dias = maiuscula(haDias(r.data));
  return e('div', { class: 'registro' },
    e('div', { class: 'oque' }, e('a', { href: doPaciente(p.id) }, p.nome), e('span', {}, r.motivo, e('span', { class: 'so-celular' }, `, ${curta(r.data)}`))),
    e('div', { class: 'oque' }, e('strong', { class: 'so-pc' }, curta(r.data)),
      e('span', {}, [r.porque ? `${r.porque} ${quando(r.data)}` : dias, r.mensagem ? `mensagem ${quando(r.mensagem)}` : r.data <= hoje && 'sem mensagem'].filter(Boolean).join(', '))),
    e('div', { class: 'botoes' }, e('button', { type: 'button', class: 'botao texto', id: `marcar-${r.id}`, 'aria-label': `Marcar ${p.nome}`, on: { click: () => marcar(r) } }, 'Marcar'), botaoChamar(r, mostrar)));
}

export function telaRetornos(mostrar, marcar, sub = 'Limpeza a cada 6 meses, aparelho a cada 30 dias.') {
  const { passou, logo, depois } = retornos(), marcados = comHorario();
  const parte = (nome, itens, vazio) => (itens.length || vazio) && e('section', {}, e('h2', {}, nome), itens.map((r) => linha(r, mostrar, marcar)), !itens.length && e('p', { class: 'vazio' }, vazio));
  return {
    aba: 'retornos', titulo: 'Retornos', sub,
    subCelular: passou.length ? `${passou.length} paciente${passou.length > 1 ? 's passaram' : ' passou'} da hora` : 'Ninguém passou da hora',
    corpo: [
      passou.length > 0 && e('div', { class: 'cartao quente' }, parte('Passou da hora', passou)),
      e('div', { class: 'cartao' }, parte('Próximos 30 dias', logo, 'Ninguém para os próximos 30 dias.'), parte('Mais tarde', depois),
        marcados.length > 0 && e('section', {}, e('h2', {}, 'Já com horário'), marcados.map((c) => e('div', { class: 'registro' },
          e('div', { class: 'oque' }, e('a', { href: doPaciente(c.quem) }, paciente(c.quem).nome), e('span', {}, c.oque)),
          e('div', { class: 'oque' }, e('strong', {}, `${maiuscula(['hoje', 'amanhã'].includes(quando(c.data)) ? quando(c.data) : `${nomeDoDia(c.data)}, ${curta(c.data)}`)}, ${hora(c.inicio)}`), e('span', {}, `Marcado ${quando(c.retorno)}`)),
          e('div', { class: 'botoes' }, e('a', { class: 'botao texto', href: daAgenda(c.data) }, 'Ver na agenda')))))),
    ],
  };
}
