// Relatórios do mês: o que mais vende, o que está parado, como a cliente paga e para onde vai.
// Só por produto, forma de pagamento, origem e bairro. Nunca por pessoa (LGPD).
import { useState } from "preact/hooks";
import { Download, PackageX, Repeat2, Trophy } from "lucide-preact";
import { useDados } from "../usarDados";
import { link } from "../navegacao";
import { Cabecalho, Carregando, Escolhas, ErroComBotao, SeletorMes } from "../componentes/Comuns";
import { CartaoNumero } from "../componentes/CartaoNumero";
import { EstadoVazio } from "../componentes/EstadoVazio";
import { formatarReal } from "../../compartilhado/dinheiro";
import { diaEMes, mesAtualBelem } from "../../compartilhado/datas";
import { NOME_TROCA, type Troca } from "../../compartilhado/trocas";
import type { MesDisponivel } from "../../compartilhado/tipos";

interface Dados {
  mes: string;
  nomeMes: string;
  dias: number;
  resumo: { pedidos: number; vendas: number; pecas: number; ticket_medio: number | null };
  mais_vendidos: { id: string; nome: string; pecas: number; receita: number }[];
  por_pagamento: { nome: string; pedidos: number; total: number }[];
  por_origem: { nome: string; pedidos: number; total: number }[];
  por_bairro: { bairro: string; regiao: string; pedidos: number; total: number }[];
  parados: { id: string; nome: string; categoria: string; estoque: number | null; nao_contadas: number; ultima_venda: string | null; dias: number }[];
}

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

/** Lista com barra proporcional ao maior valor. */
function Ranking({ linhas }: { linhas: { chave: string; rotulo: string; apoio: string; valor: number }[] }) {
  const maior = Math.max(1, ...linhas.map((l) => l.valor));
  return (
    <ol class="ranking">
      {linhas.map((l) => (
        <li key={l.chave}>
          <div class="ranking-texto">
            <strong>{l.rotulo}</strong>
            <span class="apoio">{l.apoio}</span>
          </div>
          <div class="ranking-barra" aria-hidden="true">
            <span style={{ width: `${Math.max(3, Math.round((l.valor / maior) * 100))}%` }} />
          </div>
        </li>
      ))}
    </ol>
  );
}

function Bloco({ titulo, icone: Icone, children }: { titulo: string; icone?: typeof Trophy; children: preact.ComponentChildren }) {
  return (
    <section class="cartao secao-site">
      <h2 class="titulo-cartao">
        {Icone && <Icone size={22} aria-hidden />} {titulo}
      </h2>
      {children}
    </section>
  );
}

export function Relatorios() {
  const [mes, setMes] = useState(mesAtualBelem());
  const [dias, setDias] = useState<"30" | "60" | "90">("60");
  const { dados: meses } = useDados<MesDisponivel[]>("/api/meses");
  const { dados: r, erro, recarregar } = useDados<Dados>(`/api/relatorios?mes=${mes}&dias=${dias}`);
  const { dados: tr } = useDados<{ trocas: Troca[]; totais: { quantidade: number; devolvido_centavos: number; credito_centavos: number; diferenca_centavos: number } }>(`/api/trocas?mes=${mes}`);

  return (
    <div class="tela-relatorios">
      <Cabecalho titulo="Relatórios">{meses && <SeletorMes meses={meses} valor={mes} aoMudar={setMes} />}</Cabecalho>
      {erro && <ErroComBotao erro={erro} aoTentar={recarregar} />}
      {!r && !erro && <Carregando linhas={3} />}
      {r && (
        <>
          <div class="grade-numeros">
            <CartaoNumero id="rel-vendas" titulo={`Vendas de ${r.nomeMes}`} valor={formatarReal(r.resumo.vendas)} apoio={`${plural(r.resumo.pedidos, "pedido", "pedidos")} · ${plural(r.resumo.pecas, "peça", "peças")}`} />
            <CartaoNumero id="rel-ticket" titulo="Ticket médio" valor={r.resumo.ticket_medio === null ? "—" : formatarReal(r.resumo.ticket_medio)} apoio="valor médio por pedido" />
          </div>

          <Bloco titulo="Mais vendidos" icone={Trophy}>
            {r.mais_vendidos.length === 0 ? (
              <EstadoVazio icone={Trophy}>Nenhuma venda em {r.nomeMes} ainda.</EstadoVazio>
            ) : (
              <Ranking linhas={r.mais_vendidos.map((p) => ({ chave: p.id, rotulo: p.nome, apoio: `${plural(p.pecas, "peça", "peças")} · ${formatarReal(p.receita)}`, valor: p.pecas }))} />
            )}
          </Bloco>

          <Bloco titulo="Como as clientes pagam">
            {r.por_pagamento.length === 0 ? (
              <p class="linha-apoio">Sem pagamentos recebidos neste mês.</p>
            ) : (
              <Ranking linhas={r.por_pagamento.map((p) => ({ chave: p.nome, rotulo: p.nome, apoio: `${plural(p.pedidos, "pedido", "pedidos")} · ${formatarReal(p.total)}`, valor: p.total }))} />
            )}
          </Bloco>

          <Bloco titulo="De onde vêm as vendas">
            {r.por_origem.length === 0 ? (
              <p class="linha-apoio">Sem vendas neste mês.</p>
            ) : (
              <Ranking linhas={r.por_origem.map((p) => ({ chave: p.nome, rotulo: p.nome, apoio: `${plural(p.pedidos, "pedido", "pedidos")} · ${formatarReal(p.total)}`, valor: p.total }))} />
            )}
          </Bloco>

          <Bloco titulo="Pedidos por bairro">
            {r.por_bairro.length === 0 ? (
              <p class="linha-apoio">Sem vendas neste mês.</p>
            ) : (
              <Ranking
                linhas={r.por_bairro.map((p) => ({ chave: `${p.regiao}-${p.bairro}`, rotulo: p.bairro, apoio: `${p.regiao ? `${p.regiao} · ` : ""}${plural(p.pedidos, "pedido", "pedidos")} · ${formatarReal(p.total)}`, valor: p.pedidos }))}
              />
            )}
          </Bloco>

          <Bloco titulo="Trocas e devoluções" icone={Repeat2}>
            {!tr || tr.totais.quantidade === 0 ? (
              <p class="linha-apoio">Nenhuma troca ou devolução em {r.nomeMes}.</p>
            ) : (
              <>
                <p class="linha-apoio numero">
                  {plural(tr.totais.quantidade, "registro", "registros")} · devolvido {formatarReal(tr.totais.devolvido_centavos)} · crédito {formatarReal(tr.totais.credito_centavos)} · diferença das trocas {formatarReal(tr.totais.diferenca_centavos)}
                </p>
                <ul class="lista-bairros">
                  {tr.trocas.slice(0, 10).map((t) => (
                    <li key={t.id} class="linha-bairro">
                      <div class="bairro-nome">
                        <a href={link(`/pedidos/${t.pedido_id}`)}><strong>{NOME_TROCA[t.tipo]} · {t.order_nsu}</strong></a>
                        <small>{t.motivo}</small>
                      </div>
                    </li>
                  ))}
                </ul>
                <p class="linha-apoio">As vendas acima não descontam as devoluções: elas aparecem aqui à parte.</p>
              </>
            )}
          </Bloco>

          <Bloco titulo="Produtos parados" icone={PackageX}>
            <Escolhas rotulo="Sem vender há mais de" opcoes={[{ valor: "30", texto: "30 dias" }, { valor: "60", texto: "60 dias" }, { valor: "90", texto: "90 dias" }]} valor={dias} aoMudar={setDias} />
            {r.parados.length === 0 ? (
              <EstadoVazio icone={PackageX}>Nenhum produto parado há mais de {r.dias} dias.</EstadoVazio>
            ) : (
              <ul class="lista-bairros">
                {r.parados.map((p) => (
                  <li key={p.id} class="linha-bairro">
                    <div class="bairro-nome">
                      <a href={link(`/produtos/${encodeURIComponent(p.id)}`)}><strong>{p.nome}</strong></a>
                      <small>
                        {p.ultima_venda ? `última venda em ${diaEMes(p.ultima_venda)}` : "nunca vendeu"} · {p.dias} dias ·{" "}
                        {p.estoque === null || p.nao_contadas > 0 ? (p.estoque ? `${plural(p.estoque, "peça", "peças")} + sem contagem` : "estoque não contado") : plural(p.estoque, "peça", "peças")}
                      </small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p class="linha-apoio">Dica: uma promoção em Configurações → Promoções ajuda a girar esse estoque.</p>
          </Bloco>

          <Bloco titulo="Baixar para planilha" icone={Download}>
            <p class="linha-apoio">Abre no Excel e no Planilhas Google. Sem nome nem WhatsApp de cliente.</p>
            <div class="linha-acoes">
              <a class="botao contorno" href={`/api/relatorios/vendas.csv?mes=${mes}`} download>
                <Download size={18} aria-hidden /> Vendas de {r.nomeMes}
              </a>
              <a class="botao contorno" href={`/api/relatorios/despesas.csv?mes=${mes}`} download>
                <Download size={18} aria-hidden /> Despesas de {r.nomeMes}
              </a>
            </div>
          </Bloco>
        </>
      )}
    </div>
  );
}
