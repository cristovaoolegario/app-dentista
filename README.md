# Ficha do dentista

App para o dentista que atende sozinho ou em consultório pequeno: odontograma, plano de tratamento, retornos e caixa. Ele escreve o que fez no atendimento e a ficha se atualiza.

O nome é provisório e o app ainda não foi programado. Por enquanto há a [apresentação](https://cristovaoolegario.github.io/app-dentista/). A seguir vêm uma demonstração com dados inventados e, depois, o produto.

## Ver no computador

Só precisa do Go.

```
go run ./cmd/site
```

Abra http://127.0.0.1:8091. Para gerar os arquivos do site, use uma pasta nova ou vazia:

```
go run ./cmd/site -out dist
```

## Testar

```
go test ./...
go test -tags e2e ./e2e
```

O segundo comando abre o site em um navegador de verdade. Na primeira vez, baixa o navegador. Para guardar imagens das telas, defina `SHOTS` com o caminho de uma pasta.

## Pipeline

Cada PR passa por testes, lint, navegador, busca de segredos, análise do código e dependências vulneráveis. A `main` só recebe mudanças por PR com tudo verde, e cada merge publica o site no GitHub Pages.

As versões das ferramentas ficam em `scripts/install-tools.sh`, com o hash conferido. O Dependabot não atualiza esse arquivo.

## Dados

Este repositório é público: só entram pacientes inventados. Nada de dados, fotos ou exames de pessoas reais, nem nos testes.

A fonte Hanken Grotesk usa a licença em `site/public/static/hanken-grotesk-OFL.txt`.
