# Ficha do dentista

App para o dentista que atende sozinho ou em consultório pequeno: odontograma, plano de tratamento, retornos e caixa. Ele escreve o que fez no atendimento e a ficha se atualiza.

O nome é provisório. Há a [apresentação](https://cristovaoolegario.github.io/app-dentista/) e a [demonstração](https://cristovaoolegario.github.io/app-dentista/demo/), com pacientes inventados. O produto está no começo: já guarda fichas, odontograma, atendimentos, agenda, retornos e planos com a tabela de preços, mas ainda não está no ar.

## Ver a apresentação e a demonstração

Só precisa do Go.

```
go run ./cmd/site
```

Abra http://127.0.0.1:8091. Para gerar os arquivos do site, use uma pasta nova ou vazia:

```
go run ./cmd/site -out dist
```

## Rodar o produto

Precisa do Go e do Docker com Compose. Em bash:

```
docker compose up -d
export ADMIN_DATABASE_URL=postgres://postgres:dev@localhost:5432/app
export DATABASE_URL=postgres://app_user:dev@localhost:5432/app
APP_DB_PASSWORD=dev go run ./cmd/app migrate
go run ./cmd/app serve
```

Abra http://localhost:8080, peça o link e leia-o em http://localhost:8025, que apanha os e-mails em vez de os enviar.

| Variável | Para quê | Se faltar |
| --- | --- | --- |
| `DATABASE_URL` | `serve`, como `app_user` | erro |
| `ADMIN_DATABASE_URL` | `migrate`, como dono das tabelas | erro |
| `APP_DB_PASSWORD` | `migrate` define a senha do `app_user` | não mexe na senha |
| `APP_URL` | endereço público, usado nos links; com `https://` o cookie é `Secure` e o e-mail exige TLS | `http://localhost:8080` |
| `ADDR` | onde o servidor ouve | `127.0.0.1:8080` |
| `SMTP_ADDR`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | envio de e-mail | o Mailpit local |
| `BEHIND_PROXY` | com `true`, o limite de tentativas conta o último IP de `X-Forwarded-For` | conta o IP da ligação |

`cmd/app` é o comando, `internal/app` as páginas e as rotas, `internal/mail` o e-mail e `db` as migrações e as consultas. `internal/store` é gerado: depois de mudar `db`, corra `sqlc generate`.

Quem separa os consultórios é o Postgres, linha a linha. O servidor liga-se como `app_user`, diz ao banco quem está pedindo, e recusa arrancar como dono das tabelas.

A agenda, os retornos, os planos e o odontograma são os mesmos módulos da demonstração, servidos a partir de `site/public/demo`; a lista está em `internal/app/paginas.go`. Só `dados.js` e `enderecos.js` existem dos dois lados, com os mesmos nomes: na demonstração guardam no navegador, no produto enviam um formulário ao servidor. Quem muda um módulo partilhado muda os dois, por isso corra os testes de ambos.

## Testar

```
go test ./...
go test -tags e2e ./e2e       # apresentação e demonstração
go test -tags e2e ./e2e/app   # produto; precisa do docker compose up -d
```

Os dois últimos abrem um navegador de verdade. Na primeira vez, baixa o navegador. Para guardar imagens das telas, defina `SHOTS` com o caminho de uma pasta.

## Demonstração

Fica em `site/public/demo`, sem servidor: o que a pessoa muda vive no `sessionStorage` e some ao fechar a aba. O dia é sempre terça, 9 de março de 2027.

`leitor.js` lê o texto do atendimento com regras fixas, sem IA. O que ele não entende fica só no texto, e sem o número do dente ele pergunta. As frases que tem de acertar estão em `e2e/leitor_test.go`: para ensinar uma nova, comece por lá.

`dados.js` guarda tudo e faz as contas de agenda, retornos, planos e caixa. `exemplos.js` tem os pacientes inventados. O WhatsApp não abre, porque os números não existem, e o CRO falta de propósito nos exemplos.

`passeio.js` é o passeio guiado de cinco passos. `demo/#passeio` começa do zero e `demo/#explorar` entra sem ele.

O que já funciona e o que falta está no [roadmap](docs/roadmap.md).

## Pipeline

Cada PR passa por testes, lint, navegador, busca de segredos, análise do código e dependências vulneráveis. A `main` só recebe mudanças por PR com tudo verde, e cada merge publica o site no GitHub Pages.

As versões das ferramentas ficam em `scripts/install-tools.sh`, com o hash conferido. O Dependabot não atualiza esse arquivo.

## Dados

Este repositório é público: só entram pacientes inventados. Nada de dados, fotos ou exames de pessoas reais, nem nos testes.

A fonte Hanken Grotesk usa a licença em `site/public/static/hanken-grotesk-OFL.txt`.
