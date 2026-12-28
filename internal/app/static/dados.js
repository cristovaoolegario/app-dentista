// A agenda e os retornos no produto: lê o que veio na página e guarda enviando um formulário, que abre a página
// seguinte. A demonstração tem o seu, com as mesmas funções, que guarda no navegador.
import { dados, monta } from './dados-da-ficha.js';
import { agora, hoje, somaDias } from './datas.js';
import { e } from './dom.js';
import { cabem } from './horarios.js';

export const { abre, fecha, almoco, remetente, pedido, feito, achados } = dados;
export const real = true;

const gente = Object.fromEntries(Object.values(dados.pacientes).map((p) => [p.id, { ...p, ...monta(p.marcas, p) }]));
export const paciente = (id) => gente[id];
export const pessoas = () => Object.values(gente).map((p) => [p.id, p.nome]);

let enviado = false;
addEventListener('pageshow', () => { enviado = false; });
// Um campo sem valor não vai. Nunca devolve nada: quem chama não tem mais o que fazer nesta página.
function envia(acao, campos) {
  if (enviado) return;
  enviado = true;
  const form = e('form', { method: 'post', action: acao, hidden: true }, Object.entries(campos).filter(([, v]) => v !== undefined && v !== false)
    .map(([name, v]) => e('input', { type: 'hidden', name, value: v === true ? '1' : String(v) })));
  document.body.append(form);
  form.submit();
}

/* Agenda */

const fim = (c) => c.inicio + c.min;
const acabou = (c) => c.data < hoje || (c.data === hoje && fim(c) <= agora);
export const aberto = (data) => dados.dias.includes(new Date(data).getUTCDay());
export const porRegistrar = (c) => !c.atendido && c.situacao !== 'faltou' && acabou(c);
export const dia = (data = hoje) => dados.agenda.filter((c) => c.data === data);
export const horario = (cid) => dados.agenda.find((c) => c.id === cid);
export const proximaConsulta = () => dia().find((c) => !c.atendido && c.situacao !== 'faltou' && !acabou(c));
export const semRegistro = () => dados.porRegistrar;
export const porMarcar = (p) => p.tratamentos.filter((t) => !t.feito && !dados.comHorario.includes(t.id));

export function ocupados(data, menos) {
  const este = menos && horario(menos), lista = dados.ocupados[data] ?? [];
  return este?.data === data ? lista.filter(([i]) => i !== este.inicio) : lista;
}
export const livres = (data, min, menos) => (data < hoje || !aberto(data) ? []
  : cabem(ocupados(data, menos), min, { abre, fecha, almoco, desde: data === hoje ? Math.ceil(agora / 30) * 30 : abre }));

export const marca = ({ quem, oque, tratamento, data, inicio, min, retorno, avisar }) => envia('/agenda', { id: dados.novo, paciente: quem, oque, tratamento, dia: data, inicio, min, retorno, avisar });
export const muda = (cid, data, inicio, { min, avisar }) => envia(`/agenda/${cid}/mudar`, { dia: data, inicio, min, avisar });
export const situa = (cid, situacao) => envia(`/agenda/${cid}/situacao`, { situacao });
export const desmarca = (cid, voltar, { quem, avisar }) => envia(`/agenda/${cid}/desmarcar`, { quem, voltar, avisar });

/* Retornos */

export const retorno = (rid) => dados.retornos.find((r) => r.id === rid);
export const retornoDe = (id) => dados.retornos.find((r) => r.quem === id);
export const comHorario = () => dados.dosRetornos;
export function retornos() {
  const limite = somaDias(hoje, 30), todos = dados.retornos;
  return { passou: todos.filter((r) => r.data <= hoje), logo: todos.filter((r) => r.data > hoje && r.data <= limite), depois: todos.filter((r) => r.data > limite) };
}

// Abre a conversa no WhatsApp, com o texto escrito: quem manda é a pessoa.
export function chamou(rid, p, texto) {
  open(`https://wa.me/55${p.fone.replace(/\D/g, '')}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
  if (rid) envia(`/retornos/${rid}/chamou`, { volta: document.body.dataset.tela });
}

export const naFase = () => []; // ainda não há orçamentos no produto
