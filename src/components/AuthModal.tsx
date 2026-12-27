import { ArrowRight, ShieldCheck } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { getFoodImage } from '../lib/foodImages';
import {
  CITIES,
  COMMON_ALLERGENS,
  type DietType,
  type UserProfile,
} from '../types';
import { Button, Input, Select } from './ui/primitives';

interface AuthModalProps {
  onAuthenticated: (token: string, user: UserProfile) => void;
}

const DIET_OPTIONS: Array<{ value: DietType; label: string; desc: string }> = [
  { value: 'veg', label: 'Vegetarian', desc: 'Veg dishes only' },
  { value: 'jain', label: 'Jain', desc: 'Strict Jain-verified' },
  { value: 'eggetarian', label: 'Eggetarian', desc: 'Veg & egg dishes' },
  { value: 'nonveg', label: 'Non-Veg', desc: 'All dishes allowed' },
];

export function AuthModal({ onAuthenticated }: AuthModalProps) {
  const [tab, setTab] = useState<'guest' | 'login' | 'register'>('guest');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [diet, setDiet] = useState<DietType>('veg');
  const [allergens, setAllergens] = useState<string[]>([]);
  const [city, setCity] = useState<string>('Bengaluru');
  const [address, setAddress] = useState('Indiranagar, 100 Feet Road');
  const [budget, setBudget] = useState('500');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleAllergen = (id: string) => {
    setAllergens((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const parsedBudget = Math.max(100, Math.min(25000, Number(budget) || 500));

      if (tab === 'guest') {
        const { token } = await api.createEvalToken({
          diet,
          allergens,
          city,
          budget: parsedBudget,
        });
        const { user } = await api.me(token);
        onAuthenticated(token, user);
        return;
      }

      if (tab === 'login') {
        const res = await api.login({ email: email.trim(), password });
        onAuthenticated(res.token, res.user);
        return;
      }

      const res = await api.register({
        name: name.trim() || 'Foodie',
        email: email.trim(),
        password,
        diet,
        allergens,
        city,
        address: address.trim() || `${city} Central`,
        budget: parsedBudget,
      });
      onAuthenticated(res.token, res.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-paper p-4 sm:p-8">
      <div className="grid w-full max-w-4xl overflow-hidden rounded-3xl border border-line bg-surface shadow-[var(--shadow-modal)] lg:grid-cols-5">
        <div className="relative hidden flex-col justify-between bg-[#242424] p-8 text-white lg:col-span-2 lg:flex">
          <img
            src={getFoodImage('biryani')}
            alt="Fresh Indian biryani"
            className="absolute inset-0 h-full w-full object-cover opacity-35"
          />
          <div className="relative z-10 flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-xs font-extrabold text-white">
              TG
            </span>
            <span className="font-display text-base font-bold tracking-tight">Twiggy Genie</span>
          </div>

          <div className="relative z-10 space-y-3">
            <h1 className="font-display text-3xl font-bold leading-tight tracking-tight">
              Good food. Better conversations.
            </h1>
            <p className="text-sm leading-relaxed text-white/80">
              Tell Genie what you&apos;re craving. Your diet, allergens, and budget are verified automatically on every order.
            </p>
          </div>
        </div>

        <div className="p-6 sm:p-8 lg:col-span-3">
          <div className="mb-5 flex items-center gap-2.5 lg:hidden">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary text-xs font-extrabold text-white">
              TG
            </span>
            <span className="font-display text-base font-bold text-ink">Twiggy Genie</span>
          </div>

          <h2 className="font-display text-xl font-bold text-ink">
            {tab === 'login' ? 'Sign in to your account' : tab === 'register' ? 'Create your account' : 'Set your food preferences'}
          </h2>
          <p className="mt-1 text-sm text-ink-muted">
            {tab === 'login'
              ? 'Access your saved addresses, preferences, and order history.'
              : 'Jump right in with dietary and allergen safeguards enabled.'}
          </p>

          <div className="mt-5 flex border-b border-line">
            {(
              [
                ['guest', 'Quick start'],
                ['login', 'Sign in'],
                ['register', 'Create account'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setTab(key);
                  setError(null);
                }}
                className={`whitespace-nowrap border-b-2 px-3.5 pb-2.5 text-sm font-medium transition cursor-pointer ${
                  tab === key
                    ? 'border-primary text-primary font-semibold'
                    : 'border-transparent text-ink-muted hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {tab === 'login' && (
              <>
                <div>
                  <label htmlFor="auth-email" className="mb-1.5 block text-xs font-semibold text-ink">
                    Email
                  </label>
                  <Input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                  />
                </div>
                <div>
                  <label htmlFor="auth-pass" className="mb-1.5 block text-xs font-semibold text-ink">
                    Password
                  </label>
                  <Input
                    id="auth-pass"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 8 characters"
                  />
                </div>
              </>
            )}

            {(tab === 'guest' || tab === 'register') && (
              <>
                {tab === 'register' && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label htmlFor="reg-name" className="mb-1.5 block text-xs font-semibold text-ink">
                        Name
                      </label>
                      <Input
                        id="reg-name"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Aarav Mehta"
                      />
                    </div>
                    <div>
                      <label htmlFor="reg-email" className="mb-1.5 block text-xs font-semibold text-ink">
                        Email
                      </label>
                      <Input
                        id="reg-email"
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="you@example.com"
                      />
                    </div>
                  </div>
                )}

                {tab === 'register' && (
                  <div>
                    <label htmlFor="reg-pass" className="mb-1.5 block text-xs font-semibold text-ink">
                      Password
                    </label>
                    <Input
                      id="reg-pass"
                      type="password"
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 8 characters"
                    />
                  </div>
                )}

                <div>
                  <div className="mb-1.5 text-xs font-semibold text-ink">Dietary preference</div>
                  <div className="grid grid-cols-2 gap-2">
                    {DIET_OPTIONS.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setDiet(opt.value)}
                        className={`rounded-xl border px-3 py-2 text-left transition cursor-pointer ${
                          diet === opt.value
                            ? 'border-primary bg-primary-soft/60'
                            : 'border-line bg-paper hover:border-line-strong'
                        }`}
                      >
                        <div className="text-xs font-semibold text-ink">{opt.label}</div>
                        <div className="text-[11px] text-ink-muted">{opt.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 text-xs font-semibold text-ink">Allergens to exclude</div>
                  <div className="flex flex-wrap gap-1.5">
                    {COMMON_ALLERGENS.map((alg) => {
                      const active = allergens.includes(alg.id);
                      return (
                        <button
                          key={alg.id}
                          type="button"
                          onClick={() => toggleAllergen(alg.id)}
                          aria-pressed={active}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition cursor-pointer ${
                            active
                              ? 'border-danger/40 bg-danger-soft text-danger'
                              : 'border-line bg-paper text-ink-muted hover:border-line-strong hover:text-ink'
                          }`}
                        >
                          {active ? `No ${alg.label}` : alg.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="pref-city-init" className="mb-1.5 block text-xs font-semibold text-ink">
                      City
                    </label>
                    <Select id="pref-city-init" value={city} onChange={(e) => setCity(e.target.value)}>
                      {CITIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label htmlFor="pref-budget-init" className="mb-1.5 block text-xs font-semibold text-ink">
                      Default budget (₹)
                    </label>
                    <Input
                      id="pref-budget-init"
                      type="number"
                      min={100}
                      max={25000}
                      value={budget}
                      onChange={(e) => setBudget(e.target.value)}
                      className="tabular-nums"
                    />
                  </div>
                </div>

                {tab === 'register' && (
                  <div>
                    <label htmlFor="reg-addr" className="mb-1.5 block text-xs font-semibold text-ink">
                      Delivery address
                    </label>
                    <Input
                      id="reg-addr"
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Street, area, landmark"
                    />
                  </div>
                )}
              </>
            )}

            {error && (
              <div className="rounded-xl border border-danger/25 bg-danger-soft px-3.5 py-2.5 text-xs text-danger">
                {error}
              </div>
            )}

            <Button type="submit" size="lg" variant="primary" disabled={busy} className="w-full">
              {busy
                ? 'Setting up…'
                : tab === 'login'
                  ? 'Sign in'
                  : tab === 'register'
                    ? 'Create account'
                    : 'Start ordering'}
              {!busy && <ArrowRight className="h-4 w-4" />}
            </Button>

            <div className="flex items-center gap-2 pt-1 text-xs text-ink-muted">
              <ShieldCheck className="h-4 w-4 shrink-0 text-safe" />
              <span>Your diet and allergen preferences are strictly checked before checkout.</span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
