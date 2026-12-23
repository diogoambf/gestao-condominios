# Gestão de Condomínios

Aplicação web para administradores de condomínios, usada por pessoas dos 30 aos 70 anos. Site estático no GitHub Pages: o que entra em `main` fica público em poucos minutos.

## Como está feito

- Tudo está em `index.html` (HTML, CSS e um script), sem compilação. As bibliotecas estão em `vendor/`: não se editam nem se reveem linha a linha.
- `DEMO` a `true`: dados fictícios em memória. Com login: Supabase, com as regras de acesso em `supabase/esquema.sql`.
- Valores em dinheiro são sempre inteiros, em cêntimos. Datas são texto `AAAA-MM-DD`.
- `ledger()` calcula dívidas, créditos e próximo pagamento. Ficha, listas, recibos e mapa de pagamentos dependem dela.
- Depois de mexer no script, correr `python3 ferramentas/atualizar-csp.py`. Sem isso, o site público deixa de funcionar.

## Como se trabalha

Cada alteração vai num ramo próprio e num pull request. Não se envia nada diretamente para `main`. O merge é decisão do dono do projeto.

## Revisão de código

Por ordem de importância:

1. **Site parado:** `sha256` da CSP desatualizado (confirmar se o script mudou e o hash não), erro que impeça o arranque.
2. **Dinheiro errado:** dívidas, quotas, recibos ou mapa com valores incorretos; arredondamentos; alterações que mudem meses passados; números de recibo repetidos.
3. **Dados expostos:** dívida ou contacto de uma pessoa mostrado ou enviado a outra; regras do Supabase mais abertas; chaves, emails ou dados reais no código (o repositório é público).
4. **Código injetado:** texto de utilizador, Excel ou base de dados posto em `innerHTML` sem `esc()`.
5. **Dados perdidos:** remover sem confirmação, gravar por cima, formato novo que não lê os dados antigos.
6. **Idioma:** texto novo em português sem tradução em `EN`.
7. **Leitura:** texto abaixo de 16 px, contraste abaixo de 7:1, conteúdo cortado a 320 px ou com a letra maior.
