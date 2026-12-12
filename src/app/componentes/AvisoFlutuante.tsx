import { CircleAlert, CircleCheck, X } from "lucide-preact";
import { desfazer, fecharAviso, useAviso } from "../avisos";

export function AvisoFlutuante() {
  const aviso = useAviso();
  if (!aviso) return null;
  return (
    <div class={`aviso-flutuante ${aviso.tipo}`} role={aviso.tipo === "erro" ? "alert" : "status"} key={aviso.id}>
      {aviso.tipo === "erro" ? <CircleAlert size={20} aria-hidden /> : <CircleCheck size={20} aria-hidden />}
      <span class="texto">{aviso.texto}</span>
      {aviso.desfazer && (
        <button type="button" class="desfazer" onClick={() => desfazer(aviso)}>
          Desfazer
        </button>
      )}
      <button type="button" class="fechar" aria-label="Fechar aviso" onClick={fecharAviso}>
        <X size={18} aria-hidden />
      </button>
    </div>
  );
}
