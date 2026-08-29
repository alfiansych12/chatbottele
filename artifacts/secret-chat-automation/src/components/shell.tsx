import { useState, type ReactNode } from 'react';
import { Activity, ChevronRight, CircleHelp, LayoutDashboard, LogOut, Menu, MessageCircle, Radio, Settings2, ShieldCheck, X } from 'lucide-react';
import { Link, useLocation } from 'wouter';

type ShellProps = {
  children: ReactNode;
  telegramName?: string | null;
  connected?: boolean;
  onLogout?: () => void;
  loggingOut?: boolean;
};

const navItems = [
  { href: '/', label: 'Control room', hint: 'Live overview', icon: LayoutDashboard },
  { href: '/connect', label: 'Telegram link', hint: 'Account access', icon: Radio },
];

export function Shell({ children, telegramName, connected, onLogout, loggingOut }: ShellProps) {
  const [location] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="min-h-[100dvh] bg-background text-foreground">
      <aside className={`fixed inset-y-0 left-0 z-40 flex w-[264px] flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-300 md:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex h-[84px] items-center justify-between border-b border-sidebar-border px-6">
          <Link href="/" className="flex items-center gap-3" data-testid="link-brand">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-sidebar-primary text-sm font-extrabold text-sidebar-primary-foreground shadow-lg shadow-cyan-900/20">S</span>
            <span>
              <span className="block text-[15px] font-extrabold tracking-[-0.02em] text-white">silent relay</span>
              <span className="mt-0.5 block font-mono text-[9px] uppercase tracking-[0.18em] text-sidebar-foreground/55">operator console</span>
            </span>
          </Link>
          <button className="rounded-lg p-1.5 text-sidebar-foreground/65 hover:bg-sidebar-accent hover:text-white md:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu" data-testid="button-close-menu">
            <X size={18} />
          </button>
        </div>

        <div className="px-4 pt-7">
          <p className="px-3 font-mono text-[9px] uppercase tracking-[0.2em] text-sidebar-foreground/40">workspace</p>
          <nav className="mt-3 space-y-1" aria-label="Main navigation">
            {navItems.map((item) => {
              const active = location === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`group flex items-center gap-3 rounded-xl px-3 py-3 transition-colors ${active ? 'bg-sidebar-accent text-white' : 'text-sidebar-foreground/62 hover:bg-sidebar-accent/70 hover:text-white'}`}
                  data-testid={`link-nav-${item.label.toLowerCase().replaceAll(' ', '-')}`}
                >
                  <span className={`grid h-8 w-8 place-items-center rounded-lg ${active ? 'bg-sidebar-primary/15 text-sidebar-primary' : 'bg-sidebar-foreground/5 text-sidebar-foreground/60 group-hover:text-sidebar-primary'}`}>
                    <Icon size={16} strokeWidth={active ? 2.4 : 1.8} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold">{item.label}</span>
                    <span className={`mt-0.5 block text-[10px] ${active ? 'text-sidebar-foreground/62' : 'text-sidebar-foreground/38'}`}>{item.hint}</span>
                  </span>
                  {active && <ChevronRight size={14} className="text-sidebar-primary" />}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="mt-auto p-4">
          <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/45 p-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck size={14} className={connected ? 'text-sidebar-primary' : 'text-sidebar-foreground/35'} />
                <span className="text-[11px] font-semibold text-sidebar-foreground/80">Relay posture</span>
              </div>
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-sidebar-primary animate-pulse-dot' : 'bg-sidebar-foreground/30'}`} />
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-sidebar-foreground/45">{connected ? 'Connected to your personal account.' : 'Link Telegram to activate the relay.'}</p>
            {connected && telegramName && <p className="mt-2 truncate font-mono text-[10px] text-sidebar-primary/80">{telegramName}</p>}
          </div>
          <button onClick={onLogout} disabled={!connected || loggingOut} className="mt-3 flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[12px] font-semibold text-sidebar-foreground/48 transition-colors hover:bg-sidebar-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-40" data-testid="button-sidebar-logout">
            <LogOut size={15} />
            {loggingOut ? 'Disconnecting…' : 'Disconnect account'}
          </button>
        </div>
      </aside>

      {mobileOpen && <button className="fixed inset-0 z-30 bg-slate-950/50 md:hidden" onClick={() => setMobileOpen(false)} aria-label="Close navigation overlay" data-testid="button-menu-overlay" />}

      <div className="md:pl-[264px]">
        <header className="sticky top-0 z-20 flex h-[72px] items-center justify-between border-b border-border/70 bg-background/90 px-5 backdrop-blur-md sm:px-8">
          <div className="flex items-center gap-3">
            <button className="rounded-xl border border-border bg-card p-2 text-muted-foreground hover:text-foreground md:hidden" onClick={() => setMobileOpen(true)} aria-label="Open menu" data-testid="button-open-menu">
              <Menu size={18} />
            </button>
            <div className="hidden items-center gap-2 text-[11px] text-muted-foreground sm:flex">
              <span className="font-mono uppercase tracking-[0.16em]">personal workspace</span>
              <span className="h-1 w-1 rounded-full bg-border" />
              <span className="text-foreground/60">{location === '/connect' ? 'Telegram link' : 'Control room'}</span>
            </div>
          </div>
          <div className="flex items-center gap-2.5">
            <Link href="/connect" className="hidden items-center gap-2 rounded-lg px-3 py-2 text-[11px] font-semibold text-muted-foreground transition-colors hover:bg-muted hover:text-foreground sm:flex" data-testid="link-header-connect">
              <Settings2 size={14} />
              Account settings
            </Link>
            <div className={`flex items-center gap-2 rounded-full border px-3 py-1.5 ${connected ? 'border-emerald-500/20 bg-emerald-500/8' : 'border-border bg-card'}`} data-testid="status-header-telegram">
              <span className={`h-1.5 w-1.5 rounded-full ${connected ? 'bg-emerald-500 animate-pulse-dot' : 'bg-muted-foreground/40'}`} />
              <span className={`text-[10px] font-bold uppercase tracking-[0.12em] ${connected ? 'text-emerald-700' : 'text-muted-foreground'}`}>{connected ? 'Telegram live' : 'Telegram offline'}</span>
            </div>
          </div>
        </header>
        <main>{children}</main>
      </div>
    </div>
  );
}

export function PageLoading() {
  return (
    <div className="min-h-[calc(100dvh-72px)] p-5 sm:p-8">
      <div className="mx-auto max-w-[1200px] animate-pulse space-y-6">
        <div className="h-7 w-44 rounded-lg bg-muted" />
        <div className="h-28 rounded-2xl bg-muted" />
        <div className="grid gap-5 lg:grid-cols-[1.35fr_.65fr]"><div className="h-[330px] rounded-2xl bg-muted" /><div className="h-[330px] rounded-2xl bg-muted" /></div>
      </div>
    </div>
  );
}

export function EmptyActivity({ connected }: { connected: boolean }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center px-5 text-center">
      <span className="grid h-11 w-11 place-items-center rounded-2xl bg-muted text-muted-foreground"><Activity size={19} /></span>
      <p className="mt-4 text-sm font-bold text-foreground">{connected ? 'No relay activity yet' : 'Activity will appear here'}</p>
      <p className="mt-1 max-w-[260px] text-xs leading-relaxed text-muted-foreground">{connected ? 'Start the automation and the first action will be logged here.' : 'Connect a Telegram account to see the relay timeline.'}</p>
    </div>
  );
}

export function HelpMark({ label }: { label: string }) {
  return <span title={label} className="inline-grid h-4 w-4 place-items-center rounded-full border border-border text-[10px] font-bold text-muted-foreground"><CircleHelp size={11} /></span>;
}

export function MessageIcon() {
  return <MessageCircle size={16} />;
}