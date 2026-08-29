import { ArrowLeft, Radio } from 'lucide-react';
import { Link } from 'wouter';

export default function NotFound() {
  return (
    <div className="grid min-h-[100dvh] place-items-center bg-background p-6">
      <div className="max-w-sm text-center">
        <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary"><Radio size={21} /></span>
        <p className="mt-7 font-mono text-[10px] uppercase tracking-[0.2em] text-primary">signal not found</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-[-0.05em]">This room is quiet.</h1>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">The page you requested does not exist in this workspace.</p>
        <Link href="/" className="mx-auto mt-7 flex w-fit items-center gap-2 rounded-xl bg-primary px-4 py-3 text-xs font-bold text-primary-foreground" data-testid="link-not-found-home"><ArrowLeft size={14} /> Return to control room</Link>
      </div>
    </div>
  );
}
