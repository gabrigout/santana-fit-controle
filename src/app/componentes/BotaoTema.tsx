import { useState } from "preact/hooks";
import { Moon, Sun } from "lucide-preact";
import { temaEmUso, trocarTema } from "../tema";

export function BotaoTema({ claro = false }: { claro?: boolean }) {
  const [tema, setTema] = useState(temaEmUso);
  const proximo = tema === "escuro" ? "claro" : "escuro";
  return (
    <button
      type="button"
      class={claro ? "botao-icone claro" : "botao-icone"}
      onClick={() => setTema(trocarTema())}
      aria-label={`Usar tema ${proximo}`}
      title={`Usar tema ${proximo}`}
    >
      {tema === "escuro" ? <Sun size={20} aria-hidden /> : <Moon size={20} aria-hidden />}
    </button>
  );
}
