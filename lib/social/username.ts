// Regras puras do @username. A fonte da verdade é o banco (`social.set_username`); isto espelha as
// regras para avisar na hora, sem ida ao servidor.

export const USERNAME_MIN = 3;
export const USERNAME_MAX = 20;
export const USERNAME_COOLDOWN_DAYS = 30;

/** Mesma lista de `social.username_reserved` na migration 001. */
export const RESERVADOS: readonly string[] = [
  "admin", "administrador", "root", "suporte", "support", "moderador", "mod", "cronoverso", "marvel",
  "arena", "perfil", "conta", "api", "app", "www", "login", "sair", "entrar", "null", "undefined", "anonimo", "sistema",
];

export type ErroUsername = "curto" | "longo" | "caracteres" | "reservado";

export const normalizar = (bruto: string) => bruto.trim().replace(/^@/, "").toLowerCase();

/** null = formato aceito. A unicidade só o banco sabe. */
export function validar(bruto: string): ErroUsername | null {
  const u = normalizar(bruto);
  if (u.length < USERNAME_MIN) return "curto";
  if (u.length > USERNAME_MAX) return "longo";
  if (!/^[a-z0-9_]+$/.test(u)) return "caracteres";
  if (RESERVADOS.includes(u)) return "reservado";
  return null;
}

export const MENSAGEM: Record<ErroUsername | "ocupado" | "troca" | "rede", string> = {
  curto: `Use pelo menos ${USERNAME_MIN} caracteres.`,
  longo: `Use no máximo ${USERNAME_MAX} caracteres.`,
  caracteres: "Só letras minúsculas, números e _ (sem espaço nem acento).",
  reservado: "Esse nome não pode ser usado.",
  ocupado: "Esse @ já está em uso. Tente outro.",
  troca: "Você já trocou o @ há pouco tempo.",
  rede: "Não deu para salvar agora. Tente de novo em instantes.",
};

/** Quando a próxima troca fica liberada; null se já está liberada (ou nunca houve troca). */
export function proximaTroca(trocadoEm: string | null | undefined, agora = new Date()): Date | null {
  if (!trocadoEm) return null;
  const fim = new Date(new Date(trocadoEm).getTime() + USERNAME_COOLDOWN_DAYS * 86_400_000);
  return fim.getTime() > agora.getTime() ? fim : null;
}

/** Traduz o erro que vem de `social.set_username`. */
export function lerErroDoBanco(mensagem: string): { tipo: "invalido" | "reservado" | "ocupado" | "troca" | "rede"; ate?: Date } {
  if (mensagem.includes("username_taken")) return { tipo: "ocupado" };
  if (mensagem.includes("reserved_username")) return { tipo: "reservado" };
  if (mensagem.includes("invalid_username")) return { tipo: "invalido" };
  const troca = /cooldown:(\S+)/.exec(mensagem);
  if (troca) {
    // o Postgres manda o fuso como "+00"; o JS quer "+00:00"
    const ate = new Date(troca[1].replace(/([+-]\d{2})$/, "$1:00"));
    return { tipo: "troca", ate: Number.isNaN(ate.getTime()) ? undefined : ate };
  }
  return { tipo: "rede" };
}
