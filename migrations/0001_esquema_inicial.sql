-- Santana Fit · painel de gestão
-- Esquema inicial do banco (Cloudflare D1 / SQLite).
--
-- Convenções:
--   * dinheiro sempre em centavos (inteiro): 4499 = R$ 44,99;
--   * "*_em" guarda data e hora em UTC, no formato ISO (2026-12-02T18:30:00.000Z);
--   * "data", "data_venda" e "vencimento" guardam o dia no fuso de Belém (AAAA-MM-DD);
--   * nada é apagado: cancelar muda o status e fica registrado na auditoria.

-- Quem pode entrar no painel. Os e-mails reais são cadastrados direto no banco
-- de produção (veja docs/cloudflare.md), nunca neste repositório.
CREATE TABLE usuarios (
  email      TEXT PRIMARY KEY COLLATE NOCASE,
  nome       TEXT NOT NULL,
  perfil     TEXT NOT NULL CHECK (perfil IN ('dona', 'admin')),
  ativo      INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  criado_em  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Pontos de venda e de saída das entregas. Hoje só existe um; a tabela prepara a segunda loja.
CREATE TABLE lojas (
  id         INTEGER PRIMARY KEY,
  nome       TEXT NOT NULL,
  endereco   TEXT NOT NULL,
  cep        TEXT,
  lat        REAL,
  lon        REAL,
  ativa      INTEGER NOT NULL DEFAULT 1 CHECK (ativa IN (0, 1)),
  criado_em  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Bairros atendidos, com distância de carro desde a loja e frete.
-- O mesmo nome pode existir em cidades diferentes (ex.: Coqueiro em Belém e em Ananindeua).
CREATE TABLE bairros (
  id              INTEGER PRIMARY KEY,
  nome            TEXT NOT NULL,
  regiao          TEXT NOT NULL,
  cidade          TEXT NOT NULL,
  lat             REAL,
  lon             REAL,
  km              REAL,
  minutos         INTEGER,
  frete_centavos  INTEGER CHECK (frete_centavos IS NULL OR frete_centavos >= 0), -- NULL = a combinar
  ativo           INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  UNIQUE (regiao, nome)
);

CREATE TABLE produtos (
  id                TEXT PRIMARY KEY,               -- o mesmo id do site, ex.: "conjunto-aliny"
  nome              TEXT NOT NULL,
  categoria         TEXT NOT NULL,
  preco_centavos    INTEGER NOT NULL CHECK (preco_centavos >= 0),
  atacado_centavos  INTEGER CHECK (atacado_centavos IS NULL OR atacado_centavos >= 0),
  custo_centavos    INTEGER CHECK (custo_centavos IS NULL OR custo_centavos >= 0), -- NULL = ainda não informado
  tecido            TEXT,
  descricao         TEXT,
  destaque          INTEGER NOT NULL DEFAULT 0 CHECK (destaque IN (0, 1)),
  ativo             INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  criado_em         TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em     TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Tamanho e cor de cada produto. "estoque" é o saldo atual, sempre igual à soma dos movimentos.
-- NULL = ainda não contado. Pode ficar negativo quando a dona confirma uma venda acima do
-- estoque registrado; o painel mostra em vermelho para recontar.
CREATE TABLE variacoes (
  id              INTEGER PRIMARY KEY,
  produto_id      TEXT NOT NULL REFERENCES produtos (id),
  tamanho         TEXT NOT NULL DEFAULT 'Único',
  cor             TEXT NOT NULL DEFAULT '',
  estoque         INTEGER,
  estoque_minimo  INTEGER NOT NULL DEFAULT 2 CHECK (estoque_minimo >= 0),
  ativo           INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  UNIQUE (produto_id, tamanho, cor)
);

CREATE TABLE fotos (
  id          INTEGER PRIMARY KEY,
  produto_id  TEXT NOT NULL REFERENCES produtos (id),
  caminho     TEXT NOT NULL,
  ordem       INTEGER NOT NULL DEFAULT 0
);

-- Toda mudança de estoque passa por aqui. qtd é positiva (entra) ou negativa (sai).
CREATE TABLE movimentos_estoque (
  id                   INTEGER PRIMARY KEY,
  variacao_id          INTEGER NOT NULL REFERENCES variacoes (id),
  tipo                 TEXT NOT NULL CHECK (tipo IN ('entrada', 'venda', 'ajuste', 'troca', 'devolucao', 'cancelamento', 'reserva')),
  qtd                  INTEGER NOT NULL CHECK (qtd <> 0),
  motivo               TEXT,
  pedido_id            INTEGER REFERENCES pedidos (id),
  fornecedor           TEXT,
  custo_unit_centavos  INTEGER CHECK (custo_unit_centavos IS NULL OR custo_unit_centavos >= 0),
  criado_por           TEXT NOT NULL,
  criado_em            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE TABLE clientes (
  id             INTEGER PRIMARY KEY,
  nome           TEXT NOT NULL,
  whatsapp       TEXT UNIQUE,                       -- só dígitos, com DDI: 5591...
  bairro_id      INTEGER REFERENCES bairros (id),
  endereco       TEXT,
  numero         TEXT,
  complemento    TEXT,
  referencia     TEXT,
  cep            TEXT,
  aniversario    TEXT,                              -- MM-DD, opcional
  observacoes    TEXT,
  criado_em      TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Pedidos de todas as origens (site, WhatsApp, loja física, Instagram) no mesmo formato.
CREATE TABLE pedidos (
  id                       INTEGER PRIMARY KEY,
  order_nsu                TEXT NOT NULL UNIQUE,    -- SF-AAAAMMDD-xxxxxxxx (o mesmo da InfinitePay no site)
  loja_id                  INTEGER NOT NULL DEFAULT 1 REFERENCES lojas (id),
  origem                   TEXT NOT NULL CHECK (origem IN ('site', 'whatsapp', 'loja', 'instagram')),
  cliente_id               INTEGER REFERENCES clientes (id),
  data_venda               TEXT NOT NULL,           -- dia da venda no fuso de Belém
  status_pagamento         TEXT NOT NULL DEFAULT 'aguardando'
                             CHECK (status_pagamento IN ('aguardando', 'pago', 'estornado', 'cancelado')),
  status_logistica         TEXT NOT NULL DEFAULT 'novo'
                             CHECK (status_logistica IN ('novo', 'separando', 'pronto', 'saiu_entrega', 'entregue', 'retirado', 'cancelado')),
  preco_tipo               TEXT NOT NULL DEFAULT 'varejo' CHECK (preco_tipo IN ('varejo', 'atacado')),
  subtotal_centavos        INTEGER NOT NULL DEFAULT 0, -- itens já com varejo ou atacado
  desconto_centavos        INTEGER NOT NULL DEFAULT 0,
  acrescimo_centavos       INTEGER NOT NULL DEFAULT 0, -- acréscimo cobrado da cliente (cartão +10% / +5%)
  frete_centavos           INTEGER NOT NULL DEFAULT 0, -- frete cobrado da cliente
  total_centavos           INTEGER NOT NULL DEFAULT 0, -- subtotal - desconto + acréscimo + frete
  taxa_pagamento_centavos  INTEGER NOT NULL DEFAULT 0, -- o que a loja paga à InfinitePay ou à maquininha
  entrega_tipo             TEXT NOT NULL DEFAULT 'retirada' CHECK (entrega_tipo IN ('entrega', 'retirada')),
  bairro_id                INTEGER REFERENCES bairros (id),
  regiao                   TEXT,
  bairro                   TEXT,
  endereco                 TEXT,
  numero                   TEXT,
  complemento              TEXT,
  referencia               TEXT,
  cep                      TEXT,
  nota_fiscal              TEXT,                    -- número da nota, quando houver
  observacoes              TEXT,
  criado_por               TEXT NOT NULL,           -- e-mail de quem lançou, ou "site"
  criado_em                TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  atualizado_em            TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  pago_em                  TEXT,
  entregue_em              TEXT,
  cancelado_em             TEXT
);

CREATE TABLE pedido_itens (
  id                     INTEGER PRIMARY KEY,
  pedido_id              INTEGER NOT NULL REFERENCES pedidos (id),
  produto_id             TEXT REFERENCES produtos (id),
  variacao_id            INTEGER REFERENCES variacoes (id),
  nome_snapshot          TEXT NOT NULL,             -- nome no momento da venda
  variacao_snapshot      TEXT,                      -- tamanho/cor no momento da venda
  qtd                    INTEGER NOT NULL CHECK (qtd > 0),
  unit_centavos          INTEGER NOT NULL CHECK (unit_centavos >= 0),
  ajuste_motivo          TEXT,                      -- preenchido quando o preço foi mudado à mão
  custo_unit_centavos    INTEGER                    -- custo da peça no momento da venda (para o lucro)
);

CREATE TABLE pagamentos (
  id                     INTEGER PRIMARY KEY,
  pedido_id              INTEGER NOT NULL REFERENCES pedidos (id),
  metodo                 TEXT NOT NULL CHECK (metodo IN ('pix', 'dinheiro', 'credito', 'debito')),
  canal                  TEXT NOT NULL DEFAULT 'loja' CHECK (canal IN ('loja', 'infinitepay')),
  parcelas               INTEGER NOT NULL DEFAULT 1 CHECK (parcelas >= 1),
  valor_bruto_centavos   INTEGER NOT NULL,
  taxa_centavos          INTEGER NOT NULL DEFAULT 0,
  valor_liquido_centavos INTEGER NOT NULL,
  transaction_nsu        TEXT,
  slug                   TEXT,
  comprovante_url        TEXT,
  status                 TEXT NOT NULL DEFAULT 'aguardando' CHECK (status IN ('aguardando', 'pago', 'estornado', 'cancelado')),
  criado_em              TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  pago_em                TEXT
);

CREATE TABLE entregas (
  id                     INTEGER PRIMARY KEY,
  pedido_id              INTEGER NOT NULL UNIQUE REFERENCES pedidos (id),
  motoboy                TEXT,
  custo_motoboy_centavos INTEGER,                   -- quanto a loja pagou pela entrega
  ordem_rota             INTEGER,
  saiu_em                TEXT,
  entregue_em            TEXT
);

CREATE TABLE despesas (
  id              INTEGER PRIMARY KEY,
  data            TEXT NOT NULL,                    -- dia no fuso de Belém
  categoria       TEXT NOT NULL CHECK (categoria IN ('mercadoria', 'frete_motoboy', 'embalagem', 'anuncios', 'taxas', 'aluguel_contas', 'outros')),
  descricao       TEXT NOT NULL,
  valor_centavos  INTEGER NOT NULL CHECK (valor_centavos > 0),
  fornecedor      TEXT,
  vencimento      TEXT,                             -- contas a pagar
  pago            INTEGER NOT NULL DEFAULT 1 CHECK (pago IN (0, 1)),
  pago_em         TEXT,
  anexo           TEXT,                             -- caminho no R2 (fase posterior)
  criado_por      TEXT NOT NULL,
  criado_em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  cancelado_em    TEXT
);

CREATE TABLE trocas (
  id              INTEGER PRIMARY KEY,
  pedido_id       INTEGER NOT NULL REFERENCES pedidos (id),
  itens           TEXT NOT NULL,                    -- JSON com variação e quantidade
  motivo          TEXT NOT NULL,
  tipo            TEXT NOT NULL CHECK (tipo IN ('troca', 'devolucao', 'credito')),
  valor_centavos  INTEGER NOT NULL DEFAULT 0,
  criado_por      TEXT NOT NULL,
  criado_em       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Promoções por produto, categoria, bairro ou região. valor: centavos (tipo "valor")
-- ou centésimos de ponto percentual (tipo "percentual": 1000 = 10%).
CREATE TABLE promocoes (
  id          INTEGER PRIMARY KEY,
  nome        TEXT NOT NULL,
  tipo        TEXT NOT NULL CHECK (tipo IN ('percentual', 'valor', 'frete_gratis')),
  alvo_tipo   TEXT NOT NULL CHECK (alvo_tipo IN ('tudo', 'produto', 'categoria', 'bairro', 'regiao')),
  alvo        TEXT,
  valor       INTEGER NOT NULL DEFAULT 0 CHECK (valor >= 0),
  inicio      TEXT NOT NULL,
  fim         TEXT NOT NULL,
  ativa       INTEGER NOT NULL DEFAULT 1 CHECK (ativa IN (0, 1)),
  criado_por  TEXT NOT NULL,
  criado_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Regras e dados da loja que a dona pode mudar no painel (valor em JSON).
CREATE TABLE configuracoes (
  chave          TEXT PRIMARY KEY,
  valor          TEXT NOT NULL,
  atualizado_por TEXT,
  atualizado_em  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Eventos recebidos do site (pedido.criado, pedido.pago...). O id garante que um evento
-- repetido não seja processado duas vezes.
CREATE TABLE eventos_integracao (
  id            TEXT PRIMARY KEY,
  tipo          TEXT NOT NULL,
  order_nsu     TEXT,
  payload       TEXT NOT NULL,
  recebido_em   TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  processado_em TEXT,
  erro          TEXT
);

CREATE TABLE auditoria (
  id             INTEGER PRIMARY KEY,
  usuario_email  TEXT NOT NULL,
  acao           TEXT NOT NULL,                     -- criou, alterou, cancelou...
  entidade       TEXT NOT NULL,                     -- pedido, produto, despesa...
  entidade_id    TEXT NOT NULL,
  antes          TEXT,                              -- JSON
  depois         TEXT,                              -- JSON
  em             TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX pedidos_data_venda      ON pedidos (data_venda);
CREATE INDEX pedidos_status          ON pedidos (status_logistica, status_pagamento);
CREATE INDEX pedidos_cliente         ON pedidos (cliente_id);
CREATE INDEX pedido_itens_pedido     ON pedido_itens (pedido_id);
CREATE INDEX pagamentos_pedido       ON pagamentos (pedido_id);
CREATE INDEX despesas_data           ON despesas (data);
CREATE INDEX movimentos_variacao     ON movimentos_estoque (variacao_id, criado_em);
CREATE INDEX variacoes_produto       ON variacoes (produto_id);
CREATE INDEX auditoria_entidade      ON auditoria (entidade, entidade_id);
CREATE INDEX eventos_order_nsu       ON eventos_integracao (order_nsu);
