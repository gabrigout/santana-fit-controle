import type { ComponentChildren } from "preact";
import type { LucideIcon } from "lucide-preact";

export function EstadoVazio({
  icone: Icone,
  children,
}: {
  icone: LucideIcon;
  children: ComponentChildren;
}) {
  return (
    <div class="estado-vazio">
      <Icone size={28} aria-hidden />
      <p>{children}</p>
    </div>
  );
}
