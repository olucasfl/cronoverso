import React from "react";
import { AbsoluteFill, Easing, OffthreadVideo, Sequence, continueRender, delayRender, interpolate, random, staticFile, useCurrentFrame } from "remotion";
import timeline from "./timeline.json";

// ---------- fontes (Saira Condensed, a mesma família do jogo) ----------
const FONT = "'Saira Condensed', sans-serif";
const useFonts = () => {
  const [h] = React.useState(() => delayRender("fontes"));
  React.useEffect(() => {
    Promise.all([600, 700, 800, 900].map((w) => new FontFace("Saira Condensed", `url(${staticFile(`fonts/saira-condensed-latin-${w}-normal.woff2`)})`, { weight: String(w) }).load().then((f) => document.fonts.add(f))))
      .then(() => continueRender(h)).catch(() => continueRender(h));
  }, [h]);
};

const GOLD = "#ffc21a";
const CYAN = "#2fc4ff";
const clamp = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const easeOut = Easing.out(Easing.cubic);

type Seg = { from: number; dur: number; clip: string; src: number; fx?: string; flash?: string; shake?: number; zoom?: [number, number] };

// ---------- uma tomada ----------
const Clip: React.FC<{ s: Seg }> = ({ s }) => {
  const f = useCurrentFrame(); // relativo ao início do segmento
  const fx = s.fx ?? "";
  let scale = 1, tx = 0, ty = 0, clip: string | undefined;
  // zoom punch: entra ampliado e assenta em 9 quadros
  if (fx.includes("punch")) scale *= interpolate(f, [0, 9], [1.22, 1], { ...clamp, easing: easeOut });
  // deriva lenta durante o plano inteiro (empurra a câmera para dentro)
  if (s.zoom) scale *= interpolate(f, [0, s.dur], s.zoom, clamp);
  // screen shake que decai depois do impacto
  if (s.shake) {
    const k = interpolate(f, [0, 14], [1, 0], clamp) * s.shake;
    tx += (random(`sx${s.from}-${f}`) - 0.5) * 2 * 26 * k; ty += (random(`sy${s.from}-${f}`) - 0.5) * 2 * 26 * k;
    scale *= 1 + 0.03 * k;
  }
  // transição diagonal por clip-path (a tomada nova varre a anterior)
  if (fx.includes("diag")) {
    const p = interpolate(f, [0, 11], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
    const x = -30 + p * 160; // borda diagonal que cruza a tela
    clip = `polygon(${x - 30}% 0%, ${x + 30}% 0%, ${x}% 100%, ${x - 60}% 100%)`;
    clip = `polygon(0% 0%, ${x + 18}% 0%, ${x - 18}% 100%, 0% 100%)`;
    clip = p >= 1 ? undefined : `polygon(${100 - (x + 18)}% 0%, 100% 0%, 100% 100%, ${100 - (x - 18)}% 100%)`;
  }
  return (
    <AbsoluteFill style={{ clipPath: clip, background: "#000" }}>
      <AbsoluteFill style={{ transform: `translate(${tx}px, ${ty}px) scale(${scale})` }}>
        <OffthreadVideo src={staticFile(`takes/${s.clip}.mp4`)} startFrom={s.src} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      {fx.includes("diag") && s.dur > 0 && <DiagEdge />}
    </AbsoluteFill>
  );
};

// faixa dourada na borda da varredura diagonal
const DiagEdge: React.FC = () => {
  const f = useCurrentFrame();
  const p = interpolate(f, [0, 11], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });
  if (p >= 1) return null;
  const x = -30 + p * 160;
  return <AbsoluteFill style={{ background: `linear-gradient(105deg, transparent ${100 - (x + 18) - 1.4}%, ${GOLD} ${100 - (x + 18) - 1.4}%, #fff ${100 - (x + 18) + 0.4}%, transparent ${100 - (x + 18) + 0.4}%)`, opacity: 0.95 }} />;
};

// flash de impacto (branco ou dourado) com queda rápida
const Flash: React.FC<{ at: number; color: string; len?: number }> = ({ at, color, len = 7 }) => {
  const f = useCurrentFrame();
  const o = f < at ? 0 : interpolate(f, [at, at + len], [0.95, 0], { ...clamp, easing: Easing.out(Easing.quad) });
  return <AbsoluteFill style={{ background: color, opacity: o, mixBlendMode: "screen", pointerEvents: "none" }} />;
};

// ---------- tipografia ----------
const Letreiro: React.FC<{ text: string; sub?: string; from: number; dur: number; align?: "left" | "center" | "right"; color?: string }> = ({ text, sub, from, dur, align = "left", color = "#fff" }) => {
  const f = useCurrentFrame() - from;
  if (f < 0 || f > dur) return null;
  const words = text.split(" ");
  const out = interpolate(f, [dur - 8, dur], [1, 0], clamp);
  const jx = align === "right" ? "flex-end" : align === "center" ? "center" : "flex-start";
  return (
    <AbsoluteFill style={{ justifyContent: "flex-end", alignItems: jx, padding: "0 130px 130px", opacity: out }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: jx, transform: "skewX(-8deg)" }}>
        {sub && <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: 38, letterSpacing: 14, color: GOLD, marginBottom: 6, opacity: interpolate(f, [4, 14], [0, 1], clamp), transform: `translateX(${interpolate(f, [4, 14], [-40, 0], { ...clamp, easing: easeOut })}px)` }}>{sub}</div>}
        <div style={{ display: "flex", gap: 26, flexWrap: "wrap", justifyContent: jx }}>
          {words.map((w, i) => {
            const d = i * 3;
            const p = interpolate(f, [d, d + 9], [0, 1], { ...clamp, easing: Easing.out(Easing.back(1.8)) });
            return <span key={i} style={{ fontFamily: FONT, fontWeight: 900, fontSize: 118, lineHeight: 1, color, textTransform: "uppercase", display: "inline-block", opacity: interpolate(f, [d, d + 4], [0, 1], clamp), transform: `translateY(${(1 - p) * 70}px) scale(${0.7 + 0.3 * p})`, textShadow: `0 0 34px rgba(0,0,0,.7), 5px 5px 0 ${GOLD}55, 0 6px 0 rgba(0,0,0,.6)` }}>{w}</span>;
          })}
        </div>
        <div style={{ height: 8, marginTop: 14, width: interpolate(f, [6, 22], [0, 520], { ...clamp, easing: easeOut }), background: `linear-gradient(90deg, ${GOLD}, ${CYAN})`, boxShadow: `0 0 24px ${GOLD}` }} />
      </div>
    </AbsoluteFill>
  );
};

const Presenta: React.FC<{ from: number; dur: number }> = ({ from, dur }) => {
  const f = useCurrentFrame() - from;
  if (f < 0 || f > dur) return null;
  const o = interpolate(f, [0, 14, dur - 12, dur], [0, 1, 1, 0], clamp);
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: o }}>
      <div style={{ fontFamily: FONT, fontWeight: 700, fontSize: 56, color: "#fff", letterSpacing: interpolate(f, [0, dur], [34, 22], clamp), textShadow: "0 0 40px rgba(0,0,0,.8)", paddingLeft: 34 }}>CRONOVERSO APRESENTA</div>
      <div style={{ position: "absolute", top: "58%", height: 3, width: interpolate(f, [0, 30], [0, 560], { ...clamp, easing: easeOut }), background: GOLD, boxShadow: `0 0 18px ${GOLD}` }} />
    </AbsoluteFill>
  );
};

const Logo: React.FC<{ from: number; dur: number; end?: boolean }> = ({ from, dur, end }) => {
  const f = useCurrentFrame() - from;
  if (f < 0 || f > dur) return null;
  const p = interpolate(f, [0, 10], [0, 1], { ...clamp, easing: Easing.out(Easing.back(1.4)) });
  const out = end ? 1 : interpolate(f, [dur - 8, dur], [1, 0], clamp);
  const glow = 30 + 14 * Math.sin(f / 5);
  const shine = interpolate(f, [8, 34], [-30, 130], clamp);
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: out }}>
      <div style={{ transform: `scale(${1.7 - 0.7 * p}) skewX(-8deg)`, opacity: interpolate(f, [0, 4], [0, 1], clamp), textAlign: "center" }}>
        <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: 290, lineHeight: 0.86, letterSpacing: 6, color: "#fff", backgroundImage: `linear-gradient(100deg, #fff 0%, #fff ${shine - 12}%, ${GOLD} ${shine}%, #fff ${shine + 12}%, #fff 100%)`, WebkitBackgroundClip: "text", backgroundClip: "text", WebkitTextFillColor: "transparent", filter: `drop-shadow(0 0 ${glow}px ${GOLD}aa) drop-shadow(0 10px 0 rgba(0,0,0,.55))` }}>ARENA</div>
        <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: 150, lineHeight: 1, letterSpacing: 22, color: GOLD, marginTop: 4, textShadow: `0 0 ${glow}px ${GOLD}88, 0 8px 0 rgba(0,0,0,.55)`, transform: `translateX(${interpolate(f, [4, 16], [60, 0], { ...clamp, easing: easeOut })}px)`, opacity: interpolate(f, [4, 12], [0, 1], clamp) }}>DE HERÓIS</div>
      </div>
    </AbsoluteFill>
  );
};

const EndCard: React.FC<{ from: number }> = ({ from }) => {
  const f = useCurrentFrame() - from;
  if (f < 0) return null;
  const dim = interpolate(f, [0, 12], [0, 0.72], clamp);
  const p = interpolate(f, [0, 12], [0, 1], { ...clamp, easing: Easing.out(Easing.back(1.3)) });
  const cta = interpolate(f, [16, 28], [0, 1], { ...clamp, easing: easeOut });
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at center, rgba(4,8,18,${dim * 0.85}) 0%, rgba(2,4,10,${dim}) 100%)` }} />
      <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
        <div style={{ transform: `scale(${0.85 + 0.15 * p}) skewX(-8deg)`, opacity: p, textAlign: "center" }}>
          <div style={{ fontFamily: FONT, fontWeight: 900, fontSize: 200, lineHeight: 0.9, letterSpacing: 8, color: "#fff", filter: `drop-shadow(0 0 30px ${GOLD}88) drop-shadow(0 8px 0 rgba(0,0,0,.6))` }}>ARENA DE <span style={{ color: GOLD }}>HERÓIS</span></div>
          <div style={{ height: 6, margin: "26px auto 26px", width: 760 * cta, background: `linear-gradient(90deg, ${GOLD}, ${CYAN})`, boxShadow: `0 0 22px ${GOLD}` }} />
          <div style={{ fontFamily: FONT, fontWeight: 800, fontSize: 72, letterSpacing: 12, color: "#fff", opacity: cta, transform: `translateY(${(1 - cta) * 24}px)` }}>JOGUE AGORA NO <span style={{ color: CYAN }}>CRONOVERSO</span></div>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const Vignette: React.FC = () => (
  <AbsoluteFill style={{ background: "radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,.55) 100%)", pointerEvents: "none" }} />
);

export const Trailer: React.FC = () => {
  useFonts();
  const f = useCurrentFrame();
  const T = timeline as unknown as { segments: Seg[]; flashes: { f: number; color: string; len?: number }[]; titles: any[]; frames: number };
  const fadeIn = interpolate(f, [0, 24], [1, 0], clamp);
  const fadeOut = interpolate(f, [T.frames - 10, T.frames], [0, 1], clamp);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {T.segments.map((s, i) => {
        const lead = s.fx?.includes("diag") ? 0 : 0;
        return <Sequence key={i} from={s.from - lead} durationInFrames={s.dur + lead}><Clip s={s} /></Sequence>;
      })}
      <Vignette />
      {T.flashes.map((fl, i) => <Flash key={i} at={fl.f} color={fl.color} len={fl.len} />)}
      {T.titles.map((t, i) => t.kind === "presenta" ? <Presenta key={i} from={t.from} dur={t.dur} /> : t.kind === "logo" ? <Logo key={i} from={t.from} dur={t.dur} /> : t.kind === "end" ? <EndCard key={i} from={t.from} /> : <Letreiro key={i} text={t.text} sub={t.sub} from={t.from} dur={t.dur} align={t.align} />)}
      <AbsoluteFill style={{ background: "#000", opacity: Math.max(fadeIn, fadeOut), pointerEvents: "none" }} />
    </AbsoluteFill>
  );
};
