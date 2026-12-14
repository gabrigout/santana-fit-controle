// API do mapa de vendas (M1): cada bairro com frete e total de pedidos do mês.
// Só por bairro (LGPD): nenhuma informação de cliente.
import { Hono } from "hono";
import { PEDIDO_VALIDO } from "../consultas";
import { mesAtualBelem, mesValido, nomeDoMes } from "../../compartilhado/datas";
import type { Contexto } from "../tipos";
import type { ErroApi } from "../../compartilhado/tipos";

const mapa = new Hono<Contexto>();

mapa.get("/mapa", async (c) => {
  const mes = c.req.query("mes") ?? mesAtualBelem();
  if (!mesValido(mes)) return c.json<ErroApi>({ erro: "Mês inválido. Use o formato AAAA-MM, ex.: 2026-12." }, 400);
  const db = c.env.DB;
  const [loja, bairros] = await db.batch([
    db.prepare("SELECT nome, lat, lon FROM lojas WHERE id = 1"),
    db
      .prepare(
        `SELECT b.id, b.nome, b.regiao, b.lat, b.lon, b.km, b.frete_centavos,
                COUNT(p.id) AS pedidos, COALESCE(SUM(p.total_centavos), 0) AS total
         FROM bairros b
         LEFT JOIN pedidos p ON (p.bairro_id = b.id OR (p.bairro_id IS NULL AND p.bairro = b.nome AND p.regiao = b.regiao)) AND p.entrega_tipo = 'entrega'
              AND substr(p.data_venda, 1, 7) = ? AND p.${PEDIDO_VALIDO}
         WHERE b.ativo = 1 AND b.lat IS NOT NULL AND b.lon IS NOT NULL
         GROUP BY b.id ORDER BY b.regiao, b.nome`,
      )
      .bind(mes),
  ]);
  const lista = bairros!.results as { pedidos: number; total: number }[];
  return c.json({
    mes,
    nomeMes: nomeDoMes(mes),
    loja: loja!.results[0] ?? null,
    bairros: lista,
    totais: { pedidos: lista.reduce((s, b) => s + b.pedidos, 0), bairros_com_venda: lista.filter((b) => b.pedidos > 0).length },
  });
});

export default mapa;
