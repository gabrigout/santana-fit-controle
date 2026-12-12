/** Banco em memória com todas as migrations aplicadas e a interface do D1. */
export function criarBancoLocal(): D1Database;
/** O objeto window.SANTANA do produtos.js do site (tests/fixtures/produtos-site.js). */
export function catalogoDoSite(): import("../../src/worker/catalogo").CatalogoDoSite;
/** O frete.json do site (tests/fixtures/frete-site.json). */
export function freteDoSite(): import("../../src/worker/frete").FreteDoSite;
