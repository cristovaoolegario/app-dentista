// A mensagem pronta para o WhatsApp: a pessoa lê, muda o que quiser e só depois manda.
import { assinatura, livres, paciente, remetente } from './dados.js';
import { hoje, hora, nomeDoDia, porExtenso, semana, somaDias } from './datas.js';
import { emParcelas, precoDe, reais } from './dinheiro.js';
import { e, icone } from './dom.js';
import { caixinha, campo, painel } from './pecas.js';
import { lista, maiuscula, tipos } from './tratamentos.js';

const primeiro = (nome) => nome.split(' ')[0];
const oi = (p) => `Oi, ${primeiro(p.responsavel?.[1] ?? p.nome)}! Aqui é do consultório ${remetente}.`;
// "o seu horário", ou "o horário do Davi" quando quem lê é a mãe.
const seu = (p, coisa, fim = 'o') => (p.responsavel ? `${fim} ${coisa} d${p.fim ?? 'e'} ${primeiro(p.nome)}` : `${fim} ${fim === 'o' ? 'seu' : 'sua'} ${coisa}`);
const quandoFica = (data, inicio) => `${data === hoje ? 'hoje' : `${nomeDoDia(data)}, ${porExtenso(data)}`}, às ${hora(inicio)}`;
const minuscula = (s) => s.charAt(0).toLowerCase() + s.slice(1);

export const textoMarcado = (c) => { const p = paciente(c.quem); return `${oi(p)} ${maiuscula(seu(p, 'horário'))} ficou para ${quandoFica(c.data, c.inicio)}. Se precisar mudar, me avisa por aqui.`; };
export const textoMudou = (c) => { const p = paciente(c.quem); return `${oi(p)} ${maiuscula(seu(p, 'horário'))} mudou para ${quandoFica(c.data, c.inicio)}. Fica bom?`; };
export const textoDesmarcado = (c) => { const p = paciente(c.quem); return `${oi(p)} ${maiuscula(seu(p, 'horário'))} de ${quandoFica(c.data, c.inicio)}, foi desmarcado. Quer que eu veja outro dia?`; };
export const textoPergunta = (p) => `${oi(p)} Conseguiu ver ${seu(p, 'plano de tratamento')}? Se ficou alguma dúvida, me chama aqui.`;

export function textoRetorno(r) {
  const p = paciente(r.quem), oque = minuscula(r.motivo.split(',')[0]);
  if (r.porque === 'Não veio') return `${oi(p)} ${p.responsavel ? `${primeiro(p.nome)} não veio` : 'Você não veio'} no último horário. Está tudo bem? Quer marcar outro dia?`;
  if (r.porque) return `${oi(p)} Vamos marcar outro dia para ${seu(p, 'atendimento')}? Prefere de manhã ou à tarde?`;
  const vez = { limpeza: seu(p, 'limpeza', 'a'), 'manutenção do aparelho': 'a manutenção do aparelho' }[oque] ?? `a ${oque}`;
  return `${oi(p)} ${r.data <= hoje ? 'Já está na hora' : 'Está chegando a hora'} d${vez}. Quer marcar${r.data <= hoje ? ' para esta semana' : ''}? Prefere de manhã ou à tarde?`;
}

export function textoPlano(p, itens, { desconto = 0, parcelas = 1, comPrecos = true }) {
  const bruto = itens.reduce((t, x) => t + x.preco, 0), final = Math.round((bruto - desconto) * 100) / 100;
  const nome = (t) => (t.nome ?? `${maiuscula(tipos[t.tipo].nome)}${t.dente ? ` do ${t.tipo === 'extracao' && t.dente % 10 === 8 ? 'siso' : 'dente'} ${t.dente}` : ''}`);
  return [`Oi, ${primeiro(p.responsavel?.[1] ?? p.nome)}! Este é ${seu(p, 'plano de tratamento')}:`, '',
    ...itens.map((t) => `${nome(t)}${comPrecos ? `: ${precoDe(t.preco)}` : ''}${t.feito ? ` (feit${tipos[t.tipo].fim})` : ''}`), '',
    `${desconto ? `Com desconto de ${reais(desconto)}, fica` : 'Fica'} ${parcelas > 1 ? `${reais(final)} em ${emParcelas(final, parcelas)}` : emParcelas(final, 1)}.`, '',
    'Qualquer dúvida, me chama aqui.', assinatura.curta].join('\n');
}

// Três horários de uma hora, em dias e períodos diferentes.
function sugestoes() {
  const dias = [...semana(hoje), ...semana(somaDias(hoje, 7))].map((d) => [d, livres(d, 60)]).filter(([, h]) => h.length);
  const tarde = ([d, h]) => [d, h.find((x) => x >= 14 * 60) ?? h[0]], manha = ([d, h]) => [d, h[0]];
  return [dias[0] && tarde(dias[0]), dias[1] && manha(dias[1]), dias[2] && tarde(dias[2])].filter(Boolean);
}

// `texto` pode ser uma função de (comPrecos), para o plano. `aoEnviar` corre quando a mensagem é dada como enviada.
export function abreMensagem({ quem, titulo, texto, oferecer, nota, aoEnviar, rotulo = 'Mensagem' }) {
  const p = paciente(quem), escreve = typeof texto === 'function' ? texto : () => texto;
  const area = e('textarea', { id: 'p-mensagem', maxlength: 2000, value: escreve(true), class: typeof texto === 'function' ? 'alta' : null });
  const precos = typeof texto === 'function' && caixinha('p-precos', 'Mostrar o preço de cada item', true);
  precos && precos.addEventListener('change', () => { area.value = escreve(precos.querySelector('input').checked); });
  const horarios = oferecer ? sugestoes() : [];
  let junto = '';
  const oferta = horarios.length > 0 && e('fieldset', {}, e('legend', {}, 'Oferecer horários livres'), e('div', { class: 'opcoes' }, horarios.map(([d, h], i) =>
    e('label', { class: 'opcao' }, e('input', { type: 'checkbox', name: 'oferta', value: String(i) }), `${maiuscula(nomeDoDia(d).slice(0, 3))}, ${hora(h)}`))));
  oferta && oferta.addEventListener('change', () => {
    const quais = [...oferta.querySelectorAll(':checked')].map((x) => horarios[x.value]).map(([d, h]) => `${nomeDoDia(d)} às ${hora(h)}`);
    const novo = quais.length ? `\nTenho livre: ${lista(quais).replace(/ e (?!.* e )/, ' ou ')}.` : '';
    area.value = junto && area.value.includes(junto) ? area.value.replace(junto, novo) : area.value + novo;
    junto = novo;
  });
  const copiar = e('button', { type: 'button', class: 'botao', id: 'p-copiar', on: { click: async () => {
    try { await navigator.clipboard.writeText(area.value); copiar.textContent = 'Copiado'; } catch { area.focus(); area.select(); }
  } } }, 'Copiar');
  return painel({
    titulo, sub: p.fone, verde: true, acao: [icone('conversa'), 'Abrir no WhatsApp'], extra: copiar,
    corpo: [campo(rotulo, area), typeof texto === 'function' && e('p', { class: 'dica' }, 'Vai só o texto. Exames e anotações da ficha não são enviados.'), precos, oferta, nota && e('p', { class: 'dica' }, nota)],
    aoUsar: () => aoEnviar(area.value),
  });
}
