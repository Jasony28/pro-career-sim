import { useEffect, useMemo, useState } from 'react';
import type { CSSProperties } from 'react';

// ============================================================================
// Intro « Destin de Légende » : le stade s'allume, le ballon arrive, le logo
// éclate. 10 s obligatoires au tout premier lancement, puis 3 s passables.
// Animation 100 % CSS : légère, nette sur tous les écrans, hors-ligne.
// ============================================================================

const SEEN_KEY = 'pro-career-sim:intro-v1';
const TITLE = 'Destin de Légende';
const LINES = ['Destin de', 'Légende'];

/** Délai (--t) et durée (--d) d'une animation, exprimés pour la version longue. */
const at = (t: number, d: number, extra?: CSSProperties): CSSProperties => ({ '--t': `${t}s`, '--d': `${d}s`, ...extra }) as CSSProperties;

const MASTS = [
  { left: '6%', tilt: -28, t: 0.5 },
  { left: '27%', tilt: -12, t: 1.1 },
  { left: '73%', tilt: 12, t: 1.7 },
  { left: '94%', tilt: 28, t: 2.3 },
];

function Ball({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="intro-ball-g" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="70%" stopColor="#e2e8f0" />
          <stop offset="100%" stopColor="#64748b" />
        </radialGradient>
      </defs>
      <circle cx="50" cy="50" r="47" fill="url(#intro-ball-g)" stroke="#0f172a" strokeWidth="2" />
      <polygon points="50,30 66,42 60,61 40,61 34,42" fill="#0f172a" />
      <path d="M50 30 L50 4 M66 42 L90 33 M60 61 L75 85 M40 61 L25 85 M34 42 L10 33" stroke="#0f172a" strokeWidth="3" fill="none" />
    </svg>
  );
}

export function IntroSplash({ onDone }: { onDone: () => void }) {
  const [first] = useState(() => localStorage.getItem(SEEN_KEY) === null);
  const k = first ? 1 : 0.3;
  const total = 10 * k * 1000;

  const flashes = useMemo(
    () => Array.from({ length: 26 }, (_, i) => ({ left: `${(i * 37) % 100}%`, top: `${8 + ((i * 53) % 70)}%`, delay: `${((i * 0.37) % 2.4).toFixed(2)}s` })),
    [],
  );

  useEffect(() => {
    // Vibration seulement si permise (après un premier contact avec l'écran).
    const vib = window.setTimeout(() => {
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(35);
    }, 6.2 * k * 1000);
    const end = window.setTimeout(() => {
      localStorage.setItem(SEEN_KEY, '1');
      onDone();
    }, total);
    return () => {
      window.clearTimeout(vib);
      window.clearTimeout(end);
    };
  }, [k, total, onDone]);

  const skip = (): void => {
    if (first) return;
    localStorage.setItem(SEEN_KEY, '1');
    onDone();
  };

  return (
    <div
      className="intro intro-anim fixed inset-0 z-[200] select-none overflow-hidden bg-[#020617]"
      style={{ '--k': k, animationName: 'intro-fade-out', ...at(9.3, 0.7) } as CSSProperties}
      onClick={skip}
      role="presentation"
    >
      {/* Ciel */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,#0b2a4a_0%,#020617_65%)]" />

      {/* Projecteurs */}
      {MASTS.map((m) => (
        <div key={m.left} className="absolute top-[10%]" style={{ left: m.left }}>
          <div className="intro-anim relative -translate-x-1/2" style={{ animationName: 'intro-light', ...at(m.t, 0.9) }}>
            <div className="h-3 w-10 rounded-sm bg-amber-50 shadow-[0_0_30px_12px_rgba(255,244,200,0.75)]" />
            <div
              className="pointer-events-none absolute left-1/2 top-2 h-[85vh] w-[46vw] origin-top -translate-x-1/2 opacity-60 mix-blend-screen blur-[3px]"
              style={{
                transform: `translateX(-50%) rotate(${m.tilt}deg)`,
                background: 'linear-gradient(to bottom, rgba(255,248,220,0.55), rgba(255,248,220,0.08) 70%, transparent)',
                clipPath: 'polygon(47% 0, 53% 0, 100% 100%, 0 100%)',
              }}
            />
          </div>
          <div className="mx-auto h-[30vh] w-1 -translate-x-1/2 bg-gradient-to-b from-slate-600 to-transparent" />
        </div>
      ))}

      {/* Tribunes et flashs du public */}
      <div className="intro-anim absolute inset-x-0 bottom-[28%] h-[22%]" style={{ animationName: 'intro-fade-in', ...at(2.4, 1) }}>
        <div className="absolute inset-0 rounded-t-[50%] bg-gradient-to-b from-slate-800 to-slate-950" />
        {flashes.map((f, i) => (
          <span
            key={i}
            className="absolute h-1 w-1 rounded-full bg-white"
            style={{ left: f.left, top: f.top, animation: `intro-crowd 1.6s ease-in-out ${f.delay} infinite` }}
          />
        ))}
      </div>

      {/* Pelouse */}
      <div className="absolute inset-x-[-20%] bottom-[-8%] h-[42%]">
        <div
          className="intro-anim h-full w-full rounded-t-[40%] border-t-2 border-white/40 bg-[repeating-linear-gradient(90deg,#166534_0_8%,#15803d_8%_16%)]"
          style={{ animationName: 'intro-pitch', ...at(2.8, 1.2) }}
        >
          <div className="absolute left-1/2 top-[18%] h-[55%] w-[18%] -translate-x-1/2 rounded-full border-2 border-white/50" />
          <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-white/40" />
        </div>
      </div>

      {/* Ballon */}
      <div className="absolute bottom-[22%] left-1/2 -ml-8">
        <div className="intro-anim h-16 w-16" style={{ animationName: 'intro-ball', ...at(3.6, 2.7) }}>
          <Ball className="h-full w-full drop-shadow-[0_8px_12px_rgba(0,0,0,0.6)]" />
        </div>
      </div>

      {/* Éclat */}
      <div className="intro-anim pointer-events-none absolute inset-0 bg-amber-50" style={{ animationName: 'intro-flash', ...at(6.2, 0.9) }} />

      {/* Logo et titre */}
      <div className="absolute inset-0 flex flex-col items-center justify-center px-6 pb-[18vh] text-center">
        <div className="absolute h-[60vmin] w-[60vmin] rounded-full bg-amber-400/10 blur-3xl" />
        <img
          src={`${import.meta.env.BASE_URL}icons/icon.svg`}
          alt=""
          className="intro-anim relative h-24 w-24 drop-shadow-[0_0_30px_rgba(251,191,36,0.5)] sm:h-28 sm:w-28"
          style={{ animationName: 'intro-logo', ...at(6.3, 1) }}
        />
        <h1 className="relative mt-5 text-[13vw] font-black leading-[1.05] tracking-tight drop-shadow-[0_4px_18px_rgba(0,0,0,0.8)] sm:text-7xl" aria-label={TITLE}>
          {LINES.map((line, li) => (
            <span key={line} className="block whitespace-nowrap">
              {line.split('').map((ch, ci) => {
                const i = li * 10 + ci;
                return (
                  <span
                    key={ci}
                    className="intro-anim intro-gold inline-block"
                    style={{
                      animationName: 'intro-letter, intro-shine',
                      animationDuration: 'calc(var(--k) * 0.6s), calc(var(--k) * 1.6s)',
                      animationDelay: `calc(var(--k) * ${(6.7 + i * 0.05).toFixed(2)}s), calc(var(--k) * 8s)`,
                    }}
                  >
                    {ch === ' ' ? '\u00a0' : ch}
                  </span>
                );
              })}
            </span>
          ))}
        </h1>
        <p className="intro-anim relative mt-4 text-xs font-semibold uppercase tracking-[0.25em] text-amber-100/85 sm:text-base" style={{ animationName: 'intro-rise', ...at(8.2, 0.8) }}>
          De 16 à 40 ans, écris ta légende
        </p>
      </div>

      {!first && (
        <p className="absolute inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+20px)] animate-pulse text-center text-xs text-slate-400">Touche l'écran pour passer</p>
      )}
    </div>
  );
}
