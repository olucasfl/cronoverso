export type Visibilidade = "public" | "friends" | "private";

/** Linha de `social.profiles`. */
export type Perfil = {
  id: string;
  username: string | null;
  display_name: string;
  avatar: string | null;
  bio: string;
  username_changed_at: string | null;
  show_trail: Visibilidade;
  show_arena: Visibilidade;
  created_at: string;
  updated_at: string;
};

export type PerfilEditavel = Pick<Perfil, "display_name" | "avatar" | "bio" | "show_trail" | "show_arena">;

export type Relacao = "self" | "anon" | "none" | "friend" | "outgoing" | "incoming";

/** Resposta de `social.public_profile`: campos privados chegam como null/false. */
export type FichaPublica = {
  id: string;
  username: string;
  display_name: string;
  avatar: string | null;
  bio: string;
  created_at: string;
  relation: Relacao;
  trail_visible: boolean;
  titles_seen: number | null;
  arena_visible: boolean;
  arena: { matches: number; wins: number; kills: number; deaths: number; best_wave: number } | null;
};

export type PessoaBusca = Pick<Perfil, "id" | "username" | "display_name" | "avatar">;
export type Vinculo = PessoaBusca & { relation: "friend" | "incoming" | "outgoing" | "blocked" };
