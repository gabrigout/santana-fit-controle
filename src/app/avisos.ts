// Aviso no pé da tela depois de salvar: "Salvo" ou "Não foi salvo", com Desfazer.
import { useEffect, useState } from "preact/hooks";
import { enviar, mensagemDeErro } from "./api";
import type { Mudanca } from "../compartilhado/produtos";

export interface Aviso {
  id: number;
  texto: string;
  tipo: "salvo" | "erro";
  /** Id da auditoria, quando a mudança pode ser desfeita. */
  desfazer?: number;
  /** O que recarregar depois de desfazer. */
  aoDesfazer?: () => void;
}

type Ouvinte = (a: Aviso | null) => void;
const ouvintes = new Set<Ouvinte>();
let contador = 0;
let atual: Aviso | null = null;
let relogio: ReturnType<typeof setTimeout> | undefined;

function publicar(a: Aviso | null) {
  atual = a;
  clearTimeout(relogio);
  if (a) relogio = setTimeout(() => publicar(null), a.desfazer ? 7000 : 4000);
  ouvintes.forEach((o) => o(a));
}

export function avisarSalvo(m: Pick<Mudanca, "mensagem" | "auditoria_id">, aoDesfazer?: () => void) {
  publicar({ id: ++contador, tipo: "salvo", texto: m.mensagem, desfazer: m.auditoria_id || undefined, aoDesfazer });
}

export function avisarErro(e: unknown) {
  publicar({ id: ++contador, tipo: "erro", texto: `Não foi salvo. ${mensagemDeErro(e)}` });
}

export async function desfazer(a: Aviso) {
  if (!a.desfazer) return;
  try {
    const r = await enviar<Mudanca>("POST", `/api/desfazer/${a.desfazer}`);
    publicar({ id: ++contador, tipo: "salvo", texto: r.mensagem });
    a.aoDesfazer?.();
  } catch (e) {
    avisarErro(e);
  }
}

export function fecharAviso() {
  publicar(null);
}

export function useAviso() {
  const [aviso, setAviso] = useState<Aviso | null>(atual);
  useEffect(() => {
    ouvintes.add(setAviso);
    return () => {
      ouvintes.delete(setAviso);
    };
  }, []);
  return aviso;
}
