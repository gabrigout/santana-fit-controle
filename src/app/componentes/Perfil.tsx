import type { Usuario } from "../../compartilhado/tipos";

export function Perfil({ usuario }: { usuario: Usuario | null }) {
  if (!usuario) return null;
  return (
    <div class="perfil">
      <span class="inicial" aria-hidden="true">{usuario.nome.trim().charAt(0).toUpperCase()}</span>
      <span class="quem">
        <b>{usuario.nome}</b>
        <span>{usuario.perfil === "admin" ? "Administrador" : "Dona da loja"} · {usuario.email}</span>
      </span>
    </div>
  );
}
