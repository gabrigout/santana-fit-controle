export function Marca({ sub = "Controle da loja" }: { sub?: string }) {
  return (
    <a class="marca" href="#/" aria-label="Santana Fit, voltar ao Início">
      <img src="/logo.webp" alt="" width={36} height={36} />
      <span>
        <span class="nome">Santana Fit</span>
        <span class="sub">{sub}</span>
      </span>
    </a>
  );
}
