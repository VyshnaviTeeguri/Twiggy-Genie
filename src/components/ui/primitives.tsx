import { AlertTriangle, CheckCircle2, Flame, X } from 'lucide-react';
import {
  useEffect,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';

/* ---------- Button ---------- */
type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'subtle';
type ButtonSize = 'sm' | 'md' | 'lg';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    'bg-primary text-white hover:bg-primary-hover active:scale-[0.98] shadow-[0_1px_2px_rgba(243,111,69,0.25)] disabled:opacity-50 disabled:pointer-events-none',
  secondary:
    'bg-surface text-ink border border-line-strong hover:border-ink/30 hover:bg-surface-muted active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none',
  ghost:
    'bg-transparent text-ink-muted hover:text-ink hover:bg-surface-muted active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none',
  subtle:
    'bg-primary-soft text-primary hover:bg-primary hover:text-white active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none',
  danger:
    'bg-danger-soft text-danger border border-danger/20 hover:bg-danger hover:text-white active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-11 px-5 text-sm rounded-xl gap-2',
};

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex shrink-0 items-center justify-center whitespace-nowrap font-semibold transition-all duration-150 cursor-pointer ${BUTTON_VARIANTS[variant]} ${BUTTON_SIZES[size]} ${className}`}
      {...props}
    />
  );
}

/* ---------- Input & Select ---------- */
export function Input({ className = '', ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-10 w-full rounded-xl border border-line-strong bg-surface px-3.5 text-sm text-ink placeholder:text-ink-subtle transition focus:border-primary focus:outline-none ${className}`}
      {...props}
    />
  );
}

export function Select({ className = '', ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-10 w-full rounded-xl border border-line-strong bg-surface px-3 text-sm text-ink transition focus:border-primary focus:outline-none ${className}`}
      {...props}
    />
  );
}

/* ---------- DietaryBadge (FSSAI square mark) ---------- */
export function DietaryBadge({
  vegType,
  jainFriendly = false,
  compact = false,
}: {
  vegType: 'veg' | 'egg' | 'nonveg';
  jainFriendly?: boolean;
  compact?: boolean;
}) {
  const color =
    vegType === 'veg'
      ? { border: 'border-safe', dot: 'bg-safe', text: 'text-safe', label: jainFriendly ? 'Jain Veg' : 'Veg' }
      : vegType === 'egg'
        ? { border: 'border-warn', dot: 'bg-warn', text: 'text-warn', label: 'Egg' }
        : { border: 'border-danger', dot: 'bg-danger', text: 'text-danger', label: 'Non-Veg' };

  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${color.text}`}>
      <span
        className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border ${color.border}`}
        aria-hidden="true"
      >
        <span className={`h-1.5 w-1.5 rounded-full ${color.dot}`} />
      </span>
      {!compact && <span>{color.label}</span>}
    </span>
  );
}

/* ---------- SpiceIndicator ---------- */
export function SpiceIndicator({ level }: { level: number }) {
  const safeLevel = Math.max(0, Math.min(5, Math.round(level)));
  const label =
    safeLevel === 0
      ? 'No spice'
      : safeLevel <= 2
        ? 'Mild'
        : safeLevel === 3
          ? 'Medium'
          : safeLevel === 4
            ? 'Spicy'
            : 'Extra spicy';
  return (
    <span
      className="inline-flex items-center gap-1 text-xs text-ink-muted tabular-nums"
      title={`Spice level: ${safeLevel}/5 (${label})`}
    >
      <Flame className={`h-3.5 w-3.5 ${safeLevel >= 3 ? 'text-primary fill-primary/20' : 'text-ink-subtle'}`} />
      <span>{label}</span>
    </span>
  );
}

/* ---------- AllergenIndicator ---------- */
export function AllergenIndicator({ allergens }: { allergens: string[] }) {
  if (!allergens || allergens.length === 0) return null;
  const formatted = allergens.map((a) => a.replaceAll('_', ' ')).join(', ');
  return (
    <span className="inline-flex items-center gap-1 text-xs text-warn">
      <AlertTriangle className="h-3 w-3 shrink-0" />
      <span>Contains {formatted}</span>
    </span>
  );
}

/* ---------- PriceBreakdown ---------- */
export function PriceBreakdown({
  subtotal,
  deliveryFee,
  taxes,
  total,
  etaMinutes,
  compact = false,
}: {
  subtotal: number;
  deliveryFee: number;
  taxes: number;
  total: number;
  etaMinutes?: number | null;
  compact?: boolean;
}) {
  return (
    <div className={compact ? 'space-y-1.5 text-xs' : 'space-y-2 text-sm'}>
      <div className="flex items-center justify-between text-ink-muted">
        <span>Subtotal</span>
        <span className="font-mono tabular-nums text-ink">₹{subtotal}</span>
      </div>
      <div className="flex items-center justify-between text-ink-muted">
        <span>
          Delivery fee{deliveryFee === 0 && subtotal > 0 ? ' (Free)' : ''}
          {etaMinutes ? ` · ${etaMinutes} min` : ''}
        </span>
        <span className="font-mono tabular-nums text-ink">
          {deliveryFee === 0 ? 'Free' : `₹${deliveryFee}`}
        </span>
      </div>
      <div className="flex items-center justify-between text-ink-muted">
        <span>Taxes &amp; GST (5%)</span>
        <span className="font-mono tabular-nums text-ink">₹{taxes}</span>
      </div>
      <div className="flex items-center justify-between border-t border-line pt-2.5 font-display text-base font-bold text-ink">
        <span>Total</span>
        <span className="font-mono tabular-nums">₹{total}</span>
      </div>
    </div>
  );
}

/* ---------- Modal ---------- */
export function Modal({
  open,
  onClose,
  title,
  subtitle,
  maxWidth = 'max-w-lg',
  children,
}: {
  open: boolean;
  onClose?: () => void;
  title: string;
  subtitle?: string;
  maxWidth?: string;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open || !onClose) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#242424]/40 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && onClose) onClose();
      }}
    >
      <div
        className={`animate-modal-in w-full ${maxWidth} overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-modal)]`}
      >
        <div className="flex items-start justify-between border-b border-line px-6 py-5">
          <div>
            <h2 id="modal-title" className="font-display text-lg font-bold text-ink">
              {title}
            </h2>
            {subtitle && <p className="mt-1 text-sm text-ink-muted">{subtitle}</p>}
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink cursor-pointer"
              aria-label="Close dialog"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

/* ---------- Toast ---------- */
export function Toast({
  kind,
  text,
  onDismiss,
}: {
  kind: 'info' | 'error' | 'ok';
  text: string;
  onDismiss: () => void;
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`animate-message-in fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-2.5 rounded-xl border px-4 py-2.5 text-sm font-medium shadow-[var(--shadow-modal)] ${
        kind === 'error'
          ? 'border-danger/25 bg-surface text-danger'
          : kind === 'ok'
            ? 'border-safe/25 bg-surface text-ink'
            : 'border-line bg-surface text-ink'
      }`}
    >
      {kind === 'ok' && <CheckCircle2 className="h-4 w-4 shrink-0 text-safe" />}
      {kind === 'error' && <AlertTriangle className="h-4 w-4 shrink-0 text-danger" />}
      <span>{text}</span>
      <button
        type="button"
        onClick={onDismiss}
        className="ml-1 rounded p-0.5 text-ink-subtle hover:text-ink cursor-pointer"
        aria-label="Dismiss notification"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

/* ---------- Skeleton ---------- */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-surface-muted ${className}`} />;
}

export function FoodCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      <Skeleton className="aspect-[4/3] w-full rounded-none" />
      <div className="space-y-2.5 p-4">
        <Skeleton className="h-4 w-3/4" />
        <Skeleton className="h-3 w-1/2" />
        <div className="flex items-center justify-between pt-2">
          <Skeleton className="h-5 w-16" />
          <Skeleton className="h-8 w-20 rounded-lg" />
        </div>
      </div>
    </div>
  );
}

/* ---------- EmptyState ---------- */
export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-surface-muted text-ink-muted">
        {icon}
      </div>
      <h3 className="mt-4 font-display text-base font-semibold text-ink">{title}</h3>
      <p className="mt-1.5 max-w-xs text-sm leading-relaxed text-ink-muted">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
