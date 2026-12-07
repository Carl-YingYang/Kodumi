import type { ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { NavLink, useNavigate } from 'react-router-dom';
import { BookOpen, Home, LogOut, School, User } from 'lucide-react';
import { getSupabase } from '../lib/supabase';

type Props = {
  session: Session | null;
  children: ReactNode;
};

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/games', label: 'Classes', icon: School, end: false },
  { to: '/courses', label: 'Courses', icon: BookOpen, end: false },
  { to: '/account', label: 'Account', icon: User, end: false },
] as const;

/** App shell: brand row, main navigation, account email and sign out. */
export default function Layout({ session, children }: Props) {
  const navigate = useNavigate();

  async function signOut() {
    await getSupabase().auth.signOut();
    navigate('/login');
  }

  return (
    <div className="gm-shell">
      <header className="topbar">
        <div className="brand-row">
          <span className="brand-logo" aria-hidden="true">K</span>
          <span className="brand-text">
            <span className="brand-name">Kodumi</span>
            <span className="brand-tag">Kodumi for Instructors</span>
          </span>
        </div>
        <nav className="nav" aria-label="Main navigation">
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
          <button type="button" className="icon-btn" onClick={signOut} aria-label="Sign out" title="Sign out">
            <LogOut size={20} aria-hidden="true" />
          </button>
        </div>
      </header>
      <main className="content">{children}</main>
    </div>
  );
}
