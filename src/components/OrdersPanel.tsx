import { Clock, FastForward, MapPin, Package, XCircle } from 'lucide-react';
import { useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { getFoodImage } from '../lib/foodImages';
import type { OrderRecord } from '../types';
import { OrderTimeline } from './ui/OrderTimeline';
import { Button, EmptyState, PriceBreakdown } from './ui/primitives';

interface OrdersPanelProps {
  token: string;
  orders: OrderRecord[];
  selectedOrderId: string | null;
  onSelectOrder: (id: string) => void;
  onOrderUpdated: (order: OrderRecord) => void;
  onExplore: () => void;
}

export function OrdersPanel({
  token,
  orders,
  selectedOrderId,
  onSelectOrder,
  onOrderUpdated,
  onExplore,
}: OrdersPanelProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeOrder = orders.find((o) => o.id === selectedOrderId) ?? orders[0] ?? null;

  useEffect(() => {
    if (!activeOrder) return;
    if (activeOrder.status === 'DELIVERED' || activeOrder.status === 'CANCELLED') return;

    const controller = new AbortController();
    const listen = async () => {
      try {
        const res = await fetch(`/api/orders/${encodeURIComponent(activeOrder.id)}/stream`, {
          headers: { Authorization: `Bearer ${token}` },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() ?? '';
          for (const block of blocks) {
            const line = block.split('\n').find((l) => l.startsWith('data:'));
            if (!line) continue;
            try {
              const updated = JSON.parse(line.slice(5).trim()) as OrderRecord;
              if (updated && updated.id) onOrderUpdated(updated);
            } catch {
              // ignore keepalive
            }
          }
        }
      } catch {
        // aborted on unmount
      }
    };
    void listen();
    return () => controller.abort();
  }, [activeOrder?.id, activeOrder?.status, token, onOrderUpdated]);

  const handleAdvance = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await api.advanceOrder(token, id);
      onOrderUpdated(res.order);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to advance order status.');
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (id: string) => {
    setBusyId(id);
    setError(null);
    try {
      const res = await api.cancelOrder(token, id, 'Cancelled by customer');
      onOrderUpdated(res.order);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to cancel order.');
    } finally {
      setBusyId(null);
    }
  };

  if (orders.length === 0) {
    return (
      <div className="flex h-full items-center justify-center bg-paper p-6">
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No orders yet"
          description="Once you place an order, track its live preparation and delivery progress right here."
          action={
            <Button variant="primary" onClick={onExplore}>
              Browse restaurants
            </Button>
          }
        />
      </div>
    );
  }

  const canCancel =
    activeOrder &&
    (activeOrder.status === 'PLACED' ||
      activeOrder.status === 'ACCEPTED' ||
      activeOrder.status === 'PREPARING');
  const canAdvance =
    activeOrder && activeOrder.status !== 'DELIVERED' && activeOrder.status !== 'CANCELLED';

  return (
    <div className="thin-scroll h-full overflow-y-auto bg-paper px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
          Order history &amp; tracking
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Live status updates from the kitchen straight to your door.
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-danger/25 bg-danger-soft px-4 py-2.5 text-sm text-danger">
            {error}
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="space-y-2.5 lg:col-span-1">
            {orders.map((ord) => {
              const selected = activeOrder?.id === ord.id;
              return (
                <button
                  key={ord.id}
                  type="button"
                  onClick={() => onSelectOrder(ord.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition cursor-pointer ${
                    selected
                      ? 'border-primary bg-primary-soft/50 shadow-[var(--shadow-soft)]'
                      : 'border-line bg-surface hover:border-line-strong'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="truncate font-display text-sm font-bold text-ink">
                      {ord.restaurantName}
                    </span>
                    <span className="font-mono text-xs font-bold tabular-nums text-ink">
                      ₹{ord.total}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center justify-between text-xs">
                    <span className="font-mono text-ink-subtle">{ord.id}</span>
                    <span
                      className={`font-semibold ${
                        ord.status === 'CANCELLED'
                          ? 'text-danger'
                          : ord.status === 'DELIVERED'
                            ? 'text-safe'
                            : 'text-primary'
                      }`}
                    >
                      {ord.status.replaceAll('_', ' ').toLowerCase().replace(/^./, (c) => c.toUpperCase())}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {activeOrder && (
            <div className="space-y-6 rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-soft)] lg:col-span-2">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-5">
                <div>
                  <h2 className="font-display text-xl font-bold text-ink">
                    {activeOrder.restaurantName}
                  </h2>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-muted">
                    <span className="font-mono">{activeOrder.id}</span>
                    <span className="text-line-strong">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums">
                      <Clock className="h-3.5 w-3.5 text-primary" />
                      ETA ~{activeOrder.etaMinutes} min
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center gap-1.5 text-xs text-ink-muted">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                    <span>
                      {activeOrder.deliveryAddress}, {activeOrder.deliveryCity}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {canAdvance && (
                    <Button
                      size="sm"
                      variant="secondary"
                      disabled={busyId === activeOrder.id}
                      onClick={() => void handleAdvance(activeOrder.id)}
                    >
                      <FastForward className="h-3.5 w-3.5" />
                      Next status
                    </Button>
                  )}
                  {canCancel && (
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={busyId === activeOrder.id}
                      onClick={() => void handleCancel(activeOrder.id)}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel order
                    </Button>
                  )}
                </div>
              </div>

              <OrderTimeline order={activeOrder} />

              <div className="border-t border-line pt-5">
                <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                  Ordered items
                </h3>
                <div className="space-y-2.5">
                  {activeOrder.items.map((item) => (
                    <div key={item.dishId} className="flex items-center gap-3">
                      <img
                        src={getFoodImage(undefined, item.dishName)}
                        alt={item.dishName}
                        className="h-11 w-11 shrink-0 rounded-lg object-cover bg-surface-muted"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-medium text-ink">
                          {item.dishName}
                        </div>
                        <div className="text-xs text-ink-muted tabular-nums">
                          Qty {item.quantity} × ₹{item.unitPrice}
                        </div>
                      </div>
                      <span className="font-mono text-sm font-semibold tabular-nums text-ink">
                        ₹{item.lineTotal}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-xl border border-line bg-paper p-4">
                  <PriceBreakdown
                    subtotal={activeOrder.subtotal}
                    deliveryFee={activeOrder.deliveryFee}
                    taxes={activeOrder.taxes}
                    total={activeOrder.total}
                    compact
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
