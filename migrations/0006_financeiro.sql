-- Santana Fit · F3: despesas e financeiro.

-- Taxa que a loja paga por forma de pagamento, em pontos-base (100 = 1%).
-- Começa sem valor ("null" = a dona ainda não informou); dinheiro não tem taxa.
-- Cada venda guarda a taxa do dia em pedidos.taxa_pagamento_centavos.
INSERT INTO configuracoes (chave, valor) VALUES
  ('taxas_pagamento', '{"pix":null,"dinheiro":0,"debito":null,"credito":null}');

-- Contas a pagar: busca rápida das que ainda não foram pagas.
CREATE INDEX despesas_a_pagar ON despesas (pago, vencimento) WHERE cancelado_em IS NULL;

-- Entrada de estoque ligada à compra de mercadoria que a originou.
ALTER TABLE movimentos_estoque ADD COLUMN despesa_id INTEGER REFERENCES despesas (id);
