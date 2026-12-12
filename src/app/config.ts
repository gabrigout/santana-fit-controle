// Endereço público das fotos dos produtos. Na fase F1 elas ainda ficam no site
// (assets/img/produtos/); na F1b passam para o R2 do painel.
export const FOTOS_DO_SITE = "https://santana-fit-site.santanafit.workers.dev/assets/img/produtos/";

export const urlFoto = (arquivo: string) => FOTOS_DO_SITE + encodeURIComponent(arquivo);
