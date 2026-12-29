// As contas de um plano, a partir da ficha. Serve à demonstração e ao produto, que guardam os planos cada um à sua maneira.
// Um tratamento está no plano se tem `preco`; `fase` diz se ainda não foi aprovado: novo, enviado ou recusado.
import { hoje, hora, quando } from './datas.js';
import { centavos, soma } from './dinheiro.js';
import { comecado, tipos } from './tratamentos.js';

// `tirados` são os que já não estão no odontograma, mas que o paciente aprovou.
export const doPlano = (p) => [...p.tratamentos.filter((t) => t.preco !== undefined && t.fase !== 'recusado'), ...(p.tirados ?? [])];
export const naFase = (p, fase) => doPlano(p).filter((t) => t.fase === fase);
export const aprovados = (p) => naFase(p, undefined);
export const total = (p) => (centavos(soma(aprovados(p))) - centavos(p.plano?.desconto ?? 0)) / 100;
export const abertos = (ts) => ts.filter((t) => !t.feito && !t.tirado);
export const nomeDaParcela = (x) => (x.de === 1 ? 'Pagamento único' : `Parcela ${x.n} de ${x.de}`);
export const as = (data, inicio) => `${quando(data).replace(/^em /, 'dia ')}, às ${hora(inicio)}`;

// `c` é o horário marcado para este tratamento; `falta` diz que já passou e não se registrou.
export function situacaoDe(p, t, c, falta) {
  if (t.tirado) return 'Tirado do odontograma';
  if (t.feito) return null;
  const { fim } = tipos[t.tipo], de = p.responsavel?.[0] ?? '';
  if (falta) return `Falta registrar o de ${c.data === hoje ? 'hoje' : quando(c.data).replace(/^em /, '')}`;
  if (comecado(t)) return `${t.sessoes.feitas} de ${t.sessoes.total} sessões${c ? `, segue ${quando(c.data)}` : ''}`;
  if (c) return `Marcad${fim} para ${as(c.data, c.inicio).replace(',', '')}`;
  if (t.fase) return { novo: 'Ainda não enviado', enviado: `Esperando a resposta${de.startsWith('com ') ? de.replace('com a', ' da').replace('com o', ' do') : ''}`, recusado: 'Não quis por enquanto' }[t.fase];
  const antes = t.depoisDe && p.tratamentos.find((x) => x.id === t.depoisDe);
  return antes && !antes.feito ? `Depois d${tipos[antes.tipo].fim} ${tipos[antes.tipo].nome}` : 'Sem horário';
}
