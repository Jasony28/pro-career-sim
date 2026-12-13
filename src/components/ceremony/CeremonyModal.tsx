import { useEffect, useMemo, useState } from 'react';
import { haptic, keepAwake } from '../../native/native';
import { playSound } from '../../native/sound';
import { Crown, Sparkles, Trophy, X } from 'lucide-react';
import type { Ceremony, CeremonyAward, CeremonyEntry } from '../../store/types';
import { findClub } from '../../data/clubs';
import { findNation } from '../../data/nations';
import { getLeague } from '../../data/leagues';
import { seasonLabel } from '../../engine/time';
import { ClubCrest } from '../ui/ClubCrest';

// ============================================================================
// Cérémonie annuelle : écran plein cadre, révélations étape par étape
// (prix individuels → équipe type → clubs → Ballon d'Or du 10e au 1er).
// ============================================================================

type Step =
  | { kind: 'intro' }
  | { kind: 'award'; award: CeremonyAward }
  | { kind: 'team' }
  | { kind: 'clubs' }
  | { kind: 'ballon' }
  | { kind: 'summary' };

function Crest({ clubId, size = 28 }: { clubId: string; size?: number }) {
  const club = findClub(clubId);
  return club ? <ClubCrest club={club} size={size} /> : <span style={{ width: size, height: size }} className="shrink-0 rounded-full bg-slate-800" />;
}

const ord = (n: number): string => (n === 1 ? '1er' : `${n}e`);

function flagOf(code: string): string {
  return findNation(code)?.flag ?? '';
}

function EntryRow({ e, rank, highlight, hidden }: { e: CeremonyEntry; rank?: number; highlight?: boolean; hidden?: boolean }) {
  if (hidden) {
    return (
      <li className="flex h-11 items-center gap-3 rounded-xl border border-dashed border-white/10 px-3 text-sm text-slate-600">
        {rank !== undefined && <span className="w-6 text-right font-bold tabular-nums">{rank}</span>}
        <span className="flex-1">? ? ?</span>
      </li>
    );
  }
  return (
    <li
      className={`animate-reveal flex min-h-11 items-center gap-3 rounded-xl border px-3 py-1.5 ${
        highlight ? 'border-amber-400/70 bg-amber-500/15 shadow-[0_0_24px] shadow-amber-500/30' : e.isPlayer ? 'border-emerald-500/50 bg-emerald-500/10' : 'border-white/10 bg-slate-900/80'
      }`}
    >
      {rank !== undefined && <span className={`w-6 shrink-0 text-right font-bold tabular-nums ${rank <= 3 ? 'text-amber-300' : 'text-slate-500'}`}>{rank}</span>}
      <Crest clubId={e.clubId} size={26} />
      <span className="min-w-0 flex-1">
        <span className={`block truncate text-sm font-semibold ${e.isPlayer ? 'text-emerald-200' : 'text-white'}`}>
          {flagOf(e.nationality)} {e.name}
          {e.isPlayer && <span className="ml-1 text-[10px] font-bold uppercase text-emerald-400">Toi</span>}
        </span>
        <span className="block truncate text-[11px] text-slate-400">
          {findClub(e.clubId)?.shortName ?? ''}
          {e.stat ? ` · ${e.stat}` : ''}
        </span>
      </span>
    </li>
  );
}

function AwardStep({ award, revealed }: { award: CeremonyAward; revealed: boolean }) {
  return (
    <div className="flex h-full min-h-0 flex-col items-center gap-3 text-center">
      <span className="text-5xl drop-shadow-[0_0_18px_rgba(251,191,36,0.45)]" aria-hidden>
        {award.emoji}
      </span>
      <div>
        <h2 className="text-2xl font-bold text-amber-200">{award.title}</h2>
        <p className="text-sm text-slate-400">{award.subtitle}</p>
      </div>
      {revealed ? (
        <div className="w-full max-w-md">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-amber-400">Le lauréat est…</p>
          <ul>
            <EntryRow e={award.winner} highlight />
          </ul>
        </div>
      ) : (
        <div className="w-full max-w-md">
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.2em] text-slate-500">Les nommés</p>
          <ul className="space-y-1.5 text-left">
            {award.nominees.map((n) => (
              <EntryRow key={n.name} e={n} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const FORMATION: Array<{ group: string; count: number }> = [
  { group: 'ATT', count: 3 },
  { group: 'MIL', count: 3 },
  { group: 'DEF', count: 4 },
  { group: 'GK', count: 1 },
];

function TeamStep({ team }: { team: CeremonyEntry[] }) {
  // L'équipe est stockée gardien → défense → milieu → attaque : on l'affiche de l'attaque au gardien.
  const lines = useMemo(() => {
    const gk = team.slice(0, 1);
    const def = team.slice(1, 5);
    const mil = team.slice(5, 8);
    const att = team.slice(8, 11);
    return [att, mil, def, gk];
  }, [team]);
  return (
    <div className="flex h-full min-h-0 flex-col items-center gap-3">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-amber-200">Équipe type de l'année</h2>
        <p className="text-sm text-slate-400">Le onze idéal de la saison (4-3-3)</p>
      </div>
      <div className="relative flex min-h-0 w-full max-w-md flex-1 flex-col justify-around rounded-2xl border border-emerald-500/30 bg-[repeating-linear-gradient(0deg,#065f46_0,#065f46_44px,#047857_44px,#047857_88px)] px-2 py-3">
        <span className="pointer-events-none absolute inset-x-0 top-1/2 h-px bg-white/25" aria-hidden />
        {lines.map((line, i) => (
          <div key={FORMATION[i]?.group ?? i} className="relative flex justify-around gap-1">
            {line.map((p) => (
              <div key={p.name} className="animate-reveal flex w-[23%] min-w-0 flex-col items-center gap-0.5 text-center">
                <Crest clubId={p.clubId} size={26} />
                <span className={`w-full truncate rounded px-1 text-[10px] font-semibold leading-tight ${p.isPlayer ? 'bg-emerald-400 text-slate-950' : 'bg-slate-950/70 text-white'}`}>
                  {p.name.split(' ').slice(-1)[0]}
                </span>
                <span className="text-[9px] text-emerald-100/80">{p.position}</span>
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

function ClubsStep({ ceremony }: { ceremony: Ceremony }) {
  const club = ceremony.clubOfYear ? findClub(ceremony.clubOfYear.clubId) : null;
  return (
    <div className="flex h-full min-h-0 flex-col items-center gap-3">
      <div className="text-center">
        <h2 className="text-2xl font-bold text-amber-200">Les clubs à l'honneur</h2>
        <p className="text-sm text-slate-400">Club et entraîneur de l'année, champions</p>
      </div>
      {club && ceremony.clubOfYear && (
        <div className="animate-reveal flex w-full max-w-md items-center gap-3 rounded-2xl border border-amber-400/60 bg-amber-500/10 p-3">
          <ClubCrest club={club} size={48} />
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">🏛️ Club de l'année</p>
            <p className="truncate text-lg font-bold">{club.name}</p>
            <p className="text-xs text-slate-300">{ceremony.clubOfYear.reason.charAt(0).toUpperCase() + ceremony.clubOfYear.reason.slice(1)}</p>
          </div>
        </div>
      )}
      {ceremony.coachOfYear && (
        <div className="animate-reveal flex w-full max-w-md items-center gap-3 rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2">
          <span className="text-2xl" aria-hidden>
            🎩
          </span>
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Entraîneur de l'année</p>
            <p className="truncate text-sm font-semibold">
              {ceremony.coachOfYear.name} <span className="font-normal text-slate-400">· {findClub(ceremony.coachOfYear.clubId)?.shortName}</span>
            </p>
          </div>
        </div>
      )}
      <ul className="grid w-full max-w-md grid-cols-2 gap-1.5">
        {ceremony.ucl && (
          <li className="animate-reveal flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/10 px-2 py-1.5">
            <Crest clubId={ceremony.ucl} size={24} />
            <span className="min-w-0">
              <span className="block text-[10px] text-sky-300">Ligue des champions</span>
              <span className="block truncate text-xs font-semibold">{findClub(ceremony.ucl)?.shortName}</span>
            </span>
          </li>
        )}
        {ceremony.uel && (
          <li className="animate-reveal flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-2 py-1.5">
            <Crest clubId={ceremony.uel} size={24} />
            <span className="min-w-0">
              <span className="block text-[10px] text-amber-300">Ligue Europa</span>
              <span className="block truncate text-xs font-semibold">{findClub(ceremony.uel)?.shortName}</span>
            </span>
          </li>
        )}
        {ceremony.champions.map((c) => (
          <li key={c.leagueId} className="animate-reveal flex items-center gap-2 rounded-xl border border-white/10 bg-slate-900/80 px-2 py-1.5">
            <Crest clubId={c.clubId} size={24} />
            <span className="min-w-0">
              <span className="block truncate text-[10px] text-slate-400">
                {getLeague(c.leagueId).flag} {getLeague(c.leagueId).name}
              </span>
              <span className="block truncate text-xs font-semibold">{findClub(c.clubId)?.shortName}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BallonStep({ ceremony, revealed }: { ceremony: Ceremony; revealed: number }) {
  const list = ceremony.ballonDor;
  const done = revealed >= list.length;
  const myOutside = ceremony.myRank !== null && ceremony.myRank > list.length;
  return (
    <div className="flex h-full min-h-0 flex-col items-center gap-2">
      <div className="text-center">
        <h2 className="flex items-center justify-center gap-2 text-2xl font-bold text-amber-200">
          <span aria-hidden>🏆</span> Ballon d'Or {ceremony.season + 1}
        </h2>
        <p className="text-sm text-slate-400">{done ? 'Le classement complet' : `Révélation du ${ord(list.length - revealed)}…`}</p>
      </div>
      <ol className="w-full max-w-md space-y-1">
        {list.map((e, i) => {
          // On révèle du dernier au premier : la place i est visible si elle fait partie des `revealed` dernières.
          const visible = i >= list.length - revealed;
          return <EntryRow key={`${e.name}-${i}-${visible ? 1 : 0}`} e={e} rank={i + 1} hidden={!visible} highlight={visible && i === 0} />;
        })}
      </ol>
      {done && myOutside && <p className="text-xs text-emerald-300">Tu termines {ceremony.myRank}e du classement.</p>}
      {done && list[0] && (
        <p className={`animate-reveal text-center text-sm font-semibold ${list[0].isPlayer ? 'text-emerald-300' : 'text-amber-200'}`}>
          {list[0].isPlayer ? '🎉 Tu es le meilleur joueur du monde !' : `${list[0].name} succède au palmarès.`}
        </p>
      )}
    </div>
  );
}

function SummaryStep({ ceremony, myWins }: { ceremony: Ceremony; myWins: string[] }) {
  return (
    <div className="flex h-full min-h-0 flex-col items-center justify-center gap-4 text-center">
      <Crown className="h-12 w-12 text-amber-300" />
      <h2 className="text-2xl font-bold text-amber-200">Ta soirée</h2>
      {myWins.length > 0 ? (
        <ul className="w-full max-w-sm space-y-1.5">
          {myWins.map((w) => (
            <li key={w} className="animate-reveal rounded-xl border border-emerald-500/50 bg-emerald-500/10 px-3 py-2 text-sm font-semibold text-emerald-200">
              🏅 {w}
            </li>
          ))}
        </ul>
      ) : (
        <p className="max-w-sm text-sm text-slate-400">Pas de trophée individuel cette année. La prochaine cérémonie t'attend : à toi de jouer !</p>
      )}
      <p className="text-sm text-slate-400">{ceremony.myRank !== null ? `Ballon d'Or : ${ceremony.myRank}e` : "Ballon d'Or : non classé"}</p>
    </div>
  );
}

/** Lauréats du joueur pendant cette cérémonie. */
function playerWins(c: Ceremony): string[] {
  const wins: string[] = [];
  if (c.ballonDor[0]?.isPlayer) wins.push("Ballon d'Or");
  for (const a of c.awards) if (a.winner.isPlayer) wins.push(a.title);
  if (c.teamOfYear.some((e) => e.isPlayer)) wins.push("Équipe type de l'année");
  return wins;
}

export function CeremonyModal({ ceremony, onClose }: { ceremony: Ceremony; onClose: () => void }) {
  const steps = useMemo<Step[]>(
    () => [
      { kind: 'intro' },
      ...ceremony.awards.map((award) => ({ kind: 'award' as const, award })),
      ...(ceremony.teamOfYear.length === 11 ? [{ kind: 'team' as const }] : []),
      { kind: 'clubs' },
      ...(ceremony.ballonDor.length > 0 ? [{ kind: 'ballon' as const }] : []),
      { kind: 'summary' },
    ],
    [ceremony],
  );
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [boRevealed, setBoRevealed] = useState(0);
  const step = steps[index] ?? { kind: 'summary' };
  const last = index >= steps.length - 1;
  const myWins = useMemo(() => playerWins(ceremony), [ceremony]);

  // Échap / bouton retour Android : quitter la cérémonie. Écran gardé allumé pendant la soirée.
  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    keepAwake(true);
    return () => {
      window.removeEventListener('keydown', onKey);
      keepAwake(false);
    };
  }, [onClose]);

  const next = (): void => {
    if (step.kind === 'award' && !revealed) {
      setRevealed(true);
      const mine = step.award.winner.isPlayer;
      haptic(mine ? 'success' : 'medium');
      playSound(mine ? 'fanfare' : 'reveal');
      return;
    }
    if (step.kind === 'ballon' && boRevealed < ceremony.ballonDor.length) {
      // Les 7 derniers d'un coup, puis le podium un par un.
      const nextCount = boRevealed === 0 ? Math.max(1, ceremony.ballonDor.length - 3) : boRevealed + 1;
      setBoRevealed(nextCount);
      const winnerShown = nextCount >= ceremony.ballonDor.length;
      const mineWon = winnerShown && ceremony.ballonDor[0]?.isPlayer;
      haptic(mineWon ? 'success' : winnerShown ? 'heavy' : 'light');
      playSound(mineWon ? 'fanfare' : winnerShown ? 'reveal' : 'tick');
      return;
    }
    haptic('tap');
    if (last) {
      onClose();
      return;
    }
    setIndex((i) => i + 1);
    setRevealed(false);
  };

  const label =
    step.kind === 'intro'
      ? 'Commencer'
      : step.kind === 'award' && !revealed
        ? 'Révéler le lauréat'
        : step.kind === 'ballon' && boRevealed === 0
          ? 'Dévoiler le classement'
          : step.kind === 'ballon' && boRevealed < ceremony.ballonDor.length
            ? `Révéler le ${ord(ceremony.ballonDor.length - boRevealed)}`
            : last
              ? 'Terminer'
              : 'Suivant';

  return (
    <div
      className="fixed inset-0 z-[70] flex h-[100dvh] flex-col overflow-hidden bg-[radial-gradient(ellipse_at_top,_#422006_0%,_#0f172a_45%,_#020617_100%)]"
      role="dialog"
      aria-modal="true"
      aria-label={`Cérémonie des trophées ${seasonLabel(ceremony.season)}`}
    >
      <header className="pt-safe flex shrink-0 items-center justify-between gap-2 px-4 py-3">
        <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-amber-300">
          <Trophy className="h-4 w-4" /> Cérémonie {seasonLabel(ceremony.season)}
        </p>
        <div className="flex items-center gap-2">
          <span className="text-xs tabular-nums text-slate-500">
            {index + 1}/{steps.length}
          </span>
          <button type="button" onClick={onClose} aria-label="Passer la cérémonie" className="flex h-10 w-10 items-center justify-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
      </header>
      <div className="flex shrink-0 gap-1 px-4" aria-hidden>
        {steps.map((_, i) => (
          <span key={i} className={`h-1 flex-1 rounded-full ${i <= index ? 'bg-amber-400' : 'bg-white/10'}`} />
        ))}
      </div>

      <main key={`${index}-${revealed}`} className="no-scrollbar mx-auto flex min-h-0 w-full max-w-2xl flex-1 flex-col overflow-y-auto px-4 py-4">
        {step.kind === 'intro' && (
          <div className="animate-reveal flex h-full flex-col items-center justify-center gap-4 text-center">
            <Sparkles className="h-14 w-14 text-amber-300" />
            <h1 className="text-3xl font-black tracking-tight text-amber-100">La nuit des trophées</h1>
            <p className="max-w-sm text-sm text-slate-300">
              Le monde du football se réunit pour célébrer la saison {seasonLabel(ceremony.season)} : {ceremony.awards.length + 3} distinctions, l'équipe type et le Ballon d'Or {ceremony.season + 1}.
            </p>
          </div>
        )}
        {step.kind === 'award' && <AwardStep award={step.award} revealed={revealed} />}
        {step.kind === 'team' && <TeamStep team={ceremony.teamOfYear} />}
        {step.kind === 'clubs' && <ClubsStep ceremony={ceremony} />}
        {step.kind === 'ballon' && <BallonStep ceremony={ceremony} revealed={boRevealed} />}
        {step.kind === 'summary' && <SummaryStep ceremony={ceremony} myWins={myWins} />}
      </main>

      <footer className="pb-safe mx-auto w-full max-w-2xl shrink-0 px-4 pb-4">
        <button
          type="button"
          onClick={next}
          className="min-h-[52px] w-full rounded-2xl bg-amber-400 text-base font-bold text-slate-950 shadow-lg shadow-amber-500/30 transition-transform hover:bg-amber-300 active:scale-[0.98]"
        >
          {label}
        </button>
      </footer>
    </div>
  );
}
