// Registrar um atendimento: enquanto o dentista escreve, mostra o que muda na ficha.
import { dados, monta, nasceram, paraGuardar } from './dados-da-ficha.js';
import { aprovados } from './contas.js';
import { hoje, somaDias, somaMeses } from './datas.js';
import { leitura } from './leitura.js';
import { comecado, tabela, tipos } from './tratamentos.js';

const p = monta(dados.marcas), form = document.getElementById('atendimento'), area = document.getElementById('texto');
let salvando = false;

function salva(r) {
  if (salvando) return;
  if (r) {
    // Duas frases sobre o mesmo tratamento são uma mudança só: vale a última.
    const mudou = new Map(r.linhas.map((l) => [l.t.id, paraGuardar(l.t)]));
    const novos = (r.depois.nascidos ?? []).filter((n) => !p.nascidos.includes(n));
    form.elements.mudancas.value = JSON.stringify({ dentes: [...nasceram(novos), ...mudou.values()], retorno: r.retorno ? { data: r.retorno.data, motivo: r.retorno.motivo } : null });
  } else form.elements.mudancas.value = '';
  if (!form.reportValidity()) return;
  salvando = true;
  form.submit();
}

// Quando chamar de volta, segundo a tabela. Com vários tratamentos, vale o prazo mais curto.
const prazos = { '30d': somaDias(hoje, 30), '4s': somaDias(hoje, 28), '6m': somaMeses(hoje, 6), '1a': somaMeses(hoje, 12) };
function volta(feitos) {
  const t = feitos.filter((x) => tabela[x.tipo]?.volta).sort((a, b) => prazos[tabela[a.tipo].volta].localeCompare(prazos[tabela[b.tipo].volta]))[0];
  return t && { data: prazos[tabela[t.tipo].volta], motivo: t.tipo === 'limpeza' ? 'Limpeza' : `Revisão d${tipos[t.tipo].fim} ${tipos[t.tipo].nome}`, nota: 'O prazo vem da sua tabela de preços' };
}
// Só o que o paciente aprovou conta como plano.
const doPlano = new Set(aprovados(p).map((t) => t.id));
const plano = (depois) => (doPlano.size ? depois.tratamentos.filter((t) => doPlano.has(t.id)) : null);

const { muda, previsao, acoes, refaz } = leitura({
  p, area, salva, plano, volta, onde: 'Aparece na ficha', situacao: (_, t) => (comecado(t) ? `${t.sessoes.feitas} de ${t.sessoes.total} sessões` : 'A fazer'),
});
document.querySelector('.leitura').replaceChildren(muda, acoes);
form.append(previsao);
area.addEventListener('input', refaz);
// Enter num campo de uma linha enviaria o formulário sem as mudanças: faz o mesmo que o botão.
form.addEventListener('submit', (ev) => { ev.preventDefault(); document.getElementById('salvar').click(); });
addEventListener('beforeunload', (ev) => { if (area.value.trim() && !salvando) ev.preventDefault(); });
addEventListener('pageshow', () => { salvando = false; });
refaz();
if (!area.value) area.focus({ preventScroll: true });
