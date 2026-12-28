// O que o servidor manda na página, na forma em que a demonstração já o sabia desenhar e ler.
export const dados = JSON.parse(document.getElementById('dados').textContent);

const anotacoes = ['ausente', 'nasceu'];

// `de` é a pessoa: diz se é criança e se ainda só tem dentes de leite.
export function monta(marcas, pessoa = dados) {
  const de = (tipo) => marcas.filter((m) => m.tipo === tipo).map((m) => m.dente);
  const nascidos = pessoa.crianca ? de('nasceu') : undefined;
  return {
    id: pessoa.id, nome: pessoa.nome, porNascer: pessoa.crianca, nascidos, ausentes: de('ausente'),
    denticao: !pessoa.crianca ? 'adulto' : pessoa.soLeite && !nascidos.length ? 'leite' : 'mista',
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
