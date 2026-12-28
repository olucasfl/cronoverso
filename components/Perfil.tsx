"use client";

import Link from "next/link";
import { useState } from "react";
import { PERSONAGENS } from "@/data/personagens";
import titulos from "@/data/titulos.json";
import { supabase, type DadosDaConta } from "@/lib/conta";
import { ordenar, progresso, proximo, type Personagem, type Titulo } from "@/lib/cronoverso";
import { instalar, useInstalacao } from "@/lib/instalar";
import { porFase, recentes } from "@/lib/perfil";
import { enviarPrefs, gravarPrefs, mudarPrefs, temPrefsPendentes, usePrefs } from "@/lib/preferencias";
import { enviarVistos, gravarVistos, temPendencia, useHoje, useVistos, zerarVistos } from "@/lib/progresso";
import { Abas } from "./Abas";
import { Capa, corDaFase } from "./Capa";
import { Dialogo } from "./Dialogo";
import { resumo } from "./resumo";
import { Retrato } from "./Retrato";

const TITULOS = titulos as Titulo[];
const PORID = new Map(TITULOS.map((t) => [t.id, t]));
const SEM_REDE = "Guardado neste aparelho; vai para a conta quando a conexão voltar.";

type Janela = "avatar" | "favorito" | "nome" | "protecao" | "zerar" | null;

export function Perfil({ email, dados }: { email: string; dados: DadosDaConta }) {
  const { vistos } = useVistos();
  const prefs = usePrefs();
  const [aba, setAba] = useState<"progresso" | "preferencias" | "mais">("progresso");
  const [janela, setJanela] = useState<Janela>(null);
  const [aviso, setAviso] = useState("");
  const avatar = PERSONAGENS.find((p) => p.id === dados.avatar) ?? PERSONAGENS[0];
  const favorito = PERSONAGENS.find((p) => p.id === prefs.favorito);
  const fechar = () => setJanela(null);

  async function salvar(novos: DadosDaConta) {
    fechar();
    const { error } = await supabase!.auth.updateUser({ data: novos });
    setAviso(error ? "Não deu para salvar. Tente de novo." : "Salvo.");
  }

  async function mudar(mudanca: Parameters<typeof mudarPrefs>[0]) {
    setAviso((await mudarPrefs(mudanca)) ? "Salvo." : SEM_REDE);
  }

  async function sair() {
    const subiu = (!temPendencia() || (await enviarVistos())) && (!temPrefsPendentes() || (await enviarPrefs()));
    if (!subiu) return setAviso("Sem conexão: saia quando voltar, para não perder o que mudou.");
    await supabase!.auth.signOut();
    gravarVistos([]); // a próxima pessoa neste aparelho começa do zero
    gravarPrefs();
  }

  return (
    <>
      <header className="cabecalho-perfil">
        <button type="button" className="foto" onClick={() => setJanela("avatar")} aria-label="Trocar a foto">
          <Retrato key={avatar.id} personagem={avatar} />
          <span aria-hidden="true">Editar foto</span>
        </button>
        <div>
          <h2>{dados.nome || "Sem nome"}</h2>
          <button type="button" className="mais" onClick={() => setJanela("nome")}>Editar nome</button>
          <p className="meta">{email}</p>
        </div>
      </header>

      <Abas rotulo="Seu perfil" abas={[["progresso", "Progresso"], ["preferencias", "Preferências"], ["mais", "Mais"]]} atual={aba} aoMudar={(a) => { setAba(a); setAviso(""); }} />
      <p role="status" className="meta aviso-perfil">{aviso}</p>

      <div className="painel-aba" key={aba} id="painel" role="tabpanel" aria-labelledby={`aba-${aba}`}>
        {aba === "progresso" && <Progresso />}

        {aba === "preferencias" && (
          <div className="ajustes">
            <fieldset className="ajuste">
              <legend>Ordem em que a trilha abre</legend>
              <div className="modos">
                {([["historia", "História"], ["lancamento", "Lançamento"]] as const).map(([v, nome]) => (
                  <button key={v} type="button" aria-pressed={prefs.ordem === v} onClick={() => mudar({ ordem: v })}>{nome}</button>
                ))}
              </div>
            </fieldset>
            <Chave nome="Histórias opcionais na trilha" texto="Séries paralelas marcadas como “Opcional”. Elas não contam no progresso." ligada={prefs.opcionais} aoMudar={(v) => mudar({ opcionais: v })} />
            <Chave nome="Proteção contra spoiler" texto="Esconde o que você ainda não marcou." ligada={prefs.protecao} aoMudar={(v) => (v ? mudar({ protecao: true }) : setJanela("protecao"))} />
            <Chave nome="Reduzir animações" texto="Desliga transições e efeitos." ligada={prefs.semAnimacao} aoMudar={(v) => mudar({ semAnimacao: v })} />
            <div className="ajuste favorito">
              <div>
                <b>Personagem favorito</b>
                {favorito ? <Link href={`/personagens/${favorito.id}`} className="fonte">{favorito.codinome} →</Link> : <span className="meta">Nenhum escolhido.</span>}
              </div>
              {favorito && <Retrato key={favorito.id} personagem={favorito} />}
              <button type="button" className="mais" onClick={() => setJanela("favorito")}>{favorito ? "Trocar" : "Escolher"}</button>
            </div>
          </div>
        )}

        {aba === "mais" && (
          <>
            <Instalar />
            <ul className="atalhos">
              <li><Link href="/conectar"><b>Conectar a sua IA →</b><span>Pergunte sobre o filme sem levar spoiler.</span></Link></li>
              <li><Link href="/quadrinhos"><b>Guia de quadrinhos →</b><span>Por onde começar a ler.</span></Link></li>
            </ul>
            <div className="acoes-conta">
              <button type="button" className="secundario" disabled={vistos.size === 0} onClick={() => setJanela("zerar")}>Zerar meu progresso</button>
              <button type="button" className="botao" onClick={sair}>Sair</button>
            </div>
          </>
        )}
      </div>

      {(janela === "avatar" || janela === "favorito") && (
        <Dialogo titulo={janela === "avatar" ? "Escolha a sua foto" : "Personagem favorito"} fechar={fechar}>
          <Escolha
            atual={janela === "avatar" ? avatar.id : prefs.favorito}
            escolher={(p) => {
              if (janela === "avatar") return salvar({ avatar: p.id });
              fechar();
              mudar({ favorito: p.id });
            }}
          />
        </Dialogo>
      )}
      {janela === "nome" && (
        <Dialogo titulo="Seu nome" fechar={fechar}>
          <form className="formulario" onSubmit={(e) => { e.preventDefault(); const nome = String(new FormData(e.currentTarget).get("nome")).trim(); if (nome) salvar({ nome }); }}>
            <label>Nome<input name="nome" required maxLength={40} defaultValue={dados.nome} autoComplete="name" data-foco /></label>
            <button type="submit" className="botao">Salvar</button>
          </form>
        </Dialogo>
      )}
      {janela === "protecao" && (
        <Dialogo titulo="Desligar a proteção?" fechar={fechar}>
          <p>Textos, participações surpresa, histórias e trailers passam a aparecer abertos, inclusive do que você ainda não viu.</p>
          <div className="acoes-conta">
            <button type="button" className="botao" data-foco onClick={fechar}>Manter ligada</button>
            <button type="button" className="secundario" onClick={() => { fechar(); mudar({ protecao: false }); }}>Desligar mesmo assim</button>
          </div>
        </Dialogo>
      )}
      {janela === "zerar" && (
        <Dialogo titulo="Zerar o progresso?" fechar={fechar}>
          <p>{vistos.size === 1 ? "A sua marca de visto será apagada" : `As suas ${vistos.size} marcas de visto serão apagadas`} da conta. Não dá para desfazer.</p>
          <div className="acoes-conta">
            <button type="button" className="botao" data-foco onClick={fechar}>Cancelar</button>
            <button type="button" className="secundario" onClick={async () => { fechar(); setAviso((await zerarVistos()) ? "Progresso zerado." : SEM_REDE); }}>Apagar tudo</button>
          </div>
        </Dialogo>
      )}
    </>
  );
}

function Escolha({ atual, escolher }: { atual?: string; escolher: (p: Personagem) => void }) {
  return (
    <div className="avatares">
      {PERSONAGENS.map((p) => (
        <button key={p.id} type="button" aria-label={p.codinome} title={p.codinome} aria-pressed={p.id === atual} onClick={() => escolher(p)}>
          <Retrato personagem={p} />
        </button>
      ))}
    </div>
  );
}

function Chave({ nome, texto, ligada, aoMudar }: { nome: string; texto: string; ligada: boolean; aoMudar: (v: boolean) => void }) {
  return (
    <label className="ajuste chave">
      <span><b>{nome}</b><small>{texto}</small></span>
      <input type="checkbox" role="switch" checked={ligada} onChange={(e) => aoMudar(e.target.checked)} />
    </label>
  );
}

function Progresso() {
  const { vistos } = useVistos();
  const { opcionais, ordem } = usePrefs();
  const hoje = useHoje();
  const dia = hoje || "9999-12-31";
  const geral = progresso(TITULOS, vistos, dia);
  const horas = Math.round(TITULOS.filter((t) => vistos.has(t.id)).reduce((s, t) => s + (t.minutos ?? 0), 0) / 60);
  const seguinte = proximo(ordenar(TITULOS, ordem).filter((t) => opcionais || !t.opcional), vistos, dia);
  const ultimos = recentes([...vistos], 6).flatMap((id) => PORID.get(id) ?? []);

  return (
    <div className="progresso-perfil">
      <ul className="numeros">
        <li><b>{geral.feitos}<small>/{geral.total}</small></b><span>na trilha principal</span></li>
        <li><b>{horas} h</b><span>de filmes vistas</span></li>
        <li><b>{Math.round(geral.minutosRestantes / 60)} h</b><span>de filmes pela frente</span></li>
      </ul>
      {seguinte ? (
        <Link href={`/titulo/${seguinte.id}`} className="continue">
          <Capa titulo={seguinte} />
          <span>
            <small>{vistos.size ? "Continue de onde parou" : "Comece por aqui"}</small>
            <b>{seguinte.titulo}</b>
            <em>{resumo(seguinte)}</em>
          </span>
        </Link>
      ) : (
        <p className="intro">Você está em dia com a trilha.</p>
      )}
      <section>
        <h2>Por fase</h2>
        <ul className="por-fase">
          {porFase(TITULOS, vistos, dia).map((f) => (
            <li key={f.fase} style={{ "--cor": corDaFase(f.fase) } as React.CSSProperties}>
              <b>Fase {f.fase}</b>
              <progress max={f.total} value={f.feitos} aria-label={`Fase ${f.fase}`} />
              <span>{f.feitos === f.total ? "Fase completa" : `${f.feitos} de ${f.total}`}</span>
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h2>Marcados por último</h2>
        {ultimos.length === 0 ? (
          <p className="meta">Nada marcado ainda. Marque um título na trilha e ele aparece aqui.</p>
        ) : (
          <ul className="posteres">
            {ultimos.map((t) => (
              <li key={t.id}>
                <Link href={`/titulo/${t.id}`}><Capa titulo={t} /><b>{t.titulo}</b></Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Instalar() {
  const estado = useInstalacao();
  return (
    <section className="instalar">
      <h2>Instalar o app</h2>
      {estado === "instalado" && <p className="meta">Você já está usando o app instalado.</p>}
      {estado === "pronto" && (
        <>
          <p className="meta">Abre em tela cheia, direto do ícone, e guarda para uso sem internet o que você já abriu.</p>
          <button type="button" className="botao" onClick={instalar}>Instalar</button>
        </>
      )}
      {estado === "ios" && <p className="meta">No iPhone ou iPad: toque em Compartilhar e depois em “Adicionar à Tela de Início”.</p>}
      {estado === "menu" && <p className="meta">Se o seu navegador permitir, a opção de instalar aparece no menu dele.</p>}
    </section>
  );
}
