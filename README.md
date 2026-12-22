# Gestão de condomínios

Aplicação web para gerir os prédios a cargo de um administrador de condomínios.

## O que já faz

- Página inicial com resumo de dívidas e mandatos e quadrados que levam a cada menu, ao clicar em **Gestão de Condomínios**
- Português e inglês, modo escuro e três tamanhos de letra; a escolha fica guardada no navegador
- Pode ser instalada no telemóvel ou computador, com ícone próprio
- Menu **Prédios** com a lista de todos os prédios a cargo
- Adicionar, editar e remover prédios (com opção de anular)
- Pesquisa, filtro por localidade e ordenação
- Ficha de cada prédio com a lista de proprietários (adicionar, editar, remover, pesquisar)
- Página de cada proprietário: saldo (dívidas a vermelho), próximo pagamento, últimas quotas e movimentos; registo de pagamentos, cobranças e quota; lembrete por email; recibo em PDF de cada pagamento, com numeração por prédio e ano
- Proprietários com uma ou mais frações, permilagem, NIF e morada; quotas calculadas a partir do orçamento anual
- Página **Q&A** com o que é possível fazer
- Menu **Importar**: cria prédios e proprietários a partir de um Excel, com uma aba por prédio
- Menu **Documentos**: descarrega o modelo do Excel em branco
- Menu **Emails**: escreve avisos (com modelos e campos próprios para datas, horas e outros dados), escolhe os destinatários e envia. No Claude envia pelo Gmail ligado à conta; neste site abre o email já preenchido no Gmail
- Aviso quando o fim do mandato está a 60 dias ou menos

## Como abrir

Abre `index.html` num navegador. Não precisa de instalação nem de compilação.

## Formato do Excel

Cada aba é um prédio: dados do prédio no topo (etiqueta na coluna A, valor na B) e, por baixo, uma tabela com `Fração` e `Proprietário`. `Piso`, `Lado` (Esquerdo, Direito ou Frente), `Permilagem`, `NIF`, `Morada`, `Telefone`, `Email` e `Proprietário desde` são opcionais. O modelo em branco é `exemplos/modelo-importacao.xlsx`.

## Dados

**Modo de demonstração (ativo).** A aplicação abre sempre com os mesmos prédios, proprietários e pagamentos fictícios. Tudo pode ser editado, mas as alterações perdem-se ao recarregar a página. Só ficam guardados o idioma, o tema, a configuração de emails e o rascunho.

Para guardar dados a sério, muda `const DEMO=true` para `false` em `index.html`. Nesse caso ficam no navegador usado (`localStorage`) ou, no Claude, na base de dados do artefacto. Nenhum dado registado vai para este repositório.

## Bibliotecas

`vendor/exceljs.min.js`: [ExcelJS](https://github.com/exceljs/exceljs) 4.4.0, licença MIT. Só é carregada ao importar.

`vendor/pdf-lib.min.js`: [pdf-lib](https://github.com/Hopding/pdf-lib) 1.17.1, licença MIT. Só é carregada ao gerar um recibo.

`vendor/geist-*.woff2`: tipo de letra [Geist](https://github.com/vercel/geist-font), licença SIL Open Font License 1.1.

## Segurança

- Todo o texto vindo de formulários, ficheiros ou dados guardados é tratado como texto, nunca como código.
- No site público há uma política de conteúdos (CSP) que só deixa correr o script publicado. **Depois de alterar o script em `index.html`, corre `python3 ferramentas/atualizar-csp.py`**, ou a página deixa de funcionar.
- Os ficheiros Excel são lidos no navegador e não são enviados para lado nenhum.
- Não há login: este site não deve guardar dados pessoais reais. Os sites em `diogoambf.github.io` partilham o mesmo armazenamento do navegador.
