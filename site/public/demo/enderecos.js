// Onde fica cada tela. O produto tem o seu, com os mesmos nomes.
export const daAgenda = (data) => `#agenda/${data}`;
export const doPaciente = (id) => `#paciente/${id}`;
export const paraRegistrar = (c) => `#paciente/${c.quem}/atendimento`;
export const planoDe = (id) => `#plano/${id}`;
export const novoPlano = (id) => `#plano/${id}/novo`;
export const folhaDe = (id) => `#plano/${id}/folha`;
export const dosPlanos = '#planos', mais = '#mais';
export const agendaDeHoje = '#agenda', dosRetornos = '#retornos';
