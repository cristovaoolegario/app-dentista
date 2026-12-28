// Registrar um atendimento: enquanto o dentista escreve, mostra o que muda na ficha.
import { dados, monta, nasceram, paraGuardar } from './dados-da-ficha.js';
import { leitura } from './leitura.js';
import { comecado } from './tratamentos.js';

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

const { muda, previsao, acoes, refaz } = leitura({
  p, area, salva, onde: 'Aparece na ficha', situacao: (_, t) => (comecado(t) ? `${t.sessoes.feitas} de ${t.sessoes.total} sessões` : 'A fazer'),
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
