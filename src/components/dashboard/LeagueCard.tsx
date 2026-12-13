import { useEffect, useState } from 'react';
import { Check, Copy, Hourglass, Loader2, Share2, Users, X } from 'lucide-react';
import type { LeagueMember } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { useGameStore } from '../../store/gameStore';
import { useLeagueWait } from '../../store/leagueGate';
import { fetchMembers, watchMembers } from '../../cloud/leagueSync';
import { currentWeekIndex } from '../../engine/league';
import { findClub } from '../../data/clubs';
import { genColorClass } from '../../engine/progression';
import { Card } from '../ui/Card';
import { ClubCrest } from '../ui/ClubCrest';
import { BottomSheet } from '../ui/BottomSheet';
import { Button } from '../ui/Button';

/** Membres de la ligue, à jour en temps réel. */
function useLeagueMembers(): LeagueMember[] {
  const { career } = useCareerView();
  const lg = career.league;
  const [members, setMembers] = useState<LeagueMember[]>(lg?.members ?? []);
  useEffect(() => {
    if (!lg) return;
    let alive = true;
    let unwatch: () => void = () => {};
    const load = (): void => {
      fetchMembers(lg.id)
        .then((m) => alive && setMembers(m))
        .catch(() => {});
    };
    load();
    void watchMembers(lg.id, load).then((u) => {
      if (alive) unwatch = u;
      else u();
    });
    return () => {
      alive = false;
      unwatch();
    };
  }, [lg?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return members;
}

export function LeagueCard() {
  const { career } = useCareerView();
  const members = useLeagueMembers();
  const [copied, setCopied] = useState(false);
  const lg = career.league;
  if (!lg) return null;
  const wi = currentWeekIndex(career);
  const canShare = typeof navigator.share === 'function';
  const sorted = [...members].sort((a, b) => (b.stats?.goals ?? 0) - (a.stats?.goals ?? 0) || b.gen - a.gen);

  const share = async (): Promise<void> => {
    const text = `Rejoins ma ligue « ${lg.name} » sur Destin de Légende ! Code : ${lg.code}`;
    try {
      if (canShare) await navigator.share({ text });
      else {
        await navigator.clipboard.writeText(lg.code);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      }
    } catch {
      /* partage annulé */
    }
  };

  return (
    <Card title={`Ligue · ${lg.name}`} icon={<Users className="h-4 w-4" />}>
      <div className="flex items-center gap-2 rounded-xl bg-slate-800/70 px-3 py-2">
        <span className="text-xs text-slate-400">Code</span>
        <span className="flex-1 font-mono text-lg font-bold tracking-[0.3em] text-sky-300">{lg.code}</span>
        <button type="button" onClick={() => void share()} className="flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-slate-300 hover:text-white" aria-label="Partager le code">
          {copied ? <Check className="h-4 w-4 text-emerald-400" /> : canShare ? <Share2 className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
          {copied ? 'Copié' : 'Partager'}
        </button>
      </div>
      <ul className="mt-3 space-y-1.5">
        {sorted.map((m) => {
          const club = m.clubId ? findClub(m.clubId) : undefined;
          const me = m.userId === lg.userId;
          const ready = m.readyWeek >= wi;
          return (
            <li key={m.userId} className={`flex items-center gap-2.5 rounded-xl px-2 py-1.5 ${me ? 'bg-emerald-500/10' : 'bg-slate-800/40'}`}>
              {club ? <ClubCrest club={club} size={28} /> : <span className="h-7 w-7 rounded-full bg-slate-700" />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  {m.name}
                  {me && <span className="ml-1 text-xs font-normal text-emerald-300">(toi)</span>}
                </span>
                <span className="block truncate text-[11px] text-slate-400">
                  {m.playerName || 'Crée son joueur…'}
                  {club ? ` · ${club.shortName}` : ''}
                  {m.stats ? ` · ${m.stats.goals} buts, ${m.stats.assists} passes` : ''}
                </span>
              </span>
              {m.gen > 0 && <span className={`text-sm font-bold tabular-nums ${genColorClass(m.gen)}`}>{m.gen}</span>}
              {!me && (
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${ready ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'}`}>
                  {ready ? 'Prêt' : m.clubId ? 'Joue' : 'Crée'}
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="mt-2 text-[11px] text-slate-500">
        Même monde pour tous : vos matchs, vos chocs directs et le Ballon d'Or sont communs. La semaine se joue quand tout le monde a cliqué « Suivant ».
      </p>
    </Card>
  );
}

/** Attente des amis après un clic sur « Suivant ». */
export function LeagueWaitSheet() {
  const { waiting, names, alone, error, cancel } = useLeagueWait();
  const code = useGameStore((s) => s.career?.league?.code);
  return (
    <BottomSheet open={waiting} onClose={cancel} title="Ligue entre amis" maxWidth="sm:max-w-md">
      {error ? (
        <div className="space-y-3">
          <p className="text-sm text-rose-300">{error}</p>
          <Button block variant="secondary" icon={<X className="h-4 w-4" />} onClick={cancel}>
            Fermer
          </Button>
        </div>
      ) : (
        <div className="space-y-3 text-center">
          {names.length === 0 && !alone ? (
            <Loader2 className="mx-auto h-8 w-8 animate-spin text-emerald-400" />
          ) : (
            <Hourglass className="mx-auto h-8 w-8 animate-pulse text-sky-400" />
          )}
          <p className="text-sm font-semibold">
            {alone ? 'Tu es seul dans la ligue pour l’instant.' : names.length > 0 ? `En attente de ${names.join(', ')}` : 'Tout le monde est prêt : c’est parti !'}
          </p>
          <p className="text-xs text-slate-400">
            {alone ? (
              <>
                Partage le code <span className="font-mono font-bold tracking-widest text-sky-300">{code}</span> : la semaine démarrera dès qu'un ami aura créé son joueur et cliqué « Suivant ».
              </>
            ) : (
              'Tu es prêt. La semaine se lancera toute seule dès que tes amis auront cliqué « Suivant ».'
            )}
          </p>
          <Button block variant="ghost" onClick={cancel}>
            Fermer (tu restes prêt)
          </Button>
        </div>
      )}
    </BottomSheet>
  );
}
