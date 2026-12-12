# Decisões

Registro curto das escolhas do projeto e do porquê. A mais nova fica no fim.

### 1. Preact + Vite no app (F0)
O painel tem muitas telas com formulário e cálculo ao vivo (a venda mostra o total enquanto a dona escolhe). Componentes evitam repetir código, e o Preact faz isso com cerca de 4 KB. O app inteiro da F0 tem 15 KB de JavaScript comprimido.

### 2. Modelo Spark Admin só como referência (F0)
O modelo está em `modelo/` para consulta de layout (menu lateral, cartões, tabelas). O painel não usa o código nem o CSS dele: o visual é o da marca (Prompt 3). Por isso o crédito do modelo fica só no README.

### 3. Todo pedido passa pelo Worker (F0)
`run_worker_first: true` no `wrangler.jsonc`: até os arquivos do app (JS, CSS, logo) só saem depois de o Worker conferir o login. O Access já protege na frente; o Worker confere de novo para nunca depender de uma configuração só.

### 4. Login: Access + JWT conferido + tabela de usuários (F0)
- O Access manda o código para o e-mail.
- O Worker confere a assinatura do JWT (`Cf-Access-Jwt-Assertion`), a equipe e o AUD da aplicação.
- O e-mail tem de estar ativo na tabela `usuarios`. Os e-mails reais ficam só no banco, nunca no repositório.
- Sem `ACCESS_EQUIPE` e `ACCESS_AUD`, o painel recusa tudo. O login simulado só existe em `localhost` com `AMBIENTE=desenvolvimento`.

### 5. Banco criado pelo deploy (F0)
O `wrangler.jsonc` tem só o `database_name`. O wrangler 4 cria o banco no primeiro deploy e as migrations rodam em seguida. Assim o deploy é só pelo Git, sem ninguém rodar comando.

### 6. Dinheiro em centavos e datas de Belém (F0)
Valores são inteiros em centavos. `*_em` guarda o instante em UTC; `data_venda`, `data` e `vencimento` guardam o dia no fuso de Belém (UTC−3, sem horário de verão). "Hoje" e "mês" são sempre calculados no fuso de Belém.

### 7. Nada se apaga (F0)
Pedido e despesa cancelados mudam de status. Estoque muda só por movimentos. A tabela `auditoria` guarda quem fez o quê.

### 8. Estoque pode ficar negativo (F0)
Se a dona vender mais do que o registrado, o painel avisa ("Só tem N"), ela confirma, e o saldo fica negativo e em vermelho para recontar. Bloquear a venda no balcão seria pior que registrar a diferença. Estoque `NULL` quer dizer "ainda não contado".

### 9. Acréscimo × taxa (F0)
`acrescimo_centavos` é o que a cliente paga a mais no cartão (+10% crédito, +5% débito na loja). `taxa_pagamento_centavos` é o que a loja paga à InfinitePay ou à maquininha. São coisas diferentes e as duas entram no lucro.

### 10. Mapa: MapLibre + Protomaps (planejado para a F3)
MapLibre deixa pintar o mapa com a paleta da marca, nos temas claro e escuro. O mapa de fundo é um recorte da Grande Belém do Protomaps, servido pelo próprio painel: sem chave paga e sem depender de terceiros.

### 11. Vitest 4.0 (F0)
O Vitest 4.1 dispara um erro interno do npm 10 (`Cannot read properties of null (reading 'edgesOut')`) ao montar as dependências. A 4.0 funciona e foi fixada até o npm corrigir.

### 12. Deploy direto com os arquivos embutidos (F0)
O envio de *assets* do wrangler usa uma chave temporária no cabeçalho `Authorization`, e o proxy do ambiente onde o painel foi criado troca esse cabeçalho pelo token da conta, o que faz o envio falhar. A saída foi uma segunda entrada (`src/worker/embutido/entrada.ts` + `wrangler.direto.jsonc`) que embute os arquivos do app no código do Worker e entrega o mesmo `index.ts` com um `ASSETS` próprio. São 271 KB, bem abaixo do limite do Worker. O deploy pelo Git continua sendo o caminho normal.
