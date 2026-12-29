// Os desenhos dos tratamentos na tabela. Tudo o resto são formulários normais.
import { desenho } from './pecas.js';

for (const x of document.querySelectorAll('[data-tipo]')) x.append(desenho({ tipo: x.dataset.tipo, faces: ['oclusal'] }));
document.querySelector('[aria-invalid], #preco')?.focus();
