import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { NavLink, useNavigate } from 'react-router-dom';
import { BookCopy, ClipboardList, Gamepad2, LayoutDashboard, LogOut, Map, Moon, Sun, UserRound, Users } from 'lucide-react';
import { getSupabase } from '../lib/supabase';
import { useThemeMode } from '../state/ThemeMode';

type Props = {
  session: Session | null;
  children: ReactNode;
};

const NAV_ITEMS = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/games', label: 'Games', icon: Gamepad2, end: false },
  { to: '/players', label: 'Players', icon: Users, end: false },
  { to: '/courses', label: 'Courses', icon: Map, end: false },
  { to: '/my-courses', label: 'My Courses', icon: BookCopy, end: false },
  { to: '/assignments', label: 'Assignments', icon: ClipboardList, end: false },
  { to: '/account', label: 'Account', icon: UserRound, end: false },
] as const;

/** App shell: Game Master top navigation, theme toggle, sign out and footer. */
export default function Layout({ session, children }: Props) {
  const navigate = useNavigate();
  const { resolved, setMode } = useThemeMode();

  async function signOut() {
    await getSupabase().auth.signOut();
    navigate('/login');
  }

  function toggleTheme() {
    setMode(resolved === 'dark' ? 'light' : 'dark');
  }

  return (
    <div className="gm-shell">
      <header className="topbar">
        <div className="brand-row">
          <span className="brand-logo" aria-hidden="true">K</span>
          <span className="brand-text">
            <span className="brand-name">Kodumi</span>
            <span className="brand-tag">Game Master Dashboard</span>
          </span>
        </div>
        <nav className="nav" aria-label="Game Master navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <Icon size={17} aria-hidden="true" />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="topbar-right">
          {session?.user?.email && (
            <span className="topbar-user" title={session.user.email}>{session.user.email}</span>
          )}
          <button
            type="button"
            className="icon-btn"
            onClick={toggleTheme}
            aria-label={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={resolved === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {resolved === 'dark' ? <Sun size={20} aria-hidden="true" /> : <Moon size={20} aria-hidden="true" />}
          </button>
          <button type="button" className="icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
            <LogOut size={20} aria-hidden="true" />
          </button>
        </div>
      </header>
      <main className="content">{children}</main>
      <footer className="footer">
        <span>Kodumi Game Master Dashboard - the web control center of the Kodumi learning world.</span>
      </footer>
    </div>
  );
}
