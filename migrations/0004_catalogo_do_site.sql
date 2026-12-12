-- Santana Fit · F1: o que falta para o painel ser a fonte do catálogo do site.

-- Categorias do site, na ordem em que aparecem.
CREATE TABLE categorias (
  id         INTEGER PRIMARY KEY,
  nome       TEXT NOT NULL UNIQUE COLLATE NOCASE,
  ordem      INTEGER NOT NULL DEFAULT 0,
  ativa      INTEGER NOT NULL DEFAULT 1 CHECK (ativa IN (0, 1)),
  criado_em  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Depoimentos mostrados no site. "exemplo = 1" marca os textos fictícios do modo
-- demonstração: eles só vão para o site enquanto a demonstração estiver ligada.
CREATE TABLE depoimentos (
  id         INTEGER PRIMARY KEY,
  nome       TEXT NOT NULL,
  texto      TEXT NOT NULL,
  ativo      INTEGER NOT NULL DEFAULT 1 CHECK (ativo IN (0, 1)),
  exemplo    INTEGER NOT NULL DEFAULT 0 CHECK (exemplo IN (0, 1)),
  ordem      INTEGER NOT NULL DEFAULT 0,
  criado_em  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Ordem dos produtos no site e observação curta ("Somente na cor preta.").
ALTER TABLE produtos ADD COLUMN ordem INTEGER NOT NULL DEFAULT 0;
ALTER TABLE produtos ADD COLUMN nota TEXT;

-- Ordem dos tamanhos (P, M, G...). Tamanho '' = produto sem escolha de tamanho (perfumaria).
ALTER TABLE variacoes ADD COLUMN ordem INTEGER NOT NULL DEFAULT 0;

-- Desfazer: marca a mudança que já foi desfeita.
ALTER TABLE auditoria ADD COLUMN desfeito_em TEXT;

CREATE INDEX produtos_ordem   ON produtos (ativo, ordem);
CREATE INDEX auditoria_quem   ON auditoria (usuario_email, em);
