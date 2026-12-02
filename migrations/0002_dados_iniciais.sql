-- Santana Fit · dados iniciais
-- Só informações públicas da loja (as mesmas do site) e regras já combinadas.
-- Taxas reais da maquininha e da InfinitePay entram depois, pelo painel.

INSERT INTO lojas (id, nome, endereco, cep, lat, lon)
VALUES (1, 'Santana Fit · Pedreira', 'Tv. Estrela, 604, Pedreira, Belém-PA', '66083-280', -1.4251832, -48.4788768);

INSERT INTO configuracoes (chave, valor) VALUES
  -- Atacado a partir de 3 peças, podendo misturar o catálogo.
  ('atacado_minimo', '3'),
  -- Acréscimo cobrado da cliente na loja física e no WhatsApp, em centésimos de ponto
  -- percentual (1000 = 10%). Pix e dinheiro pagam o valor do anúncio.
  ('acrescimo_cartao', '{"credito":1000,"debito":500}'),
  -- Regra do frete por distância de carro desde a loja (km começado conta inteiro).
  ('regra_frete', '{"gratis_ate_m":500,"ate_1km_centavos":300,"faixas":[{"ate_km":10,"por_km_centavos":130},{"ate_km":20,"por_km_centavos":90},{"ate_km":null,"por_km_centavos":80}],"a_combinar":["Mosqueiro"]}'),
  ('loja', '{"nome":"Santana Fit","descricao":"Moda fitness feminina","endereco":"Tv. Estrela, 604, Pedreira, Belém-PA","cep":"66083-280","whatsapp":"5591920081828","instagram":"santanafitoficial","horario":{"seg_sex":"8h30–18h30","sab":"9h–17h","dom":"fechado"},"troca_dias":7}'),
  -- O site ainda mostra endereço, e-mail e depoimentos de exemplo.
  ('site_demonstracao', 'true');
