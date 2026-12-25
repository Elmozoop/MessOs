import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  CalendarCheck,
  CookingPot,
  Leaf,
  LogOut,
  Menu,
  Moon,
  Settings,
  Sun,
  UserRound,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { useEffect, useState, type ComponentType } from 'react';
import { NavLink, Outlet } from 'react-router-dom';

import { useSession } from '../../context/SessionContext';
import { useTheme } from '../../context/ThemeContext';
import { errorMessage } from '../../lib/api';
import { Notice } from '../ui/Form';

import type { Role, User } from '../../types';

interface NavItem {
  path: string;
  label: string;
  icon: ComponentType<{ className?: string }>;
}

const NAV: Record<Role, NavItem[]> = {
  admin: [
    { path: '/admin', label: 'Kitchen', icon: CookingPot },
    { path: '/admin/insights', label: 'Insights', icon: BarChart3 },
    { path: '/admin/menu', label: 'Weekly menu', icon: UtensilsCrossed },
    { path: '/admin/people', label: 'People', icon: Users },
    { path: '/admin/settings', label: 'Settings', icon: Settings },
  ],
  student: [{ path: '/student', label: 'My meals', icon: CalendarCheck }],
};

const itemClass =
  'relative z-10 flex w-full items-center gap-3.5 rounded-[14px] px-4 py-3 text-[14.5px] font-bold transition-colors';
const idleClass =
  'text-[var(--color-text-secondary)] hover:bg-[var(--color-hover)] hover:text-[var(--color-text-primary)]';

function SidebarContent({
  role,
  messName,
  layoutId,
  onNavigate,
  onLogout,
}: {
  role: Role;
  messName: string;
  layoutId: string;
  onNavigate: () => void;
  onLogout: () => void;
}) {
  const link = ({ path, label, icon: Icon }: NavItem) => (
    <NavLink key={path} to={path} end onClick={onNavigate} className="relative block">
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.div
              layoutId={layoutId}
              className="absolute inset-0 rounded-[14px] bg-[var(--color-sage-glass)]"
              transition={{ type: 'spring', bounce: 0.2, duration: 0.6 }}
            />
          )}
          <span
            className={`${itemClass} ${isActive ? 'text-[var(--color-sage-text)]' : idleClass}`}
          >
            <Icon className="h-5 w-5" />
            {label}
          </span>
        </>
      )}
    </NavLink>
  );

  return (
    <>
      <div className="flex items-center gap-3 px-6 pt-8 pb-6">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-action)]">
          <Leaf className="h-5 w-5 text-white" />
        </div>
        <div className="min-w-0">
          <div className="text-[19px] leading-tight font-black tracking-tight text-[var(--color-text-primary)]">
            Smart Mess
          </div>
          <div className="truncate text-[12.5px] text-[var(--color-text-muted)]">{messName}</div>
        </div>
      </div>
      <nav aria-label="Main" className="flex-1 space-y-1.5 px-4">
        {NAV[role].map(link)}
      </nav>
      <div className="mb-4 space-y-1.5 border-t border-[var(--color-line)] px-4 pt-4">
        {link({ path: '/account', label: 'Account', icon: UserRound })}
        <button onClick={onLogout} className={`${itemClass} ${idleClass} cursor-pointer`}>
          <LogOut className="h-5 w-5" />
          Log out
        </button>
      </div>
    </>
  );
}

export function MainLayout({ user, messName }: { user: User; messName: string }) {
  const { theme, toggleTheme } = useTheme();
  const { logout } = useSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (event: KeyboardEvent) => event.key === 'Escape' && setMenuOpen(false);
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [menuOpen]);

  const sidebar = (layoutId: string) => (
    <SidebarContent
      role={user.role}
      messName={messName}
      layoutId={layoutId}
      onNavigate={() => setMenuOpen(false)}
      onLogout={() => void logout().catch(e => setError(errorMessage(e)))}
    />
  );

  return (
    <div className="bg-canvas flex h-dvh w-full overflow-hidden font-sans">
      <aside className="hidden w-[250px] shrink-0 flex-col border-r border-[var(--color-line)] bg-[var(--color-surface)] lg:flex">
        {sidebar('nav-desktop')}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[72px] shrink-0 items-center gap-3 px-4 lg:px-8">
          <button
            onClick={() => setMenuOpen(true)}
            className="-ml-1 cursor-pointer rounded-xl p-2.5 text-[var(--color-text-secondary)] hover:bg-[var(--color-hover)] lg:hidden"
            aria-label="Open menu"
          >
            <Menu className="h-6 w-6" />
          </button>
          <span className="truncate text-lg font-black text-[var(--color-text-primary)] lg:hidden">
            {messName}
          </span>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm font-bold text-[var(--color-text-secondary)] sm:block">
              {user.name}
            </span>
            <button
              onClick={toggleTheme}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[var(--color-line)] bg-[var(--color-field)] text-[var(--color-text-secondary)] hover:text-[var(--color-sage-text)]"
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
          </div>
        </header>
        <main className="flex-1 overflow-x-hidden overflow-y-auto px-4 pt-2 pb-10 lg:px-8">
          <div className="mx-auto max-w-[1200px]">
            {error && <Notice className="mb-4">{error}</Notice>}
            <Outlet />
          </div>
        </main>
      </div>

      <AnimatePresence>
        {menuOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
              className="fixed inset-0 z-40 bg-slate-900/50 lg:hidden"
            />
            <motion.aside
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ type: 'spring', bounce: 0, duration: 0.35 }}
              className="fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col bg-[var(--color-drawer)] shadow-2xl lg:hidden"
            >
              {sidebar('nav-mobile')}
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
