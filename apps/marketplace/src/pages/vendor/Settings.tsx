import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ImagePlus, Trash2, UserPlus } from 'lucide-react';
import { ApiError, api, errorMessage } from '@/lib/api';
import { shortDate } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Badge, Notice, PageTitle, Panel, Skeleton } from '@/components/ui/misc';
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/overlay';
import { useAreas } from '@/components/Trip';
import { ChipToggle, canManage, upload, useVendor } from './shared';

type Hours = Record<string, { open: string; close: string; closed: boolean }>;
type S = {
  id: string; status: string; name: string; slug: string; legalName: string | null; registrationNumber: string | null; vatNumber: string | null; address: string | null;
  description: string | null; logoUrl: string | null; contactName: string | null; contactEmail: string | null; contactPhone: string | null; website: string | null;
  operatingHours: Hours | null; deliveryCapabilities: string[] | null; deliveryConditions: string | null; collectionArrangements: string | null;
  autoAcceptOrders: boolean; commissionBps: number; serviceAreas: { id: string; name: string }[];
};
type CR = { id: string; changes: Record<string, unknown>; status: string; reviewNote: string | null; createdAt: string };
const DAYS = [['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'], ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday']] as const;
const CAPS: Record<string, string> = { own_delivery: 'Own delivery team', courier: 'Courier', hotel_front_desk: 'Hotel front desk hand-off', customer_pickup: 'Customer pickup' };
const LEGAL_LABELS: Record<string, string> = { name: 'Store name', legalName: 'Legal name', registrationNumber: 'Registration number', vatNumber: 'VAT number', address: 'Business address', serviceAreaIds: 'Cities' };

export default function Settings() {
  useDocumentTitle('Settings');
  const v = useVendor();
  const s = useQuery({ queryKey: ['v:settings', v.id], queryFn: () => api<{ settings: S; changeRequests: CR[]; role: string }>('/vendor/settings') });
  return (
    <div className="max-w-3xl">
      <PageTitle title="Settings" />
      <Tabs defaultValue="profile">
        <TabsList className="-mx-4 max-w-[calc(100%+2rem)] overflow-x-auto px-4 sm:mx-0 sm:px-0 [&>*]:shrink-0">
          <TabsTrigger value="profile">Store</TabsTrigger>
          <TabsTrigger value="operations">Delivery & hours</TabsTrigger>
          <TabsTrigger value="legal">Legal details</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
        </TabsList>
        {!s.data ? <Skeleton className="mt-5 h-96" /> : (
          <>
            <TabsContent value="profile"><Profile s={s.data.settings} /></TabsContent>
            <TabsContent value="operations"><Operations s={s.data.settings} /></TabsContent>
            <TabsContent value="legal"><Legal s={s.data.settings} requests={s.data.changeRequests} /></TabsContent>
          </>
        )}
        <TabsContent value="team"><Team /></TabsContent>
      </Tabs>
    </div>
  );
}

function useSave() {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = async (patch: Record<string, unknown>, ok = 'Changes saved') => {
    setBusy(true);
    setErrors({});
    try {
      const r = await api<{ changeRequest: unknown }>('/vendor/settings', { method: 'PATCH', body: patch });
      toast.success(r.changeRequest ? 'Change request sent for review' : ok);
      qc.invalidateQueries({ queryKey: ['v:settings'] });
      qc.invalidateQueries({ queryKey: ['me'] });
      return true;
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast.error(errorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { save, busy, errors };
}

function Profile({ s }: { s: S }) {
  const v = useVendor();
  const edit = canManage(v.role);
  const { save, busy, errors } = useSave();
  const [f, setF] = useState({ description: s.description ?? '', contactName: s.contactName ?? '', contactEmail: s.contactEmail ?? '', contactPhone: s.contactPhone ?? '', website: s.website ?? '' });
  const [logo, setLogo] = useState(s.logoUrl);
  const [uploading, setUploading] = useState(false);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const onLogo = async (file?: File) => {
    if (!file) return;
    setUploading(true);
    try {
      const up = await upload(file, 'logo');
      if (await save({ logoFileId: up.id }, 'Logo updated')) setLogo(up.url ?? null);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setUploading(false);
    }
  };
  return (
    <Panel className="space-y-5 p-5">
      <div className="flex items-center gap-4">
        <span className="grid size-16 place-items-center overflow-hidden rounded-2xl border bg-surface-2 text-xl font-bold text-muted-foreground">{logo ? <img src={logo} alt="" className="size-full object-cover" /> : s.name.slice(0, 1)}</span>
        <div>
          <p className="font-bold">{s.name}</p>
          <p className="text-sm text-muted-foreground">roomsir.com/v/{s.slug}</p>
          {edit && (
            <div className="mt-1.5 flex gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-primary">
                <ImagePlus className="size-4" /> {uploading ? 'Uploading…' : logo ? 'Replace logo' : 'Upload logo'}
                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => onLogo(e.target.files?.[0])} />
              </label>
              {logo && <button className="text-sm text-muted-foreground hover:text-danger" onClick={() => save({ logoFileId: null }, 'Logo removed').then((ok) => ok && setLogo(null))}>Remove</button>}
            </div>
          )}
        </div>
      </div>
      <Field label="About your store" hint="Shown on your store page." error={errors.description}>{(id) => <Textarea id={id} value={f.description} onChange={set('description')} disabled={!edit} maxLength={3000} />}</Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact person" error={errors.contactName}>{(id) => <Input id={id} value={f.contactName} onChange={set('contactName')} disabled={!edit} />}</Field>
        <Field label="Contact email" hint="Customers see this on their orders." error={errors.contactEmail}>{(id) => <Input id={id} type="email" value={f.contactEmail} onChange={set('contactEmail')} disabled={!edit} />}</Field>
        <Field label="Phone" error={errors.contactPhone}>{(id) => <Input id={id} type="tel" value={f.contactPhone} onChange={set('contactPhone')} disabled={!edit} />}</Field>
        <Field label="Website" optional error={errors.website}>{(id) => <Input id={id} type="url" placeholder="https://" value={f.website} onChange={set('website')} disabled={!edit} />}</Field>
      </div>
      {edit && <Button loading={busy} onClick={() => save(f)}>Save changes</Button>}
    </Panel>
  );
}

function Operations({ s }: { s: S }) {
  const v = useVendor();
  const edit = canManage(v.role);
  const { save, busy } = useSave();
  const [hours, setHours] = useState<Hours>(() => Object.fromEntries(DAYS.map(([k]) => [k, s.operatingHours?.[k] ?? { open: '09:00', close: '18:00', closed: k === 'sun' }])));
  const [caps, setCaps] = useState<string[]>(s.deliveryCapabilities ?? []);
  const [cond, setCond] = useState(s.deliveryConditions ?? '');
  const [coll, setColl] = useState(s.collectionArrangements ?? '');
  const [auto, setAuto] = useState(s.autoAcceptOrders);
  const setDay = (k: string, p: Partial<Hours[string]>) => setHours((h) => ({ ...h, [k]: { ...h[k], ...p } }));
  return (
    <div className="space-y-5">
      <Panel className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-bold">Accept orders automatically</h3>
            <p className="mt-0.5 text-sm text-muted-foreground">New orders skip the review step when stock is available. Products that need your confirmation still wait for you.</p>
          </div>
          <Switch checked={auto} disabled={!edit} onCheckedChange={(x) => { setAuto(x); save({ autoAcceptOrders: x }, x ? 'Orders will be accepted automatically' : 'You’ll review each new order'); }} aria-label="Accept orders automatically" />
        </div>
      </Panel>
      <Panel className="p-5">
        <h3 className="mb-3 font-bold">Opening hours</h3>
        <div className="divide-y">
          {DAYS.map(([k, label]) => (
            <div key={k} className="flex flex-wrap items-center gap-3 py-2 text-sm">
              <span className="w-28 font-medium">{label}</span>
              <label className="flex items-center gap-2 text-muted-foreground"><Switch checked={!hours[k].closed} disabled={!edit} onCheckedChange={(x) => setDay(k, { closed: !x })} aria-label={`Open on ${label}`} />{hours[k].closed ? 'Closed' : 'Open'}</label>
              {!hours[k].closed && (
                <span className="ml-auto flex items-center gap-2">
                  <Input type="time" aria-label={`${label} opens`} value={hours[k].open} disabled={!edit} onChange={(e) => setDay(k, { open: e.target.value })} className="h-9 w-28" />
                  <span className="text-muted-foreground">to</span>
                  <Input type="time" aria-label={`${label} closes`} value={hours[k].close} disabled={!edit} onChange={(e) => setDay(k, { close: e.target.value })} className="h-9 w-28" />
                </span>
              )}
            </div>
          ))}
        </div>
      </Panel>
      <Panel className="space-y-4 p-5">
        <h3 className="font-bold">Delivery and collection</h3>
        <div className="flex flex-wrap gap-2">
          {Object.entries(CAPS).map(([k, l]) => <ChipToggle key={k} on={caps.includes(k)} onClick={() => edit && setCaps((c) => (c.includes(k) ? c.filter((x) => x !== k) : [...c, k]))}>{l}</ChipToggle>)}
        </div>
        <Field label="Delivery conditions" hint="E.g. delivery windows, access requirements, how far in advance you need the order.">{(id) => <Textarea id={id} value={cond} onChange={(e) => setCond(e.target.value)} disabled={!edit} />}</Field>
        <Field label="Collection arrangements" hint="How and when you pick items up at the end of a rental.">{(id) => <Textarea id={id} value={coll} onChange={(e) => setColl(e.target.value)} disabled={!edit} />}</Field>
      </Panel>
      {edit && <Button loading={busy} onClick={() => save({ operatingHours: hours, deliveryCapabilities: caps, deliveryConditions: cond, collectionArrangements: coll })}>Save changes</Button>}
    </div>
  );
}

function Legal({ s, requests }: { s: S; requests: CR[] }) {
  const v = useVendor();
  const owner = v.role === 'owner';
  const areas = useAreas();
  const { save, busy, errors } = useSave();
  const initial = { name: s.name, legalName: s.legalName ?? '', registrationNumber: s.registrationNumber ?? '', vatNumber: s.vatNumber ?? '', address: s.address ?? '' };
  const [f, setF] = useState(initial);
  const [cities, setCities] = useState(s.serviceAreas.map((a) => a.id));
  useEffect(() => setCities(s.serviceAreas.map((a) => a.id)), [s.serviceAreas]);
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const submit = () => {
    const patch: Record<string, unknown> = Object.fromEntries(Object.entries(f).filter(([k, val]) => val !== initial[k as keyof typeof initial]));
    const before = s.serviceAreas.map((a) => a.id).sort().join();
    if (cities.slice().sort().join() !== before) patch.serviceAreaIds = cities;
    if (!Object.keys(patch).length) return toast('Nothing has changed');
    save(patch);
  };
  const pending = requests.filter((r) => r.status === 'pending');
  return (
    <div className="space-y-5">
      <Notice title="These changes are reviewed">Roomsir checks changes to your store name, legal details and cities before they go live. Your current details stay in place until then.</Notice>
      <Panel className="space-y-4 p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Store name" error={errors.name}>{(id) => <Input id={id} value={f.name} onChange={set('name')} disabled={!owner} />}</Field>
          <Field label="Legal name" error={errors.legalName}>{(id) => <Input id={id} value={f.legalName} onChange={set('legalName')} disabled={!owner} />}</Field>
          <Field label="Registration number" error={errors.registrationNumber}>{(id) => <Input id={id} value={f.registrationNumber} onChange={set('registrationNumber')} disabled={!owner} />}</Field>
          <Field label="VAT number" optional error={errors.vatNumber}>{(id) => <Input id={id} value={f.vatNumber} onChange={set('vatNumber')} disabled={!owner} />}</Field>
        </div>
        <Field label="Business address" error={errors.address}>{(id) => <Textarea id={id} value={f.address} onChange={set('address')} disabled={!owner} className="min-h-16" />}</Field>
        <div>
          <p className="mb-2 text-sm font-semibold">Cities you deliver in</p>
          <div className="flex flex-wrap gap-2">
            {areas.data?.map((a) => <ChipToggle key={a.id} on={cities.includes(a.id)} onClick={() => owner && setCities((c) => (c.includes(a.id) ? (c.length > 1 ? c.filter((x) => x !== a.id) : c) : [...c, a.id]))}>{a.name}</ChipToggle>)}
          </div>
        </div>
        {owner ? <Button loading={busy} onClick={submit}>Request changes</Button> : <p className="text-sm text-muted-foreground">Only the store owner can request these changes.</p>}
      </Panel>
      {!!requests.length && (
        <section>
          <h3 className="mb-2 font-bold">Change requests</h3>
          <Panel className="divide-y">
            {requests.map((r) => (
              <div key={r.id} className="px-4 py-3 text-sm">
                <div className="flex items-center gap-2">
                  <Badge tone={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>{r.status === 'pending' ? 'In review' : r.status}</Badge>
                  <span className="text-muted-foreground">{shortDate(r.createdAt)}</span>
                </div>
                <p className="mt-1">{Object.keys(r.changes).map((k) => LEGAL_LABELS[k] ?? k).join(', ')}</p>
                {r.reviewNote && <p className="mt-0.5 text-muted-foreground">{r.reviewNote}</p>}
              </div>
            ))}
          </Panel>
          {pending.length > 0 && <p className="mt-2 text-[13px] text-muted-foreground">A new request replaces nothing — each one is reviewed separately.</p>}
        </section>
      )}
    </div>
  );
}

function Team() {
  const v = useVendor();
  const t = useQuery({ queryKey: ['v:team', v.id], queryFn: () => api<{ members: { userId: string; role: string; name: string | null; email: string; since: string }[]; invitations: { id: string; email: string; role: string; createdAt: string }[]; myRole: string }>('/vendor/team') });
  const owner = v.role === 'owner';
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('staff');
  const [busy, setBusy] = useState(false);
  const act = (p: Promise<unknown>, ok: string) => p.then(() => { toast.success(ok); t.refetch(); }).catch((e) => toast.error(errorMessage(e)));
  const invite = async () => {
    setBusy(true);
    await act(api('/vendor/team/invitations', { body: { email, role } }), `Invitation sent to ${email}`);
    setEmail('');
    setBusy(false);
  };
  if (!t.data) return <Skeleton className="h-48" />;
  return (
    <div className="space-y-5">
      <Panel className="divide-y">
        {t.data.members.map((m) => (
          <div key={m.userId} className="flex items-center gap-3 px-4 py-3 text-sm">
            <span className="grid size-9 place-items-center rounded-full bg-accent/40 font-bold text-accent-foreground">{(m.name ?? m.email).slice(0, 1).toUpperCase()}</span>
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{m.name ?? m.email}</span><span className="block truncate text-muted-foreground">{m.email}</span></span>
            <Badge tone={m.role === 'owner' ? 'primary' : 'neutral'} className="capitalize">{m.role}</Badge>
            {owner && m.role !== 'owner' && <Button size="icon" variant="ghost" aria-label={`Remove ${m.email}`} onClick={() => confirm(`Remove ${m.email} from ${v.name}?`) && act(api(`/vendor/team/members/${m.userId}`, { method: 'DELETE' }), 'Member removed')}><Trash2 /></Button>}
          </div>
        ))}
        {t.data.invitations.map((i) => (
          <div key={i.id} className="flex items-center gap-3 px-4 py-3 text-sm">
            <span className="grid size-9 place-items-center rounded-full border border-dashed text-muted-foreground"><UserPlus className="size-4" /></span>
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{i.email}</span><span className="text-muted-foreground">Invited {shortDate(i.createdAt)} · waiting to accept</span></span>
            <Badge tone="outline" className="capitalize">{i.role}</Badge>
            {owner && <Button size="icon" variant="ghost" aria-label={`Cancel invitation for ${i.email}`} onClick={() => act(api(`/vendor/team/invitations/${i.id}`, { method: 'DELETE' }), 'Invitation cancelled')}><Trash2 /></Button>}
          </div>
        ))}
      </Panel>
      {owner ? (
        <Panel className="p-5">
          <h3 className="font-bold">Invite someone</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">Managers can edit products, orders and settings, and see finances. Staff handle orders, inventory and the calendar.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Input type="email" placeholder="name@company.com" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} className="min-w-56 flex-1" />
            <Select aria-label="Role" value={role} onChange={(e) => setRole(e.target.value)} className="w-36"><option value="staff">Staff</option><option value="manager">Manager</option></Select>
            <Button loading={busy} disabled={!/^\S+@\S+\.\S+$/.test(email)} onClick={invite}>Send invitation</Button>
          </div>
        </Panel>
      ) : <p className="text-sm text-muted-foreground">Only the store owner can invite or remove team members.</p>}
    </div>
  );
}
