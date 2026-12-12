// Frete do site no formato de assets/data/frete.json (contrato em santana-fit-site/docs/painel.md).

export interface RegraFrete {
  gratis_ate_m: number; // até esta distância, frete grátis
  ate_1km_centavos: number; // de gratis_ate_m até 1 km
  faixas: { ate_km: number | null; por_km_centavos: number }[]; // cada km começado depois do 1º
  a_combinar: string[]; // regiões sem preço (ex.: Mosqueiro)
}

export interface FreteDoSite {
  origem: string;
  regra: string;
  regioes: { nome: string; bairros: { nome: string; km: number; frete: number | null }[] }[];
}

/**
 * Frete em centavos para uma distância de carro, pela regra. Km começado conta como km inteiro.
 * Ex. (regra de hoje): 3,1 km → R$ 3,00 + 3 × R$ 1,30 = R$ 6,90.
 */
export function calcularFreteCentavos(km: number, regra: RegraFrete): number {
  if (km * 1000 <= regra.gratis_ate_m) return 0;
  if (km <= 1) return regra.ate_1km_centavos;
  let total = regra.ate_1km_centavos;
  for (let k = 2; k <= Math.ceil(km); k++) {
    const faixa = regra.faixas.find((f) => f.ate_km === null || k <= f.ate_km) ?? regra.faixas.at(-1);
    total += faixa?.por_km_centavos ?? 0;
  }
  return total;
}

const reais = (centavos: number) => (centavos / 100).toFixed(2).replace(".", ",");

/** A regra escrita como a cliente lê no site. */
export function textoDaRegra(regra: RegraFrete): string {
  const partes = [
    `Até ${regra.gratis_ate_m} m grátis`,
    `de ${regra.gratis_ate_m} m a 1 km R$ ${reais(regra.ate_1km_centavos)}`,
  ];
  let inicio = 1;
  const faixas = regra.faixas.map((f) => {
    const trecho =
      f.ate_km === null
        ? `+R$ ${reais(f.por_km_centavos)} acima de ${inicio} km`
        : inicio === 1
          ? `+R$ ${reais(f.por_km_centavos)} até ${f.ate_km} km`
          : `+R$ ${reais(f.por_km_centavos)} de ${inicio + 1} a ${f.ate_km} km`;
    if (f.ate_km !== null) inicio = f.ate_km;
    return trecho;
  });
  const ultima = faixas.pop();
  const textoFaixas = faixas.length ? `${faixas.join(", ")} e ${ultima}` : (ultima ?? "");
  const combinar = regra.a_combinar.length ? ` ${regra.a_combinar.join(", ")} a combinar.` : "";
  return `${partes.join("; ")}; cada km a mais ${textoFaixas}.${combinar} Distância de carro da loja ao centro do bairro (OpenStreetMap).`;
}

export interface LinhasDoFrete {
  loja: { endereco: string; cep: string | null };
  regra: RegraFrete;
  bairros: { nome: string; regiao: string; km: number; frete_centavos: number | null; primeiro_id_da_regiao: number }[];
}

/** Monta o frete. Regiões na ordem em que foram cadastradas; bairros em ordem alfabética. */
export function montarFrete(l: LinhasDoFrete): FreteDoSite {
  const regioes = new Map<string, { ordem: number; bairros: FreteDoSite["regioes"][number]["bairros"] }>();
  for (const b of l.bairros) {
    const r = regioes.get(b.regiao) ?? { ordem: b.primeiro_id_da_regiao, bairros: [] };
    r.bairros.push({ nome: b.nome, km: b.km, frete: b.frete_centavos === null ? null : b.frete_centavos / 100 });
    regioes.set(b.regiao, r);
  }
  return {
    origem: l.loja.cep ? `${l.loja.endereco}, CEP ${l.loja.cep}` : l.loja.endereco,
    regra: textoDaRegra(l.regra),
    regioes: [...regioes.entries()]
      .sort((a, b) => a[1].ordem - b[1].ordem)
      .map(([nome, r]) => ({ nome, bairros: r.bairros.sort((x, y) => x.nome.localeCompare(y.nome, "pt-BR")) })),
  };
}

export async function carregarFrete(db: D1Database): Promise<FreteDoSite> {
  const [loja, regra, bairros] = await db.batch([
    db.prepare("SELECT endereco, cep FROM lojas WHERE id = 1"),
    db.prepare("SELECT valor FROM configuracoes WHERE chave = 'regra_frete'"),
    db.prepare(
      `SELECT b.nome, b.regiao, b.km, b.frete_centavos,
              (SELECT MIN(id) FROM bairros x WHERE x.regiao = b.regiao) AS primeiro_id_da_regiao
       FROM bairros b WHERE b.ativo = 1`,
    ),
  ]);
  return montarFrete({
    loja: loja!.results[0] as LinhasDoFrete["loja"],
    regra: JSON.parse((regra!.results[0] as { valor: string }).valor) as RegraFrete,
    bairros: bairros!.results as LinhasDoFrete["bairros"],
  });
}

/** Recalcula o frete de todos os bairros pela regra (usado quando a dona muda a regra, fase F5c). */
export function recalcularBairros(bairros: { id: number; regiao: string; km: number }[], regra: RegraFrete) {
  return bairros.map((b) => ({
    id: b.id,
    frete_centavos: regra.a_combinar.includes(b.regiao) ? null : calcularFreteCentavos(b.km, regra),
  }));
}
