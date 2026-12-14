// Mapa de vendas (M1): faixas de frete e encaixe dos bairros na tela.
// Os bairros são pontos (centro do bairro, OpenStreetMap), sem mapa de fundo: nada de terceiros
// e nenhum dado de cliente sai do painel. Só total por bairro.

export type FaixaFrete = 1 | 2 | 3 | 4 | "combinar";

/** Limites em centavos: até R$ 5,00, até R$ 10,00, até R$ 15,00 e acima disso. */
export const LIMITES_FAIXA = [500, 1000, 1500] as const;

export function faixaDoFrete(centavos: number | null): FaixaFrete {
  if (centavos === null) return "combinar";
  if (centavos <= LIMITES_FAIXA[0]) return 1;
  if (centavos <= LIMITES_FAIXA[1]) return 2;
  if (centavos <= LIMITES_FAIXA[2]) return 3;
  return 4;
}

export const NOME_FAIXA: Record<FaixaFrete, string> = {
  1: "até R$ 5",
  2: "R$ 5 a R$ 10",
  3: "R$ 10 a R$ 15",
  4: "acima de R$ 15",
  combinar: "a combinar",
};

export interface PontoDoMapa {
  lat: number;
  lon: number;
}

export interface Encaixe {
  /** Posição em pixels de um ponto (x para a direita, y para baixo). */
  posicao: (p: PontoDoMapa) => { x: number; y: number };
  largura: number;
  altura: number;
}

/**
 * Encaixa os pontos numa área de `largura` px (altura sai da proporção, entre `alturaMin` e `alturaMax`).
 * Corrige a longitude pelo cosseno da latitude, para o mapa não ficar esticado.
 */
export function encaixar(pontos: PontoDoMapa[], largura: number, margem = 28, alturaMin = 220, alturaMax = 560): Encaixe {
  const lista = pontos.length ? pontos : [{ lat: 0, lon: 0 }];
  const latMin = Math.min(...lista.map((p) => p.lat));
  const latMax = Math.max(...lista.map((p) => p.lat));
  const lonMin = Math.min(...lista.map((p) => p.lon));
  const lonMax = Math.max(...lista.map((p) => p.lon));
  const k = Math.cos((((latMin + latMax) / 2) * Math.PI) / 180);
  const dx = Math.max((lonMax - lonMin) * k, 1e-4);
  const dy = Math.max(latMax - latMin, 1e-4);
  const util = Math.max(largura - 2 * margem, 10);
  const altura = Math.min(alturaMax, Math.max(alturaMin, Math.round((util * dy) / dx) + 2 * margem));
  const escala = Math.min(util / dx, (altura - 2 * margem) / dy);
  const sobraX = (largura - dx * escala) / 2;
  const sobraY = (altura - dy * escala) / 2;
  return {
    largura,
    altura,
    posicao: (p) => ({ x: sobraX + (p.lon - lonMin) * k * escala, y: sobraY + (latMax - p.lat) * escala }),
  };
}

/** Raio do ponto: cresce com a raiz do número de pedidos, para a área acompanhar a quantidade. */
export function raioDoPonto(pedidos: number): number {
  return pedidos <= 0 ? 5 : Math.min(26, 8 + Math.sqrt(pedidos) * 4);
}
