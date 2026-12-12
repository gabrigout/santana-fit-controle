import { useEffect, useState } from "preact/hooks";
import { buscar } from "./api";
import { caminhoDoMenu, rotaDoCaminho } from "./rotas";
import { useCaminho } from "./navegacao";
import { Marca } from "./componentes/Marca";
import { MenuLateral } from "./componentes/MenuLateral";
import { BarraInferior } from "./componentes/BarraInferior";
import { BotaoTema } from "./componentes/BotaoTema";
import { AvisoConexao } from "./componentes/AvisoConexao";
import { AvisoFlutuante } from "./componentes/AvisoFlutuante";
import { Inicio } from "./telas/Inicio";
import { EmBreve } from "./telas/EmBreve";
import { Menu } from "./telas/Menu";
import { Estoque } from "./telas/Estoque";
import { Produtos } from "./telas/Produtos";
import { ProdutoEditar } from "./telas/ProdutoEditar";
import { Categorias } from "./telas/Categorias";
import { Site } from "./telas/Site";
import type { Usuario } from "../compartilhado/tipos";

function Tela({ caminho, usuario }: { caminho: string; usuario: Usuario | null }) {
  if (caminho === "/menu") return <Menu usuario={usuario} />;
  if (caminho === "/estoque") return <Estoque />;
  if (caminho === "/produtos") return <Produtos />;
  if (caminho.startsWith("/produtos/")) return <ProdutoEditar key={caminho} id={decodeURIComponent(caminho.slice("/produtos/".length))} />;
  if (caminho === "/categorias") return <Categorias />;
  if (caminho === "/site") return <Site />;
  const rota = rotaDoCaminho(caminho);
  if (rota?.fase) return <EmBreve rota={rota} />;
  return <Inicio />;
}

export function App() {
  const caminho = useCaminho();
  const [usuario, setUsuario] = useState<Usuario | null>(null);

  useEffect(() => {
    buscar<Usuario>("/api/eu").then(setUsuario).catch(() => setUsuario(null));
  }, []);

  useEffect(() => {
    const titulo = caminho === "/" ? "Controle da loja" : rotaDoCaminho(caminho)?.titulo ?? "Menu";
    document.title = `${titulo} · Santana Fit`;
  }, [caminho]);

  return (
    <div class="layout">
      <MenuLateral caminho={caminhoDoMenu(caminho)} usuario={usuario} />
      <header class="topo">
        <Marca />
        <BotaoTema />
      </header>
      <main id="conteudo" class="conteudo">
        <AvisoConexao />
        <Tela caminho={caminho} usuario={usuario} />
        <footer class="rodape">Santana Fit · Controle da loja · versão 0.2</footer>
      </main>
      <BarraInferior caminho={caminhoDoMenu(caminho)} />
      <AvisoFlutuante />
    </div>
  );
}
