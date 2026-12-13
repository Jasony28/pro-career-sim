import { Heart, MessageCircle, Mic, Newspaper, UserRound } from 'lucide-react';
import type { SocialPost } from '../../store/types';
import { useCareerView } from '../../hooks/useCareerView';
import { Card } from '../ui/Card';

const KIND_ICON: Record<SocialPost['kind'], typeof Newspaper> = { press: Newspaper, pundit: Mic, fan: UserRound, teammate: MessageCircle };

function formatLikes(n: number): string {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)} M` : n >= 1000 ? `${Math.round(n / 1000)} k` : String(n);
}

/** Fil presse & réseaux sociaux : réactions à tes performances. */
export function SocialFeed({ limit = 4, fill }: { limit?: number; fill?: boolean }) {
  const { career } = useCareerView();
  const feed = (career.socialFeed ?? []).slice(0, fill ? 30 : limit);
  return (
    <Card fill={fill} title="Presse & réseaux" icon={<MessageCircle className="h-4 w-4" />}>
      {feed.length === 0 ? (
        <p className="text-sm text-slate-500">Joue un match officiel : la presse et les supporters réagiront ici.</p>
      ) : (
        <ul className="divide-y divide-white/5">
          {feed.map((p) => {
            const Icon = KIND_ICON[p.kind];
            return (
              <li key={p.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-center gap-2 text-xs">
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${p.sentiment > 0 ? 'text-emerald-400' : p.sentiment < 0 ? 'text-rose-400' : 'text-slate-500'}`} />
                  <span className="truncate font-semibold text-slate-200">{p.author}</span>
                  <span className="truncate text-slate-500">{p.handle}</span>
                  <span className="ml-auto shrink-0 tabular-nums text-slate-600">S{p.week}</span>
                </div>
                <p className="mt-1 text-sm text-slate-300">{p.text}</p>
                <p className="mt-1 flex items-center gap-1 text-[11px] tabular-nums text-slate-500">
                  <Heart className="h-3 w-3" /> {formatLikes(p.likes)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
