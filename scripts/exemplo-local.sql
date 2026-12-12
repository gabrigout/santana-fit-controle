-- ============================================================
-- DADOS DE EXEMPLO · SÓ PARA O BANCO LOCAL (wrangler dev)
-- ============================================================
-- Uso: npm run db:exemplo
-- Nunca rode este arquivo com --remote. Clientes, pedidos, custos, taxas e despesas
-- abaixo são fictícios e servem só para testar o painel e tirar os prints do README.
-- Os produtos e preços são os reais do site; as vendas não aconteceram.
-- Gerado à mão uma vez (pedidos com id 9xxx para ficar fácil de achar e apagar).

INSERT OR IGNORE INTO usuarios (email, nome, perfil) VALUES
  ('dona@exemplo.com',  'Dona (exemplo)',  'dona'),
  ('admin@exemplo.com', 'Admin (exemplo)', 'admin');

-- Taxas de EXEMPLO (as reais a dona informa na tela Financeiro).
UPDATE configuracoes SET valor = '{"pix":0,"dinheiro":0,"debito":150,"credito":450}', atualizado_por = 'exemplo'
WHERE chave = 'taxas_pagamento';

INSERT OR IGNORE INTO clientes (id, nome, whatsapp, bairro_id, observacoes) VALUES
  (9001, 'Cliente Exemplo A', '5591900000001', (SELECT id FROM bairros WHERE nome = 'Marco' AND regiao = 'Belém'), 'EXEMPLO'),
  (9002, 'Cliente Exemplo B', '5591900000002', (SELECT id FROM bairros WHERE nome = 'Umarizal'), 'EXEMPLO'),
  (9003, 'Cliente Exemplo C', '5591900000003', (SELECT id FROM bairros WHERE nome = 'Centro' AND regiao = 'Ananindeua'), 'EXEMPLO');

INSERT OR IGNORE INTO pedidos
  (id, order_nsu, origem, cliente_id, data_venda, status_pagamento, status_logistica, preco_tipo,
   subtotal_centavos, acrescimo_centavos, frete_centavos, total_centavos, taxa_pagamento_centavos, entrega_tipo, regiao, bairro,
   observacoes, criado_por, pago_em)
VALUES
  (9101, 'EX-20261103-9101', 'loja', 9001, '2026-11-03', 'pago', 'retirado', 'varejo', 9998, 0, 0, 9998, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-11-03T15:00:00.000Z'),
  (9102, 'EX-20261105-9102', 'whatsapp', 9001, '2026-11-05', 'pago', 'entregue', 'varejo', 10998, 0, 690, 11688, 0, 'entrega', 'Belém', 'Umarizal', 'EXEMPLO', 'exemplo', '2026-11-05T15:00:00.000Z'),
  (9103, 'EX-20261110-9103', 'whatsapp', 9002, '2026-11-10', 'pago', 'retirado', 'varejo', 7999, 800, 0, 8799, 396, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-11-10T15:00:00.000Z'),
  (9104, 'EX-20261110-9104', 'instagram', 9001, '2026-11-10', 'pago', 'retirado', 'atacado', 10997, 0, 0, 10997, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-11-10T15:00:00.000Z'),
  (9105, 'EX-20261114-9105', 'whatsapp', 9003, '2026-11-14', 'pago', 'entregue', 'varejo', 14198, 1420, 690, 16308, 734, 'entrega', 'Belém', 'Marco', 'EXEMPLO', 'exemplo', '2026-11-14T15:00:00.000Z'),
  (9106, 'EX-20261114-9106', 'instagram', 9002, '2026-11-14', 'pago', 'retirado', 'atacado', 12497, 1250, 0, 13747, 619, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-11-14T15:00:00.000Z'),
  (9107, 'EX-20261118-9107', 'whatsapp', 9002, '2026-11-18', 'pago', 'retirado', 'atacado', 18897, 0, 0, 18897, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-11-18T15:00:00.000Z'),
  (9108, 'EX-20261121-9108', 'instagram', 9003, '2026-11-21', 'pago', 'entregue', 'atacado', 21695, 1085, 690, 23470, 352, 'entrega', 'Belém', 'Marco', 'EXEMPLO', 'exemplo', '2026-11-21T15:00:00.000Z'),
  (9109, 'EX-20261125-9109', 'whatsapp', 9003, '2026-11-25', 'pago', 'retirado', 'varejo', 9798, 0, 0, 9798, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-11-25T15:00:00.000Z'),
  (9110, 'EX-20261125-9110', 'instagram', 9003, '2026-11-25', 'pago', 'retirado', 'varejo', 5598, 0, 0, 5598, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-11-25T15:00:00.000Z'),
  (9111, 'EX-20261128-9111', 'loja', 9001, '2026-11-28', 'pago', 'entregue', 'atacado', 13996, 0, 1830, 15826, 0, 'entrega', 'Ananindeua', 'Centro', 'EXEMPLO', 'exemplo', '2026-11-28T15:00:00.000Z'),
  (9112, 'EX-20261201-9112', 'instagram', 9003, '2026-12-01', 'pago', 'retirado', 'atacado', 22995, 0, 0, 22995, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-12-01T15:00:00.000Z'),
  (9113, 'EX-20261202-9113', 'loja', 9003, '2026-12-02', 'pago', 'entregue', 'atacado', 15197, 0, 690, 15887, 0, 'entrega', 'Belém', 'Umarizal', 'EXEMPLO', 'exemplo', '2026-12-02T15:00:00.000Z'),
  (9114, 'EX-20261202-9114', 'instagram', 9003, '2026-12-02', 'pago', 'entregue', 'atacado', 19196, 1920, 1830, 22946, 1033, 'entrega', 'Ananindeua', 'Centro', 'EXEMPLO', 'exemplo', '2026-12-02T15:00:00.000Z'),
  (9115, 'EX-20261203-9115', 'whatsapp', 9002, '2026-12-03', 'pago', 'retirado', 'varejo', 5598, 0, 0, 5598, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-12-03T15:00:00.000Z'),
  (9116, 'EX-20261204-9116', 'whatsapp', 9002, '2026-12-04', 'pago', 'entregue', 'atacado', 20396, 0, 690, 21086, 0, 'entrega', 'Belém', 'Marco', 'EXEMPLO', 'exemplo', '2026-12-04T15:00:00.000Z'),
  (9117, 'EX-20261206-9117', 'whatsapp', 9001, '2026-12-06', 'pago', 'retirado', 'varejo', 3899, 0, 0, 3899, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-12-06T15:00:00.000Z'),
  (9118, 'EX-20261206-9118', 'instagram', 9002, '2026-12-06', 'pago', 'entregue', 'varejo', 5499, 275, 1830, 7604, 114, 'entrega', 'Ananindeua', 'Centro', 'EXEMPLO', 'exemplo', '2026-12-06T15:00:00.000Z'),
  (9119, 'EX-20261207-9119', 'instagram', 9002, '2026-12-07', 'pago', 'retirado', 'varejo', 12398, 0, 0, 12398, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-12-07T15:00:00.000Z'),
  (9120, 'EX-20261208-9120', 'instagram', 9003, '2026-12-08', 'pago', 'entregue', 'varejo', 3899, 195, 1830, 5924, 89, 'entrega', 'Ananindeua', 'Centro', 'EXEMPLO', 'exemplo', '2026-12-08T15:00:00.000Z'),
  (9121, 'EX-20261209-9121', 'loja', 9002, '2026-12-09', 'pago', 'retirado', 'varejo', 6999, 0, 0, 6999, 0, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-12-09T15:00:00.000Z'),
  (9122, 'EX-20261209-9122', 'instagram', 9003, '2026-12-09', 'pago', 'entregue', 'varejo', 6999, 350, 690, 8039, 121, 'entrega', 'Belém', 'Marco', 'EXEMPLO', 'exemplo', '2026-12-09T15:00:00.000Z'),
  (9123, 'EX-20261210-9123', 'loja', 9003, '2026-12-10', 'pago', 'entregue', 'varejo', 8898, 445, 690, 10033, 150, 'entrega', 'Belém', 'Umarizal', 'EXEMPLO', 'exemplo', '2026-12-10T15:00:00.000Z'),
  (9124, 'EX-20261211-9124', 'instagram', 9002, '2026-12-11', 'pago', 'entregue', 'atacado', 24096, 0, 1830, 25926, 0, 'entrega', 'Ananindeua', 'Centro', 'EXEMPLO', 'exemplo', '2026-12-11T15:00:00.000Z'),
  (9125, 'EX-20261212-9125', 'whatsapp', 9001, '2026-12-12', 'pago', 'entregue', 'varejo', 7798, 0, 690, 8488, 0, 'entrega', 'Belém', 'Marco', 'EXEMPLO', 'exemplo', '2026-12-12T15:00:00.000Z'),
  (9126, 'EX-20261212-9126', 'whatsapp', 9003, '2026-12-12', 'aguardando', 'separando', 'atacado', 16497, 0, 1830, 18327, 0, 'entrega', 'Ananindeua', 'Centro', 'EXEMPLO', 'exemplo', NULL),
  (9127, 'EX-20261211-9127', 'loja', 9002, '2026-12-11', 'aguardando', 'pronto', 'varejo', 12398, 620, 690, 13708, 206, 'entrega', 'Belém', 'Umarizal', 'EXEMPLO', 'exemplo', NULL),
  (9128, 'EX-20261212-9128', 'loja', 9003, '2026-12-12', 'pago', 'saiu_entrega', 'atacado', 26994, 1350, 690, 29034, 436, 'entrega', 'Belém', 'Marco', 'EXEMPLO', 'exemplo', '2026-12-12T15:00:00.000Z');

-- Custo de EXEMPLO (48% do preço). O Conjunto Lily fica sem custo para mostrar o aviso.
INSERT OR IGNORE INTO pedido_itens (id, pedido_id, produto_id, nome_snapshot, variacao_snapshot, qtd, unit_centavos, custo_unit_centavos) VALUES
  (9101, 9101, 'camiseta-dryfit', 'Camiseta Dryfit', 'Único', 1, 5499, 2639),
  (9102, 9101, 'conjunto-aliny', 'Conjunto Aliny', 'Único', 1, 4499, 2159),
  (9103, 9102, 'camiseta-dryfit', 'Camiseta Dryfit', 'Único', 2, 5499, 2639),
  (9104, 9103, 'macacao-flair-cris', 'Macacão Flair Cris', 'Único', 1, 7999, 3839),
  (9105, 9104, 'conjunto-aliny', 'Conjunto Aliny', 'Único', 1, 3999, 2159),
  (9106, 9104, 'top-cynthia', 'Top Cynthia', 'Único', 2, 3499, 1871),
  (9107, 9105, 'conjunto-joy', 'Conjunto Joy', 'Único', 1, 6199, 2975),
  (9108, 9105, 'macacao-flair-cris', 'Macacão Flair Cris', 'Único', 1, 7999, 3839),
  (9109, 9106, 'shortinho', 'Shortinho', 'Único', 1, 2499, 1343),
  (9110, 9106, 'camiseta-dryfit', 'Camiseta Dryfit', 'Único', 2, 4999, 2639),
  (9111, 9107, 'macacao-flair-cris', 'Macacão Flair Cris', 'Único', 1, 7499, 3839),
  (9112, 9107, 'conjunto-joy', 'Conjunto Joy', 'Único', 2, 5699, 2975),
  (9113, 9108, 'top-cynthia', 'Top Cynthia', 'Único', 2, 3499, 1871),
  (9114, 9108, 'calca-legging-canelado', 'Calça legging Canelado', 'Único', 2, 4499, 2399),
  (9115, 9108, 'conjunto-joy', 'Conjunto Joy', 'Único', 1, 5699, 2975),
  (9116, 9109, 'shortinho', 'Shortinho', 'Único', 1, 2799, 1343),
  (9117, 9109, 'conjunto-lily', 'Conjunto Lily', 'Único', 1, 6999, NULL),
  (9118, 9110, 'body-splash-belkit', 'Body Splash belkit ousadia', 'Único', 2, 2799, 1343),
  (9119, 9111, 'calca-legging-canelado', 'Calça legging Canelado', 'Único', 1, 4499, 2399),
  (9120, 9111, 'top-cynthia', 'Top Cynthia', 'Único', 2, 3499, 1871),
  (9121, 9111, 'body-splash-belkit', 'Body Splash belkit ousadia', 'Único', 1, 2499, 1343),
  (9122, 9112, 'shortinho', 'Shortinho', 'Único', 2, 2499, 1343),
  (9123, 9112, 'conjunto-joy', 'Conjunto Joy', 'Único', 2, 5699, 2975),
  (9124, 9112, 'conjunto-lily', 'Conjunto Lily', 'Único', 1, 6599, NULL),
  (9125, 9113, 'calca-legging-canelado', 'Calça legging Canelado', 'Único', 1, 4499, 2399),
  (9126, 9113, 'camiseta-dryfit', 'Camiseta Dryfit', 'Único', 1, 4999, 2639),
  (9127, 9113, 'conjunto-joy', 'Conjunto Joy', 'Único', 1, 5699, 2975),
  (9128, 9114, 'top-cynthia', 'Top Cynthia', 'Único', 1, 3499, 1871),
  (9129, 9114, 'body-splash-belkit', 'Body Splash belkit ousadia', 'Único', 1, 2499, 1343),
  (9130, 9114, 'conjunto-lily', 'Conjunto Lily', 'Único', 2, 6599, NULL),
  (9131, 9115, 'shortinho', 'Shortinho', 'Único', 2, 2799, 1343),
  (9132, 9116, 'camiseta-dryfit', 'Camiseta Dryfit', 'Único', 1, 4999, 2639),
  (9133, 9116, 'conjunto-aliny', 'Conjunto Aliny', 'Único', 1, 3999, 2159),
  (9134, 9116, 'conjunto-joy', 'Conjunto Joy', 'Único', 2, 5699, 2975),
  (9135, 9117, 'top-cynthia', 'Top Cynthia', 'Único', 1, 3899, 1871),
  (9136, 9118, 'camiseta-dryfit', 'Camiseta Dryfit', 'Único', 1, 5499, 2639),
  (9137, 9119, 'conjunto-joy', 'Conjunto Joy', 'Único', 2, 6199, 2975),
  (9138, 9120, 'top-cynthia', 'Top Cynthia', 'Único', 1, 3899, 1871),
  (9139, 9121, 'conjunto-lily', 'Conjunto Lily', 'Único', 1, 6999, NULL),
  (9140, 9122, 'conjunto-lily', 'Conjunto Lily', 'Único', 1, 6999, NULL),
  (9141, 9123, 'top-cynthia', 'Top Cynthia', 'Único', 1, 3899, 1871),
  (9142, 9123, 'calca-legging-canelado', 'Calça legging Canelado', 'Único', 1, 4999, 2399),
  (9143, 9124, 'macacao-flair-cris', 'Macacão Flair Cris', 'Único', 2, 7499, 3839),
  (9144, 9124, 'conjunto-lily', 'Conjunto Lily', 'Único', 1, 6599, NULL),
  (9145, 9124, 'body-splash-belkit', 'Body Splash belkit ousadia', 'Único', 1, 2499, 1343),
  (9146, 9125, 'shortinho', 'Shortinho', 'Único', 1, 2799, 1343),
  (9147, 9125, 'calca-legging-canelado', 'Calça legging Canelado', 'Único', 1, 4999, 2399),
  (9148, 9126, 'calca-legging-canelado', 'Calça legging Canelado', 'Único', 2, 4499, 2399),
  (9149, 9126, 'macacao-flair-cris', 'Macacão Flair Cris', 'Único', 1, 7499, 3839),
  (9150, 9127, 'conjunto-joy', 'Conjunto Joy', 'Único', 2, 6199, 2975),
  (9151, 9128, 'camiseta-dryfit', 'Camiseta Dryfit', 'Único', 2, 4999, 2639),
  (9152, 9128, 'calca-legging-canelado', 'Calça legging Canelado', 'Único', 2, 4499, 2399),
  (9153, 9128, 'conjunto-aliny', 'Conjunto Aliny', 'Único', 2, 3999, 2159);

INSERT OR IGNORE INTO pagamentos (pedido_id, metodo, valor_bruto_centavos, taxa_centavos, valor_liquido_centavos, status) VALUES
  (9101, 'pix', 9998, 0, 9998, 'pago'),
  (9102, 'pix', 11688, 0, 11688, 'pago'),
  (9103, 'credito', 8799, 396, 8403, 'pago'),
  (9104, 'pix', 10997, 0, 10997, 'pago'),
  (9105, 'credito', 16308, 734, 15574, 'pago'),
  (9106, 'credito', 13747, 619, 13128, 'pago'),
  (9107, 'pix', 18897, 0, 18897, 'pago'),
  (9108, 'debito', 23470, 352, 23118, 'pago'),
  (9109, 'pix', 9798, 0, 9798, 'pago'),
  (9110, 'pix', 5598, 0, 5598, 'pago'),
  (9111, 'pix', 15826, 0, 15826, 'pago'),
  (9112, 'pix', 22995, 0, 22995, 'pago'),
  (9113, 'pix', 15887, 0, 15887, 'pago'),
  (9114, 'credito', 22946, 1033, 21913, 'pago'),
  (9115, 'dinheiro', 5598, 0, 5598, 'pago'),
  (9116, 'pix', 21086, 0, 21086, 'pago'),
  (9117, 'pix', 3899, 0, 3899, 'pago'),
  (9118, 'debito', 7604, 114, 7490, 'pago'),
  (9119, 'dinheiro', 12398, 0, 12398, 'pago'),
  (9120, 'debito', 5924, 89, 5835, 'pago'),
  (9121, 'pix', 6999, 0, 6999, 'pago'),
  (9122, 'debito', 8039, 121, 7918, 'pago'),
  (9123, 'debito', 10033, 150, 9883, 'pago'),
  (9124, 'pix', 25926, 0, 25926, 'pago'),
  (9125, 'pix', 8488, 0, 8488, 'pago'),
  (9126, 'dinheiro', 18327, 0, 18327, 'aguardando'),
  (9127, 'debito', 13708, 206, 13502, 'aguardando'),
  (9128, 'debito', 29034, 436, 28598, 'pago');

INSERT OR IGNORE INTO entregas (pedido_id, motoboy, custo_motoboy_centavos) VALUES
  (9102, 'Motoboy (exemplo)', 800),
  (9105, 'Motoboy (exemplo)', 1500),
  (9108, 'Motoboy (exemplo)', 1000),
  (9111, 'Motoboy (exemplo)', 1000),
  (9113, 'Motoboy (exemplo)', 800),
  (9114, 'Motoboy (exemplo)', 800),
  (9116, 'Motoboy (exemplo)', 800),
  (9118, 'Motoboy (exemplo)', 1000),
  (9120, 'Motoboy (exemplo)', 1000),
  (9122, 'Motoboy (exemplo)', 1500),
  (9123, 'Motoboy (exemplo)', 800),
  (9124, 'Motoboy (exemplo)', 800),
  (9125, 'Motoboy (exemplo)', 800),
  (9126, 'Motoboy (exemplo)', NULL),
  (9127, 'Motoboy (exemplo)', NULL),
  (9128, 'Motoboy (exemplo)', NULL);

INSERT OR IGNORE INTO despesas (id, data, categoria, descricao, valor_centavos, fornecedor, vencimento, pago, pago_em, criado_por) VALUES
  (9301, '2026-11-05', 'embalagem', 'EXEMPLO · sacolas e etiquetas', 4500, NULL, NULL, 1, '2026-11-05', 'exemplo'),
  (9302, '2026-11-12', 'mercadoria', 'EXEMPLO · reposição de conjuntos', 42000, 'Fornecedor exemplo', NULL, 1, '2026-11-12', 'exemplo'),
  (9303, '2026-11-20', 'anuncios', 'EXEMPLO · impulsionamento no Instagram', 3000, NULL, NULL, 1, '2026-11-20', 'exemplo'),
  (9304, '2026-12-01', 'anuncios', 'EXEMPLO · impulsionamento no Instagram', 5000, NULL, NULL, 1, '2026-12-01', 'exemplo'),
  (9305, '2026-12-04', 'embalagem', 'EXEMPLO · caixas para presente', 6800, 'Papelaria exemplo', NULL, 1, '2026-12-04', 'exemplo'),
  (9306, '2026-12-08', 'mercadoria', 'EXEMPLO · leggings para o fim de ano', 38000, 'Fornecedor exemplo', NULL, 1, '2026-12-08', 'exemplo'),
  (9307, '2026-12-10', 'aluguel_contas', 'EXEMPLO · internet da loja', 9990, NULL, '2026-12-15', 0, NULL, 'exemplo'),
  (9308, '2026-12-11', 'mercadoria', 'EXEMPLO · segunda parcela do fornecedor', 25000, 'Fornecedor exemplo', '2026-12-10', 0, NULL, 'exemplo');
