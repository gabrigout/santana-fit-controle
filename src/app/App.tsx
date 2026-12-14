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
import { NovaVenda } from "./telas/NovaVenda";
import { Pedidos } from "./telas/Pedidos";
import { Pedido } from "./telas/Pedido";
import { Romaneio } from "./telas/Romaneio";
import { Clientes } from "./telas/Clientes";
import { ClienteDetalhe } from "./telas/ClienteDetalhe";
import { Entregas } from "./telas/Entregas";
import { Lancamentos } from "./telas/Lancamentos";
import { Despesas } from "./telas/Despesas";
import { Financeiro } from "./telas/Financeiro";
import { Promocoes } from "./telas/Promocoes";
import { Relatorios } from "./telas/Relatorios";
import { Mapa } from "./telas/Mapa";
import { Configuracoes, Equipe, Frete } from "./telas/Configuracoes";
import type { Usuario } from "../compartilhado/tipos";

function Tela({ caminho, usuario }: { caminho: string; usuario: Usuario | null }) {
  if (caminho === "/menu") return <Menu usuario={usuario} />;
  if (caminho === "/estoque") return <Estoque />;
  if (caminho === "/produtos") return <Produtos />;
  if (caminho.startsWith("/produtos/")) return <ProdutoEditar key={caminho} id={decodeURIComponent(caminho.slice("/produtos/".length))} />;
  if (caminho === "/categorias") return <Categorias />;
  if (caminho === "/site") return <Site />;
  if (caminho === "/mapa") return <Mapa />;
  if (caminho === "/relatorios") return <Relatorios />;
  if (caminho === "/configuracoes") return <Configuracoes />;
  if (caminho === "/configuracoes/frete") return <Frete />;
  if (caminho === "/configuracoes/promocoes") return <Promocoes />;
  if (caminho === "/configuracoes/equipe") return <Equipe />;
  if (caminho === "/venda") return <NovaVenda />;
  if (caminho === "/pedidos") return <Pedidos key="andamento" />;
  if (caminho === "/pedidos/nao-concluidos") return <Pedidos key="nao-concluidos" aba="nao_concluidos" />;
  const romaneio = caminho.match(/^\/pedidos\/(\d+)\/romaneio$/);
  if (romaneio) return <Romaneio key={caminho} id={Number(romaneio[1])} />;
  const pedido = caminho.match(/^\/pedidos\/(\d+)$/);
  if (pedido) return <Pedido key={caminho} id={Number(pedido[1])} />;
  if (caminho === "/clientes") return <Clientes />;
  const cliente = caminho.match(/^\/clientes\/(\d+)$/);
  if (cliente) return <ClienteDetalhe key={caminho} id={Number(cliente[1])} />;
  if (caminho === "/entregas") return <Entregas />;
  if (caminho === "/lancamentos") return <Lancamentos />;
  if (caminho === "/despesas") return <Despesas />;
  if (caminho === "/financeiro") return <Financeiro />;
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
        <footer class="rodape">Santana Fit · Controle da loja · versão 0.12</footer>
      </main>
      <BarraInferior caminho={caminhoDoMenu(caminho)} />
      <AvisoFlutuante />
    </div>
  );
}
