import type { ClubDef } from '../../store/types';

/** Blason généré (écusson aux couleurs du club + abréviation). */
export function ClubCrest({ club, size = 36 }: { club: ClubDef; size?: number }) {
  const label = club.shortName.slice(0, 4);
  const fontSize = label.length >= 4 ? 22 : label.length === 3 ? 26 : 32;
  return (
    <svg width={size} height={size} viewBox="0 0 100 110" role="img" aria-label={`Blason ${club.name}`} className="shrink-0 drop-shadow">
      <path d="M50 4 L94 18 V54 C94 80 74 98 50 106 C26 98 6 80 6 54 V18 Z" fill={club.colors.primary} stroke="#0f172a" strokeWidth="4" />
      <path d="M50 4 L94 18 V40 H6 V18 Z" fill={club.colors.secondary} opacity="0.9" />
      <text
        x="50"
        y="74"
        textAnchor="middle"
        fontSize={fontSize}
        fontWeight="800"
        fontFamily="system-ui, sans-serif"
        fill={club.colors.secondary}
        stroke="#0f172a"
        strokeWidth="1.5"
        paintOrder="stroke"
      >
        {label}
      </text>
    </svg>
  );
}
