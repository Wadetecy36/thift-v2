import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Link } from '../../lib/router';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  eyebrow?: string;
  actions?: React.ReactNode;
  backLink?: { to: string; label: string };
}

export function PageHeader({
  title,
  subtitle,
  eyebrow,
  actions,
  backLink,
}: PageHeaderProps) {
  return (
    <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-brand-border">
      <div className="min-w-0 space-y-1">
        {backLink && (
          <Link
            to={backLink.to}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-muted hover:text-brand-green transition-colors mb-1"
          >
            {backLink.label}
          </Link>
        )}
        {eyebrow && (
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-green">
            {eyebrow}
          </p>
        )}
        <h1 className="type-h1 break-anywhere">{title}</h1>
        {subtitle && <p className="type-support max-w-2xl">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </header>
  );
}

interface EmptyStateCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  primaryAction?: { label: string; to?: string; onClick?: () => void };
  secondaryAction?: { label: string; to?: string; onClick?: () => void };
  tone?: 'brand' | 'neutral' | 'danger';
  compact?: boolean;
}

export function EmptyStateCard({
  icon: Icon,
  title,
  description,
  primaryAction,
  secondaryAction,
  tone = 'brand',
  compact = false,
}: EmptyStateCardProps) {
  const iconBoxClass =
    tone === 'danger'
      ? 'bg-[var(--th-accent-terracotta-soft)] text-brand-terracotta border border-brand-terracotta/30'
      : tone === 'neutral'
        ? 'bg-brand-surface-alt border border-brand-border text-brand-muted'
        : 'bg-brand-green-soft text-brand-primary-soft-ink border border-brand-green/30';

  return (
    <div
      className={`ui-card text-center space-y-4 ${
        compact ? 'p-7 sm:p-8' : 'max-w-lg mx-auto p-8 sm:p-10'
      }`}
    >
      <div
        className={`w-12 h-12 rounded-xl flex items-center justify-center mx-auto ${iconBoxClass}`}
      >
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <div className="space-y-1.5">
        <h2 className="font-display font-bold text-xl text-brand-ink">{title}</h2>
        <p className="text-sm text-brand-muted leading-relaxed max-w-md mx-auto">
          {description}
        </p>
      </div>
      {(primaryAction || secondaryAction) && (
        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
          {primaryAction &&
            (primaryAction.to ? (
              <Link to={primaryAction.to} className="ui-btn-primary">
                {primaryAction.label}
              </Link>
            ) : (
              <button
                type="button"
                onClick={primaryAction.onClick}
                className="ui-btn-primary"
              >
                {primaryAction.label}
              </button>
            ))}
          {secondaryAction &&
            (secondaryAction.to ? (
              <Link to={secondaryAction.to} className="ui-btn-secondary">
                {secondaryAction.label}
              </Link>
            ) : (
              <button
                type="button"
                onClick={secondaryAction.onClick}
                className="ui-btn-secondary"
              >
                {secondaryAction.label}
              </button>
            ))}
        </div>
      )}
    </div>
  );
}

interface SectionCardProps {
  title?: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
}

export function SectionCard({
  title,
  subtitle,
  action,
  children,
  className = '',
  bodyClassName = 'p-5 sm:p-6',
}: SectionCardProps) {
  return (
    <section className={`ui-card overflow-hidden ${className}`}>
      {(title || subtitle || action) && (
        <div className="px-5 py-4 border-b border-brand-border flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="font-display font-bold text-base sm:text-lg text-brand-ink">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-brand-muted mt-0.5">{subtitle}</p>
            )}
          </div>
          {action && <div className="shrink-0">{action}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

type StatusTone =
  | 'success'
  | 'warning'
  | 'danger'
  | 'neutral'
  | 'brand'
  | 'mustard'
  | 'terracotta';

const STATUS_TONE_CLASSES: Record<StatusTone, string> = {
  success:
    'bg-brand-green-soft text-brand-primary-soft-ink border-brand-green/40',
  brand:
    'bg-brand-green-soft text-brand-primary-soft-ink border-brand-green/40',
  warning:
    'bg-[var(--th-status-warning-bg)] text-[var(--th-status-warning-ink)] border-[color:color-mix(in_srgb,var(--th-status-warning-border)_45%,transparent)]',
  mustard:
    'bg-brand-mustard text-brand-mustard-fg border-brand-border-strong',
  danger:
    'bg-[var(--th-accent-terracotta-soft)] text-[var(--th-accent-terracotta-soft-ink)] border-brand-terracotta/40',
  terracotta:
    'bg-brand-terracotta-surface text-brand-terracotta-surface-fg border-brand-border-strong',
  neutral:
    'bg-brand-surface-alt text-brand-ink border-brand-border',
};

export function StatusTag({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: React.ReactNode;
  tone?: StatusTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-md border text-xs font-semibold leading-snug whitespace-nowrap ${STATUS_TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
