import { Check, Copy, KeyRound, PlugZap, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { api, ApiError } from '../api';
import { CITIES, type DietType } from '../types';
import { Button, Input, Select } from './ui/primitives';

const MCP_TOOLS = [
  { name: 'search_restaurants', desc: 'Filter open restaurants & dishes by city, cuisine, price, ETA, spice, diet, and allergens.' },
  { name: 'get_menu', desc: 'Retrieve restaurant menu by ID (e.g. R001) or exact name with compatibility checks.' },
  { name: 'add_to_cart', desc: 'Server-validated add to cart enforcing open status, diet, allergens, and confirmation invalidation.' },
  { name: 'view_cart', desc: 'Read current cart, server-computed fees/taxes/total, ETA, budget status, and safety warnings.' },
  { name: 'preview_order', desc: 'Issue cryptographically random, single-use, 5-minute confirmation_id bound to exact cart state.' },
  { name: 'place_order', desc: 'Atomic transactional checkout requiring valid confirmation_id and >₹2,000 approval when applicable.' },
  { name: 'track_order', desc: 'Inspect authenticated user order status, timestamps, and lifecycle events.' },
  { name: 'cancel_order', desc: 'Cancel active order before out-for-delivery; halts further status progression.' },
];

export function McpPanel() {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';
  const mcpUrl = `${origin}/mcp`;

  const [diet, setDiet] = useState<DietType>('veg');
  const [city, setCity] = useState('Hyderabad');
  const [allergens, setAllergens] = useState('peanuts');
  const [budget, setBudget] = useState('500');
  const [mintedToken, setMintedToken] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const copy = async (text: string, key: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const mintToken = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await api.createEvalToken({
        diet,
        allergens: allergens
          .split(',')
          .map((a) => a.trim())
          .filter(Boolean),
        city,
        budget: Number(budget) || 500,
      });
      setMintedToken(res.token);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not generate token.');
    } finally {
      setBusy(false);
    }
  };

  const clientConfig = JSON.stringify(
    {
      mcpServers: {
        'twiggy-genie': {
          url: mcpUrl,
          transport: 'streamable-http',
          headers: {
            Authorization: `Bearer ${mintedToken ?? '<YOUR_TOKEN>'}`,
          },
        },
      },
    },
    null,
    2,
  );

  return (
    <div className="thin-scroll h-full overflow-y-auto bg-paper px-4 py-6 sm:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-ink">
            MCP &amp; external integrations
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Connect Claude, ChatGPT, Cursor, or MCP Inspector to the exact same ordering tools used in Genie chat.
          </p>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-soft)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-ink">
                <PlugZap className="h-4 w-4 text-primary" />
                Streamable HTTP endpoint
              </div>
              <code className="mt-1 block font-mono text-sm text-primary">{mcpUrl}</code>
            </div>
            <Button size="sm" variant="secondary" onClick={() => void copy(mcpUrl, 'url')}>
              {copiedKey === 'url' ? <Check className="h-3.5 w-3.5 text-safe" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedKey === 'url' ? 'Copied' : 'Copy URL'}
            </Button>
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-ink-muted">
            <ShieldCheck className="h-4 w-4 shrink-0 text-safe" />
            <span>
              Requires <code className="font-mono text-ink">Authorization: Bearer &lt;token&gt;</code> on every request.
            </span>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-soft)]">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <KeyRound className="h-4 w-4 text-primary" />
            <span>Generate isolated token</span>
          </div>
          <p className="mt-1 text-xs text-ink-muted">
            Calls <code className="font-mono text-ink">POST /api/eval/token</code> to provision a fresh scoped user session.
          </p>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-4">
            <Select value={diet} onChange={(e) => setDiet(e.target.value as DietType)} aria-label="Diet">
              <option value="veg">veg</option>
              <option value="jain">jain</option>
              <option value="eggetarian">eggetarian</option>
              <option value="nonveg">nonveg</option>
            </Select>
            <Select value={city} onChange={(e) => setCity(e.target.value)} aria-label="City">
              {CITIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
            <Input
              value={allergens}
              onChange={(e) => setAllergens(e.target.value)}
              placeholder="peanuts, dairy"
              aria-label="Allergens"
            />
            <Input
              type="number"
              min={100}
              value={budget}
              onChange={(e) => setBudget(e.target.value)}
              placeholder="Budget ₹"
              aria-label="Budget"
              className="tabular-nums"
            />
          </div>

          <div className="mt-3.5">
            <Button variant="primary" disabled={busy} onClick={() => void mintToken()}>
              {busy ? 'Generating token…' : 'Create fresh token'}
            </Button>
          </div>

          {error && <div className="mt-3 text-xs text-danger">{error}</div>}

          {mintedToken && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-line bg-paper px-3.5 py-2.5">
              <code className="truncate font-mono text-xs text-ink">{mintedToken}</code>
              <Button size="sm" variant="secondary" onClick={() => void copy(mintedToken, 'token')}>
                {copiedKey === 'token' ? <Check className="h-3 w-3 text-safe" /> : <Copy className="h-3 w-3" />}
                {copiedKey === 'token' ? 'Copied' : 'Copy'}
              </Button>
            </div>
          )}

          <div className="mt-5">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-subtle">
                Client configuration
              </span>
              <button
                type="button"
                onClick={() => void copy(clientConfig, 'cfg')}
                className="text-xs font-semibold text-primary hover:underline cursor-pointer"
              >
                {copiedKey === 'cfg' ? 'Copied JSON' : 'Copy JSON'}
              </button>
            </div>
            <pre className="thin-scroll overflow-x-auto rounded-xl border border-line bg-paper p-3.5 font-mono text-xs text-ink-muted">
              {clientConfig}
            </pre>
          </div>
        </div>

        <div className="rounded-2xl border border-line bg-surface p-5 shadow-[var(--shadow-soft)]">
          <h2 className="font-display text-sm font-bold text-ink">Available MCP tools (8)</h2>
          <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {MCP_TOOLS.map((tool) => (
              <div key={tool.name} className="rounded-xl border border-line bg-paper p-3.5">
                <code className="font-mono text-xs font-semibold text-primary">{tool.name}</code>
                <p className="mt-1 text-xs leading-relaxed text-ink-muted">{tool.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
