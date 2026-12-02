// Páginas simples (sem o app) para quando o acesso é recusado.
import type { MotivoRecusa } from "./acesso";

const TEXTOS: Record<MotivoRecusa, { status: 401 | 403 | 503; titulo: string; texto: string }> = {
  nao_configurado: {
    status: 503,
    titulo: "Login ainda não configurado",
    texto: "O painel está no ar, mas o login do Cloudflare Access ainda não foi ligado. Enquanto isso, ninguém entra.",
  },
  sem_token: {
    status: 401,
    titulo: "Faça login para continuar",
    texto: "Não encontramos o seu login. Abra o painel de novo pelo endereço de sempre para entrar com o código enviado ao seu e-mail.",
  },
  token_invalido: {
    status: 401,
    titulo: "Login expirado",
    texto: "Não foi possível confirmar o seu login. Saia e entre de novo com o código enviado ao seu e-mail.",
  },
  sem_email: {
    status: 403,
    titulo: "Login sem e-mail",
    texto: "Este acesso não tem um e-mail de pessoa. Entre com o seu e-mail.",
  },
  nao_liberado: {
    status: 403,
    titulo: "Este e-mail não tem acesso",
    texto: "O painel da Santana Fit é só para a equipe da loja. Se você deveria entrar, peça para liberarem o seu e-mail.",
  },
};

export function mensagemRecusa(motivo: MotivoRecusa) {
  return TEXTOS[motivo];
}

export function paginaRecusa(motivo: MotivoRecusa): Response {
  const { status, titulo, texto } = TEXTOS[motivo];
  const html = `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>${titulo} · Santana Fit</title>
<style>
  :root { color-scheme: light dark; }
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
         background: #0e0c09; color: #f3ece0; font: 16px/1.6 system-ui, -apple-system, "Segoe UI", sans-serif; }
  main { max-width: 420px; text-align: center; }
  .marca { color: #c8a35a; letter-spacing: .14em; text-transform: uppercase; font-size: 12px; font-weight: 600; }
  h1 { font: 600 32px/1.2 Georgia, "Times New Roman", serif; margin: 12px 0; }
  p { color: #e7d2a0; margin: 0 0 24px; }
  a { display: inline-block; min-height: 44px; line-height: 44px; padding: 0 24px; border-radius: 999px;
      background: #c8a35a; color: #0e0c09; text-decoration: none; font-weight: 600; }
</style>
</head>
<body>
<main>
  <div class="marca">Santana Fit · Controle da loja</div>
  <h1>${titulo}</h1>
  <p>${texto}</p>
  <a href="/cdn-cgi/access/logout">Sair e entrar de novo</a>
</main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
  });
}
