import type { LucideIcon } from 'lucide-react';
import { ArrowLeftRight, Dumbbell, House, Swords, Trophy, UserRound, Wallet } from 'lucide-react';
import type { TabId } from '../../store/types';

export interface NavItem {
  id: TabId;
  label: string;
  short: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'home', label: 'Accueil', short: 'Accueil', icon: House },
  { id: 'training', label: 'Entraînement', short: 'Entraîn.', icon: Dumbbell },
  { id: 'competitions', label: 'Compétitions', short: 'Compét.', icon: Trophy },
  { id: 'market', label: 'Mercato', short: 'Mercato', icon: ArrowLeftRight },
  { id: 'life', label: 'Vie & Finances', short: 'Vie', icon: Wallet },
  { id: 'dataroom', label: 'Rival & Data', short: 'Rival', icon: Swords },
  { id: 'career', label: 'Carrière', short: 'Carrière', icon: UserRound },
];
