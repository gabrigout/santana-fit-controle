import { Info } from "lucide-preact";

/** Enquanto o site não lê o painel (fase F5), deixa claro que as mudanças ainda não aparecem lá. */
export function AvisoSite() {
  return (
    <div class="aviso" role="note">
      <Info size={20} aria-hidden />
      <span>
        O site ainda não lê o painel. As mudanças ficam salvas aqui e passam a aparecer no site quando a ligação for feita
        (fase F5), em até 1 minuto depois de cada mudança.
      </span>
    </div>
  );
}
