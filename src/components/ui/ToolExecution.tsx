import { AlertCircle, Check, ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import { useState } from 'react';
import type { ToolTrace } from '../../types';

function redactSensitive(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (/token|password|secret|authorization|confirmation_id/i.test(k) && typeof v === 'string') {
        out[k] = `${v.slice(0, 6)}…(redacted)`;
      } else {
        out[k] = redactSensitive(v);
      }
    }
    return out;
  }
  return value;
}

function summarizeTool(trace: ToolTrace): { pendingLabel: string; doneLabel: string; failLabel: string } {
  const res = (trace.result ?? {}) as Record<string, unknown>;
  switch (trace.name) {
    case 'search_restaurants': {
      const count = typeof res.count === 'number' ? res.count : null;
      return {
        pendingLabel: 'Searching restaurants and checking safety rules…',
        doneLabel: count !== null ? `Found ${count} matching ${count === 1 ? 'restaurant' : 'restaurants'}` : 'Found suitable restaurants',
        failLabel: 'Could not search restaurants',
      };
    }
    case 'get_menu': {
      const dishCount = typeof res.dish_count === 'number' ? res.dish_count : null;
      return {
        pendingLabel: 'Inspecting restaurant menu and allergens…',
        doneLabel: dishCount !== null ? `Checked menu (${dishCount} verified dishes)` : 'Verified menu items',
        failLabel: 'Could not load restaurant menu',
      };
    }
    case 'add_to_cart':
      return {
        pendingLabel: 'Verifying diet & allergens and updating cart…',
        doneLabel: 'Updated your cart and calculated delivery estimate',
        failLabel: 'Item blocked by safety check',
      };
    case 'view_cart':
      return {
        pendingLabel: 'Checking your cart totals…',
        doneLabel: 'Verified cart items and delivery estimate',
        failLabel: 'Could not load cart',
      };
    case 'preview_order':
      return {
        pendingLabel: 'Validating dietary rules and preparing order preview…',
        doneLabel: 'Prepared order preview for confirmation',
        failLabel: 'Order preview validation failed',
      };
    case 'place_order':
      return {
        pendingLabel: 'Placing your confirmed order…',
        doneLabel: 'Confirmed and placed your order',
        failLabel: 'Order could not be placed',
      };
    case 'track_order':
      return {
        pendingLabel: 'Checking live order status…',
        doneLabel: 'Fetched latest order timeline',
        failLabel: 'Could not retrieve order status',
      };
    case 'cancel_order':
      return {
        pendingLabel: 'Cancelling order…',
        doneLabel: 'Cancelled order',
        failLabel: 'Order could not be cancelled',
      };
    default:
      return {
        pendingLabel: `Running ${trace.name}…`,
        doneLabel: `Completed ${trace.name}`,
        failLabel: `${trace.name} failed`,
      };
  }
}

function summarizeInput(args: Record<string, unknown>): string {
  const safe = redactSensitive(args) as Record<string, unknown>;
  const entries = Object.entries(safe).filter(([, v]) => v !== undefined && v !== null && v !== '');
  if (entries.length === 0) return 'No parameters';
  return entries
    .map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
    .join(' · ');
}

function summarizeOutput(trace: ToolTrace): string {
  if (trace.pending) return 'Waiting for response…';
  const res = trace.result as Record<string, unknown> | undefined;
  if (!trace.ok) {
    return typeof res?.message === 'string' ? res.message : 'Request was blocked or failed.';
  }
  switch (trace.name) {
    case 'search_restaurants':
      return `${res?.count ?? 0} open restaurants returned for ${res?.city ?? 'selected city'}`;
    case 'get_menu': {
      const rest = (res?.restaurant ?? {}) as Record<string, unknown>;
      return `${rest.name ?? 'Restaurant'} · ${res?.dish_count ?? 0} safe dishes`;
    }
    case 'add_to_cart':
    case 'view_cart':
      return `${res?.itemCount ?? 0} items · ₹${res?.total ?? 0}${res?.etaMinutes ? ` · ETA ${res.etaMinutes} min` : ''}`;
    case 'preview_order':
      return `Preview ready for ${res?.restaurant_name ?? 'order'} · ₹${res?.total ?? 0}`;
    case 'place_order':
    case 'track_order':
    case 'cancel_order':
      return `Order ${res?.id ?? ''} · Status: ${String(res?.status ?? '').replaceAll('_', ' ')}`;
    default:
      return 'Success';
  }
}

export function ToolExecution({ traces }: { traces: ToolTrace[] }) {
  const [expanded, setExpanded] = useState(false);

  if (traces.length === 0) return null;

  const anyPending = traces.some((t) => t.pending);
  const anyError = traces.some((t) => !t.pending && !t.ok);
  const totalMs = traces.reduce((sum, t) => sum + (t.durationMs ?? 0), 0);

  return (
    <div className="mb-2.5 rounded-xl border border-line bg-surface/90">
      <div className="space-y-1.5 px-3.5 py-2.5">
        {traces.map((trace) => {
          const labels = summarizeTool(trace);
          return (
            <div key={trace.id} className="flex items-center gap-2 text-xs">
              {trace.pending ? (
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-primary" />
              ) : trace.ok ? (
                <Check className="h-3.5 w-3.5 shrink-0 text-safe" />
              ) : (
                <AlertCircle className="h-3.5 w-3.5 shrink-0 text-danger" />
              )}
              <span
                className={
                  trace.pending
                    ? 'text-ink-muted'
                    : trace.ok
                      ? 'text-ink'
                      : 'text-danger'
                }
              >
                {trace.pending ? labels.pendingLabel : trace.ok ? labels.doneLabel : labels.failLabel}
              </span>
              {!trace.pending && trace.durationMs !== undefined && (
                <span className="ml-auto font-mono text-[11px] tabular-nums text-ink-subtle">
                  {trace.durationMs}ms
                </span>
              )}
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex w-full items-center justify-between border-t border-line px-3.5 py-2 text-[11px] font-medium text-ink-muted transition hover:bg-surface-muted/60 hover:text-ink cursor-pointer"
        aria-expanded={expanded}
      >
        <span>
          {anyPending
            ? 'Running live checks…'
            : anyError
              ? 'Inspect execution details (safety notice)'
              : `Inspect trace · ${traces.length} step${traces.length === 1 ? '' : 's'} · ${totalMs}ms`}
        </span>
        {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
      </button>

      {expanded && (
        <div className="space-y-2 border-t border-line bg-paper px-3.5 py-3">
          {traces.map((trace) => (
            <div key={trace.id} className="rounded-lg border border-line bg-surface p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <code className="font-mono font-semibold text-ink">{trace.name}</code>
                <span
                  className={`font-mono text-[11px] tabular-nums ${
                    trace.pending ? 'text-warn' : trace.ok ? 'text-safe' : 'text-danger'
                  }`}
                >
                  {trace.pending ? 'Running' : trace.ok ? `Success · ${trace.durationMs ?? 0}ms` : 'Blocked'}
                </span>
              </div>
              <div className="mt-1.5 text-ink-muted">
                <span className="font-medium text-ink">Input:</span> {summarizeInput(trace.args)}
              </div>
              <div className="mt-1 text-ink-muted">
                <span className="font-medium text-ink">Output:</span> {summarizeOutput(trace)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
