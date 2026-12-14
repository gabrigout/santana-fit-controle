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

### 13. O catálogo nasce igual ao do site (F1)
Os produtos foram importados do `produtos.js` do site por um script que gera uma migration. `tests/catalogo.test.ts` remonta o catálogo a partir do banco e compara com uma cópia do `produtos.js` (`tests/fixtures/`): ids, preços, atacado, tamanhos, fotos, categorias, destaque, depoimentos e loja. Assim, no dia em que o site passar a ler o painel, nada muda para a cliente.

### 14. Tamanho vazio = sem escolha de tamanho (F1)
A perfumaria não tem tamanho (`tamanhos: []` no site). No painel ela tem uma variação com tamanho `''`, que guarda o estoque e vira `[]` no catálogo. A categoria do produto continua sendo o nome (texto), como no site; renomear uma categoria atualiza os produtos no mesmo passo.

### 15. Depoimentos de exemplo marcados (F1)
Os 3 depoimentos fictícios do modo demonstração foram importados com `exemplo = 1`. Eles só vão para o site enquanto a demonstração estiver ligada; desligada, só saem os reais.

### 16. Estoque: contagem, entrada e ajuste (F1)
"Contar" grava o número exato (o movimento guarda a diferença, ex.: "Contagem: 3 → 5"); o − / + grava um ajuste de 1 com motivo; a entrada guarda fornecedor e custo. O saldo da variação é sempre a soma dos movimentos. Contar zero num tamanho "não contado" marca como contado sem criar movimento (não houve mudança de peças).

### 17. Desfazer só a mudança mais recente (F1)
Cada mudança devolve o id da auditoria. Desfazer só vale para a mudança mais recente daquele produto, categoria ou tamanho, para não apagar o que veio depois. No estoque, só desfaz se o saldo ainda for o mesmo (uma venda no meio impede). Desfazer também fica registrado.

### 18. Testes com SQLite do Node (F1)
`tests/ajuda/d1-local.mjs` usa o `node:sqlite` com a mesma interface do D1 e roda todas as migrations. Os testes da API chamam o Worker de verdade, sem servidor. O `@cloudflare/vitest-pool-workers` exigiria o Vitest 4.1, que esbarra no erro do npm da decisão 11.

### 19. Configurações do site num lugar só (F5b)
A tela Site edita três chaves de `configuracoes`: `site` (pausa, aviso, loja, cartão online, demonstração), `atacado_minimo` e `loja.whatsapp`. A API trabalha com um formato único (`DadosDoSite`), grava só o que mudou e guarda o antes e o depois na auditoria; desfazer reaplica o "antes". Campos de `site.loja` que a tela não edita (ex.: `pagamento`) são preservados, e campo vazio não vai para o site.

### 20. Horários ficam nas páginas do site (F5b)
O site escreve os horários de funcionamento direto no HTML (`index.html`, `about.html`, `contact limpo.html`), fora do catálogo. Mudá-los pelo painel exige uma mudança no site; até lá, a tela avisa que eles ficam nas páginas.

### 21. Uma regra de venda para o app e para o servidor (F2)
`src/compartilhado/venda.ts` calcula atacado, preço ajustado, desconto, acréscimo do cartão (sobre os itens com desconto, sem o frete), frete e total. O app usa para a prévia ao vivo; o Worker recalcula com os preços do banco antes de salvar. O navegador só manda produto, tamanho, quantidade e, quando a dona muda um preço, o valor com o motivo.

### 22. Venda acima do estoque e tamanhos não contados (F2)
Se um tamanho contado tem menos peças do que a venda, o servidor responde 409 com a lista ("Só tem N") e a dona confirma; o saldo fica negativo (decisão 8). Tamanho "não contado" vende sem movimento de estoque, para não quebrar a regra "saldo = soma dos movimentos": quando a dona contar, a contagem vale a partir dali.

### 23. Três jeitos de entregar (F2)
"Levou agora" (balcão: o pedido já nasce retirado), "Vai retirar" (separar → pronto → retirado) e "Entrega" (separar → pronto → saiu → entregue). No banco continuam os dois tipos do esquema (`entrega` e `retirada`).

### 24. Lucro bruto, lucro do mês e caixa (F3)
- **Lucro bruto** = vendas − custo das peças vendidas − taxas da maquininha − motoboy das entregas.
- **Lucro do mês** = lucro bruto − despesas da loja.
- **Compra de mercadoria fica fora do lucro**: vira estoque, e o custo entra quando a peça é vendida (pelo `custo_unit_centavos` gravado no item). Sem isso, a mesma peça contaria duas vezes.
- **Caixa** = vendas pagas − despesas pagas (com mercadoria), pelo mês do pagamento.
- Pedido cancelado ou estornado não conta em nada.
- Peça sem custo informado e entrega sem valor do motoboy aparecem como aviso, porque deixam o lucro maior do que é.

### 25. Taxa da maquininha guardada em cada venda (F3)
A taxa é configurada por forma de pagamento, em pontos-base (`configuracoes.taxas_pagamento`). Ela começa vazia (`null` = não informada, conta zero) e o painel avisa enquanto faltar. Ao salvar uma venda, o servidor calcula `round(total × taxa)` e guarda em `pedidos.taxa_pagamento_centavos` e em `pagamentos` (taxa e líquido). Mudar a taxa depois não reescreve vendas antigas, como na maquininha de verdade. A taxa é sobre o total cobrado, frete incluído. Por enquanto há uma taxa por forma de pagamento, sem parcelamento; parcelas entram quando o site mandar pedidos (F4).

### 26. Despesa: data, vencimento e pagamento (F3)
- `data` é o dia da despesa (não pode ser no futuro); conta futura usa `vencimento`.
- `pago_em` guarda o **dia de Belém** em que foi paga (a data da despesa, quando ela já nasce paga).
- Cancelar preenche `cancelado_em` e nada é apagado. As peças que entraram no estoque ficam lá, e o aviso manda ajustar em Estoque. Só o "Desfazer" logo depois de lançar devolve o estoque, e só se ninguém mexeu nele no meio.
- Motoboy de pedido é anotado na entrega, não como despesa, para não contar duas vezes; a tela lembra disso.

### 27. Gráficos sem biblioteca (F3)
São só três gráficos, então SVG e HTML próprios, sem biblioteca, o que mantém o app leve (cerca de 41 kB gzip).
- **Vendas × despesas por dia**: vendas sobem e despesas descem a partir da mesma linha do zero, com um eixo só. Assim cabe um dia por coluna no celular.
- **Cores**: vendas em dourado e despesas em azul (`--serie-vendas` e `--serie-despesas`). O validador de paleta aprovou brilho, saturação, separação para daltonismo e contraste, sobre o fundo claro e sobre o escuro. O preto da marca não serve como série: lê como cinza.
- **Acessibilidade**: dica ao tocar, com as setas do teclado ou ao passar o mouse, e "Ver em tabela" com os mesmos números.

### 28. Pedido do site só é venda depois de pago (F4)
O site manda `pedido.criado` quando gera o link de pagamento, mas a cliente pode desistir no checkout. Por isso o pedido do site com pagamento `aguardando` não conta em vendas, lucro, "falta receber", clientes, entregas nem pedidos em andamento (`PEDIDO_VALIDO` em `src/worker/consultas.ts`), e não baixa o estoque. Ele aparece em **Não concluídos** para a dona chamar a cliente. O estoque baixa no `pedido.pago` (ou no "Pagou por fora"). O site já confere o estoque antes do checkout, então o risco de vender a mesma última peça duas vezes fica no intervalo entre o link e o pagamento; se acontecer, o saldo fica negativo e aparece no Estoque (decisão 8).

### 29. Eventos idempotentes com concorrência otimista (F4)
O pagamento pode ser confirmado por dois caminhos ao mesmo tempo (webhook da InfinitePay e volta da cliente para `/pedido`), cada um com um `id` de evento diferente. O D1 não tem `SELECT ... FOR UPDATE`, então:
- o painel lê a situação do pedido e monta as mudanças;
- o 1º comando do batch grava o evento em `eventos_integracao` com `payload = CASE WHEN situação ainda é a lida THEN ... ELSE NULL END`; como `payload` é `NOT NULL`, se a situação mudou o batch inteiro é desfeito;
- o mesmo vale para o mesmo `id` chegando duas vezes (chave primária);
- o painel lê de novo (até 4 vezes) e, agora, responde "repetido" ou "ignorado".
Assim o estoque nunca baixa duas vezes, sem trava e sem tabela extra.

### 30. Como cada evento muda o pedido (F4)
| Evento | Pedido não existe | aguardando | pago | cancelado | estornado |
|---|---|---|---|---|---|
| `criado` | cria (aguardando) | ignora | ignora | ignora | ignora |
| `pago` | cria e paga | paga e baixa | ignora | reabre como pago | ignora |
| `cancelado` | ignora | cancela | estorna e devolve | ignora | ignora |
| `estornado` | ignora | cancela | estorna e devolve | ignora | ignora |

- O total do `pago` vale: se a cliente pagou no cartão com acréscimo, a diferença vira `acrescimo_centavos`.
- A taxa do pedido do site usa as mesmas taxas por forma de pagamento da decisão 25, por enquanto. Se a taxa do checkout online for diferente da maquininha, ela ganha campos próprios na F5c.
- Tudo do site entra na auditoria como usuário `site` (`site.pedido_criado`, `site.pedido_pago`...), sem desfazer: quem manda nesses passos é o pagamento.

### 31. Frete editável e equipe (F5c)
- O preço de cada bairro continua em `bairros.frete_centavos` (`NULL` = a combinar); a regra continua em `configuracoes.regra_frete`. O formato de `/interno/frete` não muda, então o site não precisa de ajuste.
- Salvar a regra **pergunta** se recalcula os bairros, porque recalcular apaga os preços que a dona ajustou à mão. A auditoria guarda o preço de todos os bairros antes e depois.
- Desfazer a regra só vale se nenhum bairro mudou desde então (409 caso contrário): desfazer pela metade deixaria o frete incoerente.
- A equipe nunca é apagada: "tirar acesso" põe `ativo = 0`. Ninguém tira o próprio acesso. Adicionar pessoa no painel **não** libera o login: o mesmo e-mail precisa entrar na política do Cloudflare Access (o painel avisa).

### 32. Como as promoções funcionam (F5c)
- Datas são dias de Belém (`AAAA-MM-DD`), início e fim inclusos. "Valor" é em centavos; "porcentagem" em centésimos de ponto (1000 = 10%), entre 1% e 70%.
- **Só vale a promoção de desconto que mais desconta**, sem somar, para a dona nunca dar desconto em cascata sem querer. O frete grátis vale junto com ela.
- Desconto "por produto" ou "por categoria" incide só nesses itens; "valor" nunca passa do que os itens custam. "Por bairro" e "por região" valem para a venda toda quando a entrega é ali.
- No painel a promoção é **sugerida**, não imposta: a dona toca em "Aplicar" e pode mudar o desconto. Assim a venda guarda um desconto comum e nada muda no financeiro.
- Contrato com o site (aditivo): `/interno/catalogo` leva `promocoes` (só as no ar). A conta está em `src/compartilhado/promocoes.ts` para o site poder copiar a mesma regra. Aplicar no checkout é outro PR, no repositório do site.

### 33. Relatórios sem dados de pessoa (F6a)
- Os relatórios agrupam por produto, forma de pagamento, origem e **bairro**. Não há ranking de clientes: nem na tela, nem no CSV (LGPD: análise por bairro, nunca por pessoa).
- Só entram pedidos que contam como venda (`PEDIDO_VALIDO`): cancelado, estornado e pedido do site ainda não pago ficam de fora. A forma de pagamento usa só pagamentos já recebidos.
- "Parado" = tem peça (ou ainda não foi contado) e a última venda, ou o cadastro se nunca vendeu, passou do prazo. Enquanto o estoque real não for informado, produto sem contagem aparece como "estoque não contado".
- CSV em português para planilha: `;` como separador, vírgula decimal, BOM UTF-8. Texto que o Excel leria como fórmula ganha uma aspa na frente.
- Ficam para as próximas partes da F6: trocas e devoluções, backup e anexos (anexos precisam do R2).

### 34. Mapa de vendas leve (M1)
- Em vez de mapa de ruas (MapLibre + Protomaps, que pedem R2), o mapa é um SVG: cada bairro vira um ponto na posição do seu centro (projeção simples com o norte em cima). Zero custo, zero chave, funciona sem rede de tiles.
- Cor = faixa do frete do bairro (até R$ 5, 5 a 10, 10 a 15, acima de 15, "a combinar" tracejado); tamanho = entregas no mês. Nunca só cor: há legenda, rótulos e uma tabela alternativa.
- Só entram entregas (`entrega_tipo = 'entrega'`) de pedidos válidos. A resposta traz só bairro, região e totais: sem cliente (LGPD: análise por bairro, nunca por pessoa).
- Pedido antigo sem `bairro_id` é ligado ao bairro por nome e região.
- O mapa de ruas e a rota do dia continuam como melhoria futura.

### 35. Trocas, devoluções e crédito (F6b)
- Só pedido **pago e não cancelado** tem troca. Cada peça só volta até a quantidade vendida menos o que já voltou (várias trocas no mesmo pedido somam).
- Valor: devolução e crédito = o que a cliente pagou pelas peças que voltam (preço do item no pedido). Troca = preço de tabela (varejo) da peça nova menos o que voltou; positivo a cliente paga, negativo sobra para ela.
- Estoque pelos movimentos `devolucao`/`troca`, ligados ao pedido, de modo que cancelar o pedido depois devolve só o que ainda estava fora. Peça com defeito (`repor: false`) não volta ao estoque.
- As vendas e o lucro do mês **não são alterados**: a devolução aparece à parte no Relatórios. Assim o número que a dona já conhece não muda sozinho; o ajuste do caixa é decisão dela.
- Sem "Desfazer" na auditoria: a troca mexe em estoque, caixa e cliente ao mesmo tempo. Para corrigir, registra-se outra troca (nada é apagado).
- O crédito na loja fica só registrado; abater numa venda futura é uma melhoria para depois.
