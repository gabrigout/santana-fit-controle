import { render } from "preact";
import "@fontsource/cormorant-garamond/latin-600.css";
import "@fontsource/montserrat/latin-400.css";
import "@fontsource/montserrat/latin-500.css";
import "@fontsource/montserrat/latin-600.css";
import "./estilos/tokens.css";
import "./estilos/app.css";
import "./estilos/loja.css";
import { aplicarTema, temaSalvo } from "./tema";
import { App } from "./App";

aplicarTema(temaSalvo());
render(<App />, document.getElementById("app")!);
