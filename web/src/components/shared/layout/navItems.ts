import { BookOpen, Image, Sparkles, Users, Wallet } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  adminOnly?: boolean;
};

export const NAV_ITEMS: NavItem[] = [
  { to: '/content', label: 'Content', icon: BookOpen },
  { to: '/runs', label: 'AI runs', icon: Sparkles },
  { to: '/wallet', label: 'Wallet', icon: Wallet },
  { to: '/media', label: 'Media', icon: Image, adminOnly: true },
  { to: '/users', label: 'Users', icon: Users, adminOnly: true },
];
