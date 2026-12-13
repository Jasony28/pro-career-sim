import { useState } from 'react';
import { LogIn, Plus, Users } from 'lucide-react';
import { useCloudStore } from '../../cloud/cloudSync';
import { createLeague, joinLeague } from '../../cloud/leagueSync';
import { useGameStore } from '../../store/gameStore';
import { Button } from '../ui/Button';

const inputClass =
  'min-h-11 w-full rounded-xl border border-white/10 bg-slate-800 px-3 text-slate-100 placeholder:text-slate-500 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/30';

/** Ligue entre amis : créer (on reçoit un code) ou rejoindre avec le code d'un ami. */
export function LeagueMenu() {
  const { status, email } = useCloudStore();
  const startLeagueCreation = useGameStore((s) => s.startLeagueCreation);
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [pseudo, setPseudo] = useState(() => localStorage.getItem('pro-career-sim:pseudo') ?? '');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (status === 'off') return null;

  const valid = pseudo.trim().length >= 2 && (mode === 'create' ? name.trim().length >= 2 : code.trim().length >= 6);

  const submit = async (): Promise<void> => {
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      localStorage.setItem('pro-career-sim:pseudo', pseudo.trim());
      const link = mode === 'create' ? await createLeague(name.trim(), pseudo.trim()) : await joinLeague(code.trim(), pseudo.trim());
      startLeagueCreation(link);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="rounded-2xl border border-sky-500/30 bg-slate-900/70 p-4" aria-label="Ligue entre amis">
      <div className="flex items-center gap-3">
        <Users className="h-5 w-5 shrink-0 text-sky-400" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">Ligue entre amis</p>
          <p className="text-xs text-slate-400">Le même monde pour tous : la semaine se joue quand chacun a cliqué « Suivant ».</p>
        </div>
      </div>
      {!email ? (
        <p className="mt-3 text-xs text-amber-300">Connecte-toi à ton compte ci-dessus pour créer ou rejoindre une ligue.</p>
      ) : (
        <>
          <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-slate-800/80 p-1 text-sm">
            {(['create', 'join'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                aria-pressed={mode === m}
                className={`min-h-9 rounded-lg font-semibold ${mode === m ? 'bg-sky-500 text-slate-950' : 'text-slate-400 hover:text-white'}`}
              >
                {m === 'create' ? 'Créer' : 'Rejoindre'}
              </button>
            ))}
          </div>
          <div className="mt-3 space-y-2">
            <input className={inputClass} value={pseudo} maxLength={24} onChange={(e) => setPseudo(e.target.value)} placeholder="Ton pseudo (vu par tes amis)" />
            {mode === 'create' ? (
              <input className={inputClass} value={name} maxLength={40} onChange={(e) => setName(e.target.value)} placeholder="Nom de la ligue" />
            ) : (
              <input
                className={`${inputClass} font-mono uppercase tracking-[0.3em]`}
                value={code}
                maxLength={6}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                autoCapitalize="characters"
              />
            )}
            {error && <p className="text-xs text-rose-300">{error}</p>}
            <Button block disabled={!valid || busy} icon={mode === 'create' ? <Plus className="h-4 w-4" /> : <LogIn className="h-4 w-4" />} onClick={() => void submit()}>
              {busy ? 'Connexion…' : mode === 'create' ? 'Créer la ligue et mon joueur' : 'Rejoindre et créer mon joueur'}
            </Button>
            <p className="text-[11px] text-slate-500">
              {mode === 'create'
                ? 'Tu recevras un code à partager. Tes amis doivent rejoindre avant la semaine 2.'
                : 'Chaque joueur choisit un club différent. 8 joueurs maximum.'}
            </p>
          </div>
        </>
      )}
    </section>
  );
}
