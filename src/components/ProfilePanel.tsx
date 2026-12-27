import { AlertTriangle, CheckCircle2, Save } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { CITIES, COMMON_ALLERGENS, type DietType, type UserProfile } from '../types';
import { Button, Input, Select } from './ui/primitives';

interface ProfilePanelProps {
  token: string;
  user: UserProfile;
  onUpdated: (user: UserProfile) => void;
}

const DIET_CHOICES: Array<{ value: DietType; label: string; desc: string }> = [
  { value: 'veg', label: 'Vegetarian', desc: 'Pure vegetarian dishes only' },
  { value: 'jain', label: 'Jain', desc: 'Strictly verified Jain-friendly meals' },
  { value: 'eggetarian', label: 'Eggetarian', desc: 'Vegetarian and egg-based dishes' },
  { value: 'nonveg', label: 'Non-vegetarian', desc: 'All cuisines and proteins allowed' },
];

export function ProfilePanel({ token, user, onUpdated }: ProfilePanelProps) {
  const [name, setName] = useState(user.name);
  const [address, setAddress] = useState(user.address);
  const [city, setCity] = useState(user.city);
  const [diet, setDiet] = useState<DietType>(user.diet);
  const [allergens, setAllergens] = useState<string[]>(user.allergens);
  const [budget, setBudget] = useState(String(user.budget));
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    setName(user.name);
    setAddress(user.address);
    setCity(user.city);
    setDiet(user.diet);
    setAllergens(user.allergens);
    setBudget(String(user.budget));
  }, [user]);

  const toggleAllergen = (id: string) => {
    setAllergens((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setStatus(null);
    const numBudget = Number(budget);
    if (!name.trim()) {
      setStatus({ kind: 'error', text: 'Please enter your name.' });
      return;
    }
    if (!Number.isFinite(numBudget) || numBudget < 100 || numBudget > 50000) {
      setStatus({ kind: 'error', text: 'Budget must be between ₹100 and ₹50,000.' });
      return;
    }

    setBusy(true);
    try {
      const res = await api.updateProfile(token, {
        name: name.trim(),
        address: address.trim() || `${city} Central`,
        city,
        diet,
        allergens,
        budget: Math.round(numBudget),
      });
      onUpdated(res.user);
      setStatus({ kind: 'ok', text: 'Preferences saved. Safety filters updated immediately.' });
    } catch (err) {
      setStatus({
        kind: 'error',
        text: err instanceof ApiError ? err.message : 'Unable to save preferences.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="thin-scroll h-full overflow-y-auto bg-paper px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-2xl">
        <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
          Profile &amp; preferences
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Genie applies these dietary and allergen settings to every recommendation and order check.
        </p>

        <form
          onSubmit={handleSubmit}
          className="mt-6 space-y-6 rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-soft)]"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pref-name" className="mb-1.5 block text-xs font-semibold text-ink">
                Full name
              </label>
              <Input
                id="pref-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </div>
            <div>
              <label htmlFor="pref-email" className="mb-1.5 block text-xs font-semibold text-ink">
                Email address
              </label>
              <Input
                id="pref-email"
                value={user.email}
                disabled
                className="bg-surface-muted text-ink-muted cursor-not-allowed"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="pref-city" className="mb-1.5 block text-xs font-semibold text-ink">
                City
              </label>
              <Select id="pref-city" value={city} onChange={(e) => setCity(e.target.value)}>
                {CITIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="pref-budget" className="mb-1.5 block text-xs font-semibold text-ink">
                Default order budget (₹)
              </label>
              <Input
                id="pref-budget"
                type="number"
                min={100}
                max={50000}
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className="tabular-nums"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pref-address" className="mb-1.5 block text-xs font-semibold text-ink">
              Delivery address
            </label>
            <Input
              id="pref-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="House/flat number, street, landmark"
            />
          </div>

          <div className="border-t border-line pt-5">
            <div className="mb-2.5 text-xs font-semibold text-ink">Dietary preference</div>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {DIET_CHOICES.map((opt) => {
                const selected = diet === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setDiet(opt.value)}
                    className={`rounded-xl border px-3.5 py-3 text-left transition cursor-pointer ${
                      selected
                        ? 'border-primary bg-primary-soft/60'
                        : 'border-line bg-paper hover:border-line-strong'
                    }`}
                  >
                    <div className="text-sm font-semibold text-ink">{opt.label}</div>
                    <div className="mt-0.5 text-xs text-ink-muted">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="border-t border-line pt-5">
            <div className="mb-1 text-xs font-semibold text-ink">Allergens to exclude</div>
            <p className="mb-3 text-xs text-ink-muted">
              Dishes containing or suspected of containing selected allergens are automatically blocked.
            </p>
            <div className="flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((alg) => {
                const active = allergens.includes(alg.id);
                return (
                  <button
                    key={alg.id}
                    type="button"
                    onClick={() => toggleAllergen(alg.id)}
                    aria-pressed={active}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                      active
                        ? 'border-danger/40 bg-danger-soft text-danger'
                        : 'border-line bg-paper text-ink-muted hover:border-line-strong hover:text-ink'
                    }`}
                  >
                    {active ? `Avoid ${alg.label}` : alg.label}
                  </button>
                );
              })}
            </div>
          </div>

          {status && (
            <div
              className={`flex items-center gap-2 rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                status.kind === 'ok'
                  ? 'border-safe/25 bg-safe-soft text-safe'
                  : 'border-danger/25 bg-danger-soft text-danger'
              }`}
            >
              {status.kind === 'ok' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{status.text}</span>
            </div>
          )}

          <div className="flex justify-end border-t border-line pt-4">
            <Button type="submit" variant="primary" disabled={busy}>
              <Save className="h-4 w-4" />
              {busy ? 'Saving…' : 'Save preferences'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
