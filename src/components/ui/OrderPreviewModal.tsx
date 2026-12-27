import { AlertTriangle, Clock, MapPin, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getFoodImage } from '../../lib/foodImages';
import type { OrderPreview } from '../../types';
import { Button, DietaryBadge, Modal, PriceBreakdown } from './primitives';

interface OrderPreviewModalProps {
  preview: OrderPreview | null;
  busy: boolean;
  error: string | null;
  onConfirm: (confirmationId: string, highValueConfirmed: boolean) => void;
  onClose: () => void;
}

export function OrderPreviewModal({
  preview,
  busy,
  error,
  onConfirm,
  onClose,
}: OrderPreviewModalProps) {
  const [highValueChecked, setHighValueChecked] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState<number>(300);

  useEffect(() => {
    setHighValueChecked(false);
    if (!preview) return;
    const update = () => {
      const diff = Math.max(0, Math.floor((new Date(preview.expires_at).getTime() - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [preview]);

  if (!preview) return null;

  const expired = secondsLeft === 0;
  const minutes = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <Modal
      open={Boolean(preview)}
      onClose={busy ? undefined : onClose}
      title="Review your order"
      subtitle={`From ${preview.restaurant_name}`}
      maxWidth="max-w-lg"
    >
      <div className="thin-scroll max-h-[75vh] space-y-5 overflow-y-auto px-6 py-5">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-paper px-4 py-3 text-xs">
          <div className="flex items-start gap-2 text-ink">
            <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <div>
              <div className="font-semibold text-ink">Delivery address</div>
              <div className="text-ink-muted">
                {preview.delivery_address}, {preview.delivery_city}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 font-medium text-ink tabular-nums">
            <Clock className="h-3.5 w-3.5 text-primary" />
            {preview.eta_minutes} min ETA
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="flex items-center gap-2 rounded-xl border border-safe/20 bg-safe-soft px-3.5 py-2.5 text-xs font-medium text-safe">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Dietary preferences verified</span>
          </div>
          <div className="flex items-center gap-2 rounded-xl border border-safe/20 bg-safe-soft px-3.5 py-2.5 text-xs font-medium text-safe">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Allergen restrictions verified</span>
          </div>
        </div>

        <div>
          <div className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-ink-subtle">
            Items ({preview.items.reduce((s, i) => s + i.quantity, 0)})
          </div>
          <div className="divide-y divide-line rounded-xl border border-line bg-surface">
            {preview.items.map((item) => (
              <div key={item.dishId} className="flex items-center gap-3 p-3">
                <img
                  src={getFoodImage(undefined, item.dishName)}
                  alt={item.dishName}
                  className="h-12 w-12 shrink-0 rounded-lg object-cover bg-surface-muted"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <DietaryBadge vegType={item.vegType} jainFriendly={item.jainFriendly} compact />
                    <span className="truncate text-sm font-semibold text-ink">{item.dishName}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-ink-muted tabular-nums">
                    Qty {item.quantity} × ₹{item.unitPrice}
                  </div>
                </div>
                <div className="font-mono text-sm font-semibold tabular-nums text-ink">
                  ₹{item.lineTotal}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-line bg-paper p-4">
          <PriceBreakdown
            subtotal={preview.subtotal}
            deliveryFee={preview.delivery_fee}
            taxes={preview.taxes}
            total={preview.total}
            etaMinutes={preview.eta_minutes}
          />
        </div>

        {!preview.within_budget && (
          <div className="flex items-start gap-2 rounded-xl border border-warn/25 bg-warn-soft px-3.5 py-2.5 text-xs text-warn">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              This total (₹{preview.total}) is above your default budget of ₹{preview.user_budget}.
            </span>
          </div>
        )}

        {preview.requires_high_value_approval && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-warn/35 bg-warn-soft p-3.5 text-xs text-ink">
            <input
              type="checkbox"
              checked={highValueChecked}
              onChange={(e) => setHighValueChecked(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-[#F36F45]"
            />
            <span>
              <strong>High-value confirmation required:</strong> I explicitly authorize placing this order of{' '}
              <strong className="tabular-nums">₹{preview.total}</strong> (exceeds ₹2,000 limit).
            </span>
          </label>
        )}

        {error && (
          <div className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
            {error}
          </div>
        )}

        <div className="flex items-center justify-between text-[11px] text-ink-subtle tabular-nums">
          <span>Price lock expires in {minutes}:{secs}</span>
          <span>Confirmation required before charging</span>
        </div>

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Go back and edit
          </Button>
          <Button
            variant="primary"
            disabled={
              busy ||
              expired ||
              (preview.requires_high_value_approval && !highValueChecked)
            }
            onClick={() => onConfirm(preview.confirmation_id, highValueChecked)}
          >
            {expired
              ? 'Preview expired — review again'
              : busy
                ? 'Placing order…'
                : `Confirm and place order`}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
