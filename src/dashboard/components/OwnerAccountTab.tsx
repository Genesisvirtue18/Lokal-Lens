import React, { useEffect, useState } from 'react';
import { TwoFactorCard } from './TwoFactorCard';
import { BadgeCheck, Eye, EyeOff, Laptop, LogOut, Trash2 } from 'lucide-react';
import { cx } from '@/components/ds';
import { saveSession, request } from '../api';
import { passwordProblem } from '@/lib/password';

export type OwnerUser = { name: string; email: string; phone?: string; emailVerified?: boolean; hasPassword?: boolean; hasTotp?: boolean; role?: string; notificationPreferences?: { email?: boolean } };
type Session = { current?: boolean; _id: string; userAgent?: string; ip?: string; createdAt?: string };

interface Props { user: OwnerUser | null; onUserChange: (user: OwnerUser) => void; onLogout: () => void; showToast: (message: string) => void }

const when = (value?: string) => { try { return new Date(value || '').toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }); } catch { return ''; } };
const device = (agent = '') => { if (!agent.trim() || !/Mozilla|Chrome|Safari|Firefox/i.test(agent)) return 'Unknown device'; const browser = /Edg/i.test(agent) ? 'Edge' : /OPR|Opera/i.test(agent) ? 'Opera' : /Chrome|CriOS/i.test(agent) ? 'Chrome' : /Firefox|FxiOS/i.test(agent) ? 'Firefox' : /Safari/i.test(agent) ? 'Safari' : 'Browser'; const os = /Android/i.test(agent) ? 'Android' : /iPhone|iPad/i.test(agent) ? 'iPhone / iPad' : /Windows/i.test(agent) ? 'Windows' : /Mac OS X|Macintosh/i.test(agent) ? 'Mac' : /Linux/i.test(agent) ? 'Linux' : ''; return os ? `${browser} on ${os}` : browser; };

const fieldSm = 'h-10 w-full rounded-[10px] border border-[#dcdbd5] bg-white px-3 text-[14px] outline-none placeholder:text-[#9a9ba3] focus:border-[#002fa7]';

function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
      <div><h2 className="text-[15px] font-semibold leading-5 tracking-[-0.01em]">{title}</h2>{hint && <p className="text-[12px] leading-4 text-[#6e7079]">{hint}</p>}</div>
      {children}
    </section>
  );
}

function Labeled({ label, required, helper, htmlFor, className, children }: { label: string; required?: boolean; helper?: string; htmlFor?: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      <label htmlFor={htmlFor} className="font-display text-[13px] font-medium leading-4">{label}{required && <span className="ml-0.5 text-[#b42318]" aria-hidden="true">*</span>}</label>
      {children}
      {helper && <p className="text-[12px] leading-4 text-[#6e7079]">{helper}</p>}
    </div>
  );
}

function Chip({ on, onLabel, offLabel }: { on: boolean; onLabel: string; offLabel: string }) {
  return <span className={cx('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold', on ? 'border-[#c5e3c1] bg-[#e7f4e5] text-[#2b7a26]' : 'border-[#dcdbd5] bg-[#f7f7f4] text-[#6e7079]')}><span className="h-2 w-2 rounded-full" style={{ background: on ? '#3aa655' : '#bdbcb5' }} aria-hidden="true" />{on ? onLabel : offLabel}</span>;
}

export const OwnerAccountTab: React.FC<Props> = ({ user, onUserChange, onLogout, showToast }) => {
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [profileError, setProfileError] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);
  // A new mobile number is confirmed with a code emailed to the account before it is saved.
  const [phoneSent, setPhoneSent] = useState(false);
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneError, setPhoneError] = useState('');
  const [phoneNote, setPhoneNote] = useState('');
  const savedPhone = user?.phone || '';
  const phoneChanged = phone !== savedPhone;
  const phoneValid = /^[6-9]\d{9}$/.test(phone);

  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [showPasswords, setShowPasswords] = useState(false);
  const [passwordError, setPasswordError] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [resetNote, setResetNote] = useState('');

  const [sessions, setSessions] = useState<Session[]>([]);
  const [confirmText, setConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  // The profile loads after the page opens, so the fields are filled in when it arrives.
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { setName(user?.name || ''); setPhone(user?.phone || ''); }, [user]);
  useEffect(() => { request('/auth/sessions').then((data) => setSessions(data.items || [])).catch(() => setSessions([])); }, []);

  function resetPhoneFlow() { setPhoneSent(false); setPhoneCode(''); setPhoneError(''); setPhoneNote(''); }
  async function sendPhoneCode() {
    if (!phoneValid) { setPhoneError('Enter a 10-digit mobile number starting with 6, 7, 8 or 9.'); return; }
    setPhoneBusy(true); setPhoneError('');
    try {
      const data = await request('/users/me/phone/request', { method: 'POST', body: JSON.stringify({ phone }) });
      setPhoneSent(true); setPhoneCode(data.devCode || '');
      setPhoneNote(data.devCode ? `Test mode: the email could not be sent (or isn’t set up), so your code is ${data.devCode}.` : `We sent a 6-digit code to ${user?.email}. It works for 10 minutes.`);
    } catch (reason) { setPhoneError(reason instanceof Error ? reason.message : 'Unable to send the code.'); }
    finally { setPhoneBusy(false); }
  }
  async function verifyPhone(event?: React.FormEvent) {
    event?.preventDefault();
    if (!/^\d{6}$/.test(phoneCode)) { setPhoneError('Enter the 6-digit code from your email.'); return; }
    setPhoneBusy(true); setPhoneError('');
    try {
      const data = await request('/users/me/phone/verify', { method: 'POST', body: JSON.stringify({ code: phoneCode }) });
      onUserChange({ ...(user as OwnerUser), ...(data.user || {}) });
      resetPhoneFlow(); showToast('Mobile number updated.');
    } catch (reason) { setPhoneError(reason instanceof Error ? reason.message : 'Unable to confirm the number.'); }
    finally { setPhoneBusy(false); }
  }
  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    const cleanName = name.trim().replace(/\s{2,}/g, ' ');
    if (cleanName.length < 2) { setProfileError('Enter your full name.'); return; }
    if (!/^[\p{L}][\p{L}\s.'’-]*$/u.test(cleanName)) { setProfileError('Use letters only in your name.'); return; }
    if (phoneChanged) { setProfileError('Confirm your new mobile number with the code first (use Send code), or put your old number back.'); return; }
    setSavingProfile(true); setProfileError('');
    try {
      const data = await request('/users/me', { method: 'PATCH', body: JSON.stringify({ name: cleanName }) });
      onUserChange({ ...(user as OwnerUser), ...(data.user || {}), name: cleanName });
      showToast('Profile saved.');
    } catch (reason) { setProfileError(reason instanceof Error ? reason.message : 'Unable to save your profile.'); }
    finally { setSavingProfile(false); }
  }

  async function savePassword(event: React.FormEvent) {
    event.preventDefault();
    setPasswordError('');
    if (user?.hasPassword && !current) { setPasswordError('Enter your current password.'); return; }
    const problem = passwordProblem(next); if (problem) { setPasswordError(`New password: ${problem}`); return; }
    if (next !== again) { setPasswordError('The two new passwords don’t match.'); return; }
    setSavingPassword(true);
    try {
      const data = await request('/auth/change-password', { method: 'POST', body: JSON.stringify({ ...(user?.hasPassword ? { currentPassword: current } : {}), newPassword: next }) });
      saveSession(data.accessToken);
      setCurrent(''); setNext(''); setAgain('');
      onUserChange({ ...(user as OwnerUser), hasPassword: true });
      showToast(user?.hasPassword ? 'Password updated. Other devices were signed out.' : 'Password set. You can now sign in with it.');
    } catch (reason) { setPasswordError(reason instanceof Error ? reason.message : 'Unable to change the password.'); }
    finally { setSavingPassword(false); }
  }

  async function sendResetLink() {
    setResetNote('');
    try { await request('/auth/forgot-password', { method: 'POST', body: JSON.stringify({ email: user?.email }) }); setResetNote(`We sent a reset link to ${user?.email}. It works for 1 hour.`); }
    catch (reason) { setResetNote(reason instanceof Error ? reason.message : 'Unable to send the link.'); }
  }

  async function toggleEmailAlerts(value: boolean) {
    try {
      await request('/users/me', { method: 'PATCH', body: JSON.stringify({ notificationPreferences: { email: value } }) });
      onUserChange({ ...(user as OwnerUser), notificationPreferences: { ...(user?.notificationPreferences || {}), email: value } });
      showToast(value ? 'Email alerts are on.' : 'Email alerts are off.');
    } catch (reason) { showToast(reason instanceof Error ? reason.message : 'Unable to save that.'); }
  }

  async function signOutEverywhere() {
    try { await request('/auth/sessions', { method: 'DELETE' }); } catch { /* the local session is cleared anyway */ }
    onLogout();
  }

  async function deleteAccount() {
    if (confirmText !== 'DELETE') { setDeleteError('Type DELETE to confirm.'); return; }
    setDeleting(true); setDeleteError('');
    try { await request('/users/me', { method: 'DELETE' }); onLogout(); }
    catch (reason) { setDeleteError(reason instanceof Error ? reason.message : 'Unable to delete the account.'); setDeleting(false); }
  }

  const emailAlerts = user?.notificationPreferences?.email !== false;
  const initials = (user?.name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join('') || '?';
  const primary = 'inline-flex h-9 items-center justify-center rounded-[10px] bg-[#002fa7] px-4 font-display text-[13px] font-medium text-white transition-colors hover:bg-[#00248a] disabled:cursor-not-allowed disabled:opacity-50';
  const outline = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-[#dcdbd5] bg-white px-3.5 font-display text-[13px] font-medium transition-colors hover:border-[#101115] disabled:cursor-not-allowed disabled:opacity-50';
  const passwordField = (id: string, label: string, value: string, set: (v: string) => void, autoComplete: string) => (
    <Labeled label={label} required htmlFor={id}>
      <span className="relative block"><input id={id} type={showPasswords ? 'text' : 'password'} value={value} onChange={(event) => set(event.target.value.slice(0, 128))} autoComplete={autoComplete} className={cx(fieldSm, 'pr-10')} />
        <button type="button" onClick={() => setShowPasswords((state) => !state)} aria-label={showPasswords ? 'Hide passwords' : 'Show passwords'} className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6e7079] hover:text-[#101115]">{showPasswords ? <EyeOff size={17} /> : <Eye size={17} />}</button></span>
    </Labeled>
  );

  const isCustomer = user?.role === 'customer';
  return (
    <main className="mx-auto flex w-full max-w-[1000px] flex-col gap-4 px-4 pb-24 pt-6 md:px-8 lg:pt-8">
      {!isCustomer && (
        <section className="dash-stagger flex flex-wrap items-center gap-4 rounded-[16px] border border-[#dcdbd5] bg-white p-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-[#002fa7] font-display text-[20px] font-semibold text-white">{initials}</span>
          <div className="min-w-0 flex-1"><h1 className="truncate text-[20px] font-semibold leading-7 tracking-[-0.02em]">{user?.name || 'Your account'}</h1><p className="truncate text-[13px] leading-5 text-[#6e7079]">{user?.email}{user?.phone ? ` · ${user.phone}` : ''}</p><p className="text-[12px] leading-4 text-[#6e7079]">Your own details and sign-in</p></div>
          <div className="flex flex-wrap gap-1.5">
            <Chip on={Boolean(user?.emailVerified)} onLabel="Email confirmed" offLabel="Email not confirmed" />
            <Chip on={Boolean(user?.hasPassword)} onLabel="Password set" offLabel="No password (email codes)" />
            <Chip on={Boolean(user?.hasTotp)} onLabel="2-step on" offLabel="2-step off" />
            <Chip on={emailAlerts} onLabel="Email alerts on" offLabel="Email alerts off" />
          </div>
        </section>
      )}

      <div className="grid items-stretch gap-3 lg:grid-cols-2">
        <div className="contents">
          <Card title="Your profile" hint="Your name and the number customers can reach you on.">
            <form onSubmit={saveProfile} className="flex flex-col gap-3" noValidate>
              <div className="grid gap-3 sm:grid-cols-2">
                <Labeled label="Full name" required htmlFor="account-name"><input id="account-name" value={name} onChange={(event) => { setName(event.target.value.replace(/[^\p{L}\s.'’-]/gu, '').slice(0, 120)); setProfileError(''); }} autoComplete="name" className={fieldSm} /></Labeled>
                <Labeled label="Mobile number" required htmlFor="account-phone"><input id="account-phone" value={phone} onChange={(event) => { setPhone(event.target.value.replace(/\D/g, '').slice(0, 10)); setProfileError(''); resetPhoneFlow(); }} type="tel" inputMode="numeric" maxLength={10} autoComplete="tel-national" placeholder="10-digit number" className={fieldSm} /></Labeled>
              </div>
              <p className="-mt-1 text-[12px] leading-4 text-[#6e7079]">{savedPhone ? 'Changing your mobile number needs a code we email to you.' : 'Your mobile number is required. We email you a code to confirm it.'}</p>
              {phoneChanged && (
                <div className="flex flex-col gap-2.5 rounded-[12px] border border-[#dcdbd5] bg-[#f7f7f4] p-3">
                  <p className="text-[13px] leading-5 text-[#4a4c55]">{phoneSent ? phoneNote : `To ${savedPhone ? 'change' : 'add'} your number, we email a 6-digit code to ${user?.email}.`}</p>
                  {phoneSent && <div className="flex flex-wrap items-center gap-2"><input value={phoneCode} onChange={(event) => { setPhoneCode(event.target.value.replace(/\D/g, '').slice(0, 6)); setPhoneError(''); }} inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code" aria-label="6-digit code" className={cx(fieldSm, 'w-36 text-center tracking-[0.3em]')} /><button type="button" onClick={() => void verifyPhone()} disabled={phoneBusy || phoneCode.length !== 6} className={primary}>{phoneBusy ? 'Checking…' : 'Confirm number'}</button></div>}
                  {phoneError && <p role="alert" className="text-[13px] leading-5 text-[#b42318]">{phoneError}</p>}
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => void sendPhoneCode()} disabled={phoneBusy || !phoneValid} className={phoneSent ? outline : primary}>{phoneSent ? 'Send a new code' : 'Send code'}</button>
                    <button type="button" onClick={() => { setPhone(savedPhone); resetPhoneFlow(); }} className="text-[13px] font-medium text-[#002fa7] hover:underline">Cancel</button>
                  </div>
                </div>
              )}
              <Labeled label="Email address" helper={user?.emailVerified ? 'You sign in with a code sent to this address.' : 'Confirm it from Overview, under Get your Verified badge.'}>
                <div className="flex items-center gap-2"><span className="flex h-10 min-w-0 flex-1 items-center truncate rounded-[10px] border border-[#dcdbd5] bg-[#f7f7f4] px-3 text-[14px] text-[#4a4c55]">{user?.email}</span>{user?.emailVerified ? <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#e7f4e5] px-2.5 py-1 text-[12px] font-semibold text-[#2b7a26]"><BadgeCheck size={13} aria-hidden="true" />Confirmed</span> : <span className="shrink-0 rounded-full bg-[#fbf0d9] px-2.5 py-1 text-[12px] font-semibold text-[#8a5a00]">Not confirmed</span>}</div>
              </Labeled>
              {profileError && <p role="alert" className="text-[13px] leading-5 text-[#b42318]">{profileError}</p>}
              <div><button type="submit" disabled={savingProfile} className={primary}>{savingProfile ? 'Saving…' : 'Save profile'}</button></div>
            </form>
          </Card>

          <Card title={user?.hasPassword ? 'Change password' : 'Set a password'} hint={user?.hasPassword ? 'Changing it signs you out on other devices.' : 'You sign in with email codes right now. Set a password if you also want to sign in with one.'}>
            <form onSubmit={savePassword} className="flex flex-col gap-3" noValidate>
              {user?.hasPassword && passwordField('current-password', 'Current password', current, setCurrent, 'current-password')}
              <div className="grid gap-3 sm:grid-cols-2">
                {passwordField('new-password', 'New password', next, setNext, 'new-password')}
                {passwordField('confirm-password', 'Confirm new password', again, setAgain, 'new-password')}
              </div>
              <p className="-mt-1 text-[12px] leading-4 text-[#6e7079]">At least 8 characters, with letters and numbers.</p>
              {passwordError && <p role="alert" className="text-[13px] leading-5 text-[#b42318]">{passwordError}</p>}
              <div className="flex flex-wrap items-center gap-3"><button type="submit" disabled={savingPassword} className={primary}>{savingPassword ? 'Saving…' : user?.hasPassword ? 'Update password' : 'Set password'}</button>
                {user?.hasPassword && <button type="button" onClick={sendResetLink} className="font-display text-[13px] font-medium text-[#002fa7] hover:underline">Forgot it? Email me a reset link</button>}</div>
              {resetNote && <p role="status" className="text-[13px] leading-5 text-[#2b7a26]">{resetNote}</p>}
            </form>
          </Card>
        </div>

        <div className="contents">
          {!isCustomer && (
            <Card title="Notifications" hint="Choose what we email you.">
              <div className="flex flex-1 items-center gap-3">
                <span className="min-w-0 flex-1"><span className="block text-[14px] font-medium leading-5">Email me when a customer sends an inquiry</span><span className="block truncate text-[12px] leading-4 text-[#6e7079]">Sent to {user?.email}</span></span>
                <button type="button" role="switch" aria-checked={emailAlerts} aria-label="Email me when a customer sends an inquiry" onClick={() => toggleEmailAlerts(!emailAlerts)} className={cx('relative h-6 w-11 shrink-0 rounded-full transition-colors', emailAlerts ? 'bg-[#002fa7]' : 'bg-[#bdbcb5]')}><span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all', emailAlerts ? 'left-[22px]' : 'left-0.5')} /></button>
              </div>
            </Card>
          )}

          {/* Customers only keep a saved list and reviews, so two-step sign-in is for business owners and admins. */}
          {!isCustomer && <TwoFactorCard enabled={Boolean(user?.hasTotp)} isAdmin={user?.role === 'admin' || user?.role === 'super_admin'} onChange={(hasTotp) => onUserChange({ ...(user as OwnerUser), hasTotp })} showToast={showToast} />}

          <Card title="Where you’re signed in" hint="If you don’t recognise a device, sign out everywhere and change your password.">
            {sessions.length ? <ul className="flex flex-col divide-y divide-[#ecebe7]">{sessions.slice(0, 6).map((session) => <li key={session._id} className="flex items-center gap-3 py-2.5 first:pt-0"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-[8px] bg-[#f1f1ee] text-[#4a4c55]"><Laptop size={16} aria-hidden="true" /></span><div className="min-w-0 flex-1"><p className="truncate text-[13px] font-medium leading-4">{device(session.userAgent)}{session.current && <span className="ml-2 rounded-full bg-[#e7f4e5] px-2 py-0.5 align-middle font-display text-[11px] font-semibold text-[#2b7a26]">This device</span>}</p><p className="truncate text-[12px] leading-4 text-[#6e7079]">{[session.ip && !/^(::1|127.)/.test(session.ip) ? session.ip : '', when(session.createdAt)].filter(Boolean).join(' · ')}</p></div>{!session.current && <button type="button" onClick={async () => { try { await request(`/auth/sessions/${session._id}`, { method: 'DELETE' }); setSessions((list) => list.filter((item) => item._id !== session._id)); } catch { /* leave it listed */ } }} className="h-8 shrink-0 rounded-[8px] px-2.5 text-[13px] font-medium text-[#b42318] hover:bg-[#fdecea]">Sign out</button>}</li>)}</ul> : <p className="text-[13px] text-[#6e7079]">No other sessions to show.</p>}
            <div><button type="button" onClick={signOutEverywhere} className={outline}><LogOut size={15} aria-hidden="true" />Sign out everywhere</button></div>
          </Card>

          <section className="flex flex-col justify-between gap-3 rounded-[16px] border border-[#f1c9c4] bg-[#fff8f7] p-4">
            <div><h2 className="flex items-center gap-2 text-[15px] font-semibold leading-5 text-[#b42318]"><Trash2 size={16} aria-hidden="true" />Delete my account</h2><p className="text-[12px] leading-4 text-[#4a4c55]">You’ll be signed out and can’t sign in again. {isCustomer ? 'Your saved list and inquiries will no longer be reachable. This can’t be undone.' : 'Your listings stay with our team until you ask us to remove them. This can’t be undone.'}</p></div>
            <div className="flex flex-wrap items-end gap-2">
              <Labeled label="Type DELETE to confirm" htmlFor="delete-confirm" className="min-w-[180px] flex-1"><input id="delete-confirm" value={confirmText} onChange={(event) => { setConfirmText(event.target.value.slice(0, 10)); setDeleteError(''); }} className={fieldSm} placeholder="DELETE" /></Labeled>
              <button type="button" onClick={deleteAccount} disabled={deleting || confirmText !== 'DELETE'} className="inline-flex h-10 items-center rounded-[10px] bg-[#b42318] px-4 font-display text-[13px] font-medium text-white transition-colors hover:bg-[#8f1b12] disabled:cursor-not-allowed disabled:bg-[#e4e3de] disabled:text-[#9a9ba1]">{deleting ? 'Deleting…' : 'Delete my account'}</button>
            </div>
            {deleteError && <p role="alert" className="text-[13px] text-[#b42318]">{deleteError}</p>}
          </section>
        </div>
      </div>
      {!isCustomer && <p className="flex items-center gap-2 text-[12px] text-[#6e7079]"><BadgeCheck size={14} aria-hidden="true" />Your email and phone are never shown on your public listing unless you add them as contact details.</p>}
    </main>
  );
};
