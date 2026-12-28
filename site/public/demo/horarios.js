// As contas da agenda. Um horário ocupado é [início, minutos], em minutos desde a meia-noite.

export const bate = (ocupados, inicio, min) => ocupados.some(([i, m]) => i < inicio + min && i + m > inicio);

// Onde cabem `min` minutos: as horas cheias ou, se nenhuma couber, o começo do intervalo livre.
export function cabem(ocupados, min, { abre, fecha, almoco, desde = abre }) {
  const blocos = [...ocupados, ...(almoco ? [[almoco[0], almoco[1] - almoco[0]]] : [])].filter(([i]) => i < fecha).sort((a, b) => a[0] - b[0]);
  const achados = [];
  let de = Math.max(abre, desde);
  for (const [comeca, dura] of [...blocos, [fecha, 0]]) {
    if (comeca - de >= min) {
      const cheias = [];
      for (let i = Math.ceil(de / 60) * 60; i + min <= comeca; i += 60) cheias.push(i);
      achados.push(...(cheias.length ? cheias : [de]));
    }
    de = Math.max(de, comeca + dura);
  }
  return achados;
}
