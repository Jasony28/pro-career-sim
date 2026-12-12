import { useEffect, useRef } from 'react';
import type { PitchStateId, Position, WeatherId } from '../../store/types';
import type { LiveMatch } from '../../engine/matchEngine';
import type { AmbientFrame, PitchReplay, PitchScene, Pt, ReplayOutcome } from '../../engine/pitch2d';
import { ambientFrame } from '../../engine/pitch2d';

// ============================================================================
// Terrain tactique 2D sur Canvas : pions animés, ballon, zones de tir,
// lignes de passe, pression défensive, météo et état de la pelouse.
// ============================================================================

interface Props {
  match: LiveMatch;
  position: Position;
  /** Option survolée (aperçu de la cible). */
  highlight: string | null;
  myColor: string;
  oppColor: string;
}

interface TokenState {
  x: number;
  y: number;
  team: 'me' | 'opp';
  label: string;
  hero: boolean;
  keeper: boolean;
}

interface Particle {
  x: number;
  y: number;
  speed: number;
  size: number;
}

interface PlaybackState {
  replay: PitchReplay;
  index: number;
  segStart: number;
  fromBall: Pt;
  fromTokens: Record<string, Pt>;
  holdUntil: number;
}

const ASPECT = 68 / 105;
const AMBIENT_STEP_MS = 1500;

function easeInOut(t: number): number {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function bezier(from: Pt, to: Pt, curve: number, t: number): Pt {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const cx = mx - dy * curve * 0.35;
  const cy = my + dx * curve * 0.35;
  const u = 1 - t;
  return { x: u * u * from.x + 2 * u * t * cx + t * t * to.x, y: u * u * from.y + 2 * u * t * cy + t * t * to.y };
}

function riskColor(risk: number): string {
  if (risk < 0.35) return '#34d399';
  if (risk < 0.65) return '#fbbf24';
  return '#f87171';
}

function qualityColor(q: number): [number, number, number] {
  if (q >= 0.3) return [52, 211, 153];
  if (q >= 0.1) return [251, 191, 36];
  return [248, 113, 113];
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = Number.parseInt(full.slice(0, 6), 16);
  if (Number.isNaN(n)) return [148, 163, 184];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** Couleur lisible du texte sur une pastille. */
function textOn(hex: string): string {
  const [r, g, b] = hexToRgb(hex);
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#0f172a' : '#f8fafc';
}

const OUTCOME_LABEL: Record<ReplayOutcome, { text: string; color: string }> = {
  goal_for: { text: 'BUT !', color: '#34d399' },
  goal_against: { text: 'BUT ADVERSE', color: '#f87171' },
  success: { text: 'RÉUSSI', color: '#38bdf8' },
  fail: { text: 'RATÉ', color: '#fbbf24' },
};

export function TacticalPitch({ match, position, highlight, myColor, oppColor }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const live = useRef({ match, position, highlight, myColor, oppColor });
  live.current = { match, position, highlight, myColor, oppColor };

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const reduceMotion = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let W = 0;
    let H = 0;
    const resize = (): void => {
      W = Math.max(200, wrap.clientWidth);
      H = Math.round(W * 0.94 * ASPECT + W * 0.06);
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = '100%';
      canvas.style.height = `${H}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(wrap);

    const tokens = new Map<string, TokenState>();
    const ball = { x: 0.5, y: 0.5, z: 0 };
    let ambient: AmbientFrame | null = null;
    let ambientStep = 0;
    let lastAmbient = 0;
    let lastReplayId = live.current.match.replay?.id ?? 0;
    let playback: PlaybackState | null = null;
    let particles: Particle[] = [];
    let particleKind: WeatherId | null = null;

    // Géométrie : le terrain occupe la zone intérieure (marge pour les buts).
    const padX = (): number => W * 0.03;
    const padY = (): number => W * 0.03;
    const fieldW = (): number => W - padX() * 2;
    const fieldH = (): number => H - padY() * 2;
    const px = (x: number): number => padX() + x * fieldW();
    const py = (y: number): number => padY() + y * fieldH();
    const meter = (): number => fieldW() / 105;

    const setTargets = (list: Array<{ id: string; x: number; y: number; team: 'me' | 'opp'; label: string; hero: boolean; keeper: boolean }>, rate: number): void => {
      for (const t of list) {
        const cur = tokens.get(t.id);
        if (!cur) tokens.set(t.id, { ...t });
        else {
          cur.x = lerp(cur.x, t.x, rate);
          cur.y = lerp(cur.y, t.y, rate);
          cur.label = t.label;
          cur.hero = t.hero;
          cur.keeper = t.keeper;
          cur.team = t.team;
        }
      }
    };

    const snapshot = (): Record<string, Pt> => {
      const out: Record<string, Pt> = {};
      tokens.forEach((t, id) => {
        out[id] = { x: t.x, y: t.y };
      });
      return out;
    };

    const ensureParticles = (weather: WeatherId): void => {
      if (particleKind === weather) return;
      particleKind = weather;
      const count = reduceMotion ? 0 : weather === 'heavy_rain' ? 140 : weather === 'snow' ? 90 : weather === 'wind' ? 26 : 0;
      particles = Array.from({ length: count }, () => ({ x: Math.random(), y: Math.random(), speed: 0.4 + Math.random() * 0.8, size: 0.5 + Math.random() }));
    };

    const update = (now: number, dt: number): void => {
      const { match: m, position: pos } = live.current;
      ensureParticles(m.conditions.weather);

      // Nouvelle action décisive à rejouer
      if (m.replay && m.replay.id !== lastReplayId) {
        lastReplayId = m.replay.id;
        if (m.replay.segments.length > 0) {
          setTargets(m.replay.scene.tokens, 1);
          ball.x = m.replay.scene.ball.x;
          ball.y = m.replay.scene.ball.y;
          ball.z = 0;
          playback = { replay: m.replay, index: 0, segStart: now, fromBall: { x: ball.x, y: ball.y }, fromTokens: snapshot(), holdUntil: 0 };
        }
      }

      if (playback) {
        const seg = playback.replay.segments[playback.index];
        if (seg) {
          const p = reduceMotion ? 1 : Math.min(1, (now - playback.segStart) / seg.duration);
          const e = easeInOut(p);
          const b = bezier(playback.fromBall, seg.ball, seg.curve, e);
          ball.x = b.x;
          ball.y = b.y;
          ball.z = seg.lift * 4 * e * (1 - e);
          for (const [id, target] of Object.entries(seg.moves)) {
            const t = tokens.get(id);
            const from = playback.fromTokens[id];
            if (t && from) {
              t.x = lerp(from.x, target.x, e);
              t.y = lerp(from.y, target.y, e);
            }
          }
          if (p >= 1) {
            playback.index++;
            playback.segStart = now;
            playback.fromBall = { x: ball.x, y: ball.y };
            playback.fromTokens = snapshot();
            if (playback.index >= playback.replay.segments.length) playback.holdUntil = now + 1100;
          }
        } else if (now >= playback.holdUntil) {
          playback = null;
        }
        return;
      }

      const scene = m.pending?.scene ?? null;
      if (scene) {
        setTargets(scene.tokens, Math.min(1, dt * 6));
        ball.x = lerp(ball.x, scene.ball.x, Math.min(1, dt * 8));
        ball.y = lerp(ball.y, scene.ball.y, Math.min(1, dt * 8));
        ball.z = 0;
        return;
      }

      // Jeu courant : le bloc vit avec la possession et le momentum
      if (!ambient || now - lastAmbient > AMBIENT_STEP_MS) {
        ambientStep++;
        lastAmbient = now;
        ambient = ambientFrame({ minute: m.minute, possession: m.possession, momentum: m.momentum, position: pos, onPitch: m.onPitch, seed: m.visualSeed, step: ambientStep });
      }
      setTargets(ambient.tokens, Math.min(1, dt * 1.6));
      const carrier = tokens.get(ambient.carrierId);
      const target = carrier ? { x: carrier.x + (carrier.team === 'me' ? 0.008 : -0.008), y: carrier.y } : ambient.ball;
      ball.x = lerp(ball.x, target.x, Math.min(1, dt * 3.5));
      ball.y = lerp(ball.y, target.y, Math.min(1, dt * 3.5));
      ball.z = Math.max(0, ball.z - dt);
    };

    // ------------------------------------------------------------------ Dessin
    const drawPitch = (pitch: PitchStateId): void => {
      const fw = fieldW();
      const fh = fieldH();
      ctx.fillStyle = '#0b3d1f';
      ctx.fillRect(0, 0, W, H);
      const stripes = 14;
      for (let i = 0; i < stripes; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#166534' : '#15803d';
        ctx.fillRect(px(i / stripes), padY(), fw / stripes + 0.5, fh);
      }
      // État de la pelouse
      if (pitch === 'dry') {
        ctx.fillStyle = 'rgba(234, 179, 8, 0.12)';
        ctx.fillRect(padX(), padY(), fw, fh);
      }
      if (pitch === 'worn' || pitch === 'waterlogged' || pitch === 'frozen') {
        const patches: Array<[number, number, number]> = [
          [0.06, 0.5, 0.06],
          [0.94, 0.5, 0.06],
          [0.5, 0.5, 0.05],
          [0.3, 0.35, 0.035],
          [0.7, 0.62, 0.04],
          [0.18, 0.7, 0.03],
          [0.82, 0.3, 0.03],
        ];
        const color = pitch === 'worn' ? 'rgba(120, 83, 45, 0.45)' : pitch === 'waterlogged' ? 'rgba(56, 120, 160, 0.4)' : 'rgba(226, 232, 240, 0.35)';
        ctx.fillStyle = color;
        for (const [x, y, r] of patches) {
          ctx.beginPath();
          ctx.ellipse(px(x), py(y), r * fw, r * fw * 0.6, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (pitch === 'frozen') {
        ctx.fillStyle = 'rgba(241, 245, 249, 0.16)';
        ctx.fillRect(padX(), padY(), fw, fh);
      }

      const m = meter();
      ctx.strokeStyle = 'rgba(240, 253, 244, 0.75)';
      ctx.lineWidth = Math.max(1, W / 500);
      ctx.strokeRect(padX(), padY(), fw, fh);
      ctx.beginPath();
      ctx.moveTo(px(0.5), padY());
      ctx.lineTo(px(0.5), padY() + fh);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(px(0.5), py(0.5), 9.15 * m, 0, Math.PI * 2);
      ctx.stroke();
      for (const side of [0, 1] as const) {
        const dir = side === 0 ? 1 : -1;
        const x0 = side === 0 ? padX() : padX() + fw;
        // Surface de réparation, surface de but, point de penalty, arc, but
        ctx.strokeRect(side === 0 ? x0 : x0 - 16.5 * m, py(0.5) - 20.16 * m, 16.5 * m, 40.32 * m);
        ctx.strokeRect(side === 0 ? x0 : x0 - 5.5 * m, py(0.5) - 9.16 * m, 5.5 * m, 18.32 * m);
        ctx.beginPath();
        ctx.arc(x0 + dir * 11 * m, py(0.5), Math.max(1.2, m * 0.3), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(240, 253, 244, 0.8)';
        ctx.fill();
        ctx.beginPath();
        const start = side === 0 ? -0.93 : Math.PI - 0.93;
        ctx.arc(x0 + dir * 11 * m, py(0.5), 9.15 * m, start, start + 1.86);
        ctx.stroke();
        ctx.fillStyle = 'rgba(248, 250, 252, 0.25)';
        ctx.fillRect(side === 0 ? x0 - 2 * m : x0, py(0.5) - 3.66 * m, 2 * m, 7.32 * m);
        ctx.strokeRect(side === 0 ? x0 - 2 * m : x0, py(0.5) - 3.66 * m, 2 * m, 7.32 * m);
      }
    };

    const drawSceneOverlays = (scene: PitchScene, highlight: string | null, now: number): void => {
      const m = meter();
      // Zones de tir (xG)
      for (const z of scene.shotZones) {
        const [r, g, b] = qualityColor(z.quality);
        const grad = ctx.createRadialGradient(px(z.x), py(z.y), 0, px(z.x), py(z.y), z.r * m * 1.6);
        grad.addColorStop(0, `rgba(${r}, ${g}, ${b}, 0.42)`);
        grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(px(z.x), py(z.y), z.r * m * 1.6, 0, Math.PI * 2);
        ctx.fill();
        if (W >= 420) {
          ctx.fillStyle = 'rgba(240, 253, 244, 0.85)';
          ctx.font = `600 ${Math.max(9, W / 70)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(`${Math.round(z.quality * 100)}%`, px(z.x), py(z.y) + 3);
        }
      }
      // Danger adverse (scènes défensives)
      if ((scene.focus === 'defense' || scene.focus === 'keeper') && scene.carrierId) {
        const c = tokens.get(scene.carrierId);
        if (c) {
          ctx.fillStyle = 'rgba(248, 113, 113, 0.16)';
          ctx.beginPath();
          ctx.moveTo(px(c.x), py(c.y));
          ctx.lineTo(px(0), py(0.5) - 3.66 * m);
          ctx.lineTo(px(0), py(0.5) + 3.66 * m);
          ctx.closePath();
          ctx.fill();
        }
      }
      // Lignes de passe
      const carrier = scene.carrierId ? tokens.get(scene.carrierId) : undefined;
      if (carrier) {
        for (const lane of scene.passLanes) {
          const mate = tokens.get(lane.toId);
          if (!mate) continue;
          ctx.strokeStyle = riskColor(lane.risk);
          ctx.globalAlpha = 0.85;
          ctx.setLineDash([6, 5]);
          ctx.lineWidth = Math.max(1.5, W / 320);
          ctx.beginPath();
          ctx.moveTo(px(carrier.x), py(carrier.y));
          ctx.lineTo(px(mate.x), py(mate.y));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.globalAlpha = 1;
          if (W >= 380) {
            const mx = (px(carrier.x) + px(mate.x)) / 2;
            const my = (py(carrier.y) + py(mate.y)) / 2;
            ctx.fillStyle = 'rgba(15, 23, 42, 0.75)';
            ctx.fillRect(mx - 16, my - 8, 32, 14);
            ctx.fillStyle = riskColor(lane.risk);
            ctx.font = `700 ${Math.max(9, W / 80)}px system-ui, sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillText(`${Math.round(lane.risk * 100)}%`, mx, my + 3);
          }
        }
      }
      // Pression défensive autour du joueur
      const hero = [...tokens.values()].find((t) => t.hero);
      if (hero) {
        const pulse = reduceMotion ? 0 : Math.sin(now / 250) * 0.08;
        const pr = scene.pressure / 100;
        const col = pr >= 0.66 ? '248, 113, 113' : pr >= 0.33 ? '251, 191, 36' : '52, 211, 153';
        ctx.strokeStyle = `rgba(${col}, ${0.55 + pulse})`;
        ctx.fillStyle = `rgba(${col}, ${0.08 + pr * 0.12})`;
        ctx.lineWidth = Math.max(1.5, W / 300);
        ctx.beginPath();
        ctx.arc(px(hero.x), py(hero.y), 7 * m, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = 'rgba(248, 113, 113, 0.7)';
        ctx.lineWidth = 1;
        for (const id of scene.pressers) {
          const t = tokens.get(id);
          if (!t || id === scene.carrierId) continue;
          ctx.beginPath();
          ctx.moveTo(px(t.x), py(t.y));
          ctx.lineTo(px(hero.x), py(hero.y));
          ctx.stroke();
        }
      }
      // Aperçu de l'option survolée
      if (highlight) {
        const key = scene.targets[highlight] ? highlight : Object.keys(scene.targets).find((k) => k.startsWith(`${highlight}:`));
        const target = key ? scene.targets[key] : undefined;
        if (target) {
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = Math.max(2, W / 260);
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.moveTo(px(scene.ball.x), py(scene.ball.y));
          ctx.lineTo(px(target.x), py(target.y));
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.arc(px(target.x), py(target.y), Math.max(5, m * 1.6), 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    };

    const drawTokens = (colors: { me: string; opp: string }): void => {
      const r = Math.max(5, W / 90);
      const ordered = [...tokens.entries()].sort((a, b) => Number(a[1].hero) - Number(b[1].hero));
      for (const [, t] of ordered) {
        const base = t.team === 'me' ? colors.me : colors.opp;
        const fill = t.keeper ? (t.team === 'me' ? '#facc15' : '#a78bfa') : base;
        const radius = t.hero ? r * 1.35 : r;
        ctx.beginPath();
        ctx.arc(px(t.x), py(t.y) + radius * 0.25, radius, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(px(t.x), py(t.y), radius, 0, Math.PI * 2);
        ctx.fillStyle = fill;
        ctx.fill();
        ctx.lineWidth = t.hero ? Math.max(2.5, W / 220) : 1.2;
        ctx.strokeStyle = t.hero ? '#fde047' : 'rgba(15, 23, 42, 0.8)';
        ctx.stroke();
        if (t.team === 'me' && t.label && r >= 6.5) {
          ctx.fillStyle = textOn(fill);
          ctx.font = `700 ${Math.max(7, radius * 0.75)}px system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(t.label, px(t.x), py(t.y) + radius * 0.3);
        }
      }
    };

    const drawBall = (): void => {
      const r = Math.max(3, W / 170);
      const lift = ball.z * H * 0.08;
      ctx.beginPath();
      ctx.ellipse(px(ball.x), py(ball.y) + r * 0.4, r * (1 + ball.z * 0.4), r * 0.55, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(px(ball.x), py(ball.y) - lift, r * (1 + ball.z * 0.5), 0, Math.PI * 2);
      ctx.fillStyle = live.current.match.conditions.weather === 'snow' ? '#fb923c' : '#f8fafc';
      ctx.fill();
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#0f172a';
      ctx.stroke();
    };

    const drawWeather = (weather: WeatherId, dt: number, now: number): void => {
      if (weather === 'heatwave') {
        const a = 0.1 + (reduceMotion ? 0 : Math.sin(now / 600) * 0.03);
        ctx.fillStyle = `rgba(251, 146, 60, ${a})`;
        ctx.fillRect(0, 0, W, H);
        return;
      }
      if (weather === 'cloudy') {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.12)';
        ctx.fillRect(0, 0, W, H);
        return;
      }
      if (particles.length === 0) return;
      for (const p of particles) {
        if (weather === 'heavy_rain') {
          p.y += p.speed * dt * 1.6;
          p.x += p.speed * dt * 0.25;
          if (p.y > 1) {
            p.y = 0;
            p.x = Math.random();
          }
          if (p.x > 1) p.x = 0;
          ctx.strokeStyle = 'rgba(191, 219, 254, 0.45)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x * W, p.y * H);
          ctx.lineTo(p.x * W + 3, p.y * H + 10 * p.size);
          ctx.stroke();
        } else if (weather === 'snow') {
          p.y += p.speed * dt * 0.18;
          p.x += Math.sin(now / 900 + p.size * 7) * dt * 0.03;
          if (p.y > 1) {
            p.y = 0;
            p.x = Math.random();
          }
          ctx.fillStyle = 'rgba(248, 250, 252, 0.85)';
          ctx.beginPath();
          ctx.arc(p.x * W, p.y * H, 1.2 + p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (weather === 'wind') {
          p.x += p.speed * dt * 0.9;
          if (p.x > 1.1) {
            p.x = -0.1;
            p.y = Math.random();
          }
          ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x * W, p.y * H);
          ctx.lineTo(p.x * W + 26 * p.size, p.y * H);
          ctx.stroke();
        }
      }
    };

    const drawOutcome = (): void => {
      if (!playback || playback.index < playback.replay.segments.length - 1) return;
      const label = OUTCOME_LABEL[playback.replay.outcome];
      const size = Math.max(18, W / 16);
      ctx.font = `900 ${size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.strokeText(label.text, W / 2, H * 0.18 + size / 2);
      ctx.fillStyle = label.color;
      ctx.fillText(label.text, W / 2, H * 0.18 + size / 2);
    };

    let raf = 0;
    let last = performance.now();
    const loop = (now: number): void => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      update(now, dt);
      const { match: m, highlight, myColor: mc, oppColor: oc } = live.current;
      ctx.clearRect(0, 0, W, H);
      drawPitch(m.conditions.pitch);
      const scene = !playback ? (m.pending?.scene ?? null) : null;
      if (scene) drawSceneOverlays(scene, highlight, now);
      drawTokens({ me: mc, opp: oc });
      drawBall();
      drawWeather(m.conditions.weather, dt, now);
      drawOutcome();
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  const scene = match.pending?.scene ?? null;
  const label = scene
    ? `Terrain tactique : ${match.pending?.title ?? ''}. Pression ${scene.pressure} sur 100${scene.passLanes.length > 0 ? `, ${scene.passLanes.length} lignes de passe` : ''}.`
    : 'Terrain tactique en direct';

  return (
    <div ref={wrapRef} className="w-full min-w-0 overflow-hidden">
      <canvas ref={canvasRef} className="block w-full rounded-xl" role="img" aria-label={label} />
    </div>
  );
}
