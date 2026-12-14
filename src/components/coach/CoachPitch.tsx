import { formationCoords } from '../../data/coach';

export interface PitchToken {
  id: string;
  /** Texte dans le pion (GEN, numéro, poste). */
  label: string;
  /** Nom sous le pion. */
  name?: string;
  /** Anneau coloré (condition physique). */
  ring?: string;
  /** Petit marqueur (capitaine, blessé, carton). */
  mark?: string;
  dim?: boolean;
  warn?: boolean;
}

interface Props {
  formation: string;
  /** Pions de ton équipe dans l'ordre des postes du système. */
  tokens: PitchToken[];
  myColor: string;
  oppColor?: string;
  /** Système adverse (match) : affiche l'adversaire. */
  oppFormation?: string;
  oppCount?: number;
  /** Ballon (x : 0 = ton but → 1 = but adverse). */
  ball?: { x: number; y: number } | null;
  vertical?: boolean;
  selected?: number | null;
  onSelect?: (index: number) => void;
  /** Coloration de l'action (but, occasion). */
  flash?: 'me' | 'opp' | null;
}

const L = 105;
const W = 68;

function textOn(hex: string): string {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const r = parseInt(v.slice(0, 2), 16) || 0;
  const g = parseInt(v.slice(2, 4), 16) || 0;
  const b = parseInt(v.slice(4, 6), 16) || 0;
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#0f172a' : '#f8fafc';
}

/** Terrain 2D en SVG : composition (vertical) ou match en direct (horizontal). */
export function CoachPitch({ formation, tokens, myColor, oppColor = '#e2e8f0', oppFormation, oppCount = 11, ball, vertical, selected, onSelect, flash }: Props) {
  const coords = formationCoords(formation);
  const shift = ball ? (ball.x - 0.5) * 0.16 : 0;
  // (x, y) du modèle → coordonnées SVG
  const pt = (x: number, y: number): [number, number] => (vertical ? [y * W, (1 - x) * L] : [x * L, y * W]);
  const vw = vertical ? W : L;
  const clampX = (x: number): number => Math.min(0.96, Math.max(0.045, x));
  const vh = vertical ? L : W;
  const oppCoords = oppFormation ? formationCoords(oppFormation).slice(0, oppCount) : [];
  const myText = textOn(myColor);
  const oppText = textOn(oppColor);
  const r = vertical ? 4.2 : 2.9;
  const fs = vertical ? 3.2 : 2.3;

  const line = 'rgba(255,255,255,0.55)';
  const box = (atStart: boolean) => {
    const depth = 16.5;
    const width = 40.3;
    const six = 5.5;
    const sixW = 18.3;
    const x0 = atStart ? 0 : L - depth;
    const s0 = atStart ? 0 : L - six;
    if (vertical) {
      const yTop = atStart ? L - depth : 0;
      const ySix = atStart ? L - six : 0;
      return (
        <>
          <rect x={(W - width) / 2} y={yTop} width={width} height={depth} fill="none" stroke={line} strokeWidth={0.35} />
          <rect x={(W - sixW) / 2} y={ySix} width={sixW} height={six} fill="none" stroke={line} strokeWidth={0.35} />
          <rect x={(W - 7.3) / 2} y={atStart ? L : -1.6} width={7.3} height={1.6} fill="rgba(255,255,255,0.25)" stroke={line} strokeWidth={0.3} />
        </>
      );
    }
    return (
      <>
        <rect x={x0} y={(W - width) / 2} width={depth} height={width} fill="none" stroke={line} strokeWidth={0.35} />
        <rect x={s0} y={(W - sixW) / 2} width={six} height={sixW} fill="none" stroke={line} strokeWidth={0.35} />
        <rect x={atStart ? -1.6 : L} y={(W - 7.3) / 2} width={1.6} height={7.3} fill="rgba(255,255,255,0.25)" stroke={line} strokeWidth={0.3} />
      </>
    );
  };

  const stripes = Array.from({ length: 10 }, (_, i) =>
    vertical ? <rect key={i} x={0} y={(i * L) / 10} width={W} height={L / 10} fill={i % 2 === 0 ? '#166534' : '#15803d'} /> : <rect key={i} x={(i * L) / 10} y={0} width={L / 10} height={W} fill={i % 2 === 0 ? '#166534' : '#15803d'} />,
  );
  const ballPt = ball ? pt(ball.x, ball.y) : null;

  return (
    <svg viewBox={`-2 -2 ${vw + 4} ${vh + (vertical ? 7 : 4)}`} className="block h-auto w-full select-none" role="img" aria-label="Terrain">
      <rect x={-2} y={-2} width={vw + 4} height={vh + 4} rx={2} fill="#14532d" />
      {stripes}
      <rect x={0} y={0} width={vw} height={vh} fill="none" stroke={line} strokeWidth={0.4} />
      {vertical ? <line x1={0} y1={L / 2} x2={W} y2={L / 2} stroke={line} strokeWidth={0.35} /> : <line x1={L / 2} y1={0} x2={L / 2} y2={W} stroke={line} strokeWidth={0.35} />}
      <circle cx={vw / 2} cy={vh / 2} r={9.15} fill="none" stroke={line} strokeWidth={0.35} />
      <circle cx={vw / 2} cy={vh / 2} r={0.5} fill={line} />
      {box(true)}
      {box(false)}
      {flash && (
        <rect
          x={vertical ? 0 : flash === 'me' ? L * 0.75 : 0}
          y={vertical ? (flash === 'me' ? 0 : L * 0.75) : 0}
          width={vertical ? W : L * 0.25}
          height={vertical ? L * 0.25 : W}
          fill={flash === 'me' ? 'rgba(52,211,153,0.22)' : 'rgba(244,63,94,0.22)'}
          className="animate-pulse"
        />
      )}
      {/* Adversaire */}
      {oppCoords.map(([x, y], i) => {
        const [cx, cy] = pt(clampX(1 - x + shift * 0.8), 1 - y);
        return (
          <g key={`o${i}`} style={{ transform: `translate(${cx}px, ${cy}px)`, transition: 'transform 0.6s ease-in-out' }}>
            <circle r={r * 0.82} fill={oppColor} stroke="rgba(0,0,0,0.45)" strokeWidth={0.3} />
            {i === 0 && <circle r={r * 0.35} fill={oppText} opacity={0.5} />}
          </g>
        );
      })}
      {/* Ton équipe */}
      {tokens.slice(0, coords.length).map((t, i) => {
        const c = coords[i] ?? [0.5, 0.5];
        const [cx, cy] = pt(clampX(c[0] + (ball ? shift : 0)), c[1]);
        const isSel = selected === i;
        return (
          <g
            key={t.id}
            style={{ transform: `translate(${cx}px, ${cy}px)`, transition: 'transform 0.6s ease-in-out', cursor: onSelect ? 'pointer' : undefined }}
            onClick={onSelect ? () => onSelect(i) : undefined}
            opacity={t.dim ? 0.45 : 1}
          >
            {onSelect && <circle r={r * 1.9} fill="transparent" />}
            {isSel && <circle r={r * 1.45} fill="none" stroke="#fbbf24" strokeWidth={0.6} className="animate-pulse" />}
            {t.ring && <circle r={r * 1.16} fill="none" stroke={t.ring} strokeWidth={vertical ? 0.7 : 0.5} />}
            <circle r={r} fill={myColor} stroke={t.warn ? '#fbbf24' : 'rgba(0,0,0,0.5)'} strokeWidth={t.warn ? 0.6 : 0.3} />
            <text y={fs * 0.36} textAnchor="middle" fontSize={fs} fontWeight={800} fill={myText} style={{ fontVariantNumeric: 'tabular-nums' }}>
              {t.label}
            </text>
            {t.mark && (
              <text x={r * 0.95} y={-r * 0.7} fontSize={fs * 0.95} textAnchor="middle">
                {t.mark}
              </text>
            )}
            {t.name && (
              <text y={r + fs * 1.05} textAnchor="middle" fontSize={fs * 0.82} fontWeight={600} fill="#f8fafc" stroke="rgba(2,6,23,0.85)" strokeWidth={fs * 0.22} paintOrder="stroke">
                {t.name}
              </text>
            )}
          </g>
        );
      })}
      {ballPt && (
        <g style={{ transform: `translate(${ballPt[0]}px, ${ballPt[1]}px)`, transition: 'transform 0.45s ease-out' }}>
          <circle r={1.25} fill="#fff" stroke="#0f172a" strokeWidth={0.35} />
        </g>
      )}
    </svg>
  );
}
