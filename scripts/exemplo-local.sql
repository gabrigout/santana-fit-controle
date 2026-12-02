-- ============================================================
-- DADOS DE EXEMPLO · SÓ PARA O BANCO LOCAL (wrangler dev)
-- ============================================================
-- Uso: npm run db:exemplo
-- Nunca rode este arquivo com --remote. Clientes, pedidos e despesas abaixo são
-- fictícios e servem só para testar o painel e tirar os prints do README.
-- Os produtos e preços são os reais do site; as vendas não aconteceram.

INSERT OR IGNORE INTO usuarios (email, nome, perfil) VALUES
  ('dona@exemplo.com',  'Dona (exemplo)',  'dona'),
  ('admin@exemplo.com', 'Admin (exemplo)', 'admin');

INSERT OR IGNORE INTO clientes (id, nome, whatsapp, bairro_id, observacoes) VALUES
  (9001, 'Cliente Exemplo A', '5591900000001', (SELECT id FROM bairros WHERE nome = 'Marco' AND regiao = 'Belém'), 'EXEMPLO'),
  (9002, 'Cliente Exemplo B', '5591900000002', (SELECT id FROM bairros WHERE nome = 'Umarizal'), 'EXEMPLO'),
  (9003, 'Cliente Exemplo C', '5591900000003', (SELECT id FROM bairros WHERE nome = 'Centro' AND regiao = 'Ananindeua'), 'EXEMPLO');

-- Pedidos: id 9xxx para ficar fácil de achar e apagar.
INSERT OR IGNORE INTO pedidos
  (id, order_nsu, origem, cliente_id, data_venda, status_pagamento, status_logistica, preco_tipo,
   subtotal_centavos, acrescimo_centavos, frete_centavos, total_centavos, entrega_tipo, regiao, bairro,
   observacoes, criado_por, pago_em)
VALUES
  -- novembro (mês anterior, para a comparação)
  (9101, 'EX-20261110-0001', 'whatsapp', 9001, '2026-11-10', 'pago', 'entregue', 'varejo',
   8998, 0, 690, 9688, 'entrega', 'Belém', 'Marco', 'EXEMPLO', 'exemplo', '2026-11-10T15:00:00.000Z'),
  (9102, 'EX-20261118-0002', 'loja', 9002, '2026-11-18', 'pago', 'retirado', 'atacado',
   14897, 1490, 0, 16387, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-11-18T14:00:00.000Z'),
  -- dezembro (mês atual)
  (9201, 'EX-20261201-0003', 'instagram', 9003, '2026-12-01', 'pago', 'saiu_entrega', 'varejo',
   10798, 0, 1830, 12628, 'entrega', 'Ananindeua', 'Centro', 'EXEMPLO', 'exemplo', '2026-12-01T16:00:00.000Z'),
  (9202, 'EX-20261202-0004', 'whatsapp', 9001, '2026-12-02', 'aguardando', 'separando', 'atacado',
   12497, 0, 690, 13187, 'entrega', 'Belém', 'Marco', 'EXEMPLO', 'exemplo', NULL),
  (9203, 'EX-20261202-0005', 'loja', 9002, '2026-12-02', 'pago', 'retirado', 'varejo',
   6199, 310, 0, 6509, 'retirada', NULL, NULL, 'EXEMPLO', 'exemplo', '2026-12-02T13:00:00.000Z');

INSERT OR IGNORE INTO pedido_itens (id, pedido_id, nome_snapshot, variacao_snapshot, qtd, unit_centavos) VALUES
  (9101, 9101, 'Conjunto Aliny', 'Único', 2, 4499),
  (9102, 9102, 'Conjunto Joy', 'Único', 2, 5699),
  (9103, 9102, 'Top Cynthia', 'Único', 1, 3499),
  (9104, 9201, 'Macacão Flair Cris', 'Único', 1, 7999),
  (9105, 9201, 'Body splash Belkit', '', 1, 2799),
  (9107, 9202, 'Conjunto Aliny', 'Único', 2, 3999),
  (9108, 9202, 'Calça legging canelado', 'Único', 1, 4499),
  (9109, 9203, 'Conjunto Joy', 'Único', 1, 6199);

INSERT OR IGNORE INTO despesas (id, data, categoria, descricao, valor_centavos, criado_por) VALUES
  (9301, '2026-11-05', 'embalagem', 'EXEMPLO · sacolas e etiquetas', 4500, 'exemplo'),
  (9302, '2026-12-01', 'anuncios', 'EXEMPLO · impulsionamento no Instagram', 3000, 'exemplo'),
  (9303, '2026-12-02', 'frete_motoboy', 'EXEMPLO · motoboy da entrega de Ananindeua', 2000, 'exemplo');
