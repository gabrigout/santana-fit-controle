export type Perfil = "dona" | "admin";

export interface Usuario {
  email: string;
  nome: string;
  perfil: Perfil;
}

export interface MesDisponivel {
  mes: string;
  nome: string;
}

/** Formato de erro de toda a API: uma mensagem que diz o que fazer. */
export interface ErroApi {
  erro: string;
}
