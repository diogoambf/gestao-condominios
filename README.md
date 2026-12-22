# Gestão de condomínios

Aplicação web para gerir os prédios a cargo de um administrador de condomínios.

## O que já faz

- Página inicial com quadrados que levam a cada menu, ao clicar em **Gestão de Condomínios**
- Português e inglês, e modo noturno; a escolha fica guardada no navegador
- Menu **Prédios** com a lista de todos os prédios a cargo
- Adicionar, editar e remover prédios (com opção de anular)
- Pesquisa, filtro por localidade e ordenação
- Ficha de cada prédio com a lista de inquilinos (adicionar, editar, remover, pesquisar)
- Menu **Importar**: cria prédios e inquilinos a partir de um Excel, com uma aba por prédio
- Menu **Documentos**: descarrega o modelo do Excel em branco
- Menu **Emails**: escreve avisos (com modelos e campos próprios para datas, horas e outros dados), escolhe os destinatários e envia. No Claude envia pelo Gmail ligado à conta; neste site abre o email já preenchido no Gmail
- Aviso quando o fim do mandato está a 60 dias ou menos

## Como abrir

Abre `index.html` num navegador. Não precisa de instalação nem de compilação.

## Formato do Excel

Cada aba é um prédio: dados do prédio no topo (etiqueta na coluna A, valor na B) e, por baixo, uma tabela com `Fração` e `Inquilino`. `Piso`, `Lado` (Esquerdo, Direito ou Frente), `Telefone`, `Email` e `Início do contrato` são opcionais. O modelo em branco é `exemplos/modelo-importacao.xlsx`.

## Onde ficam os dados

- **Aberta a partir deste repositório:** só no navegador usado (`localStorage`). Não passam para outros dispositivos e perdem-se se limpares os dados do navegador.
- **Aberta como artefacto no Claude:** na base de dados do próprio artefacto.

As duas versões não partilham dados. Os prédios e inquilinos registados nunca são guardados neste repositório.

## Bibliotecas

`vendor/exceljs.min.js`: [ExcelJS](https://github.com/exceljs/exceljs) 4.4.0, licença MIT. Só é carregada ao importar.
