"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/conta";
import { avisosDaSala, limparTexto, podeEnviar } from "./eventos";
import { carregarSala, convitesPendentes, meuId, quemSao } from "./salas";
import type { Convite, Membro, Quem, Sala, Atividade } from "./tipos";

export type Msg = { id: string; tipo: "sistema" | "jogador"; de?: string; texto: string; t: number };

/** Estado ao vivo da sala em que estou, mais o chat e os convites que chegam. Refaz a leitura a cada mudança do Realtime. */
export function useSala() {
  const [eu, setEu] = useState<string | null>(null);
  const [sala, setSala] = useState<Sala | null>(null);
  const [membros, setMembros] = useState<Membro[]>([]);
  const [quem, setQuem] = useState<Record<string, Quem>>({});
  const [convites, setConvites] = useState<Convite[]>([]);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [mutados, setMutados] = useState<Set<string>>(new Set());
  const prev = useRef<{ sala: Sala | null; membros: Membro[] } | null>(null);
  const quemRef = useRef(quem);
  const enviadas = useRef<number[]>([]);
  const canal = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  const seq = useRef(0);

  useEffect(() => { quemRef.current = quem; }, [quem]);
  const push = useCallback((m: Omit<Msg, "id">) => setMsgs((l) => [...l.slice(-99), { ...m, id: `${Date.now()}-${seq.current++}` }]), []);

  const nomeDe = useCallback((m: Membro) => (m.bot_name ?? (m.user_id && quemRef.current[m.user_id]?.username ? `@${quemRef.current[m.user_id].username}` : "Jogador")), []);

  const recarregar = useCallback(async () => {
    // gancho de teste visual (só em desenvolvimento): simula uma sala sem o Supabase
    const fk = process.env.NODE_ENV !== "production" && typeof window !== "undefined" ? (window as unknown as { __arenaSalaFake?: { sala: Sala; membros: Membro[]; quem: Record<string, Quem> } }).__arenaSalaFake : undefined;
    const [s, cv] = await Promise.all([fk ? Promise.resolve({ sala: fk.sala, membros: fk.membros }) : carregarSala(), fk ? Promise.resolve([] as Convite[]) : convitesPendentes()]);
    if (fk) { quemRef.current = fk.quem; setQuem(fk.quem); }
    const ids = [...s.membros.flatMap((m) => (m.user_id ? [m.user_id] : [])), ...cv.map((c) => c.from_user)];
    const faltam = ids.filter((i) => !quemRef.current[i]);
    if (faltam.length) { const novos = await quemSao(faltam); quemRef.current = { ...quemRef.current, ...novos }; setQuem(quemRef.current); }
    for (const a of avisosDaSala(prev.current, s, nomeDe)) push({ tipo: "sistema", texto: a.texto, t: Date.now() });
    prev.current = s.sala ? s : null;
    setSala(s.sala); setMembros(s.membros); setConvites(cv);
  }, [nomeDe, push]);

  useEffect(() => {
    if (!supabase && !(process.env.NODE_ENV !== "production" && (window as unknown as { __arenaSalaFake?: unknown }).__arenaSalaFake)) return;
    let vivo = true;
    void meuId().then((id) => { if (vivo) setEu(id); });
    // recarregar é assíncrona: o setState só acontece depois do await (a regra não enxerga isso)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void recarregar();
    if (!supabase) return () => { vivo = false; };
    const ch = supabase.channel("arena-sala-db")
      .on("postgres_changes", { event: "*", schema: "arena", table: "room_members" }, () => void recarregar())
      .on("postgres_changes", { event: "*", schema: "arena", table: "rooms" }, () => void recarregar())
      .on("postgres_changes", { event: "*", schema: "arena", table: "room_invites" }, () => void recarregar())
      .subscribe();
    return () => { vivo = false; void supabase!.removeChannel(ch); };
  }, [recarregar]);

  const [gesto, setGesto] = useState<{ de: string; g: number; n: number } | null>(null);
  const ultimoGesto = useRef(0);
  // chat da sala: canal broadcast por sala (mensagens não passam pelo banco)
  const salaId = sala?.id;
  useEffect(() => {
    if (!supabase || !salaId) return;
    const ch = supabase.channel(`arena-chat-${salaId}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "chat" }, ({ payload }) => {
        const p = payload as { de: string; texto: string };
        if (mutados.has(p.de)) return;
        push({ tipo: "jogador", de: p.de, texto: limparTexto(String(p.texto ?? "")), t: Date.now() });
      })
      .on("broadcast", { event: "gesto" }, ({ payload }) => {
        const p = payload as { de: string; g: number };
        if (typeof p?.de === "string" && Number.isInteger(p.g)) setGesto({ de: p.de, g: p.g, n: Date.now() });
      })
      .subscribe();
    canal.current = ch;
    return () => { canal.current = null; void supabase!.removeChannel(ch); };
  }, [salaId, push, mutados]);

  /** Gesto do seu herói no lobby: aparece para todos na sala. */
  const enviarGesto = useCallback((g: number) => {
    if (!canal.current || !eu) return;
    const agora = Date.now();
    if (agora - ultimoGesto.current < 1500) return;
    ultimoGesto.current = agora;
    void canal.current.send({ type: "broadcast", event: "gesto", payload: { de: eu, g } });
  }, [eu]);

  const enviarChat = useCallback((texto: string): boolean => {
    const t = limparTexto(texto);
    if (!t || !canal.current || !eu) return false;
    const agora = Date.now();
    if (!podeEnviar(enviadas.current, agora)) return false;
    enviadas.current = [...enviadas.current.filter((x) => agora - x < 6000), agora];
    void canal.current.send({ type: "broadcast", event: "chat", payload: { de: eu, texto: t } });
    push({ tipo: "jogador", de: eu, texto: t, t: agora });
    return true;
  }, [eu, push]);

  const mutar = useCallback((id: string) => setMutados((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }), []);
  useEffect(() => { // gancho de teste visual: força a releitura da sala sem esperar o Realtime
    (window as unknown as { __arenaSala?: { recarregar: () => Promise<void> } }).__arenaSala = { recarregar };
  }, [recarregar]);
  const souHost = !!sala && sala.host === eu;
  return { gesto, enviarGesto, eu, sala, membros, quem, convites, msgs, mutados, mutar, enviarChat, recarregar, souHost, nomeDe, push };
}

/** Presença no site: quem está online e fazendo o quê. Cada aba anuncia a própria atividade. */
export function usePresenca(atividade: Atividade, eu: string | null) {
  const [mapa, setMapa] = useState<Record<string, Atividade>>({});
  const ch = useRef<ReturnType<NonNullable<typeof supabase>["channel"]> | null>(null);
  useEffect(() => {
    if (!supabase || !eu) return;
    const c = supabase.channel("cronoverso-presenca", { config: { presence: { key: eu } } });
    c.on("presence", { event: "sync" }, () => {
      const st = c.presenceState() as Record<string, { atividade?: Atividade }[]>;
      setMapa(Object.fromEntries(Object.entries(st).map(([k, v]) => [k, v[0]?.atividade ?? "site"])));
    }).subscribe((s) => { if (s === "SUBSCRIBED") void c.track({ atividade }); });
    ch.current = c;
    return () => { ch.current = null; void supabase!.removeChannel(c); };
    // o primeiro track usa a atividade do momento; mudanças vão no efeito abaixo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [eu]);
  useEffect(() => { void ch.current?.track({ atividade }); }, [atividade]);
  // gancho de teste visual (mesma ideia do window.__arenaGame): permite simular amigos online sem o Realtime
  const fake = typeof window !== "undefined" ? (window as unknown as { __presenca?: Record<string, Atividade> }).__presenca : undefined;
  return fake ? { ...mapa, ...fake } : mapa;
}
