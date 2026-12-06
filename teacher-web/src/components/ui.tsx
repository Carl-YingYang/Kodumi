import type { CSSProperties, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { AlertTriangle, RefreshCw, Sparkles } from 'lucide-react';

import { ACCENT_CLASS, initialsOf, type AccentName } from '../theme';

/**
 * Shared neo-brutalist primitives for the Game Master Dashboard.
 * Each component mirrors a Student App primitive (see
 * src/components/ui/primitives.tsx of the mobile app) using the same tokens.
 */

// ---------------------------------------------------------------------------
// NeoCard
// ---------------------------------------------------------------------------
export interface NeoCardProps {
  children: ReactNode;
  className?: string;
  /** Accent background name (mirrors the app's NeoCard `bg` prop). */
  bg?: AccentName;
  style?: CSSProperties;
}

export function NeoCard({ children, className, bg, style }: NeoCardProps) {
  const classes = ['neo-card'];
  if (bg) classes.push(ACCENT_CLASS[bg]);
  if (className) classes.push(className);
  return (
    <section className={classes.join(' ')} style={style}>
      {children}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Chip
// ---------------------------------------------------------------------------
export interface ChipProps {
  label: string;
  icon?: LucideIcon;
  bg?: AccentName | 'surface' | 'mint' | 'locked';
  className?: string;
}

export function Chip({ label, icon: Icon, bg = 'blue', className }: ChipProps) {
  const classes = ['chip', chipBgClass(bg)];
  if (className) classes.push(className);
  return (
    <span className={classes.join(' ')}>
      {Icon ? <Icon size={13} aria-hidden="true" /> : null}
      {label}
    </span>
  );
}

function chipBgClass(bg: NonNullable<ChipProps['bg']>): string {
  switch (bg) {
    case 'surface':
      return 'chip-surface';
    case 'mint':
      return 'accent-mint';
    case 'locked':
      return 'chip-locked';
    default:
      return ACCENT_CLASS[bg];
  }
}

// ---------------------------------------------------------------------------
// SectionTitle
// ---------------------------------------------------------------------------
export interface SectionTitleProps {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}

export function SectionTitle({ title, subtitle, right }: SectionTitleProps) {
  return (
    <div className="section-row">
      <div className="section-row-text">
        <h2 className="section-title">{title}</h2>
        {subtitle ? <p className="section-subtitle">{subtitle}</p> : null}
      </div>
      {right}
    </div>
  );
}

// ---------------------------------------------------------------------------
// ProgressBar (mirrors the animated bar used across the app)
// ---------------------------------------------------------------------------
export interface ProgressBarProps {
  /** 0..100 (pass pre-computed percentages). */
  value: number;
  color?: 'primary' | 'success' | 'gold';
  height?: 'md' | 'sm' | 'xs';
  className?: string;
}

export function ProgressBar({ value, color = 'primary', height = 'md', className }: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const classes = ['progress', `progress-${height}`, `progress-fill-${color}`];
  if (className) classes.push(className);
  return (
    <div className={classes.join(' ')} role="progressbar" aria-valuenow={clamped} aria-valuemin={0} aria-valuemax={100}>
      <div className="progress-fill" style={{ width: `${clamped}%` }} />
    </div>
  );
}

// ---------------------------------------------------------------------------
// StatTile (mirrors the app's StatTile)
// ---------------------------------------------------------------------------
export interface StatTileProps {
  label: string;
  value: string;
  icon: LucideIcon;
  bg?: AccentName;
  iconColor?: 'ink' | 'success' | 'gold' | 'danger';
}

export function StatTile({ label, value, icon: Icon, bg = 'blue', iconColor = 'ink' }: StatTileProps) {
  return (
    <section className={`neo-card stat-tile ${ACCENT_CLASS[bg]}`}>
      <span className="stat-icon">
        <Icon size={18} className={`stat-icon-${iconColor}`} aria-hidden="true" />
      </span>
      <span className="stat-value">{value}</span>
      {/* Core metric labels must stay fully readable - never truncated. */}
      <span className="stat-label">{label}</span>
    </section>
  );
}

// ---------------------------------------------------------------------------
// DetailCell (mirrors CourseProgressCard DetailCell)
// ---------------------------------------------------------------------------
export interface DetailCellProps {
  label: string;
  value: string;
  icon?: LucideIcon;
}

export function DetailCell({ label, value, icon: Icon }: DetailCellProps) {
  return (
    <div className="detail-cell accent-blue">
      <span className="detail-cell-head">
        {Icon ? <Icon size={13} aria-hidden="true" /> : null}
        <span className="detail-label">{label}</span>
      </span>
      <span className="detail-value">{value}</span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// AvatarTile (first-letter game roster avatar)
// ---------------------------------------------------------------------------
export function AvatarTile({ name, size = 'md' }: { name?: string | null; size?: 'md' | 'lg' }) {
  return <span className={`avatar avatar-${size}`} aria-hidden="true">{initialsOf(name)}</span>;
}

// ---------------------------------------------------------------------------
// PageHeader
// ---------------------------------------------------------------------------
export interface PageHeaderProps {
  kicker?: string;
  title: string;
  subtitle?: string;
  right?: ReactNode;
}

export function PageHeader({ kicker, title, subtitle, right }: PageHeaderProps) {
  return (
    <header className="page-header">
      <div>
        {kicker ? <p className="kicker">{kicker}</p> : null}
        <h1 className="page-title">{title}</h1>
        {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
      </div>
      {right}
    </header>
  );
}

// ---------------------------------------------------------------------------
// Empty state (mirrors the app's lockedBg emptyNote style)
// ---------------------------------------------------------------------------
export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  note?: string;
  centered?: boolean;
  mascot?: string;
}

export function EmptyState({ icon: Icon = Sparkles, title, note, centered = false, mascot }: EmptyStateProps) {
  return (
    <div className={`empty-state${centered ? ' empty-state-centered' : ''}`}>
      {mascot ? (
        <img src={mascot} alt="" className="mascot mascot-sm" loading="lazy" />
      ) : (
        <span className="empty-icon">
          <Icon size={16} aria-hidden="true" />
        </span>
      )}
      <div>
        <p className="empty-title">{title}</p>
        {note ? <p className="empty-note">{note}</p> : null}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Loading state (restrained skeleton, app-consistent colors)
// ---------------------------------------------------------------------------
export function LoadingState({ label, rows = 3 }: { label: string; rows?: number }) {
  return (
    <div className="loading-state" role="status" aria-live="polite">
      <span className="loading-label">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <span key={index} className="skeleton" style={{ width: `${92 - index * 14}%` }} />
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Error state
// ---------------------------------------------------------------------------
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-box" role="alert">
      <AlertTriangle size={16} aria-hidden="true" />
      <span className="error-text">{message}</span>
      {onRetry ? (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          <RefreshCw size={14} aria-hidden="true" />
          Retry
        </button>
      ) : null}
    </div>
  );
}
