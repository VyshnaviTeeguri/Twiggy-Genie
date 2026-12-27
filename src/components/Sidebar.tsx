import {
  Clock,
  Compass,
  LogOut,
  MessageSquare,
  Package,
  PlugZap,
  Plus,
  Search,
  Settings,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { AppView, ConversationSummary, UserProfile } from '../types';

interface SidebarProps {
  user: UserProfile;
  view: AppView;
  onChangeView: (view: AppView) => void;
  conversations: ConversationSummary[];
  activeConversationId: string | null;
  onNewChat: () => void;
  onSelectConversation: (id: string) => void;
  onDeleteConversation: (id: string) => void;
  onLogout: () => void;
  activeOrderCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const DIET_LABELS: Record<string, string> = {
  veg: 'Vegetarian',
  jain: 'Jain',
  eggetarian: 'Eggetarian',
  nonveg: 'Non-Veg',
};

export function Sidebar({
  user,
  view,
  onChangeView,
  conversations,
  activeConversationId,
  onNewChat,
  onSelectConversation,
  onDeleteConversation,
  onLogout,
  activeOrderCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');

  const filteredConversations = conversations.filter((conv) =>
    conv.title.toLowerCase().includes(searchQuery.trim().toLowerCase()),
  );

  const initials = (user.name || 'U')
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const navItems: Array<{ id: AppView; label: string; icon: typeof MessageSquare; count?: number }> = [
    { id: 'chat', label: 'Genie Chat', icon: MessageSquare },
    { id: 'explore', label: 'Explore Menu', icon: Compass },
    { id: 'orders', label: 'Order history', icon: Package, count: activeOrderCount },
    { id: 'profile', label: 'Saved preferences', icon: SlidersHorizontal },
    { id: 'mcp', label: 'MCP & Settings', icon: PlugZap },
  ];

  const handleNav = (id: AppView) => {
    onChangeView(id);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col border-r border-line bg-surface">
      <div className="flex items-center justify-between px-4 py-4">
        <button
          type="button"
          onClick={() => handleNav('chat')}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary text-xs font-extrabold tracking-tight text-white shadow-[0_2px_8px_rgba(243,111,69,0.28)]">
            TG
          </span>
          <div className="leading-tight">
            <div className="font-display text-[15px] font-bold tracking-tight text-ink">
              Twiggy Genie
            </div>
            <div className="text-[11px] text-ink-muted">AI Food Concierge</div>
          </div>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted lg:hidden cursor-pointer"
          aria-label="Close sidebar"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2 px-3 pb-3">
        <button
          type="button"
          onClick={() => {
            onNewChat();
            handleNav('chat');
          }}
          className="flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-ink px-3 text-sm font-semibold text-white transition hover:bg-ink/90 active:scale-[0.98] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          New Chat
        </button>

        <div className="relative">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-subtle"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search conversations"
            aria-label="Search conversations"
            className="h-8.5 w-full rounded-lg border border-line bg-paper pl-8 pr-2.5 text-xs text-ink placeholder:text-ink-subtle transition focus:border-primary focus:bg-surface focus:outline-none"
          />
        </div>
      </div>

      <nav aria-label="Main navigation" className="space-y-0.5 px-2.5">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNav(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-[13px] font-medium transition cursor-pointer ${
                active
                  ? 'bg-primary-soft text-primary font-semibold'
                  : 'text-ink-muted hover:bg-surface-muted hover:text-ink'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </span>
              {item.count !== undefined && item.count > 0 && (
                <span className="font-mono text-xs font-semibold tabular-nums text-primary">
                  {item.count}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="mt-4 flex min-h-0 flex-1 flex-col border-t border-line pt-3">
        <div className="px-4 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-subtle">
          Recent conversations
        </div>
        <div className="thin-scroll flex-1 space-y-0.5 overflow-y-auto px-2 pb-2">
          {filteredConversations.length === 0 ? (
            <div className="px-2.5 py-4 text-xs text-ink-subtle">
              {searchQuery.trim()
                ? 'No matching conversations.'
                : 'Your food chats will appear here.'}
            </div>
          ) : (
            filteredConversations.map((conv) => {
              const active = view === 'chat' && activeConversationId === conv.id;
              return (
                <div
                  key={conv.id}
                  className={`group flex items-center justify-between rounded-lg px-2 py-1.5 text-[13px] transition ${
                    active
                      ? 'bg-surface-muted font-medium text-ink'
                      : 'text-ink-muted hover:bg-surface-muted/70 hover:text-ink'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      onSelectConversation(conv.id);
                      handleNav('chat');
                    }}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
                  >
                    <Clock className="h-3.5 w-3.5 shrink-0 text-ink-subtle" />
                    <span className="truncate">{conv.title}</span>
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteConversation(conv.id);
                    }}
                    className="ml-1 rounded p-1 text-ink-subtle opacity-0 transition hover:bg-danger-soft hover:text-danger group-hover:opacity-100 focus:opacity-100 cursor-pointer"
                    aria-label={`Delete conversation ${conv.title}`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="border-t border-line bg-paper/60 p-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-soft font-display text-xs font-bold text-primary">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-ink">{user.name}</div>
            <div className="truncate text-[11px] text-ink-muted">
              {DIET_LABELS[user.diet] ?? user.diet} · {user.city}
            </div>
          </div>
          <button
            type="button"
            onClick={() => handleNav('profile')}
            className="rounded-lg p-1.5 text-ink-muted transition hover:bg-surface-muted hover:text-ink cursor-pointer"
            aria-label="Profile settings"
            title="Settings"
          >
            <Settings className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="rounded-lg p-1.5 text-ink-muted transition hover:bg-danger-soft hover:text-danger cursor-pointer"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-[250px] shrink-0 lg:block">{sidebarContent}</aside>
      {mobileOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div className="w-[272px] max-w-[85vw]">{sidebarContent}</div>
          <button
            type="button"
            className="flex-1 bg-[#242424]/40"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
          />
        </div>
      )}
    </>
  );
}
