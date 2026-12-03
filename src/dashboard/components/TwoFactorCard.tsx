import React, { useState } from 'react';
import { Check, Copy, KeyRound, ShieldCheck } from 'lucide-react';
import { useConfirm } from '@/components/ConfirmProvider';
import { TwoFactorSetup } from '@/components/TwoFactor';
import { request } from '../api';

// Account settings → two-step verification with an authenticator app. Admins can't turn it off.
export function TwoFactorCard({ enabled, isAdmin, onChange, showToast }: { enabled: boolean; isAdmin: boolean; onChange: (enabled: boolean) => void; showToast: (message: string) => void }) {
  const confirm = useConfirm();
  const [setting, setSetting] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  const start = React.useCallback(() => request('/auth/2fa/setup', { method: 'POST', body: '{}' }), []);
  const confirmSetup = React.useCallback((code: string) => request('/auth/2fa/enable', { method: 'POST', body: JSON.stringify({ code }) }), []);

  const withCode = async (title: string, message: string, label: string, path: string, after: (data: { recoveryCodes?: string[] }) => void) => {
    const code = await confirm({ title, message, confirmLabel: label, tone: 'warning', askCode: true });
    if (!code) return;
    setBusy(true);
    try { after(await request(path, { method: 'POST', body: JSON.stringify({ code: String(code) }) })); }
    catch (reason) { showToast(reason instanceof Error ? reason.message : 'That didn’t work'); }
    finally { setBusy(false); }
  };

  const primary = 'inline-flex h-9 items-center justify-center rounded-[10px] bg-[#002fa7] px-4 font-display text-[13px] font-medium text-white transition-colors hover:bg-[#00248a] disabled:cursor-not-allowed disabled:opacity-50';
  const outline = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-[#dcdbd5] bg-white px-3.5 font-display text-[13px] font-medium transition-colors hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-50';
  return (
    <section className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#e6ebf7] text-[#002fa7]"><ShieldCheck size={16} aria-hidden="true" /></span>
        <div className="min-w-0 flex-1"><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">Two-step verification</h2><p className="text-[12px] leading-4 text-[#6e7079]">Sign in with a code from an authenticator app (Google Authenticator, Microsoft Authenticator, Authy). Even if someone learns your password, they can’t get in.</p></div>
        <span className={enabled ? 'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#c5e3c1] bg-[#e7f4e5] px-2.5 py-1 text-[12px] font-semibold text-[#2b7a26]' : 'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#f0dcae] bg-[#fbf0d9] px-2.5 py-1 text-[12px] font-semibold text-[#8a5a00]'}><span className="h-2 w-2 rounded-full" style={{ background: enabled ? '#3aa655' : '#f2a93b' }} aria-hidden="true" />{enabled ? 'On' : 'Off'}</span>
      </div>

      {codes ? (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] leading-5 text-[#4a4c55]">Your new backup codes. The old ones no longer work. Each code works once.</p>
          <ul className="grid grid-cols-2 gap-2 rounded-[12px] bg-[#f7f7f4] p-3 font-mono text-[14px] sm:grid-cols-4">{codes.map((item) => <li key={item}>{item}</li>)}</ul>
          <div className="flex gap-2"><button type="button" className={outline} onClick={async () => { try { await navigator.clipboard.writeText(codes.join('\n')); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* shown on screen */ } }}>{copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}{copied ? 'Copied' : 'Copy'}</button><button type="button" className={primary} onClick={() => setCodes(null)}>I saved them</button></div>
        </div>
      ) : setting ? (
        <div className="flex flex-col gap-3 border-t border-[#ecebe7] pt-3">
          <TwoFactorSetup start={start} confirm={confirmSetup} doneLabel="Done" onDone={() => { setSetting(false); onChange(true); showToast('Two-step verification is on.'); }} />
          <div><button type="button" onClick={() => setSetting(false)} className="text-[13px] font-medium text-[#002fa7] hover:underline">Cancel</button></div>
        </div>
      ) : enabled ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={outline} disabled={busy} onClick={() => void withCode('Create new backup codes?', 'Your old backup codes stop working.', 'Create new codes', '/auth/2fa/recovery-codes', (data) => setCodes(data.recoveryCodes || []))}><KeyRound size={15} aria-hidden="true" />New backup codes</button>
          {!isAdmin && <button type="button" className="inline-flex h-9 items-center rounded-[10px] px-3 font-display text-[13px] font-medium text-[#b42318] hover:bg-[#fdecea] disabled:opacity-50" disabled={busy} onClick={() => void withCode('Turn off two-step verification?', 'Your account will be protected by your password alone.', 'Turn off', '/auth/2fa/disable', () => { onChange(false); showToast('Two-step verification is off.'); })}>Turn off</button>}
          {isAdmin && <p className="self-center text-[12px] text-[#6e7079]">Admin accounts must keep this on.</p>}
        </div>
      ) : (
        <div><button type="button" className={primary} onClick={() => setSetting(true)}>Turn on</button></div>
      )}
    </section>
  );
}
