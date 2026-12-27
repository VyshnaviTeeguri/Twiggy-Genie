import {
  ArrowRight,
  Clock,
  Flame,
  Leaf,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Star,
} from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type {
  ChatCard,
  ChatMessage,
  OrderPreview,
  OrderRecord,
  RestaurantSummary,
  UserProfile,
} from '../types';
import { FoodCard } from './ui/FoodCard';
import { MarkdownText } from './ui/MarkdownText';
import { Button, DietaryBadge } from './ui/primitives';
import { ToolExecution } from './ui/ToolExecution';

const WELCOME_PROMPTS = [
  {
    text: 'Find spicy vegetarian food under ₹300.',
    tag: 'Spicy & Veg',
    icon: Flame,
  },
  {
    text: 'Something Jain-friendly without onion or garlic.',
    tag: 'Strict Jain',
    icon: Leaf,
  },
  {
    text: 'Find a quick lunch under ₹250.',
    tag: 'Fast Delivery',
    icon: Clock,
  },
  {
    text: 'Show me popular dishes near me.',
    tag: 'Top Rated',
    icon: Star,
  },
] as const;

interface ChatAreaProps {
  user: UserProfile;
  messages: ChatMessage[];
  isStreaming: boolean;
  onSend: (text: string) => void;
  onRetry: (failedAssistantMessageId: string) => void;
  onAddToCart: (dishId: string) => void;
  onOpenPreview: (preview: OrderPreview) => void;
  onViewOrder: (orderId: string) => void;
}

function ChatCards({
  card,
  onAddToCart,
  onOpenPreview,
  onViewOrder,
}: {
  card: ChatCard;
  onAddToCart: (dishId: string) => void;
  onOpenPreview: (preview: OrderPreview) => void;
  onViewOrder: (orderId: string) => void;
}) {
  if (card.type === 'restaurants') {
    const flattenedDishes = card.items.flatMap((r: RestaurantSummary) =>
      (r.matching_dishes ?? []).slice(0, 2).map((dish) => ({
        dish,
        restaurantName: r.name,
        cuisine: r.cuisine,
        isOpen: r.is_open,
      })),
    );
    if (flattenedDishes.length === 0) return null;

    return (
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
        {flattenedDishes.slice(0, 4).map(({ dish, restaurantName, cuisine, isOpen }) => (
          <FoodCard
            key={dish.id}
            dish={dish}
            restaurantName={restaurantName}
            cuisine={cuisine}
            disabled={!isOpen}
            disabledLabel="Closed"
            onAdd={onAddToCart}
          />
        ))}
      </div>
    );
  }

  if (card.type === 'menu') {
    return (
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between px-0.5">
          <div>
            <h4 className="font-display text-sm font-bold text-ink">{card.restaurant.name}</h4>
            <p className="text-xs text-ink-muted">
              {card.restaurant.cuisine} · {card.restaurant.open_hours}
              {!card.restaurant.is_open ? ' · Closed' : ''}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-ink">
            <Star className="h-3.5 w-3.5 fill-primary text-primary" />
            {card.restaurant.rating.toFixed(1)}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          {card.items.slice(0, 4).map((dish) => (
            <FoodCard
              key={dish.id}
              dish={dish}
              restaurantName={card.restaurant.name}
              cuisine={card.restaurant.cuisine}
              disabled={!card.restaurant.is_open || dish.safe_for_user === false}
              disabledLabel={!card.restaurant.is_open ? 'Closed' : 'Restricted'}
              onAdd={onAddToCart}
            />
          ))}
        </div>
      </div>
    );
  }

  if (card.type === 'preview') {
    const p = card.preview;
    return (
      <div className="rounded-2xl border border-primary/30 bg-primary-soft/60 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="font-display text-sm font-bold text-ink">
              Ready to review · {p.restaurant_name}
            </div>
            <div className="mt-0.5 text-xs text-ink-muted tabular-nums">
              {p.items.reduce((s, i) => s + i.quantity, 0)} items · ETA {p.eta_minutes} min ·{' '}
              <strong className="text-ink">₹{p.total}</strong>
            </div>
          </div>
          <Button size="sm" variant="primary" onClick={() => onOpenPreview(p)}>
            Review order
            <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    );
  }

  if (card.type === 'order') {
    const o: OrderRecord = card.order;
    return (
      <div className="rounded-2xl border border-safe/25 bg-safe-soft p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-display text-sm font-bold text-ink">
              Order {o.status.replaceAll('_', ' ').toLowerCase()}
            </div>
            <div className="mt-0.5 text-xs text-ink-muted">
              {o.restaurantName} · <span className="font-mono">{o.id}</span> ·{' '}
              <span className="tabular-nums font-medium text-ink">₹{o.total}</span>
            </div>
          </div>
          <Button size="sm" variant="secondary" onClick={() => onViewOrder(o.id)}>
            Track order
          </Button>
        </div>
      </div>
    );
  }

  return null;
}

function TypingIndicator() {
  return (
    <div className="flex items-center gap-1.5 py-1" aria-label="Genie is typing">
      <span className="h-1.5 w-1.5 rounded-full bg-primary/70 animate-bounce [animation-delay:0ms]" />
      <span className="h-1.5 w-1.5 rounded-full bg-primary/70 animate-bounce [animation-delay:120ms]" />
      <span className="h-1.5 w-1.5 rounded-full bg-primary/70 animate-bounce [animation-delay:240ms]" />
    </div>
  );
}

export function ChatArea({
  user,
  messages,
  isStreaming,
  onSend,
  onRetry,
  onAddToCart,
  onOpenPreview,
  onViewOrder,
}: ChatAreaProps) {
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 128)}px`;
  }, [input]);

  const submitCurrent = () => {
    const trimmed = input.trim();
    if (!trimmed || isStreaming) return;
    setInput('');
    onSend(trimmed);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    submitCurrent();
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitCurrent();
    }
  };

  const toggleVoice = () => {
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    type SpeechInstance = {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
      onend: () => void;
      onerror: () => void;
      start: () => void;
      stop: () => void;
    };
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechInstance;
      webkitSpeechRecognition?: new () => SpeechInstance;
    };
    const SpeechRec = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!SpeechRec) return;

    const rec = new SpeechRec();
    rec.lang = 'en-IN';
    rec.interimResults = false;
    rec.onresult = (event) => {
      const text = event.results?.[0]?.[0]?.transcript ?? '';
      if (text) setInput((prev) => (prev ? `${prev} ${text}` : text));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recognitionRef.current = rec;
    setListening(true);
    rec.start();
  };

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
        .SpeechRecognition ||
        (window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown })
          .webkitSpeechRecognition,
    );

  return (
    <div className="flex h-full min-h-0 flex-col bg-paper">
      <div className="thin-scroll flex-1 overflow-y-auto px-4 py-6 sm:px-8">
        {messages.length === 0 ? (
          <div className="mx-auto flex h-full max-w-2xl flex-col justify-center py-6">
            <div className="mb-3 inline-flex w-fit items-center gap-2 text-xs font-medium text-ink-muted">
              <DietaryBadge
                vegType={user.diet === 'nonveg' ? 'nonveg' : user.diet === 'eggetarian' ? 'egg' : 'veg'}
                jainFriendly={user.diet === 'jain'}
              />
              <span className="text-line-strong">·</span>
              <span>Delivering in {user.city}</span>
              {user.allergens.length > 0 && (
                <>
                  <span className="text-line-strong">·</span>
                  <span className="text-warn">Avoiding {user.allergens.join(', ')}</span>
                </>
              )}
            </div>

            <h1 className="font-display text-3xl font-bold tracking-tight text-ink sm:text-[38px] sm:leading-[1.12]">
              Good food. Better conversations.
            </h1>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-ink-muted">
              Tell Genie what you&apos;re craving. I&apos;ll find the right food and handle the ordering.
            </p>

            <div className="mt-8 grid grid-cols-1 gap-3 sm:grid-cols-2">
              {WELCOME_PROMPTS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.text}
                    type="button"
                    onClick={() => onSend(item.text)}
                    className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 text-left shadow-[var(--shadow-soft)] transition-all duration-150 hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-[var(--shadow-card)] cursor-pointer"
                  >
                    <div className="flex items-center justify-between">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary">
                        <Icon className="h-4 w-4" />
                      </span>
                      <span className="text-[11px] font-medium text-ink-subtle group-hover:text-primary transition-colors">
                        {item.tag}
                      </span>
                    </div>
                    <p className="mt-3 text-sm font-medium leading-snug text-ink">
                      {item.text}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="mx-auto max-w-3xl space-y-6 pb-4">
            {messages.map((msg) => {
              const isErrorMsg = msg.role === 'assistant' && msg.content.startsWith('Error: ');
              return (
                <div
                  key={msg.id}
                  className={`animate-message-in flex ${
                    msg.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <div className="max-w-[85%] rounded-2xl rounded-br-md bg-ink px-4 py-3 text-sm leading-relaxed text-white sm:max-w-[75%]">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="w-full max-w-2xl space-y-3">
                      <ToolExecution traces={msg.toolCalls} />

                      {(msg.content || msg.streaming) && (
                        <div
                          className={`rounded-2xl rounded-bl-md border px-4 py-3.5 shadow-[var(--shadow-soft)] ${
                            isErrorMsg
                              ? 'border-danger/25 bg-danger-soft text-danger'
                              : 'border-line bg-surface text-ink'
                          }`}
                        >
                          {msg.content ? (
                            isErrorMsg ? (
                              <div className="space-y-2.5 text-sm">
                                <p>{msg.content.replace(/^Error:\s*/, '')}</p>
                                <Button size="sm" variant="secondary" onClick={() => onRetry(msg.id)}>
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Try again
                                </Button>
                              </div>
                            ) : (
                              <MarkdownText content={msg.content} />
                            )
                          ) : (
                            <TypingIndicator />
                          )}
                        </div>
                      )}

                      {msg.cards.map((card, i) => (
                        <ChatCards
                          key={i}
                          card={card}
                          onAddToCart={onAddToCart}
                          onOpenPreview={onOpenPreview}
                          onViewOrder={onViewOrder}
                        />
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      {/* ChatComposer */}
      <div className="border-t border-line bg-paper px-4 py-3.5 sm:px-8">
        <form
          onSubmit={handleSubmit}
          className="mx-auto flex max-w-3xl items-end gap-2 rounded-2xl border border-line-strong bg-surface p-2 shadow-[var(--shadow-soft)] transition-colors focus-within:border-primary"
        >
          <textarea
            ref={textareaRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Tell Genie what you're craving..."
            disabled={isStreaming}
            aria-label="Message Twiggy Genie"
            className="max-h-32 min-h-[38px] flex-1 resize-none bg-transparent px-2.5 py-2 text-sm leading-snug text-ink placeholder:text-ink-subtle focus:outline-none disabled:opacity-60"
          />

          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoice}
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl transition cursor-pointer ${
                listening
                  ? 'bg-danger-soft text-danger'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
              }`}
              aria-label={listening ? 'Stop voice input' : 'Start voice input'}
              title={listening ? 'Listening… click to stop' : 'Voice input'}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            </button>
          )}

          <button
            type="submit"
            disabled={isStreaming || !input.trim()}
            aria-label="Send message"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-white transition hover:bg-primary-hover active:scale-[0.96] disabled:opacity-40 cursor-pointer"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
        <p className="mt-1.5 text-center text-[11px] text-ink-subtle">
          Press Enter to send · Shift+Enter for a new line · Genie always asks before placing an order.
        </p>
      </div>
    </div>
  );
}
