// Cria elementos. O texto entra sempre como texto, nunca como HTML.
export function e(nome, props = {}, ...filhos) {
  const el = document.createElement(nome);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'on') for (const [evento, f] of Object.entries(v)) el.addEventListener(evento, f);
    else if (k === 'vars') for (const [nome, x] of Object.entries(v)) el.style.setProperty(`--${nome}`, x);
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
  agenda: ['M6 5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M4 10h16M8 3v4M16 3v4'],
  dente: ['M12 6c-2-1.6-7-2-7 3 0 4 2 4 2.6 11 1.8 1 2.2-6 4.4-6s2.6 7 4.4 6c.6-7 2.6-7 2.6-11 0-5-5-4.6-7-3z'],
  retorno: ['M5 5v5h5', 'M5.5 10a7.5 7.5 0 1 1-1 4'],
  caixa: ['M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2z', 'M14.5 12a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M6.5 12h.01M17.5 12h.01'],
  documento: ['M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6'],
  mais: ['M5 7h14M5 12h14M5 17h14'],
  conversa: ['M4 19.5l1.2-3.8A7.5 7.5 0 1 1 8.3 18.7z'],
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
