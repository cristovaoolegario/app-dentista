// O que o servidor manda na página, na forma em que a demonstração já o sabia desenhar e ler.
export const dados = JSON.parse(document.getElementById('dados').textContent);

const anotacoes = ['ausente', 'nasceu'];

export function monta(marcas) {
  const de = (tipo) => marcas.filter((m) => m.tipo === tipo).map((m) => m.dente);
  const nascidos = dados.crianca ? de('nasceu') : undefined;
  return {
    id: dados.id, nome: dados.nome, porNascer: dados.crianca, nascidos, ausentes: de('ausente'),
    denticao: !dados.crianca ? 'adulto' : dados.soLeite && !nascidos.length ? 'leite' : 'mista',
    tratamentos: marcas.filter((m) => !anotacoes.includes(m.tipo)),
  };
}

export const anotacao = (tipo, dente) => dados.marcas.find((m) => m.tipo === tipo && m.dente === dente);

// Uma marca como o servidor a espera. Sem `id`, é nova.
export const paraGuardar = (t, mais) => ({
  id: dados.marcas.some((m) => m.id === t.id) ? t.id : undefined, tipo: t.tipo, dente: t.dente, faces: t.faces, material: t.material,
  estado: t.feito === 'antes' ? 'veio' : t.feito ? 'feito' : 'fazer', sessoes: t.sessoes?.feitas, total: t.sessoes?.total, ...mais,
});

export const nasceram = (dentes) => dentes.map((dente) => ({ tipo: 'nasceu', dente, estado: 'veio' }));
