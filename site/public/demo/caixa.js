// O caixa do mês: o que falta receber e o que já entrou.
import { anota, aReceber, doPlano, nomeDaParcela, paciente, pacientes, parcelaDe, recebe, recebidos } from './dados.js';
import { curta, haDias, hoje, mes, porExtenso, quando, dataValida } from './datas.js';
import { centavos, leReais, reais, soma } from './dinheiro.js';
import { novoRecibo } from './documentos.js';
import { e } from './dom.js';
import { caixinha, campo, escolha, escolhido, linha, listaDe, painel } from './pecas.js';
import { tabela, titulo } from './tratamentos.js';

const formas = ['Pix', 'Cartão', 'Dinheiro', 'Transferência'].map((x) => [x, x]);
const vencimento = (x) => (x.vence < hoje ? `venceu ${haDias(x.vence)}` : `vence ${quando(x.vence)}`);

export function telaCaixa(mostrar) {
  const falta = aReceber(), entrou = recebidos();
  return {
    aba: 'caixa', voltar: ['#mais', 'Mais', 'so-celular'], titulo: `Caixa de ${mes(hoje)}`, sub: `Entraram ${reais(soma(entrou))}. ${falta.length ? `Faltam receber ${reais(soma(falta))} até o dia 31.` : 'Nada mais a receber este mês.'}`, subCelular: `Entraram ${reais(soma(entrou))}`,
    acoes: e('button', { type: 'button', class: 'botao principal', id: 'anotar', on: { click: () => painelAnotar(mostrar) } }, 'Anotar pagamento'),
    corpo: [e('div', { class: 'colunas' },
      e('section', { class: 'cartao' }, e('div', { class: 'titulo' }, e('h2', {}, 'A receber'), falta.length > 0 && e('span', { class: 'so-celular' }, `${reais(soma(falta))} até o dia 31`)), falta.map((x) => e('div', { class: 'linha pagamento' },
        e('div', { class: 'oque' }, e('a', { href: `#plano/${x.quem}` }, paciente(x.quem).nome), e('span', {}, `${nomeDaParcela(x)}, `, e('b', { class: x.vence < hoje ? 'venceu' : null }, vencimento(x)), x.parcial && ', recebida em parte')),
        x.vence < hoje && e('span', { class: 'etiqueta so-pc' }, 'Atrasada'), e('strong', { class: 'preco' }, reais(x.valor)),
        e('button', { type: 'button', class: 'botao', id: `recebi-${x.quem}-${x.i}`, 'aria-label': `Recebi de ${paciente(x.quem).nome}`, on: { click: () => painelReceber(x.quem, x.i, mostrar) } }, 'Recebi'))),
      !falta.length && e('p', { class: 'vazio' }, 'Ninguém deve nada este mês.')),
      e('section', { class: 'cartao' }, e('h2', {}, 'Recebido'), entrou.map((r) => linha(null, r.nome, [r.ref, quando(r.data).replace(/^em .*/, porExtenso(r.data)), r.como.toLowerCase().replace('pix', 'Pix')].filter(Boolean).join(', '), e('strong', { class: 'preco' }, reais(r.valor))))))],
  };
}

// Valor, forma e dia: o que os dois painéis têm em comum. `confere` diz por que um valor não serve.
function pagamento(valorInicial, como, confere = () => '') {
  const valor = e('input', { id: 'p-valor', inputmode: 'decimal', autocomplete: 'off', maxlength: 14, value: valorInicial ? reais(valorInicial) : '', placeholder: 'R$ 0,00' });
  const data = e('input', { type: 'date', id: 'p-data', value: hoje, max: hoje });
  const erro = e('p', { class: 'erro', role: 'alert' }), recibo = caixinha('p-recibo', 'Fazer o recibo depois', false);
  const le = (d) => {
    const v = leReais(valor.value), dia = /^\d{4}-\d{2}-\d{2}$/.test(data.value) && dataValida(...data.value.split('-').map(Number));
    erro.textContent = !v ? 'Escreva quanto recebeu, como 180 ou 180,50.' : confere(v) || (!dia || dia > hoje ? 'Escolha um dia até hoje.' : '');
    return erro.textContent ? null : { valor: v, data: dia, como: escolhido(d, 'como') };
  };
  const nomeia = (d) => { const v = leReais(valor.value); d.botao.textContent = v ? `Anotar ${reais(v)}` : 'Anotar'; };
  return { valor, le, nomeia, recibo, campos: [escolha('Como', 'como', formas, como), campo('Quando', data), erro, recibo] };
}

export function painelReceber(id, i, mostrar) {
  const p = paciente(id), x = parcelaDe(id, i), plano = doPlano(p).filter((t) => !t.fase);
  const g = pagamento(x.valor, 'Pix', (v) => (centavos(v) > centavos(x.valor) ? `Esta parcela é de ${reais(x.valor)}. O que passar disso, anote em Anotar pagamento.` : ''));
  const ref = `${nomeDaParcela(x)}${plano.length === 1 ? `, ${titulo(plano[0]).toLowerCase()}` : ''}`;
  const d = painel({
    titulo: `Receber de ${p.nome}`, sub: p.fone, acao: 'Anotar',
    corpo: [e('p', { class: 'agora-esta' }, e('strong', {}, ref), e('span', {}, `${x.vence < hoje ? 'Venceu' : 'Vence'} em ${curta(x.vence)}${x.vence === hoje ? '' : `, ${haDias(x.vence)}`}`)),
      e('div', {}, campo('Quanto recebeu', g.valor), e('p', { class: 'dica' }, 'Se vier menos, o que faltar continua em A receber.')), g.campos],
    aoUsar: () => {
      const v = g.le(d);
      if (!v) return false;
      recebe(id, i, v);
      if (g.recibo.querySelector('input').checked) novoRecibo({ quem: id, valor: v.valor, quando: v.data, ref: plano.length === 1 ? `${nomeDaParcela(x).toLowerCase()} do plano, ${titulo(plano[0]).toLowerCase()}` : `${nomeDaParcela(x).toLowerCase()} do plano de tratamento` });
      else mostrar();
      return true;
    },
  });
  d.addEventListener('input', () => g.nomeia(d));
  g.nomeia(d);
}

const referentes = [['Limpeza', tabela.limpeza.preco], ['Manutenção do aparelho', 190], ['Avaliação', 0], ['Repasse de convênio', 0], ['Outra coisa', 0]];

export function painelAnotar(mostrar) {
  const nome = e('input', { id: 'p-nome', maxlength: 60, autocomplete: 'off', list: 'nomes' });
  const ref = listaDe('p-ref', referentes.map(([r]) => [r, r]), 'Limpeza'), g = pagamento(referentes[0][1], 'Cartão');
  const dica = e('p', { class: 'dica' }), erro = e('p', { class: 'erro', role: 'alert' });
  const doPreco = () => { dica.textContent = referentes.find(([r]) => r === ref.value)[1] ? 'Veio da tabela de preços. Pode mudar.' : ''; };
  const d = painel({
    titulo: 'Anotar pagamento', sub: 'Para o que não está em A receber', acao: 'Anotar',
    corpo: [e('div', {}, campo('Paciente ou origem', nome), e('datalist', { id: 'nomes' }, pacientes().map((p) => e('option', { value: p.nome }))), erro), campo('Referente a', ref), e('div', {}, campo('Valor', g.valor), dica), g.campos],
    aoUsar: () => {
      const v = g.le(d), quem = pacientes().find((p) => p.nome.toLowerCase() === nome.value.trim().toLowerCase());
      erro.textContent = nome.value.trim() ? '' : 'Escreva de quem veio.';
      if (!v || erro.textContent) { if (erro.textContent) nome.focus(); return false; }
      anota({ quem: quem?.id, nome: quem?.nome ?? nome.value.trim(), ref: ref.value === 'Outra coisa' ? '' : ref.value, ...v });
      if (g.recibo.querySelector('input').checked && quem) novoRecibo({ quem: quem.id, valor: v.valor, quando: v.data, ref: ref.value === 'Outra coisa' ? 'atendimento odontológico' : ref.value.toLowerCase() });
      else mostrar();
      return true;
    },
  });
  ref.addEventListener('change', () => { const preco = referentes.find(([r]) => r === ref.value)[1]; g.valor.value = preco ? reais(preco) : ''; doPreco(); });
  d.addEventListener('input', () => g.nomeia(d));
  d.addEventListener('change', () => { g.nomeia(d); const tem = pacientes().some((p) => p.nome.toLowerCase() === nome.value.trim().toLowerCase()), c = g.recibo.querySelector('input'); g.recibo.hidden = !tem; if (!tem) c.checked = false; });
  g.recibo.hidden = true;
  doPreco();
  g.nomeia(d);
}
