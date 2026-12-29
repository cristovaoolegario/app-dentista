// Onde fica cada tela. A demonstração tem o seu, com os mesmos nomes.
export const daAgenda = (data) => `/agenda?dia=${data}`;
export const doPaciente = (id) => `/pacientes/${id}`;
export const paraRegistrar = (c) => `/pacientes/${c.quem}/atendimento?dia=${c.data}`;
export const planoDe = (id) => `/planos/${id}`;
export const novoPlano = (id) => `/planos/${id}/novo`;
export const folhaDe = (id) => `/planos/${id}/folha`;
export const dosPlanos = '/planos', mais = '/mais';
export const agendaDeHoje = '/agenda', dosRetornos = '/retornos';
