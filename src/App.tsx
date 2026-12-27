import { Menu, ShoppingBag } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, streamChat } from './api';
import { AuthModal } from './components/AuthModal';
import { CartPanel } from './components/CartPanel';
import { ChatArea } from './components/ChatArea';
import { ExplorePanel } from './components/ExplorePanel';
import { McpPanel } from './components/McpPanel';
import { OrdersPanel } from './components/OrdersPanel';
import { ProfilePanel } from './components/ProfilePanel';
import { Sidebar } from './components/Sidebar';
import { OrderPreviewModal } from './components/ui/OrderPreviewModal';
import { Button, Modal, Toast } from './components/ui/primitives';
import type {
  AppView,
  CartState,
  ChatMessage,
  ConversationSummary,
  OrderPreview,
  OrderRecord,
  UserProfile,
} from './types';

const EMPTY_CART: CartState = {
  restaurantId: null,
  restaurantName: null,
  restaurantOpen: true,
  restaurantCity: null,
  items: [],
  itemCount: 0,
  subtotal: 0,
  deliveryFee: 0,
  taxes: 0,
  total: 0,
  etaMinutes: null,
  withinBudget: true,
  userBudget: 500,
  requiresHighValueApproval: false,
  safetyWarnings: [],
};

const VIEW_TITLES: Record<AppView, string> = {
  chat: 'Genie Chat',
  explore: 'Explore Menu',
  orders: 'Order history',
  profile: 'Profile & preferences',
  mcp: 'MCP & Settings',
};

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);

  const [view, setView] = useState<AppView>('chat');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);

  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const [cart, setCart] = useState<CartState>(EMPTY_CART);
  const [cartBusy, setCartBusy] = useState(false);
  const [cartError, setCartError] = useState<string | null>(null);

  const [previewModal, setPreviewModal] = useState<OrderPreview | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);

  const [toast, setToast] = useState<{ kind: 'info' | 'error' | 'ok'; text: string } | null>(null);
  const [replacePromptDishId, setReplacePromptDishId] = useState<string | null>(null);

  const showToast = useCallback((kind: 'info' | 'error' | 'ok', text: string) => {
    setToast({ kind, text });
    window.setTimeout(() => {
      setToast((prev) => (prev?.text === text ? null : prev));
    }, 3500);
  }, []);

  const refreshData = useCallback(async (activeToken: string) => {
    try {
      const [cartRes, ordersRes, convsRes] = await Promise.all([
        api.getCart(activeToken),
        api.listOrders(activeToken),
        api.listConversations(activeToken),
      ]);
      setCart(cartRes.cart);
      setOrders(ordersRes.orders);
      setConversations(convsRes.conversations);
    } catch {
      // handled silently on background refresh
    }
  }, []);

  useEffect(() => {
    if (token) {
      void refreshData(token);
    }
  }, [token, refreshData]);

  const handleAuthenticated = (newToken: string, newUser: UserProfile) => {
    setToken(newToken);
    setUser(newUser);
    setView('chat');
    setMessages([]);
    setActiveConvId(null);
    setCart(EMPTY_CART);
    setPreviewModal(null);
    setOrders([]);
  };

  const handleLogout = async () => {
    if (token) {
      try {
        await api.logout(token);
      } catch {
        // ignore logout errors
      }
    }
    setToken(null);
    setUser(null);
    setMessages([]);
    setConversations([]);
    setActiveConvId(null);
    setCart(EMPTY_CART);
    setPreviewModal(null);
    setOrders([]);
    setSelectedOrderId(null);
  };

  const handleSelectConversation = async (id: string) => {
    if (!token) return;
    try {
      const res = await api.getConversation(token, id);
      setActiveConvId(res.conversation.id);
      setMessages(res.messages);
    } catch {
      showToast('error', 'Failed to load conversation history.');
    }
  };

  const handleDeleteConversation = async (id: string) => {
    if (!token) return;
    try {
      await api.deleteConversation(token, id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConvId === id) {
        setActiveConvId(null);
        setMessages([]);
      }
    } catch {
      showToast('error', 'Unable to delete conversation.');
    }
  };

  const handleAddToCart = async (dishId: string, replaceRestaurant = false) => {
    if (!token) return;
    setCartBusy(true);
    setCartError(null);
    try {
      const res = await api.addToCart(token, {
        dish_id: dishId,
        quantity: 1,
        replace_restaurant: replaceRestaurant,
      });
      setCart(res.cart);
      setPreviewModal(null);
      setReplacePromptDishId(null);
      showToast('ok', `Added to cart · ${res.cart.itemCount} ${res.cart.itemCount === 1 ? 'item' : 'items'}`);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'RESTAURANT_MISMATCH') {
        setReplacePromptDishId(dishId);
      } else {
        const msg = err instanceof ApiError ? err.message : 'Could not add item to cart.';
        setCartError(msg);
        showToast('error', msg);
      }
    } finally {
      setCartBusy(false);
    }
  };

  const handleUpdateQty = async (dishId: string, qty: number) => {
    if (!token) return;
    setCartBusy(true);
    setCartError(null);
    try {
      const res = await api.updateCartItem(token, dishId, qty);
      setCart(res.cart);
      setPreviewModal(null);
    } catch (err) {
      setCartError(err instanceof ApiError ? err.message : 'Failed to update quantity.');
    } finally {
      setCartBusy(false);
    }
  };

  const handleRemoveItem = async (dishId: string) => {
    if (!token) return;
    setCartBusy(true);
    setCartError(null);
    try {
      const res = await api.removeCartItem(token, dishId);
      setCart(res.cart);
      setPreviewModal(null);
    } catch (err) {
      setCartError(err instanceof ApiError ? err.message : 'Failed to remove item.');
    } finally {
      setCartBusy(false);
    }
  };

  const handleClearCart = async () => {
    if (!token) return;
    setCartBusy(true);
    setCartError(null);
    try {
      const res = await api.clearCart(token);
      setCart(res.cart);
      setPreviewModal(null);
    } catch (err) {
      setCartError(err instanceof ApiError ? err.message : 'Failed to clear cart.');
    } finally {
      setCartBusy(false);
    }
  };

  const handleReviewOrder = async () => {
    if (!token) return;
    setCartBusy(true);
    setCartError(null);
    setPreviewError(null);
    try {
      const res = await api.previewOrder(token);
      setMobileCartOpen(false);
      setPreviewModal(res.preview);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to prepare order preview.';
      setCartError(msg);
      showToast('error', msg);
    } finally {
      setCartBusy(false);
    }
  };

  const handlePlaceOrder = async (confirmationId: string, highValueConfirmed: boolean) => {
    if (!token) return;
    setCartBusy(true);
    setPreviewError(null);
    try {
      const res = await api.placeOrder(token, {
        confirmation_id: confirmationId,
        high_value_confirmed: highValueConfirmed,
      });
      setPreviewModal(null);
      setOrders((prev) => [res.order, ...prev.filter((o) => o.id !== res.order.id)]);
      setSelectedOrderId(res.order.id);
      const cartRes = await api.getCart(token);
      setCart(cartRes.cart);
      setView('orders');
      showToast('ok', `Order ${res.order.id} placed successfully`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Unable to place order.';
      setPreviewError(msg);
      showToast('error', msg);
    } finally {
      setCartBusy(false);
    }
  };

  const handleSendChat = async (text: string) => {
    if (!token || isStreaming) return;
    setIsStreaming(true);

    const userMsg: ChatMessage = {
      id: `local_u_${Date.now()}`,
      role: 'user',
      content: text,
      toolCalls: [],
      cards: [],
      createdAt: new Date().toISOString(),
    };
    const tempAssistantId = `local_a_${Date.now()}`;
    const assistantPlaceholder: ChatMessage = {
      id: tempAssistantId,
      role: 'assistant',
      content: '',
      toolCalls: [],
      cards: [],
      createdAt: new Date().toISOString(),
      streaming: true,
    };

    setMessages((prev) => [...prev, userMsg, assistantPlaceholder]);

    await streamChat(
      token,
      { message: text, conversationId: activeConvId ?? undefined },
      {
        onMeta: ({ conversationId }) => {
          setActiveConvId(conversationId);
        },
        onToolStart: (tool) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? { ...m, toolCalls: [...m.toolCalls, { ...tool, pending: true }] }
                : m,
            ),
          );
        },
        onToolEnd: (tool) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    toolCalls: m.toolCalls.map((t) =>
                      t.id === tool.id ? { ...tool, pending: false } : t,
                    ),
                  }
                : m,
            ),
          );
        },
        onToken: (chunk) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId ? { ...m, content: m.content + chunk } : m,
            ),
          );
        },
        onCards: (cards) => {
          setMessages((prev) =>
            prev.map((m) => (m.id === tempAssistantId ? { ...m, cards } : m)),
          );
          for (const c of cards) {
            if (c.type === 'order') {
              setOrders((prev) => [c.order, ...prev.filter((o) => o.id !== c.order.id)]);
            }
          }
        },
        onCartUpdate: (nextCart) => {
          setCart(nextCart);
        },
        onDone: (data) => {
          setActiveConvId(data.conversationId);
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? {
                    ...m,
                    id: data.assistantMessageId,
                    content: data.content,
                    toolCalls: data.toolCalls,
                    cards: data.cards,
                    streaming: false,
                  }
                : m,
            ),
          );
          void api.listConversations(token).then((r) => setConversations(r.conversations));
        },
        onError: (message) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.id === tempAssistantId
                ? { ...m, content: `Error: ${message}`, streaming: false }
                : m,
            ),
          );
          showToast('error', message);
        },
      },
    );

    setIsStreaming(false);
  };

  const handleRetry = (failedAssistantId: string) => {
    const idx = messages.findIndex((m) => m.id === failedAssistantId);
    if (idx <= 0) return;
    const prevUser = [...messages.slice(0, idx)].reverse().find((m) => m.role === 'user');
    if (!prevUser) return;
    setMessages((prev) => prev.filter((m) => m.id !== failedAssistantId));
    void handleSendChat(prevUser.content);
  };

  const handleOrderUpdated = useCallback((updated: OrderRecord) => {
    setOrders((prev) => {
      const exists = prev.some((o) => o.id === updated.id);
      if (!exists) return [updated, ...prev];
      return prev.map((o) => (o.id === updated.id ? updated : o));
    });
  }, []);

  if (!token || !user) {
    return <AuthModal onAuthenticated={handleAuthenticated} />;
  }

  const activeOrderCount = orders.filter(
    (o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED',
  ).length;

  return (
    <div className="flex h-screen overflow-hidden bg-paper">
      <Sidebar
        user={user}
        view={view}
        onChangeView={setView}
        conversations={conversations}
        activeConversationId={activeConvId}
        onNewChat={() => {
          setActiveConvId(null);
          setMessages([]);
        }}
        onSelectConversation={(id) => void handleSelectConversation(id)}
        onDeleteConversation={(id) => void handleDeleteConversation(id)}
        onLogout={() => void handleLogout()}
        activeOrderCount={activeOrderCount}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-line bg-surface px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-muted lg:hidden cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex min-w-0 items-center gap-2">
              <span className="truncate font-display text-[15px] font-bold text-ink">
                {VIEW_TITLES[view]}
              </span>
              <span className="hidden text-line-strong sm:inline" aria-hidden="true">·</span>
              <span className="hidden truncate text-xs text-ink-muted sm:inline">
                {user.city} · {user.diet === 'jain' ? 'Jain' : user.diet === 'veg' ? 'Vegetarian' : user.diet === 'eggetarian' ? 'Eggetarian' : 'Non-Veg'}
                {user.allergens.length > 0 ? ` · No ${user.allergens.join(', ')}` : ''}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-line bg-paper px-3 text-xs font-semibold text-ink transition hover:border-primary xl:hidden cursor-pointer"
            aria-label="Open cart drawer"
          >
            <ShoppingBag className="h-4 w-4 text-primary" />
            <span className="font-mono tabular-nums">
              {cart.itemCount} · ₹{cart.total}
            </span>
          </button>
        </header>

        <main className="min-h-0 flex-1">
          {view === 'chat' && (
            <ChatArea
              user={user}
              messages={messages}
              isStreaming={isStreaming}
              onSend={(text) => void handleSendChat(text)}
              onRetry={handleRetry}
              onAddToCart={(dishId) => void handleAddToCart(dishId)}
              onOpenPreview={(p) => {
                setPreviewError(null);
                setPreviewModal(p);
              }}
              onViewOrder={(orderId) => {
                setSelectedOrderId(orderId);
                setView('orders');
              }}
            />
          )}
          {view === 'explore' && (
            <ExplorePanel
              token={token}
              user={user}
              onAddToCart={(dishId) => void handleAddToCart(dishId)}
            />
          )}
          {view === 'orders' && (
            <OrdersPanel
              token={token}
              orders={orders}
              selectedOrderId={selectedOrderId}
              onSelectOrder={setSelectedOrderId}
              onOrderUpdated={handleOrderUpdated}
              onExplore={() => setView('explore')}
            />
          )}
          {view === 'profile' && (
            <ProfilePanel
              token={token}
              user={user}
              onUpdated={(updated) => {
                setUser(updated);
                setPreviewModal(null);
                void refreshData(token);
                showToast('ok', 'Dietary preferences saved');
              }}
            />
          )}
          {view === 'mcp' && <McpPanel />}
        </main>
      </div>

      <CartPanel
        cart={cart}
        busy={cartBusy}
        error={cartError}
        onUpdateQty={(id, qty) => void handleUpdateQty(id, qty)}
        onRemoveItem={(id) => void handleRemoveItem(id)}
        onClearCart={() => void handleClearCart()}
        onReviewOrder={() => void handleReviewOrder()}
        mobileOpen={mobileCartOpen}
        onCloseMobile={() => setMobileCartOpen(false)}
      />

      <OrderPreviewModal
        preview={previewModal}
        busy={cartBusy}
        error={previewError}
        onConfirm={(id, hv) => void handlePlaceOrder(id, hv)}
        onClose={() => setPreviewModal(null)}
      />

      <Modal
        open={Boolean(replacePromptDishId)}
        onClose={() => setReplacePromptDishId(null)}
        title="Start a new order?"
        subtitle={`Your cart has items from ${cart.restaurantName ?? 'another restaurant'}.`}
        maxWidth="max-w-sm"
      >
        <div className="space-y-4 px-6 py-5">
          <p className="text-sm text-ink-muted">
            Adding this dish will clear your current cart and start a fresh order from the new restaurant.
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="secondary" size="sm" onClick={() => setReplacePromptDishId(null)}>
              Keep current
            </Button>
            <Button
              variant="primary"
              size="sm"
              onClick={() => replacePromptDishId && void handleAddToCart(replacePromptDishId, true)}
            >
              Clear &amp; add new
            </Button>
          </div>
        </div>
      </Modal>

      {toast && (
        <Toast kind={toast.kind} text={toast.text} onDismiss={() => setToast(null)} />
      )}
    </div>
  );
}
