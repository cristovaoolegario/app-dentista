// Cria elementos. O texto entra sempre como texto, nunca como HTML.
export function e(nome, props = {}, ...filhos) {
  const el = document.createElement(nome);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'on') for (const [evento, f] of Object.entries(v)) el.addEventListener(evento, f);
    else if (k === 'value' || k === 'checked') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...filhos.flat(3).filter((f) => f !== undefined && f !== null && f !== false));
  return el;
}

const caminhos = {
  casa: ['M4 11l8-7 8 7v9h-5v-6H9v6H4z'],
  pessoas: ['M12.5 8a3.5 3.5 0 1 1-7 0a3.5 3.5 0 1 1 7 0', 'M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 5a3.5 3.5 0 0 1 0 6.6M18 14.6c2.1.8 3.5 2.7 3.5 5.4'],
  atencao: ['M12 4L2.5 20h19zM12 10v4.5M12 17.3v.2'],
  lapis: ['M4 20l1-4L16 5l3 3L8 19z'],
  volta: ['M15 5l-7 7 7 7'],
  segue: ['M9 5l7 7-7 7'],
  seta: ['M4 12h15M13 6l6 6-6 6'],
  certo: ['M5 12.5l4.5 4.5L19 7.5'],
  fechar: ['M6 6l12 12M18 6L6 18'],
};

export function icone(nome) {
  const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', 'icone');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of caminhos[nome]) {
    const p = document.createElementNS(ns, 'path');
    p.setAttribute('d', d);
    svg.append(p);
  }
  return svg;
}
