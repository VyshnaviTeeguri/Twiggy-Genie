import { Clock, Plus, ShieldCheck, Star } from 'lucide-react';
import { getFoodImage } from '../../lib/foodImages';
import type { DishSummary, RestaurantSummary } from '../../types';
import { AllergenIndicator, Button, DietaryBadge, SpiceIndicator } from './primitives';

interface FoodCardProps {
  dish: DishSummary;
  restaurantName?: string;
  cuisine?: string;
  disabled?: boolean;
  disabledLabel?: string;
  onAdd: (dishId: string) => void;
}

export function FoodCard({
  dish,
  restaurantName,
  cuisine,
  disabled = false,
  disabledLabel,
  onAdd,
}: FoodCardProps) {
  const imageSrc = getFoodImage(cuisine, dish.name);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-soft)] transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-card)]">
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-muted">
        <img
          src={imageSrc}
          alt={dish.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h4 className="line-clamp-1 font-display text-[15px] font-bold text-ink">
              {dish.name}
            </h4>
            {restaurantName && (
              <p className="mt-0.5 truncate text-xs text-ink-muted">{restaurantName}</p>
            )}
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums text-ink">
            <Star className="h-3.5 w-3.5 fill-primary text-primary" />
            {dish.rating.toFixed(1)}
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-ink-muted">
          <DietaryBadge vegType={dish.veg_type} jainFriendly={dish.jain_friendly} />
          <span className="text-line-strong" aria-hidden="true">·</span>
          <SpiceIndicator level={dish.spice_level} />
        </div>

        <div className="mt-2 flex flex-wrap items-center gap-x-2 text-xs text-ink-muted tabular-nums">
          <span className="inline-flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {dish.prep_minutes}m prep
          </span>
          <span className="text-line-strong" aria-hidden="true">·</span>
          <span>{dish.eta_minutes}m delivery</span>
        </div>

        {dish.allergens.length > 0 && (
          <div className="mt-2">
            <AllergenIndicator allergens={dish.allergens} />
          </div>
        )}

        {dish.compatibility_note && (
          <p className="mt-2 text-xs font-medium leading-snug text-danger">
            {dish.compatibility_note}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between border-t border-line pt-3 mt-4">
          <span className="font-mono text-base font-bold tabular-nums text-ink">
            ₹{dish.price}
          </span>
          <Button
            size="sm"
            variant={disabled ? 'secondary' : 'subtle'}
            disabled={disabled}
            onClick={() => onAdd(dish.id)}
            aria-label={`Add ${dish.name} to cart`}
          >
            {disabled ? (
              disabledLabel ?? 'Unavailable'
            ) : (
              <>
                <Plus className="h-3.5 w-3.5" />
                Add
              </>
            )}
          </Button>
        </div>
      </div>
    </article>
  );
}

interface RestaurantCardProps {
  restaurant: RestaurantSummary;
  onSelect: (restaurant: RestaurantSummary) => void;
}

export function RestaurantCard({ restaurant, onSelect }: RestaurantCardProps) {
  const imageSrc = getFoodImage(restaurant.cuisine, restaurant.matching_dishes?.[0]?.name);
  const dishCount = restaurant.matching_dishes?.length ?? 0;

  return (
    <button
      type="button"
      onClick={() => onSelect(restaurant)}
      className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-line bg-surface text-left shadow-[var(--shadow-soft)] transition-all duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-[var(--shadow-card)] cursor-pointer"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-muted">
        <img
          src={imageSrc}
          alt={restaurant.name}
          loading="lazy"
          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
        {!restaurant.is_open && (
          <div className="absolute inset-0 flex items-center justify-center bg-[#242424]/55">
            <span className="rounded-lg bg-surface px-3 py-1 text-xs font-semibold text-danger">
              Currently Closed
            </span>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="line-clamp-1 font-display text-base font-bold text-ink">
            {restaurant.name}
          </h3>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums text-ink">
            <Star className="h-3.5 w-3.5 fill-primary text-primary" />
            {restaurant.rating.toFixed(1)}
          </span>
        </div>

        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-ink-muted tabular-nums">
          <span>{restaurant.cuisine}</span>
          <span className="text-line-strong">·</span>
          <span>{restaurant.estimated_min_eta ?? restaurant.travel_minutes} min</span>
          <span className="text-line-strong">·</span>
          <span>{'₹'.repeat(Math.max(1, Math.min(4, restaurant.price_band)))}</span>
        </div>

        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-ink-muted">
          {restaurant.description}
        </p>

        {restaurant.data_safety_note && (
          <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-safe">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Description safety-filtered</span>
          </div>
        )}

        <div className="mt-auto flex items-center justify-between border-t border-line pt-3 text-xs mt-3">
          <span className="text-ink-muted tabular-nums">
            {dishCount} verified {dishCount === 1 ? 'dish' : 'dishes'}
          </span>
          <span className="font-semibold text-primary group-hover:translate-x-0.5 transition-transform">
            View menu →
          </span>
        </div>
      </div>
    </button>
  );
}
