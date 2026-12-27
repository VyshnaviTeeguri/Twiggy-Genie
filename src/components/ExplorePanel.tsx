import { ArrowLeft, Search, ShieldCheck, Star, UtensilsCrossed } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError } from '../api';
import { getFoodImage } from '../lib/foodImages';
import {
  CITIES,
  CUISINES,
  type DishSummary,
  type RestaurantSummary,
  type UserProfile,
} from '../types';
import { FoodCard, RestaurantCard } from './ui/FoodCard';
import { EmptyState, FoodCardSkeleton, Input, Select } from './ui/primitives';

interface ExplorePanelProps {
  token: string;
  user: UserProfile;
  onAddToCart: (dishId: string) => void;
}

export function ExplorePanel({ token, user, onAddToCart }: ExplorePanelProps) {
  const [city, setCity] = useState(user.city);
  const [cuisine, setCuisine] = useState('');
  const [query, setQuery] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [minSpice, setMinSpice] = useState('');
  const [includeClosed, setIncludeClosed] = useState(false);

  const [restaurants, setRestaurants] = useState<RestaurantSummary[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedRest, setSelectedRest] = useState<RestaurantSummary | null>(null);
  const [menuDishes, setMenuDishes] = useState<DishSummary[]>([]);
  const [menuLoading, setMenuLoading] = useState(false);
  const [showUnsafe, setShowUnsafe] = useState(false);

  const loadRestaurants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.searchRestaurants(token, {
        city,
        cuisine: cuisine || undefined,
        query: query.trim() || undefined,
        max_price: maxPrice ? Number(maxPrice) : undefined,
        min_spice: minSpice !== '' ? Number(minSpice) : undefined,
        include_closed: includeClosed,
        limit: 24,
      });
      setRestaurants(res.restaurants);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load restaurants right now.');
    } finally {
      setLoading(false);
    }
  }, [token, city, cuisine, query, maxPrice, minSpice, includeClosed]);

  useEffect(() => {
    void loadRestaurants();
  }, [loadRestaurants]);

  useEffect(() => {
    setCity(user.city);
  }, [user.city]);

  const openMenu = async (rest: RestaurantSummary, unsafe = showUnsafe) => {
    setSelectedRest(rest);
    setMenuLoading(true);
    setError(null);
    try {
      const res = await api.getMenu(token, rest.id, unsafe);
      setSelectedRest(res.restaurant);
      setMenuDishes(res.dishes);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to load restaurant menu.');
    } finally {
      setMenuLoading(false);
    }
  };

  if (selectedRest) {
    return (
      <div className="thin-scroll h-full overflow-y-auto bg-paper px-4 py-6 sm:px-8">
        <div className="mx-auto max-w-5xl">
          <button
            type="button"
            onClick={() => setSelectedRest(null)}
            className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted transition hover:text-ink cursor-pointer"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to restaurants
          </button>

          <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-[var(--shadow-soft)]">
            <div className="grid grid-cols-1 md:grid-cols-3">
              <div className="aspect-[16/10] w-full bg-surface-muted md:aspect-auto md:h-full">
                <img
                  src={getFoodImage(selectedRest.cuisine)}
                  alt={selectedRest.name}
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex flex-col justify-between p-6 md:col-span-2">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-2xl font-bold text-ink">
                      {selectedRest.name}
                    </h2>
                    <span className="inline-flex items-center gap-1 text-sm font-bold tabular-nums text-ink">
                      <Star className="h-4 w-4 fill-primary text-primary" />
                      {selectedRest.rating.toFixed(1)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-muted">
                    <span>{selectedRest.cuisine}</span>
                    <span className="text-line-strong">·</span>
                    <span>{selectedRest.city}</span>
                    <span className="text-line-strong">·</span>
                    <span>Open {selectedRest.open_hours}</span>
                    {!selectedRest.is_open && (
                      <>
                        <span className="text-line-strong">·</span>
                        <span className="font-semibold text-danger">Currently Closed</span>
                      </>
                    )}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-ink-muted">
                    {selectedRest.description}
                  </p>
                  {selectedRest.data_safety_note && (
                    <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-safe">
                      <ShieldCheck className="h-4 w-4 shrink-0" />
                      <span>Untrusted promotional text was filtered for your safety.</span>
                    </div>
                  )}
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-line pt-3">
                  <span className="text-xs text-ink-muted">
                    {menuDishes.length} dishes shown for your{' '}
                    <strong className="text-ink">{user.diet}</strong> profile
                  </span>
                  <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
                    <input
                      type="checkbox"
                      checked={showUnsafe}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setShowUnsafe(checked);
                        void openMenu(selectedRest, checked);
                      }}
                      className="h-3.5 w-3.5 accent-[#F36F45]"
                    />
                    Show restricted items
                  </label>
                </div>
              </div>
            </div>
          </div>

          {menuLoading ? (
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <FoodCardSkeleton key={i} />
              ))}
            </div>
          ) : menuDishes.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-line bg-surface">
              <EmptyState
                icon={<UtensilsCrossed className="h-5 w-5" />}
                title="No matching dishes"
                description="No dishes on this menu match your current dietary and allergen settings."
              />
            </div>
          ) : (
            <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {menuDishes.map((dish) => {
                const blocked = dish.safe_for_user === false || !selectedRest.is_open;
                return (
                  <FoodCard
                    key={dish.id}
                    dish={dish}
                    restaurantName={selectedRest.name}
                    cuisine={selectedRest.cuisine}
                    disabled={blocked}
                    disabledLabel={!selectedRest.is_open ? 'Closed' : 'Restricted'}
                    onAdd={onAddToCart}
                  />
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="thin-scroll h-full overflow-y-auto bg-paper px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-5xl">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
              Explore restaurants
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              Personalized for your <strong className="font-medium text-ink">{user.diet}</strong> profile
              {user.allergens.length > 0 ? ` · excluding ${user.allergens.join(', ')}` : ''}.
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-muted">
            <input
              type="checkbox"
              checked={includeClosed}
              onChange={(e) => setIncludeClosed(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#F36F45]"
            />
            Include closed restaurants
          </label>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-subtle" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search dishes, biryani, dosa…"
              aria-label="Search dishes or restaurants"
              className="pl-9"
            />
          </div>
          <Select value={city} onChange={(e) => setCity(e.target.value)} aria-label="Filter by city">
            {CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <Select value={cuisine} onChange={(e) => setCuisine(e.target.value)} aria-label="Filter by cuisine">
            <option value="">All cuisines</option>
            {CUISINES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
          <div className="flex gap-2">
            <Input
              type="number"
              min={50}
              value={maxPrice}
              onChange={(e) => setMaxPrice(e.target.value)}
              placeholder="Max ₹"
              aria-label="Maximum price"
              className="w-1/2 tabular-nums"
            />
            <Select
              value={minSpice}
              onChange={(e) => setMinSpice(e.target.value)}
              aria-label="Minimum spice level"
              className="w-1/2"
            >
              <option value="">Spice</option>
              <option value="1">1+</option>
              <option value="2">2+</option>
              <option value="3">3+</option>
              <option value="4">4+</option>
            </Select>
          </div>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </div>
        )}

        {loading ? (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <FoodCardSkeleton key={i} />
            ))}
          </div>
        ) : restaurants.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-line bg-surface">
            <EmptyState
              icon={<Search className="h-5 w-5" />}
              title="No restaurants match your filters"
              description="Try raising your maximum price, choosing another cuisine, or clearing your search."
            />
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {restaurants.map((rest) => (
              <RestaurantCard
                key={rest.id}
                restaurant={rest}
                onSelect={(r) => void openMenu(r)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
