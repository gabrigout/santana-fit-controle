-- ESTOQUE FICTÍCIO · gerado por scripts/estoque-ficticio.mjs. Não edite à mão.
-- Todos os produtos têm id 'exemplo-...' e os movimentos dizem 'Estoque de exemplo'.

INSERT OR IGNORE INTO categorias (nome, ordem) VALUES
  ('Conjunto short', 1),
  ('Conjunto legging', 2),
  ('Camisetas', 3),
  ('Macacão longo', 4),
  ('Calça legging', 5),
  ('Jaquetas', 6),
  ('Short', 7),
  ('Top', 8),
  ('Perfumaria', 9);

INSERT OR IGNORE INTO produtos (id, nome, categoria, preco_centavos, atacado_centavos, tecido, descricao, destaque, ordem) VALUES
  ('exemplo-conjunto-aurora', 'Conjunto Aurora', 'Conjunto short', 5990, 5490, 'Suplex', 'Conjunto de exemplo com short e top.', 1, 1),
  ('exemplo-conjunto-brisa', 'Conjunto Brisa', 'Conjunto short', 6490, 5990, 'Suplex', 'Conjunto de exemplo com short e regata.', 0, 2),
  ('exemplo-conjunto-celeste', 'Conjunto Celeste', 'Conjunto legging', 7990, 7490, 'Suplex', 'Conjunto de exemplo com legging e top.', 1, 3),
  ('exemplo-conjunto-dalia', 'Conjunto Dália', 'Conjunto legging', 8490, 7990, 'Suplex', 'Conjunto de exemplo com legging e top.', 0, 4),
  ('exemplo-camiseta-eva', 'Camiseta Eva', 'Camisetas', 4490, 3990, 'Suplex', 'Camiseta de exemplo.', 0, 5),
  ('exemplo-camiseta-flora', 'Camiseta Flora', 'Camisetas', 4990, 4490, 'Dryfit', 'Camiseta de exemplo em dryfit.', 0, 6),
  ('exemplo-macacao-gaia', 'Macacão Gaia', 'Macacão longo', 8990, 8490, 'Poliamida', 'Macacão de exemplo.', 1, 7),
  ('exemplo-calca-iris', 'Calça Íris', 'Calça legging', 6990, 6490, 'Canelado', 'Calça legging de exemplo.', 0, 8),
  ('exemplo-jaqueta-jade', 'Jaqueta Jade', 'Jaquetas', 7490, 6990, 'Dryfit', 'Jaqueta de exemplo.', 0, 9),
  ('exemplo-short-luna', 'Short Luna', 'Short', 3990, 3490, 'Suplex', 'Short de exemplo.', 0, 10),
  ('exemplo-short-mare', 'Short Maré', 'Short', 4290, 3790, 'Tactel', 'Short de exemplo para corrida.', 0, 11),
  ('exemplo-top-nara', 'Top Nara', 'Top', 3490, 2990, 'Suplex', 'Top de exemplo.', 0, 12),
  ('exemplo-bodysplash-opala', 'Body splash Opala', 'Perfumaria', 2990, 2690, NULL, 'Fragrância de exemplo. Body splash 200 ml.', 0, 13);

INSERT OR IGNORE INTO variacoes (produto_id, tamanho, cor, estoque, ordem) VALUES
  ('exemplo-conjunto-aurora', 'Único', '', 8, 1),
  ('exemplo-conjunto-brisa', 'Único', '', 6, 1),
  ('exemplo-conjunto-celeste', 'Único', '', 5, 1),
  ('exemplo-conjunto-dalia', 'Único', '', 3, 1),
  ('exemplo-camiseta-eva', 'Único', '', 12, 1),
  ('exemplo-camiseta-flora', 'P', '', 4, 1),
  ('exemplo-camiseta-flora', 'M', '', 6, 2),
  ('exemplo-camiseta-flora', 'G', '', 2, 3),
  ('exemplo-macacao-gaia', 'Único', '', 4, 1),
  ('exemplo-calca-iris', 'Único', '', 9, 1),
  ('exemplo-jaqueta-jade', 'P', '', 3, 1),
  ('exemplo-jaqueta-jade', 'M', '', 1, 2),
  ('exemplo-jaqueta-jade', 'G', '', 0, 3),
  ('exemplo-short-luna', 'Único', '', 7, 1),
  ('exemplo-short-mare', 'M', '', 2, 1),
  ('exemplo-short-mare', 'G', '', 5, 2),
  ('exemplo-top-nara', 'Único', '', 10, 1),
  ('exemplo-bodysplash-opala', '', '', 14, 1);

INSERT INTO movimentos_estoque (variacao_id, tipo, qtd, motivo, fornecedor, criado_por) VALUES
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-conjunto-aurora' AND tamanho = 'Único' AND cor = ''), 'entrada', 8, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-conjunto-brisa' AND tamanho = 'Único' AND cor = ''), 'entrada', 6, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-conjunto-celeste' AND tamanho = 'Único' AND cor = ''), 'entrada', 5, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-conjunto-dalia' AND tamanho = 'Único' AND cor = ''), 'entrada', 3, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-camiseta-eva' AND tamanho = 'Único' AND cor = ''), 'entrada', 12, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-camiseta-flora' AND tamanho = 'P' AND cor = ''), 'entrada', 4, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-camiseta-flora' AND tamanho = 'M' AND cor = ''), 'entrada', 6, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-camiseta-flora' AND tamanho = 'G' AND cor = ''), 'entrada', 2, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-macacao-gaia' AND tamanho = 'Único' AND cor = ''), 'entrada', 4, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-calca-iris' AND tamanho = 'Único' AND cor = ''), 'entrada', 9, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-jaqueta-jade' AND tamanho = 'P' AND cor = ''), 'entrada', 3, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-jaqueta-jade' AND tamanho = 'M' AND cor = ''), 'entrada', 1, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-short-luna' AND tamanho = 'Único' AND cor = ''), 'entrada', 7, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-short-mare' AND tamanho = 'M' AND cor = ''), 'entrada', 2, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-short-mare' AND tamanho = 'G' AND cor = ''), 'entrada', 5, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-top-nara' AND tamanho = 'Único' AND cor = ''), 'entrada', 10, 'Estoque de exemplo', 'Exemplo', 'exemplo'),
  ((SELECT id FROM variacoes WHERE produto_id = 'exemplo-bodysplash-opala' AND tamanho = '' AND cor = ''), 'entrada', 14, 'Estoque de exemplo', 'Exemplo', 'exemplo');

INSERT OR IGNORE INTO fotos (produto_id, caminho, ordem) VALUES
  ('exemplo-conjunto-aurora', 'exemplo-conjunto-aurora-1.webp', 1),
  ('exemplo-conjunto-aurora', 'exemplo-conjunto-aurora-2.webp', 2),
  ('exemplo-conjunto-brisa', 'exemplo-conjunto-brisa-1.webp', 1),
  ('exemplo-conjunto-brisa', 'exemplo-conjunto-brisa-2.webp', 2),
  ('exemplo-conjunto-celeste', 'exemplo-conjunto-celeste-1.webp', 1),
  ('exemplo-conjunto-celeste', 'exemplo-conjunto-celeste-2.webp', 2),
  ('exemplo-conjunto-dalia', 'exemplo-conjunto-dalia-1.webp', 1),
  ('exemplo-camiseta-eva', 'exemplo-camiseta-eva-1.webp', 1),
  ('exemplo-camiseta-flora', 'exemplo-camiseta-flora-1.webp', 1),
  ('exemplo-macacao-gaia', 'exemplo-macacao-gaia-1.webp', 1),
  ('exemplo-macacao-gaia', 'exemplo-macacao-gaia-2.webp', 2),
  ('exemplo-calca-iris', 'exemplo-calca-iris-1.webp', 1),
  ('exemplo-jaqueta-jade', 'exemplo-jaqueta-jade-1.webp', 1),
  ('exemplo-short-luna', 'exemplo-short-luna-1.webp', 1),
  ('exemplo-short-mare', 'exemplo-short-mare-1.webp', 1),
  ('exemplo-top-nara', 'exemplo-top-nara-1.webp', 1),
  ('exemplo-bodysplash-opala', 'exemplo-bodysplash-opala-1.webp', 1);

-- Para tirar o exemplo depois (nada foi vendido): apague movimentos, fotos, variações e produtos com id 'exemplo-%'.
