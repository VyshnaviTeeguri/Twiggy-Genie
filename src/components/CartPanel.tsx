import {
  AlertTriangle,
  Clock,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { getFoodImage } from '../lib/foodImages';
import type { CartItem as CartItemType, CartState } from '../types';
import {
  Button,
  DietaryBadge,
  EmptyState,
  PriceBreakdown,
} from './ui/primitives';

/* ---------- Reusable CartItem ---------- */
function CartItemRow({
  item,
  busy,
  onUpdateQty,
  onRemove,
}: {
  item: CartItemType;
  busy: boolean;
  onUpdateQty: (dishId: string, qty: number) => void;
  onRemove: (dishId: string) => void;
}) {
  return (
    <div className="flex gap-3 rounded-xl border border-line bg-paper/70 p-2.5 transition-colors hover:border-line-strong">
      <img
        src={getFoodImage(undefined, item.dishName)}
        alt={item.dishName}
        className="h-14 w-14 shrink-0 rounded-lg object-cover bg-surface-muted"
      />
      <div className="flex min-w-0 flex-1 flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <DietaryBadge vegType={item.vegType} jainFriendly={item.jainFriendly} compact />
              <h4 className="truncate text-[13px] font-semibold text-ink">{item.dishName}</h4>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted tabular-nums">₹{item.unitPrice} each</p>
          </div>
          <button
            type="button"
            onClick={() => onRemove(item.dishId)}
            disabled={busy}
            className="rounded p-1 text-ink-subtle transition hover:bg-danger-soft hover:text-danger disabled:opacity-40 cursor-pointer"
            aria-label={`Remove ${item.dishName}`}
          >
            <Trash2 className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="mt-2 flex items-center justify-between">
          <div className="inline-flex items-center rounded-lg border border-line bg-surface">
            <button
              type="button"
              onClick={() => onUpdateQty(item.dishId, item.quantity - 1)}
              disabled={busy}
              className="px-2 py-1 text-ink-muted transition hover:text-ink disabled:opacity-40 cursor-pointer"
              aria-label={`Decrease quantity of ${item.dishName}`}
            >
              <Minus className="h-3 w-3" />
            </button>
            <span className="min-w-[22px] text-center font-mono text-xs font-semibold tabular-nums text-ink">
              {item.quantity}
            </span>
            <button
              type="button"
              onClick={() => onUpdateQty(item.dishId, item.quantity + 1)}
              disabled={busy}
              className="px-2 py-1 text-ink-muted transition hover:text-ink disabled:opacity-40 cursor-pointer"
              aria-label={`Increase quantity of ${item.dishName}`}
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
          <span className="font-mono text-sm font-semibold tabular-nums text-ink">
            ₹{item.lineTotal}
          </span>
        </div>
      </div>
    </div>
  );
}

interface CartPanelProps {
  cart: CartState;
  busy: boolean;
  error: string | null;
  onUpdateQty: (dishId: string, qty: number) => void;
  onRemoveItem: (dishId: string) => void;
  onClearCart: () => void;
  onReviewOrder: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function CartPanel({
  cart,
  busy,
  error,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onReviewOrder,
  mobileOpen,
  onCloseMobile,
}: CartPanelProps) {
  const [bump, setBump] = useState(false);

  useEffect(() => {
    if (cart.itemCount === 0) return;
    setBump(true);
    const id = window.setTimeout(() => setBump(false), 260);
    return () => window.clearTimeout(id);
  }, [cart.itemCount, cart.total]);

  const panelContent = (
    <div className="flex h-full flex-col border-l border-line bg-surface">
      <div className="flex items-center justify-between border-b border-line px-4 py-4">
        <div className="flex items-center gap-2">
          <ShoppingBag className={`h-4 w-4 text-primary ${bump ? 'animate-cart-bump' : ''}`} />
          <h3 className="font-display text-[15px] font-bold text-ink">
            Your order
            {cart.itemCount > 0 && (
              <span className="ml-1.5 font-mono text-xs font-semibold tabular-nums text-ink-muted">
                ({cart.itemCount})
              </span>
            )}
          </h3>
        </div>
        <div className="flex items-center gap-1">
          {cart.items.length > 0 && (
            <button
              type="button"
              onClick={onClearCart}
              disabled={busy}
              className="rounded-lg px-2 py-1 text-xs font-medium text-ink-muted transition hover:bg-danger-soft hover:text-danger disabled:opacity-40 cursor-pointer"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={onCloseMobile}
            className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted xl:hidden cursor-pointer"
            aria-label="Close cart drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="thin-scroll flex-1 overflow-y-auto px-4 py-4">
        {cart.items.length === 0 ? (
          <div className="flex h-full items-center justify-center">
            <EmptyState
              icon={<ShoppingBag className="h-5 w-5" />}
              title="Your cart is empty"
              description="Ask Genie for a meal or tap Add on any recommendation to build your order."
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="border-b border-line pb-3">
              <div className="font-display text-sm font-bold text-ink">
                {cart.restaurantName}
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
                <span>{cart.restaurantCity}</span>
                {cart.etaMinutes && (
                  <>
                    <span className="text-line-strong">·</span>
                    <span className="inline-flex items-center gap-1 tabular-nums text-ink">
                      <Clock className="h-3 w-3 text-primary" />
                      {cart.etaMinutes} min delivery
                    </span>
                  </>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {cart.items.map((item) => (
                <CartItemRow
                  key={item.dishId}
                  item={item}
                  busy={busy}
                  onUpdateQty={onUpdateQty}
                  onRemove={onRemoveItem}
                />
              ))}
            </div>

            {cart.safetyWarnings.length > 0 ? (
              <div className="rounded-xl border border-danger/25 bg-danger-soft p-3 text-xs text-danger">
                <div className="flex items-center gap-1.5 font-semibold">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Action needed before checkout
                </div>
                <ul className="mt-1 list-disc space-y-0.5 pl-4">
                  {cart.safetyWarnings.map((w, i) => (
                    <li key={i}>{w}</li>
                  ))}
                </ul>
              </div>
            ) : (
              <div className="flex items-center gap-2 text-xs font-medium text-safe">
                <ShieldCheck className="h-4 w-4 shrink-0" />
                <span>Diet &amp; allergen checks passed</span>
              </div>
            )}

            {!cart.withinBudget && (
              <div className="flex items-start gap-2 rounded-xl border border-warn/25 bg-warn-soft px-3 py-2 text-xs text-warn">
                <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>
                  Above your ₹{cart.userBudget} budget by ₹{cart.total - cart.userBudget}.
                </span>
              </div>
            )}

            <div className="border-t border-line pt-3">
              <PriceBreakdown
                subtotal={cart.subtotal}
                deliveryFee={cart.deliveryFee}
                taxes={cart.taxes}
                total={cart.total}
                etaMinutes={cart.etaMinutes}
                compact
              />
            </div>
          </div>
        )}

        {error && (
          <div className="mt-3 rounded-xl border border-danger/25 bg-danger-soft px-3 py-2.5 text-xs text-danger">
            {error}
          </div>
        )}
      </div>

      {cart.items.length > 0 && (
        <div className="border-t border-line bg-surface p-4">
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            disabled={busy || cart.safetyWarnings.length > 0 || !cart.restaurantOpen}
            onClick={onReviewOrder}
          >
            {busy ? 'Preparing preview…' : `Review order · ₹${cart.total}`}
          </Button>
          <p className="mt-2 text-center text-[11px] text-ink-subtle">
            You&apos;ll confirm once more before anything is placed.
          </p>
        </div>
      )}
    </div>
  );

  return (
    <>
      <aside className="hidden w-[320px] shrink-0 xl:block">{panelContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex justify-end xl:hidden">
          <button
            type="button"
            className="flex-1 bg-[#242424]/40"
            onClick={onCloseMobile}
            aria-label="Close cart overlay"
          />
          <div className="w-[320px] max-w-[90vw]">{panelContent}</div>
        </div>
      )}
    </>
  );
}
