// Registrar um atendimento: o dentista escreve, o app mostra o que muda na ficha e só salva quando ele manda.
import { exemplosDe } from './exemplos.js';
import { consulta, doPlano, guardaRascunho, paciente, rascunho, salvaAtendimento, situacao } from './dados.js';
import { curta, hoje, hora } from './datas.js';
import { e } from './dom.js';
import { escolhe } from './ficha.js';
import { leitura, semCorrecoes } from './leitura.js';

let id, corrigido;

export function telaAtendimento(qual) {
  if (id !== qual) { id = qual; corrigido = semCorrecoes(); }
  const p = paciente(id), c = consulta(id);
  const area = e('textarea', { id: 'texto', maxlength: 2000, value: rascunho(id) ?? '', 'aria-describedby': 'dica' });
  const sai = () => { id = undefined; };

  const salva = (r) => {
    const mudancas = r ? r.linhas.map((l) => l.m) : [];
    const total = r?.total ?? 0;
    salvaAtendimento(qual, area.value.trim(), mudancas, r?.retorno && { data: r.retorno.data, motivo: r.retorno.motivo }, total > 1 ? `${total} mudanças salvas` : total ? '1 mudança salva' : 'Atendimento salvo');
    const n = mudancas.find((m) => m.dente)?.dente;
    if (n) escolhe(qual, n);
    sai();
    location.hash = `#paciente/${qual}`;
  };

  const { muda, previsao, acoes, refaz } = leitura({ p, area, corrigido, situacao, plano: doPlano, onde: 'Aparece em Retornos nesse dia', salva });
  area.addEventListener('input', () => { guardaRascunho(qual, area.value); refaz(); });

  const exemplos = exemplosDe(id), usa = (texto) => { area.value = texto; guardaRascunho(qual, texto); refaz(); area.focus(); };
  refaz();
  return {
    aba: c && !c.registrado ? 'hoje' : 'pacientes', voltar: [`#paciente/${id}`, p.nome], antesDoTitulo: 'Atendimento de ', titulo: p.nome,
    sub: c && !c.registrado ? `Hoje às ${hora(c.inicio)}, ${c.oque.toLowerCase()}` : `Hoje, ${curta(hoje)}`,
    acoes, acoesNoFim: true,
    corpo: [
      e('div', { class: 'colunas' },
        e('section', { class: 'cartao escrever' }, e('label', { for: 'texto' }, 'O que você fez'), area,
          e('p', { id: 'dica' }, 'Escreva como fala. Número do dente, tratamento e prazo viram ficha.'),
          exemplos.length > 0 && e('p', { class: 'exemplos' }, e('button', { type: 'button', class: 'botao texto', on: { click: () => usa(exemplos[0]) } }, 'Usar um exemplo'),
            exemplos[1] && e('button', { type: 'button', class: 'botao texto', on: { click: () => usa(exemplos[1]) } }, 'Exemplo sem o número do dente'))),
        e('div', { class: 'cartao leitura' }, muda, acoes)),
      previsao,
    ],
  };
}
