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
