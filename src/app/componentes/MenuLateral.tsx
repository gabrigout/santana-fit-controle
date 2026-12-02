import { GRUPOS, ROTAS, type Rota } from "../rotas";
import { link } from "../navegacao";
import type { Usuario } from "../../compartilhado/tipos";
import { Marca } from "./Marca";
import { Perfil } from "./Perfil";
import { BotaoTema } from "./BotaoTema";

export function MenuLateral({ caminho, usuario }: { caminho: string; usuario: Usuario | null }) {
  const grupos = Object.keys(GRUPOS) as Rota["grupo"][];
  return (
    <aside class="menu-lateral" aria-label="Menu">
      <Marca />
      <nav>
        {grupos.map((g) => (
          <div key={g}>
            <div class="grupo">{GRUPOS[g]}</div>
            {ROTAS.filter((r) => r.grupo === g).map((r) => (
              <a
                key={r.caminho}
                class="item"
                href={link(r.caminho)}
                aria-current={caminho === r.caminho ? "page" : undefined}
              >
                <r.icone size={20} aria-hidden />
                <span>{r.titulo}</span>
                {r.fase && <span class="fase">{r.fase}</span>}
              </a>
            ))}
          </div>
        ))}
      </nav>
      <div class="acoes-menu">
        <BotaoTema />
      </div>
      <Perfil usuario={usuario} />
    </aside>
  );
}
