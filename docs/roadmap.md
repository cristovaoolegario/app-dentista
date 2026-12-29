# Roadmap

O que está feito, o que falta e em que ordem. É a única lista: o que não está aqui não está planejado.

**Como se mantém:** cada PR que termina, começa ou adia alguma coisa muda este arquivo no mesmo PR, e o que foi feito leva o número do PR. O que se decide numa conversa também entra aqui. O repositório é público: nada de dados reais, chaves ou nomes de clientes.

Atualizado em 28/12/2026.

## Agora

| | |
| --- | --- |
| Fase | Demonstração completa e no ar; produto começado, ainda só no computador de quem programa |
| A seguir | O caixa guardado de verdade, com as parcelas dos planos aprovados; em paralelo, [validar com dentistas](#validação) |
| Meta | Dentistas de verdade experimentarem a demonstração e dizerem o que falta |
| O que espera por outros | A privacidade e os termos precisam da revisão de um advogado |

## Ordem proposta

1. **Validar com dentistas.** O que eles disserem pode mudar tudo o que vem abaixo.
2. **Privacidade e termos** na apresentação, assim que um advogado os rever.
3. **O que a demonstração já mostra**, agora guardado de verdade: agenda, retornos e planos já estão; seguem-se caixa e documentos.
4. **Fichas:** questionário de saúde e assinaturas; imagens depois.
5. **O resto da base do produto.**
6. **O resto dos ajustes e quem usa.**
7. **Pôr no ar** e fazer um piloto.

## O que falta

### Apresentação

- [ ] Revisão da privacidade e dos termos por um advogado
- [ ] Páginas de privacidade e termos, com os links na apresentação

### Validação

- [x] [Roteiro](validacao.md) do que pedir e perguntar ([PR 6](https://github.com/cristovaoolegario/app-dentista/pull/6))
- [ ] Experimentar a demonstração em um iPhone e um Android antes de mandar o link
- [ ] Escolher os dentistas e fazer as conversas
- [ ] Confirmar os preços, os tempos e os prazos de volta da tabela, que hoje são propostas
- [ ] Confirmar o que a secretária pode ver, que também é uma proposta
- [ ] Juntar frases de atendimentos como eles escrevem, sem dados de pacientes, para ensinar o leitor
- [ ] Rever com eles os textos do atestado, da declaração, das orientações, do termo, do encaminhamento e do recibo
- [ ] Nome definitivo do app

### Fichas

O que o Conselho Federal de Odontologia recomenda, e o que já temos, está em [prontuario.md](prontuario.md).

- [x] Nova ficha, só com nome e WhatsApp obrigatórios ([PR 9](https://github.com/cristovaoolegario/app-dentista/pull/9))
- [x] Procurar por nome, responsável ou telefone, e abrir a lista nas últimas fichas vistas ([PR 9](https://github.com/cristovaoolegario/app-dentista/pull/9))
- [x] Editar dados, saúde e forma de pagamento ([PR 9](https://github.com/cristovaoolegario/app-dentista/pull/9))
- [x] Dados opcionais que o CFO recomenda: documentos, endereço, convênio, emergência e tratamento anterior ([PR 9](https://github.com/cristovaoolegario/app-dentista/pull/9))
- [x] Criança: responsável, parentesco e como ela é no consultório ([PR 9](https://github.com/cristovaoolegario/app-dentista/pull/9))
- [x] Primeiro dia e lista de pacientes ainda vazios ([PR 9](https://github.com/cristovaoolegario/app-dentista/pull/9))
- [x] Criar a ficha a caminho de marcar o horário, e ver na ficha os próximos horários ([PR 11](https://github.com/cristovaoolegario/app-dentista/pull/11))
- [ ] Último atendimento e próximo horário na lista de pacientes, como no desenho
- [x] Odontograma de adulto, misto e de leite, marcado dente a dente ou vários de uma vez ([PR 10](https://github.com/cristovaoolegario/app-dentista/pull/10))
- [x] Como a boca estava no primeiro dia anotado, que não muda com o que se faz depois, como o CFO recomenda ([PR 10](https://github.com/cristovaoolegario/app-dentista/pull/10))
- [x] Atendimentos em texto livre, com o mesmo leitor da demonstração: data, dentes, autor e CRO ([PR 10](https://github.com/cristovaoolegario/app-dentista/pull/10))
- [x] Corrigir um atendimento sem apagar o original ([PR 10](https://github.com/cristovaoolegario/app-dentista/pull/10))
- [x] Retorno combinado no atendimento ([PR 10](https://github.com/cristovaoolegario/app-dentista/pull/10))
- [ ] Desfazer logo depois de salvar, como na demonstração; por enquanto, corrige-se a marca ou o atendimento
- [ ] Dentes de leite que continuam na boca depois dos 13 anos
- [ ] Marcar no odontograma o que o app ainda não conhece: prótese, aparelho, fratura, mobilidade e raiz
- [ ] Dia em que um tratamento foi feito, quando se marca direto no odontograma; hoje é sempre o próprio dia
- [ ] Questionário de saúde do CFO, inteiro ou só com o que muda o atendimento, e a data em que foi conferido com o paciente
- [ ] Assinatura do paciente ou do responsável no questionário de saúde, no plano e no atendimento
- [ ] Responsável de adulto que não responde por si, e os outros dados do responsável
- [ ] Avisar quando já existe uma ficha com o mesmo nome ou telefone
- [ ] Radiografias e fotos, com nome, dente e anotação
- [ ] Cópia da ficha para o paciente que pedir

### Ajustes

- [x] Nome, CRO, WhatsApp e dias de atendimento ([PR 8](https://github.com/cristovaoolegario/app-dentista/pull/8))
- [x] Horário e almoço, que definem o que aparece livre na agenda ([PR 11](https://github.com/cristovaoolegario/app-dentista/pull/11))
- [x] Endereço e cidade, que já saem na folha do plano ([PR 12](https://github.com/cristovaoolegario/app-dentista/pull/12))
- [ ] Textos das mensagens: passou da hora, confirmar horário, orçamento sem resposta e pagamento atrasado
- [x] Tabela de preços: preço, tempo na agenda e prazo de volta de cada tratamento, e tratamento novo ([PR 12](https://github.com/cristovaoolegario/app-dentista/pull/12))
- [x] Mudar um preço não altera os planos já enviados; os que o paciente ainda não viu seguem a tabela ([PR 12](https://github.com/cristovaoolegario/app-dentista/pull/12))
- [ ] Prazo de volta no que não se marca num dente, como a manutenção do aparelho; hoje só vale para o que se lê no atendimento
- [ ] Tratamento novo que se marca num dente, como uma faceta; por enquanto, os que se criam não têm dente
- [ ] Baixar tudo em planilha e PDF

### Quem usa

- [ ] Convidar dentista ou secretária, cada um com o próprio e-mail
- [ ] Tela da secretária: dia, confirmar amanhã e chamar de volta, sem saúde, odontograma nem atendimentos
- [ ] Escolher se ela vê o caixa

### Planos

- [x] Montar o plano a partir do que já está por fazer na ficha, com o preço da tabela, desconto e parcelas ([PR 12](https://github.com/cristovaoolegario/app-dentista/pull/12))
- [x] Mandar pelo WhatsApp ou guardar sem mandar, e perguntar a quem ainda não respondeu ([PR 12](https://github.com/cristovaoolegario/app-dentista/pull/12))
- [x] Resposta: aprovou, quer mudar, não quer ou vai pensar; aprovar segue para marcar o horário, e dá para desfazer a aprovação ([PR 12](https://github.com/cristovaoolegario/app-dentista/pull/12))
- [x] Lista do que espera resposta, do aprovado sem horário e do que está em andamento ([PR 12](https://github.com/cristovaoolegario/app-dentista/pull/12))
- [x] Plano na ficha, no atendimento e ao marcar horário ([PR 12](https://github.com/cristovaoolegario/app-dentista/pull/12))
- [x] Folha do plano para imprimir, só com o CRO preenchido ([PR 12](https://github.com/cristovaoolegario/app-dentista/pull/12))
- [ ] Receber as parcelas; vem com o caixa
- [ ] Mudar ou encerrar um plano já aprovado; por enquanto, desfaz-se a aprovação ou faz-se outro plano
- [ ] Mudar o preço de um item só naquele plano
- [ ] Anotar quando se perguntou por um plano sem resposta
- [ ] Desfazer logo depois de guardar, como na demonstração

### Agenda e mensagens

- [x] Agenda da semana no computador e do dia no celular, com sábado para quem atende ([PR 11](https://github.com/cristovaoolegario/app-dentista/pull/11))
- [x] Marcar, mudar e desmarcar, sem dois pacientes na mesma hora ([PR 11](https://github.com/cristovaoolegario/app-dentista/pull/11))
- [x] Outra hora, outro tempo e outro motivo, além dos que o app propõe ([PR 11](https://github.com/cristovaoolegario/app-dentista/pull/11))
- [x] Situação do horário; quem não veio ou desmarcou vai para Retornos ([PR 11](https://github.com/cristovaoolegario/app-dentista/pull/11))
- [x] Retornos: passou da hora, próximos 30 dias, mais tarde e já com horário ([PR 11](https://github.com/cristovaoolegario/app-dentista/pull/11))
- [x] Hoje: o próximo paciente, o dia, o que falta registrar e quem chamar de volta ([PR 11](https://github.com/cristovaoolegario/app-dentista/pull/11))
- [x] Abrir o WhatsApp de verdade, com a mensagem pronta para confirmar, avisar da mudança e chamar de volta; na demonstração ele não abre ([PR 11](https://github.com/cristovaoolegario/app-dentista/pull/11))
- [ ] Mais de um dentista atendendo à mesma hora, e encaixar de propósito por cima de outro horário
- [ ] Fechar a agenda em férias e feriados
- [ ] Atender ao domingo; por enquanto ele não aparece na agenda
- [ ] Desfazer logo depois de marcar, mudar ou desmarcar, como na demonstração
- [ ] Mostrar na semana, em tracejado, o horário que está sendo escolhido (está no desenho; na demonstração o painel cobre parte da semana)
- [ ] Confirmar os horários do dia seguinte
- [ ] Mensagem de pagamento atrasado

### Base do produto

- [x] Servidor e Postgres, com os dados de cada consultório separados ([PR 8](https://github.com/cristovaoolegario/app-dentista/pull/8))
- [x] Entrar por link no e-mail, sem senha, e sair ([PR 8](https://github.com/cristovaoolegario/app-dentista/pull/8))
- [x] Primeiro acesso, e os mesmos dados em Ajustes ([PR 8](https://github.com/cristovaoolegario/app-dentista/pull/8))
- [ ] Entrar com o Google
- [ ] Aceite dos termos no primeiro acesso, quando os textos existirem. Sem ele, ninguém de fora entra
- [ ] Fuso de cada consultório; por enquanto, todos usam a hora de Brasília
- [ ] Aviso de que não salvou, sem perder o texto
- [ ] Sem internet: ler o que está na tela, sem poder salvar
- [x] Registro de quem abriu e mudou cada ficha, com o que havia antes ([PR 9](https://github.com/cristovaoolegario/app-dentista/pull/9))
- [ ] Registrar também quem vê o aviso de saúde e o último atendimento pela agenda ou pela tela Hoje, sem abrir a ficha
- [ ] Tela para ver esse registro e recuperar o que havia antes
- [ ] Duas pessoas mudando a mesma ficha ao mesmo tempo: avisar, em vez de ficar a última
- [ ] Backup, e teste de recuperar o backup

### Pôr no ar

- [ ] Servidor, domínio e e-mail
- [ ] Revisão jurídica: LGPD, guarda do prontuário e regras do CFO para documentos
- [ ] Decidir sobre a assinatura digital ICP-Brasil e o nível NGS2, sem os quais o papel assinado continua necessário
- [ ] Experimentar em celulares de verdade e com leitor de tela
- [ ] Piloto com um consultório

## Fora da primeira versão

- IA. O leitor do atendimento usa regras fixas.
- Criar abas próprias.

## O que está feito

### Projeto

- [x] Repositório público, site em Go sem dependências na página, e `main` protegida ([PR 1](https://github.com/cristovaoolegario/app-dentista/pull/1))
- [x] Testes, lint, navegador, busca de segredos, análise do código e dependências em cada PR ([PR 1](https://github.com/cristovaoolegario/app-dentista/pull/1))
- [x] Publicação no GitHub Pages a cada merge ([PR 1](https://github.com/cristovaoolegario/app-dentista/pull/1))

### Apresentação

- [x] Página de apresentação, no celular e no computador ([PR 2](https://github.com/cristovaoolegario/app-dentista/pull/2))
- [x] Dentes, odontograma e marcas desenhados em SVG ([PR 2](https://github.com/cristovaoolegario/app-dentista/pull/2))
- [x] Botões para fazer o passeio guiado ou explorar sozinho ([PR 5](https://github.com/cristovaoolegario/app-dentista/pull/5))

### Demonstração

Tudo nesta parte vive no navegador e some ao fechar a aba.

Atendimento e ficha ([PR 3](https://github.com/cristovaoolegario/app-dentista/pull/3)):

- [x] Hoje: próximo paciente, o dia e o que falta registrar
- [x] Pacientes, com busca
- [x] Ficha com odontograma de adulto, misto e de leite, plano e atendimentos
- [x] Registrar o atendimento em texto livre: o leitor propõe as mudanças, pergunta quando falta o dente e deixa corrigir
- [x] Desfazer

O resto do consultório ([PR 4](https://github.com/cristovaoolegario/app-dentista/pull/4)):

- [x] Agenda da semana no computador e do dia no celular
- [x] Marcar, mudar e desmarcar, só com horários em que o atendimento cabe
- [x] Situação do horário: marcado, confirmou, chegou ou não veio; quem não veio vai para Retornos
- [x] Retornos: quem passou da hora, os próximos 30 dias, mais tarde e quem já tem horário
- [x] Mensagens prontas para confirmar, avisar, chamar de volta, perguntar do orçamento e mandar o plano
- [x] Planos: novo, enviado, resposta do paciente, desconto e parcelas, e andamento
- [x] Folha do plano para imprimir
- [x] Caixa do mês: a receber, atrasados, pagamento em parte e pagamento avulso
- [x] Documentos: atestado, declaração, orientações, termo, encaminhamento e recibo, que só imprimem com o CRO

Passeio guiado ([PR 5](https://github.com/cristovaoolegario/app-dentista/pull/5)):

- [x] Cinco passos: registrar, contar o que fez, ver a ficha mudar, chamar quem passou da hora e receber uma parcela
- [x] Avança quando a pessoa faz o que o passo pede, e espera se ela for ver outra tela
- [x] Voltar, sair e recomeçar
