"use client";
import { useState } from "react";
import type { Difficulty, HeroId } from "@/lib/arena/core/types";
import { DIFFICULTIES } from "@/lib/arena/core/modes";
import { HEROES, HERO_ORDER } from "@/lib/arena/heroes";
import { HeroPhoto } from "./HeroPhoto";
import { Coroa, type SlotView } from "./Lobby3D";

export type Alvo = { tipo: "vazio" } | { tipo: "jogador"; s: SlotView } | { tipo: "bot"; s: SlotView };

export interface Acoes {
  convidar(): void;
  adicionarBot(h: HeroId): void;
  promover(): void;
  trocarTime(): void;
  remover(): void;
  trocarHeroi(h: HeroId): void;
  perfil(): void;
}
interface Props { alvo: Alvo; difficulty: Difficulty; onDifficulty(d: Difficulty): void; podeTime: boolean; temPerfil: boolean; padrao: HeroId; acoes: Acoes; onClose(): void }

function Herois({ valor, onPick }: { valor: HeroId; onPick(h: HeroId): void }) {
  return (
    <div className="ar-bot-heroes" role="radiogroup" aria-label="Herói do bot">
      {HERO_ORDER.map((id) => (
        <button key={id} type="button" role="radio" aria-checked={valor === id} onClick={() => onPick(id)} style={{ ["--cor" as string]: HEROES[id].cor }}>
          <span className="ar-chip-foto"><HeroPhoto hero={id} /></span><b>{HEROES[id].nome}</b>
        </button>
      ))}
    </div>
  );
}
function Dificuldade({ valor, onPick }: { valor: Difficulty; onPick(d: Difficulty): void }) {
  return (
    <div className="ar-mgr-row" role="radiogroup" aria-label="Dificuldade dos bots">
      {DIFFICULTIES.map((x) => <button key={x.id} type="button" role="radio" aria-checked={valor === x.id} title={x.resumo} onClick={() => onPick(x.id)}>{x.nome}</button>)}
    </div>
  );
}

/** Menu de gerenciamento do líder: abre ao clicar numa vaga (vazia, jogador ou bot). */
export function SlotManager({ alvo, difficulty, onDifficulty, podeTime, temPerfil, padrao, acoes, onClose }: Props) {
  const [novo, setNovo] = useState<HeroId>(padrao);
  const [adicionando, setAdicionando] = useState(false);
  const fim = (fn: () => void) => () => { fn(); onClose(); };
  return (
    <div className="ar-drawer-bg" onClick={onClose}>
      <div className="ar-slot-menu ar-mgr" role="dialog" aria-modal="true" aria-label="Gerenciar vaga" onClick={(e) => e.stopPropagation()}>
        {alvo.tipo === "vazio" && (
          <>
            <h2><Coroa className="ar-crown-sm" /> Vaga livre</h2>
            <p className="ar-mgr-sub">Só o líder preenche as vagas.</p>
            {!adicionando ? (
              <>
                <button type="button" onClick={fim(acoes.convidar)}><b>Convidar amigo</b><small>Lista de amigos online, link e código da sala</small></button>
                <button type="button" onClick={() => setAdicionando(true)}><b>Adicionar bot</b><small>Escolha o herói e a dificuldade</small></button>
              </>
            ) : (
              <>
                <Herois valor={novo} onPick={setNovo} />
                <Dificuldade valor={difficulty} onPick={onDifficulty} />
                <p className="ar-mgr-sub">A dificuldade vale para todos os bots da sala.</p>
                <button type="button" onClick={fim(() => acoes.adicionarBot(novo))}><b>Adicionar {HEROES[novo].nome}</b></button>
              </>
            )}
          </>
        )}
        {alvo.tipo === "jogador" && (
          <>
            <h2>{alvo.s.host && <Coroa className="ar-crown-sm" />} {alvo.s.nome}</h2>
            <p className="ar-mgr-sub">{HEROES[alvo.s.hero!].nome}{alvo.s.team === "a" ? " · Time A" : alvo.s.team === "b" ? " · Time B" : ""}</p>
            {!alvo.s.you && <button type="button" onClick={fim(acoes.promover)}><b>Promover a líder</b><small>Passa a coroa e o controle da sala</small></button>}
            {!alvo.s.you && podeTime && <button type="button" onClick={fim(acoes.trocarTime)}><b>Trocar de time</b><small>Move para o {alvo.s.team === "a" ? "Time B" : "Time A"}</small></button>}
            {temPerfil && <button type="button" onClick={fim(acoes.perfil)}><b>Ver perfil</b></button>}
            {!alvo.s.you && <button type="button" className="ar-danger" onClick={fim(acoes.remover)}><b>Remover da sala</b><small>Expulsa o jogador</small></button>}
          </>
        )}
        {alvo.tipo === "bot" && (
          <>
            <h2>{alvo.s.nome}</h2>
            <p className="ar-mgr-sub">Trocar herói</p>
            <Herois valor={alvo.s.hero!} onPick={acoes.trocarHeroi} />
            <p className="ar-mgr-sub">Dificuldade (vale para todos os bots)</p>
            <Dificuldade valor={difficulty} onPick={onDifficulty} />
            {podeTime && <button type="button" onClick={fim(acoes.trocarTime)}><b>Trocar de time</b></button>}
            <button type="button" className="ar-danger" onClick={fim(acoes.remover)}><b>Remover bot</b></button>
          </>
        )}
        <button type="button" onClick={onClose}><b>Fechar</b></button>
      </div>
    </div>
  );
}
