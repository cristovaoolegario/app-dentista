// O que o servidor manda na página, na forma em que a demonstração já o sabia desenhar e ler.
import { outros, tabela } from './tratamentos.js';

export const dados = JSON.parse(document.getElementById('dados').textContent);

const anotacoes = ['ausente', 'nasceu'];

// A tabela de preços do consultório toma o lugar da que vem no código.
for (const { tipo, nome, centavos, min, volta } of dados.precos ?? []) {
  if (tipo === 'outro') outros.push({ nome, preco: centavos / 100, min });
  else Object.assign(tabela[tipo], { preco: centavos / 100, min, volta });
}

// Põe nos tratamentos o preço e a fase do plano em que estão, como na demonstração, e junta o resto em p.plano.
function comPlanos(p, planos = []) {
  const atuais = planos.filter((l) => l.atual), ok = atuais.filter((l) => l.estado === 'aprovado'), aberto = atuais.find((l) => l.estado !== 'aprovado');
  const itens = atuais.flatMap((l) => l.itens.map(({ centavos, ...t }) => ({ ...t, preco: centavos / 100, ...(l !== aberto ? {} : { fase: l.estado }) })));
  const doPlano = itens.filter((t) => !t.tirado), ids = new Set(doPlano.map((t) => t.id));
  for (const t of doPlano) if (t.tipo === 'coroa') t.depoisDe = doPlano.find((x) => x.tipo === 'canal' && x.dente === t.dente && !x.feito)?.id;
  return {
    ...p, tratamentos: [...doPlano, ...p.tratamentos.filter((t) => !ids.has(t.id))], tirados: itens.filter((t) => t.tirado),
    anteriores: planos.filter((l) => !l.atual), aprovados: ok, aberto,
    plano: atuais.length ? {
      desconto: ok.reduce((t, l) => t + l.desconto, 0) / 100, aprovado: ok.at(-1)?.aprovado,
      parcelas: ok.flatMap((l) => l.pagamentos.map(({ centavos, ...x }) => ({ ...x, valor: centavos / 100 }))),
      ...(aberto && { enviado: aberto.enviado, pensando: aberto.pensando, proposta: { desconto: aberto.desconto / 100, parcelas: aberto.parcelas } }),
    } : undefined,
  };
}

// `de` é a pessoa: diz se é criança e se ainda só tem dentes de leite.
export function monta(marcas, pessoa = dados) {
  const de = (tipo) => marcas.filter((m) => m.tipo === tipo).map((m) => m.dente);
  const nascidos = pessoa.crianca ? de('nasceu') : undefined;
  return comPlanos({
    id: pessoa.id, nome: pessoa.nome, porNascer: pessoa.crianca, nascidos, ausentes: de('ausente'),
    denticao: !pessoa.crianca ? 'adulto' : pessoa.soLeite && !nascidos.length ? 'leite' : 'mista',
    tratamentos: marcas.filter((m) => !anotacoes.includes(m.tipo)),
  }, marcas === pessoa.marcas ? pessoa.planos : []); // o primeiro dia não tem planos
}

export const anotacao = (tipo, dente) => dados.marcas.find((m) => m.tipo === tipo && m.dente === dente);

// Uma marca como o servidor a espera. Sem `id`, é nova.
export const paraGuardar = (t, mais) => ({
  id: dados.marcas.some((m) => m.id === t.id) ? t.id : undefined, tipo: t.tipo, dente: t.dente, faces: t.faces, material: t.material,
  estado: t.feito === 'antes' ? 'veio' : t.feito ? 'feito' : 'fazer', sessoes: t.sessoes?.feitas, total: t.sessoes?.total, ...mais,
});

export const nasceram = (dentes) => dentes.map((dente) => ({ tipo: 'nasceu', dente, estado: 'veio' }));
