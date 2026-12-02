// "Mais", no celular: todas as telas, o tema e quem está logado.
import { LogOut } from "lucide-preact";
import { GRUPOS, ROTAS, type Rota } from "../rotas";
import { link } from "../navegacao";
import { BotaoTema } from "../componentes/BotaoTema";
import { Perfil } from "../componentes/Perfil";
import type { Usuario } from "../../compartilhado/tipos";

export function Menu({ usuario }: { usuario: Usuario | null }) {
  const grupos = Object.keys(GRUPOS) as Rota["grupo"][];
  return (
    <div class="menu-celular">
      <header class="cabecalho">
        <div>
          <span class="rotulo marca-pequena">Santana Fit</span>
          <h1>Menu</h1>
        </div>
      </header>
      {grupos.map((g) => (
        <section key={g} aria-label={GRUPOS[g]}>
          <div class="rotulo rotulo-grupo">{GRUPOS[g]}</div>
          <ul class="lista-menu">
            {ROTAS.filter((r) => r.grupo === g).map((r) => (
              <li key={r.caminho}>
                <a href={link(r.caminho)}>
                  <r.icone size={22} aria-hidden />
                  <span>{r.titulo}</span>
                  {r.fase && <span class="selo-fase">{r.fase}</span>}
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <Perfil usuario={usuario} />
      <div class="linha-acoes">
        <BotaoTema claro />
        <span>Tema claro ou escuro</span>
        <a class="botao contorno sair" href="/cdn-cgi/access/logout">
          <LogOut size={18} aria-hidden /> Sair
        </a>
      </div>
    </div>
  );
}
