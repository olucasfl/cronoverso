"use client";

import { useState, useSyncExternalStore } from "react";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";
import { supabase, useSessao, type DadosDaConta } from "@/lib/conta";
import { enviarVistos, gravarVistos, lerVistos, temPendencia, useVistos } from "@/lib/progresso";
import { Retrato } from "./Retrato";

const AVISOS: Record<string, string> = {
  "Invalid login credentials": "E-mail ou senha errados.",
  "User already registered": "Já existe uma conta com esse e-mail.",
  "Email not confirmed": "Confirme o seu e-mail antes de entrar.",
};
const traduzir = (m: string) => AVISOS[m] ?? "Não deu certo. Confira os dados e tente de novo em instantes.";

export function Conta() {
  const sessao = useSessao();
  const pelaTrilha = useSyncExternalStore(() => () => {}, () => window.location.search.includes("motivo=trilha"), () => false);
  return (
    <main className="pagina">
      <p className="sobrelinha">Seu progresso em qualquer aparelho</p>
      <h1>Conta</h1>
      {pelaTrilha && sessao === null && <p className="intro aviso-conta">Para marcar o que você já viu e montar a sua trilha, entre ou crie uma conta. É só nome, e-mail e senha.</p>}
      {!supabase ? (
        <p className="intro">As contas ainda não foram ligadas neste site. Seu progresso continua salvo neste aparelho.</p>
      ) : sessao === undefined ? (
        <div className="esqueleto conector" role="status" aria-label="Carregando a conta"><i /><i /><i /></div>
      ) : sessao ? (
        <Perfil key={sessao.user.id} email={sessao.user.email ?? ""} dados={sessao.user.user_metadata as DadosDaConta} />
      ) : (
        <Entrada />
      )}
    </main>
  );
}

function Entrada() {
  const [modo, setModo] = useState<"entrar" | "criar">("entrar");
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const campos = new FormData(e.currentTarget);
    const email = String(campos.get("email")).trim();
    const password = String(campos.get("senha"));
    const auth = supabase!.auth;
    setEnviando(true);
    setAviso("");
    const { data, error } =
      modo === "criar"
        ? await auth.signUp({ email, password, options: { data: { nome: String(campos.get("nome")).trim(), vistos: lerVistos() } } })
        : await auth.signInWithPassword({ email, password });
    setEnviando(false);
    if (error) return setAviso(traduzir(error.message));
    if (!data.session) return setAviso(traduzir("Email not confirmed"));
    // Ao entrar, o que foi marcado neste aparelho se soma ao que já estava na conta.
    const remotos = (data.user?.user_metadata as DadosDaConta).vistos ?? [];
    gravarVistos([...new Set([...remotos, ...lerVistos()])]);
    enviarVistos();
  }

  return (
    <section className="conta-grade">
      <div className="conector">
      <div className="modos" role="group" aria-label="Entrar ou criar conta">
        <button type="button" aria-pressed={modo === "entrar"} onClick={() => setModo("entrar")}>Entrar</button>
        <button type="button" aria-pressed={modo === "criar"} onClick={() => setModo("criar")}>Criar conta</button>
      </div>
      <form className="formulario" onSubmit={enviar}>
        {modo === "criar" && <label>Nome<input name="nome" required maxLength={40} autoComplete="name" /></label>}
        <label>E-mail<input name="email" type="email" required autoComplete="email" /></label>
        <label>Senha<input name="senha" type="password" required minLength={6} autoComplete={modo === "criar" ? "new-password" : "current-password"} /></label>
        <button type="submit" className="botao" disabled={enviando}>{enviando ? "Aguarde…" : modo === "criar" ? "Criar conta" : "Entrar"}</button>
        <p role="alert" className="meta">{aviso}</p>
      </form>
      </div>
      <aside className="vantagens">
        <div className="fileira" aria-hidden="true">
          {["tony-stark", "steve-rogers", "thor", "natasha"].flatMap((id) => PERSONAGENS.filter((p) => p.id === id)).map((p) => <Retrato key={p.id} personagem={p} />)}
        </div>
        <h2>Com a conta você</h2>
        <ul className="dicas">
          <li>Marca os filmes e séries que já viu.</li>
          <li>Continua de onde parou em qualquer aparelho.</li>
          <li>Libera os textos com spoiler só do que já assistiu.</li>
        </ul>
      </aside>
    </section>
  );
}

function Perfil({ email, dados }: { email: string; dados: DadosDaConta }) {
  const { vistos } = useVistos();
  const [aviso, setAviso] = useState("");
  const avatar = PERSONAGENS.find((p) => p.id === dados.avatar) ?? PERSONAGENS[0];
  const horas = Math.round(titulos.filter((t) => vistos.has(t.id)).reduce((s, t) => s + (t.minutos ?? 0), 0) / 60);

  async function salvar(novos: DadosDaConta) {
    const { error } = await supabase!.auth.updateUser({ data: novos });
    setAviso(error ? traduzir(error.message) : "Salvo.");
  }

  async function sair() {
    if (temPendencia() && !(await enviarVistos())) return setAviso("Sem conexão: saia quando voltar, para não perder o que marcou.");
    await supabase!.auth.signOut();
    gravarVistos([]); // a próxima pessoa neste aparelho começa do zero
  }

  return (
    <section className="conta-grade">
      <div className="conector">
      <div className="perfil">
        <Retrato key={avatar.id} personagem={avatar} />
        <div>
          <h2>{dados.nome || "Sem nome"}</h2>
          <p className="meta">{email}</p>
          <p><b>{vistos.size}</b> {vistos.size === 1 ? "título visto" : "títulos vistos"} · <b>{horas} h</b> assistidas</p>
        </div>
      </div>
      <form className="formulario" onSubmit={(e) => { e.preventDefault(); salvar({ nome: String(new FormData(e.currentTarget).get("nome")).trim() }); }}>
        <label>Nome<input name="nome" required maxLength={40} defaultValue={dados.nome} /></label>
        <button type="submit" className="botao">Salvar nome</button>
      </form>
      <p role="status" className="meta">{aviso}</p>
      <button type="button" className="botao" onClick={sair}>Sair</button>
      </div>
      <div className="conector">
      <h2>Seu avatar</h2>
      <div className="avatares">
        {PERSONAGENS.map((p) => (
          <button key={p.id} type="button" aria-label={p.codinome} aria-pressed={p.id === avatar.id} onClick={() => salvar({ avatar: p.id })}>
            <Retrato personagem={p} />
          </button>
        ))}
      </div>
      </div>
    </section>
  );
}
