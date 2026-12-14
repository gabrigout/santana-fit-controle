// Gráficos do painel, em SVG e HTML simples (sem biblioteca).
// Regras: barras finas (até 24px) com ponta arredondada e base reta, uma linha de base,
// grade fininha, legenda quando há duas séries, texto sempre na cor de texto, dica ao
// passar o dedo/mouse (ou com as setas do teclado) e a mesma informação em tabela.
// Cores das séries em tokens.css (--serie-vendas, --serie-despesas), validadas nos dois temas.
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { formatarReal } from "../../compartilhado/dinheiro";
import { diasComRotulo, nomeDoDia, passoRedondo, rotuloReais, topoDoEixo } from "../../compartilhado/eixo";
import type { DiaFinanceiro } from "../../compartilhado/financeiro";

export function useLargura<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const ob = new ResizeObserver(([e]) => setLargura(Math.floor(e!.contentRect.width)));
    ob.observe(ref.current);
    return () => ob.disconnect();
  }, []);
  return { ref, largura };
}

/** Coluna com ponta arredondada (4px) do lado do valor e base reta na linha do zero. */
function coluna(x: number, base: number, largura: number, altura: number, paraCima: boolean): string {
  if (altura <= 0) return "";
  const r = Math.min(4, largura / 2, altura);
  if (paraCima) {
    const topo = base - altura;
    return `M${x},${base}V${topo + r}Q${x},${topo} ${x + r},${topo}H${x + largura - r}Q${x + largura},${topo} ${x + largura},${topo + r}V${base}Z`;
  }
  const fundo = base + altura;
  return `M${x},${base}V${fundo - r}Q${x},${fundo} ${x + r},${fundo}H${x + largura - r}Q${x + largura},${fundo} ${x + largura},${fundo - r}V${base}Z`;
}

export function Legenda({ itens }: { itens: { nome: string; cor: string }[] }) {
  return (
    <ul class="legenda">
      {itens.map((i) => (
        <li key={i.nome}>
          <span class="amostra" style={{ background: i.cor }} aria-hidden="true" />
          {i.nome}
        </li>
      ))}
    </ul>
  );
}

export function VerEmTabela({ children }: { children: ComponentChildren }) {
  return (
    <details class="ver-tabela">
      <summary>Ver em tabela</summary>
      <div class="tabela-rolavel">{children}</div>
    </details>
  );
}

/**
 * Vendas (para cima) e despesas (para baixo) de cada dia, num eixo só.
 * Um dia por coluna: cabe o mês inteiro na tela do celular.
 */
export function VendasDespesasPorDia({ dias }: { dias: DiaFinanceiro[] }) {
  const { ref, largura } = useLargura<HTMLDivElement>();
  const [ativo, setAtivo] = useState<number | null>(null);

  const ALTURA = 220;
  const ESQ = 54; // espaço dos rótulos do eixo
  const TOPO = 10;
  const BAIXO = 24; // rótulos dos dias
  const maxV = Math.max(0, ...dias.map((d) => d.vendasCentavos));
  const maxD = Math.max(0, ...dias.map((d) => d.despesasCentavos));
  const passo = passoRedondo(maxV + maxD, 4);
  const cima = topoDoEixo(maxV, passo);
  const baixo = topoDoEixo(maxD, passo);
  const extensao = cima + baixo || 1;
  const altPlot = ALTURA - TOPO - BAIXO;
  const y = (v: number) => TOPO + ((cima - v) / extensao) * altPlot; // v negativo = despesas
  const base = y(0);
  const larguraPlot = Math.max(0, largura - ESQ - 4);
  const fatia = dias.length ? larguraPlot / dias.length : 0;
  const barra = Math.max(2, Math.min(24, fatia - 2));
  const rotulados = diasComRotulo(dias.length, fatia);

  const marcas: number[] = [];
  for (let v = -baixo; v <= cima + 0.5; v += passo) marcas.push(v);

  function teclado(e: KeyboardEvent) {
    if (!dias.length) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      const passoTecla = e.key === "ArrowRight" ? 1 : -1;
      setAtivo((a) => Math.min(dias.length - 1, Math.max(0, (a ?? (passoTecla > 0 ? -1 : dias.length)) + passoTecla)));
    } else if (e.key === "Home") setAtivo(0);
    else if (e.key === "End") setAtivo(dias.length - 1);
    else if (e.key === "Escape") setAtivo(null);
  }

  const dia = ativo !== null ? dias[ativo] : null;
  const xDica = ativo !== null ? ESQ + fatia * ativo + fatia / 2 : 0;

  return (
    <div class="grafico">
      <Legenda itens={[{ nome: "Vendas (entradas)", cor: "var(--serie-vendas)" }, { nome: "Despesas (saídas)", cor: "var(--serie-despesas)" }]} />
      <div
        class="area-grafico"
        ref={ref}
        tabIndex={0}
        role="group"
        aria-label="Vendas e despesas por dia. Use as setas para ver cada dia."
        onKeyDown={teclado}
        onBlur={() => setAtivo(null)}
        onPointerLeave={() => setAtivo(null)}
      >
        {largura > 0 && (
          <svg width={largura} height={ALTURA} aria-hidden="true">
            {marcas.map((v) => (
              <g key={v}>
                <line class={v === 0 ? "eixo-base" : "grade"} x1={ESQ} x2={largura} y1={y(v)} y2={y(v)} />
                <text class="rotulo-eixo" x={ESQ - 8} y={y(v)} dy="0.32em" text-anchor="end">
                  {rotuloReais(Math.abs(v))}
                </text>
              </g>
            ))}
            {dias.map((d, i) => {
              const x = ESQ + fatia * i + (fatia - barra) / 2;
              return (
                <g key={d.dia}>
                  {ativo === i && <rect class="realce" x={ESQ + fatia * i} y={TOPO} width={fatia} height={altPlot} rx={3} />}
                  <path d={coluna(x, base - 1, barra, base - 1 - y(d.vendasCentavos), true)} fill="var(--serie-vendas)" />
                  <path d={coluna(x, base + 1, barra, y(-d.despesasCentavos) - base - 1, false)} fill="var(--serie-despesas)" />
                  {rotulados.has(i) && (
                    <text class="rotulo-eixo" x={ESQ + fatia * i + fatia / 2} y={ALTURA - 6} text-anchor="middle">
                      {Number(d.dia.slice(8))}
                    </text>
                  )}
                  {/* área de toque: a fatia inteira do dia, maior que a barra */}
                  <rect class="toque" x={ESQ + fatia * i} y={0} width={fatia} height={ALTURA} onPointerEnter={() => setAtivo(i)} onPointerDown={() => setAtivo(i)} />
                </g>
              );
            })}
          </svg>
        )}
        {dia && (
          <div class="dica" style={{ left: `${Math.min(Math.max(xDica, 90), largura - 90)}px` }} role="status">
            <span class="dica-titulo">{nomeDoDia(dia.dia)}</span>
            <span class="dica-linha">
              <span class="chave" style={{ background: "var(--serie-vendas)" }} aria-hidden="true" />
              <strong>{formatarReal(dia.vendasCentavos)}</strong> vendas
            </span>
            <span class="dica-linha">
              <span class="chave" style={{ background: "var(--serie-despesas)" }} aria-hidden="true" />
              <strong>{formatarReal(dia.despesasCentavos)}</strong> despesas
            </span>
          </div>
        )}
      </div>
      <VerEmTabela>
        <table class="tabela-simples">
          <thead><tr><th>Dia</th><th class="direita">Vendas</th><th class="direita">Despesas</th></tr></thead>
          <tbody>
            {dias.filter((d) => d.vendasCentavos || d.despesasCentavos).map((d) => (
              <tr key={d.dia}>
                <td>{nomeDoDia(d.dia)}</td>
                <td class="numero direita">{formatarReal(d.vendasCentavos)}</td>
                <td class="numero direita">{formatarReal(d.despesasCentavos)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </VerEmTabela>
    </div>
  );
}

export interface ItemBarra {
  chave: string;
  rotulo: string;
  valor: number;
  /** Número na ponta da barra (um número só). */
  textoValor: string;
  /** Detalhe embaixo do nome (o segundo número vai aqui, não na barra). */
  apoio?: string;
}

/** Barras deitadas, uma série só (sem legenda): o título do cartão diz o que é. */
export function BarrasDeitadas({ itens, cor = "var(--serie-vendas)", rotuloTabela, rotuloValor }: { itens: ItemBarra[]; cor?: string; rotuloTabela: string; rotuloValor: string }) {
  const max = Math.max(1, ...itens.map((i) => i.valor));
  return (
    <div class="grafico">
      <ol class="barras-deitadas">
        {itens.map((i) => (
          <li key={i.chave} title={i.apoio ? `${i.rotulo}: ${i.textoValor} · ${i.apoio}` : `${i.rotulo}: ${i.textoValor}`}>
            <div class="barra-cabeca">
              <span class="barra-nome">{i.rotulo}</span>
              {i.apoio && <span class="barra-apoio">{i.apoio}</span>}
            </div>
            <div class="barra-trilho">
              <span class="barra" style={{ width: `calc((100% - 84px) * ${Math.max(0.015, i.valor / max)})`, background: cor }} />
              <span class="barra-valor numero">{i.textoValor}</span>
            </div>
          </li>
        ))}
      </ol>
      <VerEmTabela>
        <table class="tabela-simples">
          <thead><tr><th>{rotuloTabela}</th><th class="direita">{rotuloValor}</th><th>Detalhe</th></tr></thead>
          <tbody>
            {itens.map((i) => (
              <tr key={i.chave}><td>{i.rotulo}</td><td class="numero direita">{i.textoValor}</td><td>{i.apoio ?? ""}</td></tr>
            ))}
          </tbody>
        </table>
      </VerEmTabela>
    </div>
  );
}
