# Roteiro de validação

Para mostrar a [demonstração](https://cristovaoolegario.github.io/app-dentista/) a um dentista e descobrir se o app resolve um problema dele. Dura uns 30 minutos. Cinco conversas já mostram o que se repete.

**As respostas não entram aqui.** O repositório é público. Guarde as anotações em um lugar privado, e não anote nada sobre pacientes.

## Quem procurar

Dentista que atende sozinho ou em consultório pequeno. Tente ter na lista:

- alguém que usa papel ou planilha, e alguém que já paga por um programa;
- alguém com secretária, e alguém sem;
- alguém que atende crianças.

Colegas próximos tendem a elogiar. Procure pelo menos dois que não conheçam você.

Convite:

> Oi, [nome]! Estou fazendo um app de ficha e agenda para dentista que atende em consultório pequeno. Ainda não está à venda. Você teria 30 minutos para experimentar e me dizer o que não serve? Os pacientes são inventados e não precisa criar conta.

## Antes de mostrar (5 minutos)

Pergunte sobre a última vez, e não sobre o costume. O que a pessoa fez vale mais do que o que ela acha que faz.

1. Me conta o último paciente que você atendeu. Onde você anotou o que fez?
2. Quando foi a última vez que um paciente sumiu no meio do tratamento? Como você percebeu?
3. E o último orçamento que ficou sem resposta?
4. O que você usa hoje para agenda, ficha e dinheiro? O que mais incomoda?

## Experimentar (15 minutos)

A pessoa usa o próprio celular e fala em voz alta o que está pensando. Não explique nem ajude: se ela travar, conte até dez e pergunte "o que você esperava encontrar aqui?".

Abra a apresentação e toque em **Explorar sozinho**. O passeio guiado fica para o fim, porque ele dá as respostas.

| Peça | Repare |
| --- | --- |
| "A Helena acabou de sair. Registre o que você fez nela." | Acha o Registrar? Escreve com as próprias palavras ou procura um exemplo? |
| "Agora escreva um atendimento como você escreveria de verdade, sem nome de paciente." | O que o app entendeu errado ou deixou passar. Peça para guardar a frase. |
| "Veja se algum paciente está sumido e chame um." | Mudaria a mensagem? Mandaria assim? |
| "A Bianca aprovou o plano. Marque o primeiro horário dela." | O tempo sugerido serve? |
| "O Marcelo precisa de um canal e uma coroa no 14. Faça o orçamento em 4 vezes." | Os nomes dos tratamentos são os que ele usa? |
| "A Irene pagou metade do que devia." | Acha o Caixa? Entende que o resto continua a receber? |
| "Faça um atestado de um dia para a Helena." | O texto serve? O que falta? |

Para cada pedido, anote: **fez sozinho**, **fez com dificuldade** ou **não fez**.

## Confirmar as propostas (5 minutos)

Preços, tempos e prazos foram inventados para a demonstração. Pergunte o que ele mudaria. Em branco, o app não propõe volta.

| Tratamento | Preço | Tempo | Chamar de volta |
| --- | --- | --- | --- |
| Limpeza | R$ 180 | 1 h | 6 meses |
| Restauração | R$ 260 | 1 h | |
| Canal | R$ 980 | 1 h 30, em 2 sessões | |
| Coroa | R$ 1.450 | 2 h | 4 semanas |
| Extração | R$ 420 | 1 h 30 | |
| Implante com coroa | R$ 4.200 | 2 h | 1 ano |
| Selante | R$ 90 | 45 min | |
| Manutenção do aparelho | R$ 190 | 1 h | 30 dias |

- Falta algum tratamento que você faz toda semana?
- Você dá desconto e parcela assim, ou de outro jeito?

Só para quem tem secretária. A proposta é que ela veja agenda, contatos e retornos; não veja saúde, odontograma, atendimentos, documentos nem preços; e que o dentista decida se ela vê o caixa.

- O que ela faz hoje que ficaria impedida de fazer?
- Tem algo aí que você não quer que ela veja?

Documentos: atestado, declaração, orientações, termo, encaminhamento e recibo.

- Qual você usa de verdade? Qual texto você mudaria?

## Fechar (5 minutos)

1. O que faltou para você usar isso na semana que vem?
2. O que você tiraria?
3. O que faz você continuar com o que usa hoje?
4. Quanto você paga hoje por isso, em dinheiro ou em tempo?
5. Você toparia ser um dos primeiros a usar com pacientes de verdade, quando estiver pronto?
6. Quem mais eu deveria ouvir?

"Gostei" e "eu usaria" não contam como resposta. Conta o que a pessoa oferece: um horário para a próxima conversa, a indicação de um colega, entrar no piloto.

## Folha de anotações

Copie para um lugar privado, uma por conversa.

```
Data:
Perfil: sozinho ou com secretária / papel, planilha ou programa / atende crianças?

Último paciente que sumiu, e como percebeu:
O que mais incomoda hoje:

Registrar atendimento:   sozinho / com dificuldade / não fez
Chamar de volta:         sozinho / com dificuldade / não fez
Marcar horário:          sozinho / com dificuldade / não fez
Orçamento:               sozinho / com dificuldade / não fez
Pagamento em parte:      sozinho / com dificuldade / não fez
Atestado:                sozinho / com dificuldade / não fez

Frase que o app não entendeu (sem dados de paciente):
Preços, tempos e prazos que mudaria:
O que a secretária precisa ver ou não pode ver:
Documento cujo texto mudaria:
O que falta para usar:
O que ofereceu (piloto, indicação, nova conversa):
```

## Depois das conversas

- O que três ou mais pessoas disserem entra no [roadmap](roadmap.md). O que só uma disse fica anotado.
- As frases que o leitor errou viram casos em `e2e/leitor_test.go`, reescritas e sem dados de ninguém.
- Se a maioria não registrar o atendimento sozinha, isso se resolve antes de qualquer função nova.
- Se ninguém topar o piloto, vale conversar de novo sobre o problema antes de programar o produto.
