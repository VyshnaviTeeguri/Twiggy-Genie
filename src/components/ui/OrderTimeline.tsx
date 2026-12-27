import { Check, XCircle } from 'lucide-react';
import type { OrderRecord } from '../../types';

const STAGES = [
  { key: 'PLACED', label: 'Placed' },
  { key: 'ACCEPTED', label: 'Accepted' },
  { key: 'PREPARING', label: 'Preparing' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for delivery' },
  { key: 'DELIVERED', label: 'Delivered' },
] as const;

export function OrderTimeline({ order }: { order: OrderRecord }) {
  const currentIdx = STAGES.findIndex((s) => s.key === order.status);

  if (order.status === 'CANCELLED') {
    return (
      <div className="flex items-start gap-3 rounded-xl border border-danger/25 bg-danger-soft p-4 text-danger">
        <XCircle className="mt-0.5 h-5 w-5 shrink-0" />
        <div>
          <div className="font-display text-sm font-bold">Order cancelled</div>
          <p className="mt-0.5 text-xs text-danger/90">
            {order.cancellationReason || 'This order was cancelled and will not progress further.'}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-5 gap-2">
        {STAGES.map((stage, idx) => {
          const completed = currentIdx >= idx;
          const isCurrent = currentIdx === idx;
          return (
            <div key={stage.key} className="flex flex-col items-start gap-2">
              <div className="flex w-full items-center gap-1.5">
                <div
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-xs transition-colors ${
                    completed
                      ? 'border-primary bg-primary text-white'
                      : 'border-line-strong bg-surface text-ink-subtle'
                  }`}
                >
                  {completed ? <Check className="h-3.5 w-3.5" /> : <span className="h-1.5 w-1.5 rounded-full bg-line-strong" />}
                </div>
                {idx < STAGES.length - 1 && (
                  <div
                    className={`h-0.5 flex-1 rounded-full transition-colors ${
                      currentIdx > idx ? 'bg-primary' : 'bg-line'
                    }`}
                  />
                )}
              </div>
              <span
                className={`text-[11px] leading-tight ${
                  isCurrent
                    ? 'font-bold text-ink'
                    : completed
                      ? 'font-medium text-ink'
                      : 'text-ink-subtle'
                }`}
              >
                {stage.label}
              </span>
            </div>
          );
        })}
      </div>

      <div className="space-y-2.5 border-t border-line pt-4">
        <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
          Status timestamps
        </div>
        <div className="space-y-2">
          {order.events.map((ev, i) => (
            <div key={i} className="flex items-start justify-between gap-3 text-xs">
              <div className="min-w-0">
                <span className="font-semibold text-ink">
                  {ev.status.replaceAll('_', ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}
                </span>
                <span className="text-ink-muted"> — {ev.note}</span>
              </div>
              <time className="shrink-0 font-mono text-[11px] tabular-nums text-ink-subtle">
                {new Date(ev.createdAt).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </time>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
