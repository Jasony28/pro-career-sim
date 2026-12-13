import { useState } from 'react';
import { Cloud, CloudOff, LogOut, RefreshCw } from 'lucide-react';
import { signIn, signOut, signUp, syncNow, useCloudStore } from '../../cloud/cloudSync';
import { Button } from '../ui/Button';

const fmtTime = (iso: string | null): string => (iso ? new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }) : '—');

/** Compte de synchronisation : la même partie sur le téléphone et l'ordinateur. */
export function CloudAccount() {
  const { status, email, lastSync, message } = useCloudStore();
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [mail, setMail] = useState('');
  const [pwd, setPwd] = useState('');
  if (status === 'off') return null;
  const busy = status === 'syncing';

  if (email) {
    return (
      <section className="rounded-2xl border border-emerald-500/30 bg-slate-900/70 p-4" aria-label="Compte et synchronisation">
        <div className="flex items-center gap-3">
          {status === 'error' ? <CloudOff className="h-5 w-5 shrink-0 text-amber-400" /> : <Cloud className="h-5 w-5 shrink-0 text-emerald-400" />}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{email}</p>
            <p className={`text-xs ${status === 'error' ? 'text-amber-300' : 'text-slate-400'}`}>
              {busy ? 'Synchronisation…' : status === 'error' ? message : `Carrières synchronisées · ${fmtTime(lastSync)}`}
            </p>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <Button variant="secondary" icon={<RefreshCw className={`h-4 w-4 ${busy ? 'animate-spin' : ''}`} />} disabled={busy} onClick={() => void syncNow()}>
            Synchroniser
          </Button>
          <Button variant="ghost" icon={<LogOut className="h-4 w-4" />} onClick={() => void signOut()}>
            Déconnexion
          </Button>
        </div>
      </section>
    );
  }

  const submit = (e: React.FormEvent): void => {
    e.preventDefault();
    if (!mail || pwd.length < 6) return;
    void (mode === 'login' ? signIn(mail, pwd) : signUp(mail, pwd)).then((ok) => {
      if (ok) setPwd('');
    });
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-slate-900/70 p-4" aria-label="Compte et synchronisation">
      <div className="flex items-center gap-2">
        <Cloud className="h-5 w-5 text-sky-400" />
        <h2 className="text-sm font-semibold">Jouer sur plusieurs appareils</h2>
      </div>
      <p className="mt-1 text-xs text-slate-400">Connecte-toi avec le même compte sur ton téléphone et ton ordinateur : tes carrières te suivent partout.</p>
      <form className="mt-3 flex flex-col gap-2" onSubmit={submit}>
        <input
          type="email"
          autoComplete="email"
          required
          placeholder="E-mail"
          value={mail}
          onChange={(e) => setMail(e.target.value)}
          className="min-h-11 rounded-xl border border-white/10 bg-slate-950 px-3 text-sm outline-none focus:border-emerald-500"
        />
        <input
          type="password"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          required
          minLength={6}
          placeholder="Mot de passe (6 caractères min.)"
          value={pwd}
          onChange={(e) => setPwd(e.target.value)}
          className="min-h-11 rounded-xl border border-white/10 bg-slate-950 px-3 text-sm outline-none focus:border-emerald-500"
        />
        {message && <p className="text-xs text-amber-300">{message}</p>}
        <Button type="submit" disabled={busy}>
          {busy ? 'Connexion…' : mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
        </Button>
        <button type="button" className="min-h-9 text-xs text-slate-400 underline-offset-2 hover:underline" onClick={() => setMode(mode === 'login' ? 'signup' : 'login')}>
          {mode === 'login' ? 'Pas encore de compte ? Créer un compte' : 'Déjà un compte ? Se connecter'}
        </button>
      </form>
    </section>
  );
}
