import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Check, Clock, FileText, Upload, XCircle } from 'lucide-react';
import { vendorApplicationSchema } from '@roomsir/validation';
import { api, ApiError, errorMessage } from '@/lib/api';
import { useMe } from '@/state/auth';
import { useCategories } from '@/lib/queries';
import { useAreas } from '@/components/Trip';
import { useDocumentTitle } from '@/lib/hooks';
import { cn } from '@/lib/utils';
import { Button, buttonVariants } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Notice, Panel, Spinner } from '@/components/ui/misc';
import { Checkbox } from '@/components/ui/overlay';
import { ChipToggle, upload } from './shared';

type App = {
  id: string; status: string; companyName: string; legalName: string; registrationNumber: string | null; vatNumber: string | null; businessType: string; countryCode: string | null;
  address: string | null; contactName: string | null; contactEmail: string | null; contactPhone: string | null; website: string | null; description: string | null;
  deliveryCapabilities: string[]; serviceAreaIds: string[]; categoryIds: string[]; documents: { id: string; mime: string; size_bytes: number }[]; reviewNote: string | null;
};
const STEPS = ['Business', 'Contact', 'Coverage', 'Documents', 'Submit'] as const;
const CAPS = [['own_delivery', 'We deliver ourselves'], ['courier', 'We use a courier'], ['hotel_front_desk', 'Items kept at a hotel front desk'], ['customer_pickup', 'Customers can pick up']] as const;

export default function Apply() {
  useDocumentTitle('Become a vendor');
  const { user } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const app = useQuery({ queryKey: ['v:application'], queryFn: () => api<{ application: App | null }>('/vendor/application').then((r) => r.application) });
  const areas = useAreas();
  const cats = useCategories();
  const [step, setStep] = useState(0);
  const [f, setF] = useState<Record<string, any>>({ businessType: 'company', countryCode: 'LV', serviceAreaIds: [], categoryIds: [], deliveryCapabilities: [], documentIds: [], acceptVendorTerms: false });
  const [docs, setDocs] = useState<{ id: string; name: string }[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const a = app.data;
    if (!a) {
      setF((s) => ({ ...s, contactName: s.contactName ?? user?.fullName ?? '', contactEmail: s.contactEmail ?? user?.email ?? '', contactPhone: s.contactPhone ?? user?.phone ?? '' }));
      return;
    }
    setF({ ...a, documentIds: a.documents.map((d) => d.id), acceptVendorTerms: false, countryCode: a.countryCode ?? 'LV' });
    setDocs(a.documents.map((d, i) => ({ id: d.id, name: `Document ${i + 1}` })));
  }, [app.data?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (app.isLoading) return <div className="grid min-h-[50vh] place-items-center"><Spinner /></div>;
  const a = app.data;
  if (a && ['pending', 'approved', 'suspended'].includes(a.status)) return <Status a={a} onOpen={() => { qc.invalidateQueries({ queryKey: ['me'] }); navigate('/vendor'); }} />;

  const set = (k: string, v: any) => {
    setF((s) => ({ ...s, [k]: v }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };
  const toggle = (k: string, id: string) => set(k, (f[k] as string[]).includes(id) ? f[k].filter((x: string) => x !== id) : [...f[k], id]);
  const stepFields: string[][] = [
    ['companyName', 'legalName', 'businessType', 'registrationNumber', 'vatNumber', 'countryCode', 'address', 'description'],
    ['contactName', 'contactEmail', 'contactPhone', 'website'],
    ['serviceAreaIds', 'categoryIds', 'deliveryCapabilities'],
    ['documentIds'],
    [],
  ];
  const clean = () => Object.fromEntries(Object.entries(f).filter(([k, v]) => Object.prototype.hasOwnProperty.call(vendorApplicationSchema.shape, k) && v !== null && v !== undefined));
  const validateStep = (i: number) => {
    const r = vendorApplicationSchema.safeParse({ ...clean(), website: f.website || '' });
    if (r.success) return true;
    const e: Record<string, string> = {};
    for (const iss of r.error.issues) if (stepFields[i].includes(String(iss.path[0]))) e[String(iss.path[0])] ??= iss.message;
    setErrors(e);
    return Object.keys(e).length === 0;
  };
  const saveDraft = async () => {
    const draft = clean();
    await api('/vendor/application', { method: 'PUT', body: { ...draft, website: f.website || '' } });
    qc.invalidateQueries({ queryKey: ['me'] });
  };
  const next = async () => {
    if (!validateStep(step)) return;
    setBusy(true);
    try {
      await saveDraft();
      setStep((s) => s + 1);
      window.scrollTo(0, 0);
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = async () => {
    if (!f.acceptVendorTerms) return setErrors({ acceptVendorTerms: 'Please accept the vendor terms' });
    setBusy(true);
    try {
      await api('/vendor/application/submit', { body: { ...clean(), website: f.website || '' } });
      await qc.invalidateQueries();
      toast.success('Application submitted');
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast.error(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const err = (k: string) => errors[k];

  return (
    <div className="container max-w-3xl pt-8">
      <h1 className="display text-3xl font-semibold md:text-4xl">Rent out your equipment on Roomsir</h1>
      <p className="mt-2 max-w-xl text-muted-foreground">Tell us about your business. We review every application — usually within two business days — and you can add products while you wait.</p>
      {a?.status === 'rejected' && <Notice tone="danger" className="mt-5" title="Your previous application wasn’t approved">{a.reviewNote ?? 'Update the details below and submit again.'}</Notice>}
      <ol className="mt-8 grid grid-cols-5 gap-1.5" aria-label="Application steps">
        {STEPS.map((s, i) => (
          <li key={s}>
            <button type="button" disabled={i > step} onClick={() => setStep(i)} className="w-full text-left disabled:cursor-default" aria-current={i === step ? 'step' : undefined}>
              <span className={cn('block h-1.5 rounded-full', i <= step ? 'bg-primary' : 'bg-muted')} />
              <span className={cn('mt-2 block text-[12px] font-semibold sm:text-sm', i === step ? 'text-foreground' : 'text-muted-foreground')}>{s}</span>
            </button>
          </li>
        ))}
      </ol>
      <Panel className="mt-6 p-5 md:p-7">
        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Business name" error={err('companyName')} hint="Shown to customers.">{(id, d) => <Input id={id} aria-describedby={d} value={f.companyName ?? ''} onChange={(e) => set('companyName', e.target.value)} />}</Field>
            <Field label="Legal name" error={err('legalName')}>{(id) => <Input id={id} value={f.legalName ?? ''} onChange={(e) => set('legalName', e.target.value)} />}</Field>
            <Field label="Business type">{(id) => (
              <Select id={id} value={f.businessType} onChange={(e) => set('businessType', e.target.value)}>
                <option value="company">Company</option><option value="sole_trader">Sole trader</option><option value="hotel">Hotel or accommodation</option><option value="other">Other</option>
              </Select>
            )}</Field>
            <Field label="Country">{(id) => (
              <Select id={id} value={f.countryCode} onChange={(e) => set('countryCode', e.target.value)}>
                <option value="LV">Latvia</option><option value="PT">Portugal</option><option value="ES">Spain</option>
              </Select>
            )}</Field>
            <Field label="Registration number" optional>{(id) => <Input id={id} value={f.registrationNumber ?? ''} onChange={(e) => set('registrationNumber', e.target.value)} />}</Field>
            <Field label="VAT number" optional>{(id) => <Input id={id} value={f.vatNumber ?? ''} onChange={(e) => set('vatNumber', e.target.value)} />}</Field>
            <Field label="Business address" error={err('address')} className="sm:col-span-2">{(id) => <Input id={id} value={f.address ?? ''} onChange={(e) => set('address', e.target.value)} />}</Field>
            <Field label="What do you rent out?" error={err('description')} className="sm:col-span-2" hint="Your stock, experience with rentals, and how you look after equipment.">{(id, d) => <Textarea id={id} aria-describedby={d} value={f.description ?? ''} onChange={(e) => set('description', e.target.value)} className="min-h-32" />}</Field>
          </div>
        )}
        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Contact person" error={err('contactName')}>{(id) => <Input id={id} value={f.contactName ?? ''} onChange={(e) => set('contactName', e.target.value)} />}</Field>
            <Field label="Contact email" error={err('contactEmail')} hint="Customers see this after booking.">{(id, d) => <Input id={id} aria-describedby={d} type="email" value={f.contactEmail ?? ''} onChange={(e) => set('contactEmail', e.target.value)} />}</Field>
            <Field label="Contact phone" error={err('contactPhone')} hint="Used for delivery coordination.">{(id, d) => <Input id={id} aria-describedby={d} type="tel" value={f.contactPhone ?? ''} onChange={(e) => set('contactPhone', e.target.value)} />}</Field>
            <Field label="Website" optional error={err('website')}>{(id) => <Input id={id} type="url" placeholder="https://" value={f.website ?? ''} onChange={(e) => set('website', e.target.value)} />}</Field>
          </div>
        )}
        {step === 2 && (
          <div className="space-y-6">
            <fieldset>
              <legend className="text-sm font-bold">Cities you deliver in</legend>
              <div className="mt-3 flex flex-wrap gap-2">{areas.data?.map((x) => <ChipToggle key={x.id} on={f.serviceAreaIds.includes(x.id)} onClick={() => toggle('serviceAreaIds', x.id)}>{x.name}</ChipToggle>)}</div>
              {err('serviceAreaIds') && <p className="mt-2 text-[13px] text-danger">{err('serviceAreaIds')}</p>}
            </fieldset>
            <fieldset>
              <legend className="text-sm font-bold">Categories</legend>
              <div className="mt-3 flex flex-wrap gap-2">{cats.data?.filter((c) => !c.parentId).map((x) => <ChipToggle key={x.id} on={f.categoryIds.includes(x.id)} onClick={() => toggle('categoryIds', x.id)}>{x.name}</ChipToggle>)}</div>
              {err('categoryIds') && <p className="mt-2 text-[13px] text-danger">{err('categoryIds')}</p>}
            </fieldset>
            <fieldset>
              <legend className="text-sm font-bold">How items reach customers</legend>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {CAPS.map(([k, l]) => (
                  <label key={k} className="flex items-center gap-3 rounded-xl border p-3 text-sm">
                    <Checkbox checked={f.deliveryCapabilities.includes(k)} onCheckedChange={() => toggle('deliveryCapabilities', k)} /> {l}
                  </label>
                ))}
              </div>
              {err('deliveryCapabilities') && <p className="mt-2 text-[13px] text-danger">{err('deliveryCapabilities')}</p>}
            </fieldset>
          </div>
        )}
        {step === 3 && (
          <div>
            <p className="text-sm text-muted-foreground">Optional, but speeds up review: business registration certificate, proof of address or insurance. PDF or images, up to 8 MB each. Documents are stored privately and only seen by the Roomsir team.</p>
            <ul className="mt-4 space-y-2">
              {docs.map((d) => (
                <li key={d.id} className="flex items-center justify-between rounded-xl border px-3 py-2.5 text-sm">
                  <span className="flex items-center gap-2"><FileText className="size-4 text-primary" /> {d.name}</span>
                  <button className="font-semibold text-muted-foreground hover:text-danger" onClick={() => { setDocs(docs.filter((x) => x.id !== d.id)); set('documentIds', f.documentIds.filter((x: string) => x !== d.id)); }}>Remove</button>
                </li>
              ))}
            </ul>
            <label className={cn(buttonVariants({ variant: 'secondary' }), 'mt-4 cursor-pointer')}>
              <Upload /> Upload document
              <input type="file" accept="application/pdf,image/*" className="sr-only" onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = '';
                if (!file) return;
                try {
                  const up = await upload(file, 'document');
                  setDocs((d) => [...d, { id: up.id, name: file.name }]);
                  set('documentIds', [...f.documentIds, up.id]);
                } catch (err) {
                  toast.error(errorMessage(err));
                }
              }} />
            </label>
          </div>
        )}
        {step === 4 && (
          <div className="space-y-5">
            <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
              {[['Business', f.companyName], ['Legal name', f.legalName], ['Contact', `${f.contactName} · ${f.contactPhone}`], ['Email', f.contactEmail], ['Cities', areas.data?.filter((x) => f.serviceAreaIds.includes(x.id)).map((x) => x.name).join(', ')], ['Categories', `${f.categoryIds.length} selected`], ['Documents', `${docs.length} uploaded`]].map(([k, v]) => (
                <div key={k}><dt className="text-muted-foreground">{k}</dt><dd className="font-semibold">{v || '—'}</dd></div>
              ))}
            </dl>
            <Notice title="How payments work">Customers pay Roomsir. After each rental is completed, your earnings minus the platform commission are paid out to your Stripe account. You’ll connect Stripe after approval.</Notice>
            {user && !user.emailVerified && <Notice tone="warning" title="Confirm your email first">We sent a link to {user.email}. <button className="font-semibold text-primary" onClick={() => api('/auth/verify-email/request', { method: 'POST' }).then(() => toast.success('Link sent'))}>Resend</button></Notice>}
            <label className="flex items-start gap-3 text-sm">
              <Checkbox checked={f.acceptVendorTerms} onCheckedChange={(v) => set('acceptVendorTerms', v === true)} className="mt-0.5" />
              <span>I accept the <Link to="/legal/vendor-terms" target="_blank" className="font-semibold text-primary">vendor terms</Link> and confirm the information is accurate.</span>
            </label>
            {err('acceptVendorTerms') && <p className="text-[13px] text-danger">{err('acceptVendorTerms')}</p>}
          </div>
        )}
        <div className="mt-8 flex justify-between gap-2 border-t pt-5">
          <Button variant="ghost" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>Back</Button>
          {step < 4 ? <Button loading={busy} onClick={next}>Save and continue</Button> : <Button loading={busy} onClick={submit}>Submit application</Button>}
        </div>
      </Panel>
    </div>
  );
}

function Status({ a, onOpen }: { a: App; onOpen: () => void }) {
  const map = {
    pending: { icon: Clock, tone: 'text-warning', t: 'Application under review', d: 'We’ll email you once it’s reviewed — usually within two business days. You can already draft products.' },
    approved: { icon: Check, tone: 'text-success', t: 'You’re approved', d: 'Add products, set availability and connect Stripe to receive payouts.' },
    suspended: { icon: XCircle, tone: 'text-danger', t: 'Account suspended', d: a.reviewNote ?? 'Contact Roomsir support for details.' },
  } as const;
  const s = map[a.status as keyof typeof map];
  return (
    <div className="container max-w-lg pt-16 text-center">
      <s.icon className={cn('mx-auto size-12', s.tone)} />
      <h1 className="display mt-4 text-3xl font-semibold">{s.t}</h1>
      <p className="mt-2 text-muted-foreground">{s.d}</p>
      <p className="mt-1 text-sm text-muted-foreground">{a.companyName}</p>
      <div className="mt-6 flex justify-center gap-2">
        {a.status !== 'suspended' && <Button onClick={onOpen}>Open vendor dashboard</Button>}
        <Link to="/support" className={buttonVariants({ variant: 'secondary' })}>Contact support</Link>
      </div>
    </div>
  );
}
