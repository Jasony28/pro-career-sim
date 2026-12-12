import { findNation } from '../../data/nations';

export function NationLabel({ code, short }: { code: string | null; short?: boolean }) {
  const nation = findNation(code);
  if (!nation) return null;
  return (
    <span className="inline-flex items-center gap-1" title={nation.name}>
      <span aria-hidden>{nation.flag}</span>
      {!short && <span>{nation.name}</span>}
    </span>
  );
}
