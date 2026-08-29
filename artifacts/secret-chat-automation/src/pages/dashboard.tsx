import { useMemo } from 'react';
import { Activity, ArrowDownLeft, ArrowUpRight, Check, CircleAlert, Clock3, Eye, LockKeyhole, MessageSquare, Pause, Play, RefreshCw, Search, ShieldCheck, Zap } from 'lucide-react';
import { Link } from 'wouter';
import { getGetAutomationActivityQueryKey, getGetAutomationStatusQueryKey, getGetTelegramStatusQueryKey, getHealthCheckQueryKey, useGetAutomationActivity, useGetAutomationStatus, useGetTelegramStatus, useHealthCheck, useStartAutomation, useStopAutomation } from '@workspace/api-client-react';
import type { AutomationActivity, AutomationStatus, TelegramStatus } from '@workspace/api-client-react';
import { EmptyActivity, HelpMark, PageLoading, Shell } from '@/components/shell';
import { useLogoutTelegram } from '@workspace/api-client-react';
import { useQueryClient } from '@tanstack/react-query';

function errorText(error: unknown) {
  if (!error) return 'Something went wrong while reaching the relay.';
  if (typeof error === 'object' && error !== null && 'message' in error) return String((error as { message: unknown }).message);
  return 'Something went wrong while reaching the relay.';
}

function formatTime(value?: string | null) {
  if (!value) return 'Not recorded';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en', { hour: 'numeric', minute: '2-digit' }).format(date);
}

function relativeTime(value?: string | null) {
  if (!value) return '—';
  const delta = Math.max(0, Date.now() - new Date(value).getTime());
  const minutes = Math.floor(delta / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

const phaseInfo: Record<AutomationStatus['phase'], { label: string; description: string; icon: typeof Search; color: string }> = {
  idle: { label: 'Standing by', description: 'The relay is waiting for a start command.', icon: Pause, color: 'text-muted-foreground' },
  searching: { label: 'Finding a partner', description: 'Looking for an available anonymous conversation.', icon: Search, color: 'text-primary' },
  partner_found: { label: 'Partner found', description: 'A partner is ready. Opening the conversation now.', icon: Zap, color: 'text-amber-600' },
  waiting_for_reply: { label: 'Waiting for reply', description: 'The relay is listening for the next response.', icon: Clock3, color: 'text-primary' },
  completed: { label: 'Conversation complete', description: 'The current anonymous conversation has ended cleanly.', icon: Check, color: 'text-emerald-600' },
  error: { label: 'Needs attention', description: 'The relay paused because an action could not complete.', icon: CircleAlert, color: 'text-destructive' },
};

function ActivityRow({ item }: { item: AutomationActivity }) {
  const config = {
    sent: { icon: ArrowUpRight, color: 'bg-primary/10 text-primary', label: 'Sent' },
    received: { icon: ArrowDownLeft, color: 'bg-amber-500/12 text-amber-700', label: 'Received' },
    system: { icon: Activity, color: 'bg-muted text-muted-foreground', label: 'System' },
    success: { icon: Check, color: 'bg-emerald-500/12 text-emerald-700', label: 'Success' },
    error: { icon: CircleAlert, color: 'bg-destructive/10 text-destructive', label: 'Error' },
  }[item.kind];
  const Icon = config.icon;
  return (
    <div className="group flex gap-3 border-b border-border/70 py-4 last:border-0" data-testid={`row-activity-${item.id}`}>
      <span className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl ${config.color}`}><Icon size={15} strokeWidth={2.2} /></span>
      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-3">
          <p className="truncate text-[12px] font-bold text-foreground" data-testid={`text-activity-action-${item.id}`}>{item.action}</p>
          <span className="shrink-0 font-mono text-[10px] text-muted-foreground" data-testid={`text-activity-time-${item.id}`}>{relativeTime(item.createdAt)}</span>
        </div>
        <p className="mt-1 truncate text-[11px] text-muted-foreground">{item.detail}</p>
      </div>
    </div>
  );
}

function DashboardContent({ telegram, automation, activity, activityLoading, onStart, onStop, starting, stopping, onRetry, activityError, telegramError, automationError, actionError }: {
  telegram?: TelegramStatus;
  automation?: AutomationStatus;
  activity?: AutomationActivity[];
  activityLoading: boolean;
  onStart: () => void;
  onStop: () => void;
  starting: boolean;
  stopping: boolean;
  onRetry: () => void;
  activityError?: unknown;
  telegramError?: unknown;
  automationError?: unknown;
  actionError?: unknown;
}) {
  const connected = Boolean(telegram?.connected && automation?.telegramConnected);
  const phase = phaseInfo[automation?.phase ?? 'idle'];
  const PhaseIcon = phase.icon;
  const isBusy = starting || stopping;
  return (
    <div className="mx-auto max-w-[1200px] space-y-6 p-5 pb-12 sm:p-8">
      <section className="animate-rise-in flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-primary">quiet operations / 01</p>
          <h1 className="mt-2 text-[30px] font-extrabold tracking-[-0.045em] text-foreground sm:text-[38px]">Control room</h1>
          <p className="mt-2 max-w-[520px] text-[13px] leading-relaxed text-muted-foreground">A clear read on the relay, your Telegram link, and what happened while you were away.</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="font-mono text-[10px] text-muted-foreground" data-testid="text-last-action-time">Updated {formatTime(automation?.lastActionAt)}</span>
          <button onClick={onRetry} className="grid h-9 w-9 place-items-center rounded-xl border border-border bg-card text-muted-foreground transition-colors hover:border-primary/40 hover:text-primary" aria-label="Refresh status" data-testid="button-refresh-dashboard"><RefreshCw size={15} /></button>
        </div>
      </section>

      {(Boolean(telegramError) || Boolean(automationError) || Boolean(actionError)) && (
        <div className="animate-rise-in flex items-start gap-3 rounded-2xl border border-destructive/20 bg-destructive/5 p-4" data-testid="status-error">
          <CircleAlert className="mt-0.5 shrink-0 text-destructive" size={17} />
          <div className="flex-1"><p className="text-xs font-bold text-destructive">{actionError ? 'The relay could not change state' : 'The relay status is unavailable'}</p><p className="mt-1 text-xs text-destructive/75">{errorText(actionError ?? telegramError ?? automationError)}</p></div>
          <button onClick={onRetry} className="rounded-lg px-2 py-1 text-[11px] font-bold text-destructive hover:bg-destructive/10" data-testid="button-retry-status">Retry</button>
        </div>
      )}

      <section className="animate-rise-in overflow-hidden rounded-2xl border border-border bg-card shadow-sm [animation-delay:80ms]" data-testid="card-automation-state">
        <div className="grid-hairline relative flex flex-col gap-5 p-5 sm:p-7 lg:flex-row lg:items-center lg:justify-between">
          <div className="absolute inset-y-0 right-0 hidden w-1/3 bg-gradient-to-l from-primary/6 to-transparent lg:block" />
          <div className="relative flex items-start gap-4">
            <div className={`grid h-12 w-12 shrink-0 place-items-center rounded-2xl ${automation?.running ? 'bg-primary text-primary-foreground shadow-lg shadow-primary/20' : 'bg-muted text-muted-foreground'}`}>
              {automation?.running ? <Zap size={21} /> : <Pause size={19} />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-extrabold tracking-[-0.025em]" data-testid="text-automation-running">{automation?.running ? 'Automation is running' : 'Automation is paused'}</h2>
                <span className={`rounded-full px-2 py-1 font-mono text-[9px] font-medium uppercase tracking-[0.14em] ${automation?.running ? 'bg-emerald-500/10 text-emerald-700' : 'bg-muted text-muted-foreground'}`} data-testid="status-automation">{automation?.running ? 'active' : 'paused'}</span>
              </div>
              <p className="mt-1.5 max-w-[540px] text-[12px] leading-relaxed text-muted-foreground">{connected ? 'Your relay can move conversations forward quietly. You can pause it at any moment.' : 'Connect your Telegram account before starting the relay.'}</p>
            </div>
          </div>
          <div className="relative flex shrink-0 gap-2">
            {!connected && <Link href="/connect" className="flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-[12px] font-bold text-primary-foreground shadow-sm transition-transform hover:-translate-y-0.5" data-testid="link-connect-telegram"><LockKeyhole size={14} /> Connect Telegram</Link>}
            {connected && (automation?.running ? (
              <button onClick={onStop} disabled={isBusy} className="flex items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-[12px] font-bold text-foreground transition-colors hover:border-destructive/30 hover:bg-destructive/5 hover:text-destructive disabled:opacity-60" data-testid="button-pause-automation"><Pause size={14} /> {stopping ? 'Pausing…' : 'Pause relay'}</button>
            ) : (
              <button onClick={onStart} disabled={isBusy} className="flex items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-[12px] font-bold text-primary-foreground shadow-sm transition-transform hover:-translate-y-0.5 disabled:opacity-60" data-testid="button-start-automation"><Play size={14} /> {starting ? 'Starting…' : 'Start relay'}</button>
            ))}
          </div>
        </div>
        <div className="grid divide-y border-t border-border sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {[
            { label: 'Conversations automated', value: automation?.totalAutomated ?? 0, test: 'total-automated' },
            { label: 'Successful completions', value: automation?.successfulCompletions ?? 0, test: 'successful-completions' },
            { label: 'Last action', value: automation?.lastAction || 'No action yet', test: 'last-action' },
          ].map((stat) => (
            <div className="p-4 sm:px-5" key={stat.label}><p className="font-mono text-[9px] uppercase tracking-[0.15em] text-muted-foreground">{stat.label}</p><p className={`mt-2 truncate font-mono text-[14px] font-medium ${stat.test === 'last-action' ? 'text-foreground' : 'text-primary'}`} data-testid={`text-${stat.test}`}>{stat.value}</p></div>
          ))}
        </div>
      </section>

      <div className="grid animate-rise-in gap-6 lg:grid-cols-[1.15fr_.85fr] [animation-delay:160ms]">
        <section className="rounded-2xl border border-border bg-card shadow-sm" data-testid="card-dialog-phase">
          <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
            <div><p className="font-mono text-[9px] uppercase tracking-[0.17em] text-primary">live telemetry</p><h2 className="mt-1 text-base font-extrabold tracking-[-0.02em]">Current conversation</h2></div>
            <HelpMark label="The relay phase reported by the automation worker." />
          </div>
          <div className="p-5 sm:p-6">
            <div className="flex items-center gap-4">
              <div className={`grid h-12 w-12 place-items-center rounded-2xl bg-muted ${phase.color}`}><PhaseIcon size={21} /></div>
              <div><p className={`font-mono text-[10px] font-medium uppercase tracking-[0.13em] ${phase.color}`} data-testid="status-dialog-phase">{phase.label}</p><p className="mt-1 text-[12px] text-muted-foreground">{phase.description}</p></div>
            </div>
            <div className="mt-6 rounded-xl border border-border/80 bg-background/65 p-4">
              <div className="flex items-center justify-between gap-4"><span className="font-mono text-[9px] uppercase tracking-[0.14em] text-muted-foreground">dialog reference</span><span className="font-mono text-[10px] text-muted-foreground">{automation?.currentDialog ? 'active' : 'none'}</span></div>
              <p className="mt-3 font-mono text-[13px] font-medium text-foreground" data-testid="text-current-dialog">{automation?.currentDialog || 'No active conversation'}</p>
            </div>
            <div className="mt-5 flex items-center gap-2 text-[11px] text-muted-foreground"><Eye size={14} className="text-primary" /><span>Only the active dialog is shown here. Full message content stays in Telegram.</span></div>
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card shadow-sm" data-testid="card-rules">
          <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6"><div><p className="font-mono text-[9px] uppercase tracking-[0.17em] text-primary">guardrails</p><h2 className="mt-1 text-base font-extrabold tracking-[-0.02em]">Exact operating rules</h2></div><ShieldCheck size={17} className="text-primary" /></div>
          <div className="space-y-4 p-5 sm:p-6">
            {['Match only anonymous conversations.', 'Never expose your personal identity.', 'Wait for a reply before advancing.', 'Stop cleanly when the dialog completes.'].map((rule, index) => <div className="flex items-start gap-3" key={rule} data-testid={`rule-${index + 1}`}><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full border border-primary/30 bg-primary/8 text-primary"><Check size={12} strokeWidth={3} /></span><p className="text-[12px] leading-relaxed text-foreground/75">{rule}</p></div>)}
            <div className="mt-2 border-t border-border pt-4"><p className="text-[11px] leading-relaxed text-muted-foreground">These rules are fixed by the automation worker. There is no hidden improvisation.</p></div>
          </div>
        </section>
      </div>

      <section className="animate-rise-in rounded-2xl border border-border bg-card shadow-sm [animation-delay:220ms]" data-testid="card-activity">
        <div className="flex flex-col justify-between gap-2 border-b border-border px-5 py-4 sm:flex-row sm:items-center sm:px-6"><div><p className="font-mono text-[9px] uppercase tracking-[0.17em] text-primary">audit trail</p><h2 className="mt-1 text-base font-extrabold tracking-[-0.02em]">Recent activity</h2></div><div className="flex items-center gap-2 text-[10px] text-muted-foreground"><MessageSquare size={13} /> Last 20 actions</div></div>
        <div className="px-5 sm:px-6">
          {activityLoading ? <div className="space-y-4 py-5">{[1, 2, 3].map((i) => <div className="flex animate-pulse gap-3" key={i}><div className="h-8 w-8 rounded-xl bg-muted" /><div className="flex-1 space-y-2 pt-1"><div className="h-3 w-1/3 rounded bg-muted" /><div className="h-2.5 w-2/3 rounded bg-muted" /></div></div>)}</div> : activityError ? <div className="flex items-center gap-3 py-6 text-xs text-destructive" data-testid="activity-error"><CircleAlert size={16} /> Unable to load the audit trail. <button onClick={onRetry} className="font-bold underline" data-testid="button-retry-activity">Retry</button></div> : activity && activity.length > 0 ? activity.map((item) => <ActivityRow item={item} key={item.id} />) : <EmptyActivity connected={connected} />}
        </div>
      </section>
    </div>
  );
}

export default function Dashboard() {
  const queryClient = useQueryClient();
  const telegramQuery = useGetTelegramStatus({ query: { queryKey: getGetTelegramStatusQueryKey(), refetchInterval: 30000 } });
  const automationQuery = useGetAutomationStatus({ query: { queryKey: getGetAutomationStatusQueryKey(), refetchInterval: 15000 } });
  const activityQuery = useGetAutomationActivity({ limit: 20 }, { query: { queryKey: getGetAutomationActivityQueryKey({ limit: 20 }) } });
  const healthQuery = useHealthCheck({ query: { queryKey: getHealthCheckQueryKey(), staleTime: 60000 } });
  const start = useStartAutomation();
  const stop = useStopAutomation();
  const logout = useLogoutTelegram();
  const telegram = telegramQuery.data;
  const retry = () => { void queryClient.invalidateQueries({ queryKey: getGetTelegramStatusQueryKey() }); void queryClient.invalidateQueries({ queryKey: getGetAutomationStatusQueryKey() }); void queryClient.invalidateQueries({ queryKey: getGetAutomationActivityQueryKey({ limit: 20 }) }); void queryClient.invalidateQueries({ queryKey: getHealthCheckQueryKey() }); };
  const telegramName = useMemo(() => telegram?.displayName || telegram?.username || telegram?.phoneNumber, [telegram?.displayName, telegram?.username, telegram?.phoneNumber]);

  if (telegramQuery.isLoading || automationQuery.isLoading) return <Shell connected={false}><PageLoading /></Shell>;

  const runMutation = (mutation: typeof start | typeof stop) => {
    mutation.mutate(undefined, { onSuccess: () => { void queryClient.invalidateQueries({ queryKey: getGetAutomationStatusQueryKey() }); void queryClient.invalidateQueries({ queryKey: getGetAutomationActivityQueryKey({ limit: 20 }) }); } });
  };

  return (
    <Shell connected={Boolean(telegram?.connected)} telegramName={telegramName} loggingOut={logout.isPending} onLogout={() => logout.mutate(undefined, { onSuccess: retry })}>
      <div className="sr-only" data-testid="status-health">{healthQuery.data?.status || 'checking'}</div>
      <DashboardContent telegram={telegram} automation={automationQuery.data} activity={activityQuery.data} activityLoading={activityQuery.isLoading} activityError={activityQuery.error} telegramError={telegramQuery.error} automationError={automationQuery.error} actionError={start.error ?? stop.error} onRetry={retry} onStart={() => runMutation(start)} onStop={() => runMutation(stop)} starting={start.isPending} stopping={stop.isPending} />
    </Shell>
  );
}