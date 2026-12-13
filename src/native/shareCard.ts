import type { Career } from '../store/types';
import { getClub } from '../data/clubs';
import { findNation } from '../data/nations';
import { getLeague } from '../data/leagues';
import { careerTotals } from '../engine/awards';
import { computeGen, getPositionInfo } from '../engine/progression';
import { clubLeagueId } from '../engine/world';
import { shareContent } from './native';

// ============================================================================
// Carte joueur à partager (image 1080 × 1350, format réseaux sociaux).
// ============================================================================

const W = 1080;
const H = 1350;

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function crest(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, primary: string, secondary: string, label: string): void {
  const s = size / 100;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  const shield = new Path2D('M50 4 L94 18 V54 C94 80 74 98 50 106 C26 98 6 80 6 54 V18 Z');
  ctx.fillStyle = primary;
  ctx.fill(shield);
  ctx.save();
  ctx.clip(shield);
  ctx.fillStyle = secondary;
  ctx.fillRect(0, 0, 100, 40);
  ctx.restore();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#0f172a';
  ctx.stroke(shield);
  ctx.font = `800 ${label.length >= 4 ? 22 : 28}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.lineWidth = 3;
  ctx.strokeText(label, 50, 76);
  ctx.fillStyle = secondary;
  ctx.fillText(label, 50, 76);
  ctx.restore();
}

/** Dessine la carte et renvoie une data URL PNG. */
export function renderPlayerCard(career: Career): string {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponible');
  const { player } = career;
  const club = getClub(career.clubId);
  const league = getLeague(clubLeagueId(career, career.clubId));
  const gen = computeGen(player.attributes, player.position);
  const totals = careerTotals(career);
  const s = career.seasonStats;
  const goals = totals.goals + s.goals;
  const assists = totals.assists + s.assists;
  const apps = totals.appearances + s.appearances;
  const trophies = career.trophies.length;
  const ballons = career.trophies.filter((t) => t.name === "Ballon d'Or").length;

  // Fond : dégradé aux couleurs du club.
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, club.colors.primary);
  bg.addColorStop(0.45, '#0f172a');
  bg.addColorStop(1, '#020617');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 0.07;
  ctx.fillStyle = '#ffffff';
  for (let i = -H; i < W; i += 70) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + H, H);
    ctx.lineTo(i + H + 30, H);
    ctx.lineTo(i + 30, 0);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Carte centrale.
  roundRect(ctx, 70, 70, W - 140, H - 140, 48);
  ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.stroke();

  // GEN + poste.
  ctx.textAlign = 'left';
  ctx.fillStyle = '#fcd34d';
  ctx.font = '900 200px system-ui, sans-serif';
  ctx.fillText(String(gen), 130, 320);
  ctx.font = '700 56px system-ui, sans-serif';
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(`${player.position} · ${getPositionInfo(player.position).label}`, 140, 400);
  crest(ctx, W - 330, 140, 200, club.colors.primary, club.colors.secondary, club.shortName.slice(0, 4));

  // Nom.
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 64px system-ui, sans-serif';
  ctx.fillText(player.firstName, 130, 540);
  ctx.font = '900 104px system-ui, sans-serif';
  const last = player.lastName.toUpperCase();
  let size = 104;
  while (ctx.measureText(last).width > W - 260 && size > 50) {
    size -= 4;
    ctx.font = `900 ${size}px system-ui, sans-serif`;
  }
  ctx.fillText(last, 130, 650);
  ctx.font = '500 44px system-ui, sans-serif';
  ctx.fillStyle = '#94a3b8';
  const flag = findNation(player.nationality)?.name ?? player.nationality;
  ctx.fillText(`${flag} · ${player.age} ans · ${club.name}`, 130, 725);
  ctx.fillText(league.name, 130, 785);

  // Statistiques de carrière.
  const tiles: Array<[string, string]> = [
    [String(apps), 'Matchs'],
    [String(goals), 'Buts'],
    [String(assists), 'Passes D'],
    [String(trophies), 'Trophées'],
  ];
  const tw = (W - 260 - 3 * 24) / 4;
  tiles.forEach(([v, l], i) => {
    const x = 130 + i * (tw + 24);
    roundRect(ctx, x, 860, tw, 200, 28);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = i === 3 ? '#fcd34d' : '#ffffff';
    ctx.font = '900 84px system-ui, sans-serif';
    ctx.fillText(v, x + tw / 2, 960);
    ctx.fillStyle = '#94a3b8';
    ctx.font = '600 34px system-ui, sans-serif';
    ctx.fillText(l, x + tw / 2, 1020);
  });

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fcd34d';
  ctx.font = '700 46px system-ui, sans-serif';
  ctx.fillText(ballons > 0 ? `🏆 ${ballons} Ballon${ballons > 1 ? 's' : ''} d'Or` : `Valeur : ${(career.history.at(-1)?.marketValue ?? 0).toLocaleString('fr-FR')} €`, W / 2, 1140);
  ctx.fillStyle = '#10b981';
  ctx.font = '800 40px system-ui, sans-serif';
  ctx.fillText('DESTIN DE LÉGENDE', W / 2, 1225);
  return canvas.toDataURL('image/png');
}

/** Partage la carte du joueur (image + texte). */
export async function sharePlayerCard(career: Career): Promise<'shared' | 'copied' | 'failed'> {
  const { player } = career;
  const gen = computeGen(player.attributes, player.position);
  const club = getClub(career.clubId);
  const image = renderPlayerCard(career);
  const text = `${player.firstName} ${player.lastName}, ${player.age} ans, GEN ${gen} à ${club.name} · ${career.trophies.length} trophée(s). Ma carrière sur Destin de Légende ⚽`;
  return shareContent({ title: 'Ma carrière Destin de Légende', text, image, fileName: `pro-career-sim-${player.lastName.toLowerCase()}.png` });
}
