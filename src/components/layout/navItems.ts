import type { LucideIcon } from 'lucide-react';
import { ArrowLeftRight, House, Trophy, UserRound, Wallet } from 'lucide-react';
import type { TabId } from '../../store/types';

export interface NavItem {
  id: TabId;
  label: string;
  short: string;
  icon: LucideIcon;
}

/** Les 5 onglets principaux (règle : 5 maximum dans la barre mobile). Raccourcis clavier 1 → 5. */
export const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Accueil', short: 'Accueil', icon: House },
  { id: 'season', label: 'Saison', short: 'Saison', icon: Trophy },
  { id: 'market', label: 'Mercato', short: 'Mercato', icon: ArrowLeftRight },
  { id: 'life', label: 'Vie & Finances', short: 'Vie', icon: Wallet },
  { id: 'profile', label: 'Profil', short: 'Profil', icon: UserRound },
];
