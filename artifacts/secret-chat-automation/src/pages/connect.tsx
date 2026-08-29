import { useEffect, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, CircleAlert, KeyRound, LockKeyhole, Phone, RefreshCw, ShieldCheck, UserRound } from 'lucide-react';
import { Link, useLocation } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { getGetTelegramStatusQueryKey, useGetTelegramStatus, useRequestTelegramCode, useVerifyTelegramCode, useLogoutTelegram } from '@workspace/api-client-react';
import { Shell } from '@/components/shell';

function getError(error: unknown) {
  if (typeof error === 'object' && error !== null && 'message' in error) return String((error as { message: unknown }).message);
  return 'Telegram could not complete this step. Check the details and try again.';
}

type Step = 'phone' | 'code' | 'password' | 'connected';

export default function Connect() {
  const queryClient = useQueryClient();
  const [, setLocation] = useLocation();
  const statusQuery = useGetTelegramStatus({ query: { queryKey: getGetTelegramStatusQueryKey(), refetchInterval: 30000 } });
  const requestCode = useRequestTelegramCode();
  const verifyCode = useVerifyTelegramCode();
  const logout = useLogoutTelegram();
  const status = statusQuery.data;
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [step, setStep] = useState<Step>('phone');
  const [notice, setNotice] = useState<{ kind: 'error' | 'success'; text: string } | null>(null);

  useEffect(() => {
    if (status?.connected) setStep('connected');
    else if (status?.pendingCode) setStep(status.requiresPassword ? 'password' : 'code');
  }, [status?.connected, status?.pendingCode, status?.requiresPassword]);

  useEffect(() => {
    if (statusQuery.error) setNotice({ kind: 'error', text: getError(statusQuery.error) });
  }, [statusQuery.error]);

  const connectedName = status?.displayName || status?.username || status?.phoneNumber || 'Telegram account';
  const submitPhone = (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    if (phone.trim().length < 5) { setNotice({ kind: 'error', text: 'Enter a complete phone number with country code.' }); return; }
    requestCode.mutate({ data: { phoneNumber: phone.trim() } }, {
      onSuccess: (result) => {
        if (result.success || result.message) { setNotice({ kind: result.success ? 'success' : 'error', text: result.message }); setStep(result.requiresPassword ? 'password' : 'code'); }
      },
      onError: (error) => setNotice({ kind: 'error', text: getError(error) }),
    });
  };
  const submitVerification = (event: FormEvent) => {
    event.preventDefault();
    setNotice(null);
    if (code.trim().length < 3) { setNotice({ kind: 'error', text: 'Enter the verification code Telegram sent you.' }); return; }
    verifyCode.mutate({ data: { phoneNumber: phone.trim() || status?.phoneNumber || '', code: code.trim(), password: password.trim() || null } }, {
      onSuccess: (result) => {
        setNotice({ kind: result.success ? 'success' : 'error', text: result.message });
        if (result.success) { setStep('connected'); void queryClient.invalidateQueries({ queryKey: getGetTelegramStatusQueryKey() }); }
        else if (result.requiresPassword) setStep('password');
      },
      onError: (error) => setNotice({ kind: 'error', text: getError(error) }),
    });
  };
  const disconnect = () => logout.mutate(undefined, { onSuccess: () => { setStep('phone'); setNotice({ kind: 'success', text: 'Telegram account disconnected.' }); setPhone(''); setCode(''); setPassword(''); void queryClient.invalidateQueries({ queryKey: getGetTelegramStatusQueryKey() }); } });

  return (
    <Shell connected={Boolean(status?.connected)} telegramName={connectedName} loggingOut={logout.isPending} onLogout={disconnect}>
      <div className="mx-auto grid min-h-[calc(100dvh-72px)] max-w-[1200px] items-start gap-8 p-5 pb-12 sm:p-8 lg:grid-cols-[.8fr_1.2fr] lg:items-center">
        <section className="animate-rise-in">
          <Link href="/" className="inline-flex items-center gap-2 text-[11px] font-bold text-muted-foreground transition-colors hover:text-primary" data-testid="link-back-dashboard"><ArrowLeft size={14} /> Back to control room</Link>
          <p className="mt-10 font-mono text-[10px] font-medium uppercase tracking-[0.2em] text-primary">secure account link / 02</p>
          <h1 className="mt-3 max-w-[420px] text-[34px] font-extrabold leading-[1.06] tracking-[-0.05em] sm:text-[45px]">Keep the relay close to home.</h1>
          <p className="mt-5 max-w-[410px] text-[13px] leading-[1.8] text-muted-foreground">Connect your personal Telegram account so anonymous conversations can move forward without you staying online.</p>
          <div className="mt-8 grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {[{ icon: LockKeyhole, title: 'Private by default', detail: 'Your session stays on this workspace.' }, { icon: ShieldCheck, title: 'No identity leakage', detail: 'The relay never reveals your profile.' }, { icon: RefreshCw, title: 'Easy to stop', detail: 'Pause or disconnect whenever you want.' }].map(({ icon: Icon, title, detail }) => <div className="flex items-start gap-3 rounded-xl border border-border/70 bg-card/55 p-3.5" key={title}><span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary/9 text-primary"><Icon size={15} /></span><div><p className="text-[11px] font-bold">{title}</p><p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">{detail}</p></div></div>)}
          </div>
        </section>

        <section className="animate-rise-in rounded-2xl border border-border bg-card p-5 shadow-md [animation-delay:100ms] sm:p-8">
          <div className="flex items-start justify-between gap-4">
            <div><p className="font-mono text-[9px] uppercase tracking-[0.18em] text-primary">telegram access</p><h2 className="mt-2 text-xl font-extrabold tracking-[-0.03em]">{step === 'connected' ? 'Account linked' : 'Link your account'}</h2></div>
            <div className="grid h-11 w-11 place-items-center rounded-2xl bg-[#229ED9]/10 text-[#168dcc]"><span className="text-[19px] font-extrabold">T</span></div>
          </div>

          {statusQuery.isLoading ? <div className="mt-8 animate-pulse space-y-4"><div className="h-12 rounded-xl bg-muted" /><div className="h-12 rounded-xl bg-muted" /><div className="h-11 rounded-xl bg-muted" /></div> : step === 'connected' ? (
            <div className="mt-8">
              <div className="flex items-center gap-4 rounded-2xl border border-emerald-500/20 bg-emerald-500/7 p-4"><div className="grid h-11 w-11 place-items-center rounded-full bg-emerald-500 text-white"><Check size={20} strokeWidth={3} /></div><div><p className="text-sm font-extrabold text-emerald-800" data-testid="status-telegram-connected">Connected</p><p className="mt-1 text-xs text-emerald-800/70">Your personal account is ready for the relay.</p></div></div>
              <div className="mt-5 divide-y rounded-xl border border-border">
                <div className="flex items-center gap-3 p-4"><UserRound size={15} className="text-muted-foreground" /><div className="min-w-0"><p className="font-mono text-[9px] uppercase tracking-[0.13em] text-muted-foreground">identity</p><p className="mt-1 truncate text-[13px] font-bold" data-testid="text-connected-identity">{connectedName}</p></div></div>
                {status?.username && <div className="flex items-center gap-3 p-4"><span className="font-mono text-sm text-muted-foreground">@</span><div><p className="font-mono text-[9px] uppercase tracking-[0.13em] text-muted-foreground">username</p><p className="mt-1 font-mono text-[12px]" data-testid="text-connected-username">@{status.username}</p></div></div>}
                {status?.phoneNumber && <div className="flex items-center gap-3 p-4"><Phone size={15} className="text-muted-foreground" /><div><p className="font-mono text-[9px] uppercase tracking-[0.13em] text-muted-foreground">phone</p><p className="mt-1 font-mono text-[12px]" data-testid="text-connected-phone">{status.phoneNumber}</p></div></div>}
              </div>
              <div className="mt-6 flex flex-col gap-3 sm:flex-row"><Link href="/" className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-[12px] font-bold text-primary-foreground transition-transform hover:-translate-y-0.5" data-testid="link-open-control-room">Open control room <ArrowRight size={14} /></Link><button onClick={disconnect} disabled={logout.isPending} className="rounded-xl border border-border px-4 py-3 text-[12px] font-bold text-muted-foreground hover:border-destructive/30 hover:text-destructive disabled:opacity-50" data-testid="button-disconnect-account">{logout.isPending ? 'Disconnecting…' : 'Disconnect'}</button></div>
            </div>
          ) : (
            <>
              <div className="mt-7 flex items-center gap-2">{['phone', 'code', 'password'].map((item, index) => <div className="flex flex-1 items-center gap-2" key={item}><span className={`grid h-7 w-7 place-items-center rounded-full font-mono text-[10px] font-bold ${step === item ? 'bg-primary text-primary-foreground' : (['code', 'password'].indexOf(step) >= index ? 'bg-primary/14 text-primary' : 'bg-muted text-muted-foreground')}`}>{index + 1}</span>{index < 2 && <span className="h-px flex-1 bg-border" />}</div>)}</div>
              {notice && <div className={`mt-6 flex items-start gap-2.5 rounded-xl border p-3.5 ${notice.kind === 'error' ? 'border-destructive/20 bg-destructive/5 text-destructive' : 'border-emerald-500/20 bg-emerald-500/6 text-emerald-700'}`} data-testid={`status-connect-${notice.kind}`}>{notice.kind === 'error' ? <CircleAlert size={15} className="mt-0.5 shrink-0" /> : <Check size={15} className="mt-0.5 shrink-0" />}<p className="text-xs leading-relaxed">{notice.text}</p>{statusQuery.error && <button type="button" onClick={() => void statusQuery.refetch()} className="ml-auto shrink-0 text-[11px] font-bold underline" data-testid="button-retry-connect-status">Retry</button>}</div>}
              {(step === 'phone') && <form className="mt-7 space-y-5" onSubmit={submitPhone} data-testid="form-phone"><div><label className="mb-2 block text-[11px] font-bold">Phone number</label><div className="relative"><Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+1 555 014 2088" className="h-12 w-full rounded-xl border border-input bg-background pl-10 pr-3 text-sm outline-none transition-shadow placeholder:text-muted-foreground/55 focus:border-primary focus:ring-4 focus:ring-primary/10" autoComplete="tel" data-testid="input-phone-number" /></div><p className="mt-2 text-[10px] text-muted-foreground">Use the number associated with your Telegram account.</p></div><button type="submit" disabled={requestCode.isPending} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[12px] font-bold text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-60" data-testid="button-send-code">{requestCode.isPending ? 'Requesting code…' : 'Send verification code'} <ArrowRight size={14} /></button></form>}
              {(step === 'code' || step === 'password') && <form className="mt-7 space-y-5" onSubmit={submitVerification} data-testid="form-verification"><div><label className="mb-2 block text-[11px] font-bold">Verification code</label><div className="relative"><KeyRound size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={code} onChange={(event) => setCode(event.target.value)} placeholder="12345" className="h-12 w-full rounded-xl border border-input bg-background pl-10 pr-3 font-mono text-sm tracking-[0.25em] outline-none transition-shadow placeholder:tracking-normal placeholder:text-muted-foreground/55 focus:border-primary focus:ring-4 focus:ring-primary/10" autoFocus inputMode="numeric" data-testid="input-verification-code" /></div><p className="mt-2 text-[10px] text-muted-foreground">Telegram sent a login code to your active sessions.</p></div>{step === 'password' && <div><label className="mb-2 block text-[11px] font-bold">Two-step verification password</label><div className="relative"><LockKeyhole size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted-foreground" /><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Your Telegram password" className="h-12 w-full rounded-xl border border-input bg-background pl-10 pr-3 text-sm outline-none transition-shadow placeholder:text-muted-foreground/55 focus:border-primary focus:ring-4 focus:ring-primary/10" autoComplete="current-password" data-testid="input-two-step-password" /></div></div>}<button type="submit" disabled={verifyCode.isPending} className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary text-[12px] font-bold text-primary-foreground transition-transform hover:-translate-y-0.5 disabled:cursor-wait disabled:opacity-60" data-testid="button-verify-code">{verifyCode.isPending ? 'Verifying…' : 'Verify and connect'} <Check size={14} /></button><button type="button" onClick={() => { setStep('phone'); setNotice(null); }} className="w-full text-center text-[11px] font-bold text-muted-foreground hover:text-primary" data-testid="button-change-phone">Use a different phone number</button></form>}
              <p className="mt-7 flex items-center justify-center gap-2 text-center text-[10px] leading-relaxed text-muted-foreground"><ShieldCheck size={13} className="text-primary" /> Your credentials are sent only to Telegram’s authorization flow.</p>
            </>
          )}
        </section>
      </div>
    </Shell>
  );
}