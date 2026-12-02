import { useEffect, useState } from "preact/hooks";
import { WifiOff } from "lucide-preact";

/** Avisa quando o celular fica sem internet, para ninguém achar que algo foi salvo sem ter sido. */
export function AvisoConexao() {
  const [online, setOnline] = useState(navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    addEventListener("online", on);
    addEventListener("offline", off);
    return () => {
      removeEventListener("online", on);
      removeEventListener("offline", off);
    };
  }, []);
  if (online) return null;
  return (
    <div class="aviso problema" role="status">
      <WifiOff size={20} aria-hidden />
      <span>Sem internet agora. Os números podem estar desatualizados e nada novo será salvo até a conexão voltar.</span>
    </div>
  );
}
