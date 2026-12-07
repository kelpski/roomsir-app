import { useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Bell, ChevronRight, Download, KeyRound, LifeBuoy, LogOut, MapPin, Moon, Monitor, Receipt, Shield, Store, Sun, Trash2, User } from 'lucide-react';
import { changePasswordSchema } from '@roomsir/validation';
import { api, ApiError, errorMessage } from '@/lib/api';
import { useAuthActions, useMe } from '@/state/auth';
import { useTheme } from '@/state/theme';
import { dateTime, money } from '@/lib/format';
import { getConsent, setConsent } from '@/lib/analytics';
import { useDocumentTitle } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Field, Input } from '@/components/ui/input';
import { Badge, Empty, Notice, PageTitle, Panel } from '@/components/ui/misc';
import { Dialog, Switch } from '@/components/ui/overlay';
import { SignInPrompt } from '../auth/SignIn';
import { useForm } from '../auth/shared';
import { useAreas } from '@/components/Trip';
import { NotificationList } from '../Notifications';

const SECTIONS = [
  { to: 'profile', label: 'Profile', icon: User },
  { to: 'security', label: 'Sign-in & security', icon: KeyRound },
  { to: 'places', label: 'Saved places', icon: MapPin },
  { to: 'notifications', label: 'Notifications', icon: Bell },
  { to: 'receipts', label: 'Receipts', icon: Receipt },
  { to: 'privacy', label: 'Privacy & data', icon: Shield },
];

export default function Account() {
  useDocumentTitle('Account');
  const { user, loading } = useMe();
  if (loading) return null;
  if (!user) return <SignInPrompt title="Your account" next="/account">Sign in to manage your profile, rentals and vendor tools.</SignInPrompt>;
  return (
    <div className="container pt-8">
      <Routes>
        <Route index element={<Overview />} />
        <Route path="*" element={
          <div className="grid gap-8 md:grid-cols-[220px_minmax(0,1fr)]">
            <nav className="hidden md:block" aria-label="Account">
              {SECTIONS.map((s) => (
                <NavLink key={s.to} to={`/account/${s.to}`} className={({ isActive }) => cn('flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-semibold', isActive ? 'bg-muted' : 'text-muted-foreground hover:text-foreground')}><s.icon className="size-4" /> {s.label}</NavLink>
              ))}
            </nav>
            <div className="min-w-0 max-w-2xl">
              <Link to="/account" className="mb-4 inline-block text-sm font-semibold text-muted-foreground md:hidden">← Account</Link>
              <Routes>
                <Route path="profile" element={<Profile />} />
                <Route path="security" element={<Security />} />
                <Route path="places" element={<Places />} />
                <Route path="notifications" element={<NotificationSettings />} />
                <Route path="receipts" element={<Receipts />} />
                <Route path="privacy" element={<Privacy />} />
              </Routes>
            </div>
          </div>
        } />
      </Routes>
    </div>
  );
}

function Overview() {
  const { user } = useMe();
  const { signOut } = useAuthActions();
  const [theme, setTheme] = useTheme();
  const navigate = useNavigate();
  const vendor = user!.vendors[0];
  return (
    <div className="max-w-2xl">
      <PageTitle title={user!.fullName ?? 'Your account'}>{user!.email}</PageTitle>
      {!user!.emailVerified && <VerifyNotice />}
      <Panel className="mb-4 flex items-center justify-between gap-4 p-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-accent/40 text-primary dark:bg-accent"><Store className="size-5" /></span>
          <div>
            <p className="font-semibold">{vendor ? vendor.name : 'Rent out your equipment'}</p>
            <p className="text-[13px] text-muted-foreground">{vendor ? (vendor.status === 'approved' ? 'Vendor mode' : `Application: ${vendor.status.replace(/_/g, ' ')}`) : 'Earn from items travellers need'}</p>
          </div>
        </div>
        <Button size="sm" variant="secondary" onClick={() => navigate(vendor ? '/vendor' : '/vendor/apply')}>{vendor ? 'Open' : 'Apply'}</Button>
      </Panel>
      <Panel className="divide-y">
        {[...SECTIONS, { to: '/notifications', label: 'Inbox', icon: Bell }, { to: '/support', label: 'Help & support', icon: LifeBuoy }].map((s) => (
          <Link key={s.to} to={s.to.startsWith('/') ? s.to : `/account/${s.to}`} className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2">
            <s.icon className="size-[18px] text-muted-foreground" />
            <span className="flex-1 font-medium">{s.label}</span>
            <ChevronRight className="size-4 text-muted-foreground" />
          </Link>
        ))}
      </Panel>
      <Panel className="mt-4 flex items-center justify-between p-4">
        <span className="font-medium">Appearance</span>
        <div className="flex rounded-lg bg-muted p-0.5">
          {([['light', Sun, 'Light'], ['system', Monitor, 'Auto'], ['dark', Moon, 'Dark']] as const).map(([t, I, l]) => (
            <button key={t} onClick={() => setTheme(t)} aria-pressed={theme === t} className={cn('flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-semibold', theme === t ? 'bg-surface shadow-sm' : 'text-muted-foreground')}><I className="size-3.5" /> {l}</button>
          ))}
        </div>
      </Panel>
      <Button variant="ghost" className="mt-4" onClick={async () => { await signOut(); navigate('/'); }}><LogOut /> Sign out</Button>
    </div>
  );
}

function VerifyNotice() {
  const [sent, setSent] = useState(false);
  return (
    <Notice tone="warning" className="mb-4" title="Confirm your email" action={!sent && <Button size="sm" variant="secondary" className="mt-2" onClick={() => api('/auth/verify-email/request', { method: 'POST' }).then(() => setSent(true)).catch((e) => toast.error(errorMessage(e)))}>Resend link</Button>}>
      {sent ? 'Sent — check your inbox.' : 'We sent you a confirmation link. Confirming lets us reach you about your rentals.'}
    </Notice>
  );
}

function Profile() {
  const { user } = useMe();
  const qc = useQueryClient();
  const [name, setName] = useState(user!.fullName ?? '');
  const [phone, setPhone] = useState(user!.phone ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api('/account/profile', { method: 'PATCH', body: { fullName: name, phone } });
      await qc.invalidateQueries({ queryKey: ['me'] });
      toast.success('Profile saved');
    } catch (err) {
      if (err instanceof ApiError) setErrors(err.fields);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle title="Profile">Used to prefill checkout and shared with vendors only for your rentals.</PageTitle>
      <Panel className="p-5">
        <form onSubmit={save} className="space-y-4">
          <Field label="Full name" error={errors.fullName}>{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}</Field>
          <Field label="Mobile phone" error={errors.phone} hint="Include the country code.">{(id, d) => <Input id={id} aria-describedby={d} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />}</Field>
          <Field label="Email" hint={user!.emailVerified ? 'Confirmed' : 'Not confirmed yet'}>{(id, d) => <Input id={id} aria-describedby={d} value={user!.email} disabled />}</Field>
          <Button type="submit" loading={busy}>Save profile</Button>
        </form>
      </Panel>
    </>
  );
}

function Security() {
  const { user } = useMe();
  const sessions = useQuery({ queryKey: ['sessions'], queryFn: () => api<{ sessions: { id: string; userAgent: string | null; createdAt: string; lastSeenAt: string; current: boolean }[] }>('/auth/sessions').then((r) => r.sessions) });
  const f = useForm(changePasswordSchema, { currentPassword: '', newPassword: '' });
  const [busy, setBusy] = useState(false);
  const change = async (e: React.FormEvent) => {
    e.preventDefault();
    const data = f.validate();
    if (!data) return;
    setBusy(true);
    try {
      await api('/auth/change-password', { body: data });
      toast.success('Password changed. Other devices were signed out.');
      f.set('currentPassword')('');
      f.set('newPassword')('');
      sessions.refetch();
    } catch (err) {
      if (err instanceof ApiError) f.setErrors(err.fields);
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle title="Sign-in & security" />
      {user!.hasPassword ? (
        <Panel className="p-5">
          <h2 className="font-bold">Change password</h2>
          <form onSubmit={change} className="mt-4 space-y-4" noValidate>
            <Field label="Current password" error={f.errors.currentPassword}>{(id) => <Input id={id} type="password" autoComplete="current-password" value={f.values.currentPassword} onChange={f.set('currentPassword')} />}</Field>
            <Field label="New password" error={f.errors.newPassword} hint="At least 10 characters, with letters and a number.">{(id, d) => <Input id={id} aria-describedby={d} type="password" autoComplete="new-password" value={f.values.newPassword} onChange={f.set('newPassword')} />}</Field>
            <Button type="submit" loading={busy}>Change password</Button>
          </form>
        </Panel>
      ) : (
        <Notice>You sign in with Google. To add a password, use <Link to="/forgot-password" className="font-semibold text-primary">reset password</Link>.</Notice>
      )}
      <Panel className="mt-4 p-5">
        <h2 className="font-bold">Signed-in devices</h2>
        <ul className="mt-3 divide-y text-sm">
          {sessions.data?.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block truncate font-medium">{describeAgent(s.userAgent)} {s.current && <Badge tone="primary" className="ml-1">This device</Badge>}</span>
                <span className="text-[12px] text-muted-foreground">Last active {dateTime(s.lastSeenAt)}</span>
              </span>
              {!s.current && <Button size="sm" variant="ghost" onClick={() => api(`/auth/sessions/${s.id}`, { method: 'DELETE' }).then(() => sessions.refetch())}>Sign out</Button>}
            </li>
          ))}
        </ul>
      </Panel>
    </>
  );
}
const describeAgent = (ua: string | null) => {
  if (!ua) return 'Unknown device';
  const b = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  const os = /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Mac OS/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : '';
  return `${b}${os ? ` on ${os}` : ''}`;
};

type Place = { id: string; kind: string; label: string; address: string; roomNumber: string | null; serviceAreaId: string | null; serviceAreaName?: string | null };
function Places() {
  const places = useQuery({ queryKey: ['places'], queryFn: () => api<{ places: Place[] }>('/account/places').then((r) => r.places) });
  const areas = useAreas();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState({ label: '', address: '', roomNumber: '', serviceAreaId: '' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await api('/account/places', { body: { kind: 'accommodation', label: draft.label, address: draft.address, roomNumber: draft.roomNumber || null, serviceAreaId: draft.serviceAreaId || null } });
      setOpen(false);
      setDraft({ label: '', address: '', roomNumber: '', serviceAreaId: '' });
      places.refetch();
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle title="Saved places" action={<Button size="sm" onClick={() => setOpen(true)}>Add place</Button>}>Accommodations you stay at often.</PageTitle>
      {places.data?.length ? (
        <Panel className="divide-y">
          {places.data.map((p) => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-3.5">
              <MapPin className="size-4 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{p.label}</p>
                <p className="truncate text-sm text-muted-foreground">{p.address}{p.roomNumber ? `, room ${p.roomNumber}` : ''}</p>
              </div>
              <Button size="sm" variant="ghost" aria-label={`Delete ${p.label}`} onClick={() => api(`/account/places/${p.id}`, { method: 'DELETE' }).then(() => places.refetch())}><Trash2 /></Button>
            </div>
          ))}
        </Panel>
      ) : (
        <Empty icon={MapPin} title="No saved places">Save a hotel or apartment you return to.</Empty>
      )}
      <Dialog open={open} onOpenChange={setOpen} title="Add a place" footer={<Button loading={busy} disabled={!draft.label || draft.address.length < 3} onClick={save}>Save place</Button>}>
        <div className="space-y-4">
          <Field label="Name">{(id) => <Input id={id} value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} placeholder="e.g. Riga apartment" />}</Field>
          <Field label="City">{(id) => (
            <select id={id} className="h-11 w-full rounded-xl border border-input bg-surface px-3" value={draft.serviceAreaId} onChange={(e) => setDraft({ ...draft, serviceAreaId: e.target.value })}>
              <option value="">Choose…</option>
              {areas.data?.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
          )}</Field>
          <Field label="Address">{(id) => <Input id={id} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} />}</Field>
          <Field label="Room or apartment" optional>{(id) => <Input id={id} value={draft.roomNumber} onChange={(e) => setDraft({ ...draft, roomNumber: e.target.value })} />}</Field>
        </div>
      </Dialog>
    </>
  );
}

function NotificationSettings() {
  const { user } = useMe();
  const prefs = useQuery({ queryKey: ['prefs'], queryFn: () => api<{ preferences: Record<string, boolean>; pushAvailable: boolean }>('/account/notification-preferences') });
  const qc = useQueryClient();
  const p = prefs.data?.preferences;
  const update = async (k: string, v: boolean) => {
    const next = { emailOrders: p!.emailOrders, emailReminders: p!.emailReminders, emailMarketing: p!.emailMarketing, emailVendor: p!.emailVendor, [k]: v };
    qc.setQueryData(['prefs'], { ...prefs.data, preferences: { ...p, [k]: v } });
    await api('/account/notification-preferences', { method: 'PUT', body: next }).catch((e) => {
      toast.error(errorMessage(e));
      prefs.refetch();
    });
  };
  return (
    <>
      <PageTitle title="Notifications">Choose which emails you get. Essential messages about payments and safety are always sent.</PageTitle>
      {p && (
        <Panel className="divide-y">
          <Toggle label="Booking updates" hint="Confirmations, delivery and collection, refunds." checked={p.emailOrders} onChange={(v) => update('emailOrders', v)} />
          <Toggle label="Reminders" hint="The day before delivery and collection." checked={p.emailReminders} onChange={(v) => update('emailReminders', v)} />
          {user!.vendors.length > 0 && <Toggle label="Vendor updates" hint="New orders, extension requests and payouts." checked={p.emailVendor} onChange={(v) => update('emailVendor', v)} />}
          <Toggle label="Offers and news" hint="New cities and occasional promotions." checked={p.emailMarketing} onChange={(v) => update('emailMarketing', v)} />
        </Panel>
      )}
      {prefs.data && !prefs.data.pushAvailable && <p className="mt-3 text-[13px] text-muted-foreground">Push notifications aren’t available yet — you’ll get these by email and in your Roomsir inbox.</p>}
      <h2 className="mb-3 mt-8 font-bold">Recent</h2>
      <NotificationList audience="customer" />
    </>
  );
}
function Toggle({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center justify-between gap-4 px-4 py-3.5">
      <span><span className="block font-semibold">{label}</span><span className="text-[13px] text-muted-foreground">{hint}</span></span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

function Receipts() {
  const r = useQuery({ queryKey: ['receipts'], queryFn: () => api<{ receipts: { id: string; kind: string; provider: string; amount: number; currency: string; status: string; receiptUrl: string | null; createdAt: string; orderId: string; orderNumber: string }[] }>('/account/receipts').then((x) => x.receipts) });
  return (
    <>
      <PageTitle title="Receipts">Payments for your rentals and extensions.</PageTitle>
      {r.data?.length ? (
        <Panel className="divide-y">
          {r.data.map((x) => (
            <div key={x.id} className="flex items-center justify-between gap-3 px-4 py-3.5 text-sm">
              <div>
                <Link to={`/rentals/${x.orderId}`} className="font-semibold hover:underline">{x.orderNumber}</Link>
                <p className="text-[12px] text-muted-foreground">{x.kind === 'extension' ? 'Extension' : 'Booking'} · {dateTime(x.createdAt)} {x.provider === 'dev' && <Badge tone="warning">Test</Badge>}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-semibold tabular">{money(x.amount, x.currency)}</span>
                {x.receiptUrl ? <a href={x.receiptUrl} target="_blank" rel="noreferrer" className="font-semibold text-primary">View</a> : <span className="text-[12px] text-muted-foreground">Emailed</span>}
              </div>
            </div>
          ))}
        </Panel>
      ) : (
        <Empty icon={Receipt} title="No payments yet" />
      )}
    </>
  );
}

function Privacy() {
  const { user } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [analytics, setAnalytics] = useState(() => getConsent()?.analytics ?? false);
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState('');
  const [confirm, setConfirm] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const on = () => setAnalytics(getConsent()?.analytics ?? false);
    window.addEventListener('rs-consent', on);
    return () => window.removeEventListener('rs-consent', on);
  }, []);
  const del = async () => {
    setBusy(true);
    setErr(null);
    try {
      await api('/account/delete', { body: { password: user!.hasPassword ? pw : undefined, confirm } });
      qc.clear();
      localStorage.removeItem('rs.favorites');
      navigate('/', { replace: true });
      toast.success('Your account was deleted.');
      qc.invalidateQueries();
    } catch (e) {
      setErr(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <PageTitle title="Privacy & data" />
      <Panel className="divide-y">
        <label className="flex items-center justify-between gap-4 px-4 py-3.5">
          <span><span className="block font-semibold">Anonymous usage analytics</span><span className="text-[13px] text-muted-foreground">Helps us see which pages work. No ads, no third-party trackers.</span></span>
          <Switch checked={analytics} onCheckedChange={(v) => { setConsent(v); setAnalytics(v); }} />
        </label>
        <div className="flex items-center justify-between gap-4 px-4 py-3.5">
          <span><span className="block font-semibold">Download your data</span><span className="text-[13px] text-muted-foreground">Profile, rentals, reviews and consents as JSON.</span></span>
          <a href="/api/account/export" onClick={downloadExport} className="inline-flex h-9 items-center gap-2 rounded-lg border px-3 text-sm font-semibold hover:bg-muted"><Download className="size-4" /> Export</a>
        </div>
      </Panel>
      <Panel className="mt-6 border-danger/30 p-5">
        <h2 className="font-bold text-danger">Delete account</h2>
        <p className="mt-1 text-sm text-muted-foreground">Removes your profile, saved places and favorites. Records we must keep for bookkeeping (orders and payments) are kept without your personal details. Active rentals must be finished first.</p>
        <Button variant="danger" size="sm" className="mt-4" onClick={() => setOpen(true)}><Trash2 /> Delete my account</Button>
      </Panel>
      <p className="mt-4 text-sm text-muted-foreground">Read the <Link to="/legal/privacy" className="font-semibold text-primary">privacy policy</Link>.</p>
      <Dialog open={open} onOpenChange={setOpen} title="Delete your account?" description="This can’t be undone."
        footer={<><Button variant="ghost" onClick={() => setOpen(false)}>Keep account</Button><Button variant="danger" loading={busy} disabled={confirm !== 'DELETE' || (user!.hasPassword && !pw)} onClick={del}>Delete account</Button></>}>
        <div className="space-y-4">
          {user!.hasPassword && <Field label="Password">{(id) => <Input id={id} type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />}</Field>}
          <Field label="Type DELETE to confirm">{(id) => <Input id={id} value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="off" />}</Field>
          {err && <Notice tone="danger">{err}</Notice>}
        </div>
      </Dialog>
    </>
  );
}

/** Fetches the export with the API client headers and saves it as a file (works in the in-browser demo too). */
async function downloadExport(e: { preventDefault: () => void }) {
  e.preventDefault();
  try {
    const data = await api('/account/export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'roomsir-data-export.json' }).click();
    URL.revokeObjectURL(url);
  } catch (err) {
    toast.error(errorMessage(err));
  }
}
