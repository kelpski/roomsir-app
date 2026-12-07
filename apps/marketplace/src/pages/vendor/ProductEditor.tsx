import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ArrowLeft, ArrowUp, ImagePlus, Plus, Trash2, X } from 'lucide-react';
import { CONDITION_LABELS, PRODUCT_CONDITIONS, productInputSchema, unitRentalPrice } from '@roomsir/validation';
import { api, ApiError, errorMessage } from '@/lib/api';
import { useCategories } from '@/lib/queries';
import { money } from '@/lib/format';
import { useDocumentTitle } from '@/lib/hooks';
import type { Hotel } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Field, Input, Select, Textarea } from '@/components/ui/input';
import { Badge, Notice, Panel, Skeleton, Spinner } from '@/components/ui/misc';
import { Switch } from '@/components/ui/overlay';
import { ChipToggle, MoneyInput, canManage, upload, useVendor } from './shared';

type Img = { fileId: string; url: string };
type Form = {
  name: string; description: string; categoryIds: string[]; specifications: { label: string; value: string }[]; condition: string; currency: string;
  dailyPrice: number; firstDayPrice: number | null; additionalDayPrice: number | null; weeklyPrice: number | null; monthlyPrice: number | null;
  quantityDiscounts: { minQuantity: number; percentBps: number }[]; depositAmount: number; deliveryFee: number; totalQuantity: number;
  minRentalDays: number; maxRentalDays: number; leadDays: number; serviceAreaIds: string[]; hotelIds: string[]; inventoryLocationId: string | null;
  rentalConditions: string; returnInstructions: string; tags: string[]; requiresVendorConfirmation: boolean;
};
const EMPTY: Form = {
  name: '', description: '', categoryIds: [], specifications: [], condition: 'very_good', currency: 'EUR', dailyPrice: 1000, firstDayPrice: null, additionalDayPrice: null, weeklyPrice: null, monthlyPrice: null,
  quantityDiscounts: [], depositAmount: 0, deliveryFee: 0, totalQuantity: 1, minRentalDays: 1, maxRentalDays: 60, leadDays: 1, serviceAreaIds: [], hotelIds: [], inventoryLocationId: null,
  rentalConditions: '', returnInstructions: '', tags: [], requiresVendorConfirmation: true,
};

export default function ProductEditor() {
  const { id } = useParams();
  const v = useVendor();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const cats = useCategories();
  const isNew = !id;
  const existing = useQuery({ queryKey: ['v:product', v.id, id], queryFn: () => api<{ product: Form & { id: string; status: string; slug: string; images: Img[] } }>(`/vendor/products/${id}`).then((r) => r.product), enabled: !isNew });
  const settings = useQuery({ queryKey: ['v:settings', v.id], queryFn: () => api<{ settings: { serviceAreas: { id: string; name: string }[]; status: string } }>('/vendor/settings') });
  const locations = useQuery({ queryKey: ['v:locations', v.id], queryFn: () => api<{ locations: { id: string; name: string }[] }>('/vendor/locations').then((r) => r.locations) });
  const [f, setF] = useState<Form>(EMPTY);
  const [images, setImages] = useState<Img[]>([]);
  const [uploading, setUploading] = useState(0);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<'save' | 'publish' | null>(null);
  const [tag, setTag] = useState('');
  useDocumentTitle(isNew ? 'New product' : existing.data?.name);
  useEffect(() => {
    const p = existing.data;
    if (p) {
      setF({ ...EMPTY, ...Object.fromEntries(Object.entries(p).filter(([k]) => k in EMPTY)), rentalConditions: p.rentalConditions ?? '', returnInstructions: p.returnInstructions ?? '', quantityDiscounts: p.quantityDiscounts ?? [], specifications: p.specifications ?? [] } as Form);
      setImages(p.images.map((i: any) => ({ fileId: i.fileId, url: i.url })));
    }
  }, [existing.data]);
  useEffect(() => {
    if (isNew && settings.data?.settings.serviceAreas.length === 1) setF((s) => ({ ...s, serviceAreaIds: [settings.data!.settings.serviceAreas[0].id] }));
  }, [isNew, settings.data]);
  const hotels = useQuery({
    queryKey: ['hotels', f.serviceAreaIds],
    queryFn: async () => (await Promise.all(f.serviceAreaIds.map((a) => api<{ hotels: Hotel[] }>(`/hotels?area=${a}`).then((r) => r.hotels)))).flat(),
    enabled: f.serviceAreaIds.length > 0,
  });
  const set = <K extends keyof Form>(k: K, val: Form[K]) => {
    setF((s) => ({ ...s, [k]: val }));
    setErrors((e) => ({ ...e, [k]: '' }));
  };
  const toggle = (k: 'categoryIds' | 'serviceAreaIds' | 'hotelIds', x: string) => set(k, f[k].includes(x) ? f[k].filter((y) => y !== x) : [...f[k], x]);
  const preview = useMemo(() => {
    try {
      return [1, 3, 7, 30].map((d) => ({ d, ...unitRentalPrice({ ...f, depositAmount: f.depositAmount }, d) }));
    } catch {
      return [];
    }
  }, [f]);

  const onFiles = async (files: FileList | null) => {
    if (!files) return;
    for (const file of Array.from(files).slice(0, 12 - images.length)) {
      setUploading((n) => n + 1);
      try {
        const up = await upload(file, 'product_image');
        setImages((im) => [...im, { fileId: up.id, url: up.url! }]);
      } catch (e) {
        toast.error(`${file.name}: ${errorMessage(e)}`);
      } finally {
        setUploading((n) => n - 1);
      }
    }
  };

  const save = async (publish: boolean) => {
    const payload = { ...f, rentalConditions: f.rentalConditions || null, returnInstructions: f.returnInstructions || null };
    const r = productInputSchema.safeParse(payload);
    if (!r.success) {
      const e: Record<string, string> = {};
      for (const i of r.error.issues) e[String(i.path[0])] ??= i.message;
      setErrors(e);
      toast.error('Check the highlighted fields.');
      document.querySelector('[aria-invalid=true]')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setBusy(publish ? 'publish' : 'save');
    try {
      const body = { product: payload, imageIds: images.map((i) => i.fileId), publish };
      const res = isNew ? await api<{ product: { id: string; status: string } }>('/vendor/products', { body }) : await api<{ product: { id: string; status: string } }>(`/vendor/products/${id}`, { method: 'PUT', body });
      qc.invalidateQueries({ queryKey: ['v:products'] });
      qc.invalidateQueries({ queryKey: ['v:product', v.id, res.product.id] });
      toast.success(publish ? (res.product.status === 'pending_review' ? 'Submitted for review' : 'Published — live for customers') : 'Draft saved');
      if (isNew) navigate(`/vendor/products/${res.product.id}`, { replace: true });
    } catch (e) {
      if (e instanceof ApiError) setErrors(e.fields);
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  if (!isNew && existing.isLoading) return <Skeleton className="h-96 max-w-4xl" />;
  const manage = canManage(v.role);
  const status = existing.data?.status;
  const approved = settings.data?.settings.status === 'approved';
  const err = (k: string) => errors[k];
  return (
    <div className="max-w-4xl">
      <Link to="/vendor/products" className="inline-flex items-center gap-1.5 text-sm font-semibold text-muted-foreground hover:text-foreground"><ArrowLeft className="size-4" /> Products</Link>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <h1 className="display text-3xl font-semibold">{isNew ? 'New product' : f.name || 'Product'}</h1>
        {status && <Badge tone={status === 'active' ? 'success' : 'neutral'}>{status === 'active' ? 'Live' : status.replace('_', ' ')}</Badge>}
      </div>
      {!manage && <Notice className="mt-4">Your team role can view products but not change them.</Notice>}
      <fieldset disabled={!manage} className="mt-6 space-y-5">
        <Section title="Basics">
          <Field label="Product name" error={err('name')}>{(id) => <Input id={id} aria-invalid={!!err('name')} value={f.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Compact travel stroller" />}</Field>
          <Field label="Description" error={err('description')} hint="What’s included, who it suits, anything renters should know.">{(id, d) => <Textarea id={id} aria-describedby={d} aria-invalid={!!err('description')} value={f.description} onChange={(e) => set('description', e.target.value)} className="min-h-32" />}</Field>
          <div>
            <p className="text-sm font-semibold">Categories</p>
            <div className="mt-2 flex flex-wrap gap-2">{cats.data?.map((c) => <ChipToggle key={c.id} on={f.categoryIds.includes(c.id)} onClick={() => toggle('categoryIds', c.id)}>{c.name}</ChipToggle>)}</div>
            {err('categoryIds') && <p className="mt-1.5 text-[13px] text-danger" aria-invalid>{err('categoryIds')}</p>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Condition">{(id) => <Select id={id} value={f.condition} onChange={(e) => set('condition', e.target.value)}>{PRODUCT_CONDITIONS.map((c) => <option key={c} value={c}>{CONDITION_LABELS[c]}</option>)}</Select>}</Field>
            <Field label="Tags" optional hint="Press Enter to add. Helps search, e.g. beach, kids.">{(id, d) => (
              <div>
                <Input id={id} aria-describedby={d} value={tag} onChange={(e) => setTag(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && tag.trim()) { e.preventDefault(); set('tags', [...new Set([...f.tags, tag.trim().toLowerCase()])].slice(0, 10)); setTag(''); } }} />
                <div className="mt-2 flex flex-wrap gap-1.5">{f.tags.map((t) => <span key={t} className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-semibold">{t}<button type="button" onClick={() => set('tags', f.tags.filter((x) => x !== t))} aria-label={`Remove ${t}`}><X className="size-3" /></button></span>)}</div>
              </div>
            )}</Field>
          </div>
        </Section>

        <Section title="Photos" desc="Up to 12. The first photo is the cover. Use real photos of the item you rent out.">
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
            {images.map((im, i) => (
              <div key={im.fileId} className="group relative aspect-square overflow-hidden rounded-xl border bg-surface-2">
                <img src={im.url} alt="" className="size-full object-cover" />
                {i === 0 && <span className="absolute left-1.5 top-1.5 rounded-md bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">Cover</span>}
                <div className="absolute inset-x-1.5 bottom-1.5 flex justify-end gap-1">
                  {i > 0 && <button type="button" onClick={() => setImages((a) => { const b = [...a]; [b[i - 1], b[i]] = [b[i], b[i - 1]]; return b; })} className="grid size-7 place-items-center rounded-full bg-surface/90" aria-label="Move earlier"><ArrowUp className="size-3.5 -rotate-90" /></button>}
                  <button type="button" onClick={() => setImages((a) => a.filter((x) => x.fileId !== im.fileId))} className="grid size-7 place-items-center rounded-full bg-surface/90 text-danger" aria-label="Remove photo"><Trash2 className="size-3.5" /></button>
                </div>
              </div>
            ))}
            {images.length < 12 && (
              <label className="grid aspect-square cursor-pointer place-items-center rounded-xl border-2 border-dashed text-muted-foreground hover:border-primary/40 hover:text-foreground">
                {uploading ? <Spinner /> : <span className="flex flex-col items-center gap-1 text-[13px] font-semibold"><ImagePlus className="size-6" /> Add photos</span>}
                <input type="file" accept="image/jpeg,image/png,image/webp,image/heic" multiple className="sr-only" onChange={(e) => { onFiles(e.target.files); e.target.value = ''; }} />
              </label>
            )}
          </div>
          {err('images') && <p className="text-[13px] text-danger">{err('images')}</p>}
        </Section>

        <Section title="Pricing" desc="Prices include VAT. Customers are always charged the cheapest of your plans for their dates.">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Daily price" error={err('dailyPrice')}>{(id) => <MoneyInput id={id} value={f.dailyPrice} onChange={(x) => set('dailyPrice', x ?? 0)} invalid={!!err('dailyPrice')} />}</Field>
            <Field label="First day" optional hint="If the first day costs more.">{(id, d) => <MoneyInput id={id} value={f.firstDayPrice} onChange={(x) => set('firstDayPrice', x)} allowEmpty />}</Field>
            <Field label="Each extra day" optional>{(id) => <MoneyInput id={id} value={f.additionalDayPrice} onChange={(x) => set('additionalDayPrice', x)} allowEmpty />}</Field>
            <Field label="Per week" optional>{(id) => <MoneyInput id={id} value={f.weeklyPrice} onChange={(x) => set('weeklyPrice', x)} allowEmpty />}</Field>
            <Field label="Per month" optional>{(id) => <MoneyInput id={id} value={f.monthlyPrice} onChange={(x) => set('monthlyPrice', x)} allowEmpty />}</Field>
            <Field label="Refundable deposit" hint="Per unit.">{(id) => <MoneyInput id={id} value={f.depositAmount} onChange={(x) => set('depositAmount', x ?? 0)} />}</Field>
            <Field label="Delivery & collection fee" hint="Charged once per order, 0 for free.">{(id) => <MoneyInput id={id} value={f.deliveryFee} onChange={(x) => set('deliveryFee', x ?? 0)} />}</Field>
          </div>
          <div>
            <p className="text-sm font-semibold">Quantity discounts</p>
            <div className="mt-2 space-y-2">
              {f.quantityDiscounts.map((qd, i) => (
                <div key={i} className="flex items-center gap-2 text-sm">
                  From <Input type="number" min={2} className="h-9 w-20" value={qd.minQuantity} onChange={(e) => set('quantityDiscounts', f.quantityDiscounts.map((x, j) => (j === i ? { ...x, minQuantity: Number(e.target.value) } : x)))} /> units:
                  <Input type="number" min={1} max={90} className="h-9 w-20" value={qd.percentBps / 100} onChange={(e) => set('quantityDiscounts', f.quantityDiscounts.map((x, j) => (j === i ? { ...x, percentBps: Math.round(Number(e.target.value) * 100) } : x)))} /> % off
                  <button type="button" onClick={() => set('quantityDiscounts', f.quantityDiscounts.filter((_, j) => j !== i))} className="grid size-8 place-items-center rounded-full hover:bg-muted" aria-label="Remove discount"><Trash2 className="size-4" /></button>
                </div>
              ))}
              {f.quantityDiscounts.length < 5 && <Button type="button" size="sm" variant="ghost" onClick={() => set('quantityDiscounts', [...f.quantityDiscounts, { minQuantity: 2, percentBps: 1000 }])}><Plus /> Add discount</Button>}
            </div>
          </div>
          {preview.length > 0 && (
            <div className="rounded-xl bg-surface-2 p-3.5">
              <p className="text-[13px] font-semibold text-muted-foreground">What customers pay for one unit</p>
              <div className="mt-2 grid grid-cols-4 gap-2 text-sm tabular">
                {preview.map((p) => <div key={p.d}><p className="text-[12px] text-muted-foreground">{p.d} day{p.d > 1 ? 's' : ''}</p><p className="font-bold">{money(p.amount)}</p></div>)}
              </div>
            </div>
          )}
        </Section>

        <Section title="Stock & rental rules">
          <div className="grid gap-4 sm:grid-cols-4">
            <Field label="Units you own" error={err('totalQuantity')}>{(id) => <Input id={id} type="number" min={0} value={f.totalQuantity} onChange={(e) => set('totalQuantity', Number(e.target.value))} />}</Field>
            <Field label="Minimum days">{(id) => <Input id={id} type="number" min={1} max={180} value={f.minRentalDays} onChange={(e) => set('minRentalDays', Number(e.target.value))} />}</Field>
            <Field label="Maximum days" error={err('maxRentalDays')}>{(id) => <Input id={id} type="number" min={1} max={180} value={f.maxRentalDays} onChange={(e) => set('maxRentalDays', Number(e.target.value))} />}</Field>
            <Field label="Book ahead (days)" hint="0 = same day">{(id, d) => <Input id={id} aria-describedby={d} type="number" min={0} max={30} value={f.leadDays} onChange={(e) => set('leadDays', Number(e.target.value))} />}</Field>
          </div>
          <label className="flex items-center justify-between gap-4 rounded-xl border p-3.5">
            <span><span className="block text-sm font-semibold">I confirm each booking manually</span><span className="text-[13px] text-muted-foreground">Off: bookings are confirmed instantly when paid.</span></span>
            <Switch checked={f.requiresVendorConfirmation} onCheckedChange={(x) => set('requiresVendorConfirmation', x)} />
          </label>
          {!!locations.data?.length && (
            <Field label="Stored at" optional>{(id) => <Select id={id} value={f.inventoryLocationId ?? ''} onChange={(e) => set('inventoryLocationId', e.target.value || null)}><option value="">Not specified</option>{locations.data!.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</Select>}</Field>
          )}
        </Section>

        <Section title="Where you deliver it">
          <div className="flex flex-wrap gap-2">{settings.data?.settings.serviceAreas.map((a) => <ChipToggle key={a.id} on={f.serviceAreaIds.includes(a.id)} onClick={() => toggle('serviceAreaIds', a.id)}>{a.name}</ChipToggle>)}</div>
          {err('serviceAreaIds') && <p className="text-[13px] text-danger" aria-invalid>{err('serviceAreaIds')}</p>}
          {!!hotels.data?.length && (
            <div>
              <p className="text-sm font-semibold">Kept at specific accommodations <span className="font-normal text-muted-foreground">(optional)</span></p>
              <p className="text-[13px] text-muted-foreground">Guests at these places see the item highlighted.</p>
              <div className="mt-2 flex flex-wrap gap-2">{hotels.data.map((h) => <ChipToggle key={h.id} on={f.hotelIds.includes(h.id)} onClick={() => toggle('hotelIds', h.id)}>{h.name}</ChipToggle>)}</div>
            </div>
          )}
        </Section>

        <Section title="Specifications & terms">
          <div className="space-y-2">
            {f.specifications.map((s, i) => (
              <div key={i} className="flex gap-2">
                <Input aria-label="Label" placeholder="e.g. Weight" value={s.label} onChange={(e) => set('specifications', f.specifications.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} className="h-10 w-2/5" />
                <Input aria-label="Value" placeholder="e.g. 6.5 kg" value={s.value} onChange={(e) => set('specifications', f.specifications.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} className="h-10" />
                <button type="button" onClick={() => set('specifications', f.specifications.filter((_, j) => j !== i))} className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-muted" aria-label="Remove"><Trash2 className="size-4" /></button>
              </div>
            ))}
            <Button type="button" size="sm" variant="ghost" onClick={() => set('specifications', [...f.specifications, { label: '', value: '' }])}><Plus /> Add specification</Button>
          </div>
          <Field label="Rental conditions" optional>{(id) => <Textarea id={id} value={f.rentalConditions} onChange={(e) => set('rentalConditions', e.target.value)} placeholder="How the item should be used and cared for" />}</Field>
          <Field label="Return instructions" optional>{(id) => <Textarea id={id} value={f.returnInstructions} onChange={(e) => set('returnInstructions', e.target.value)} placeholder="How to pack and where to leave it" />}</Field>
        </Section>
      </fieldset>
      {manage && (
        <div className="sticky bottom-0 z-20 -mx-4 mt-6 flex flex-wrap items-center justify-end gap-2 border-t bg-background/95 px-4 py-3 backdrop-blur md:-mx-8 md:px-8">
          {!approved && <p className="mr-auto text-[13px] text-muted-foreground">You can publish once your vendor account is approved.</p>}
          {status === 'active' ? (
            <Button loading={busy === 'save'} onClick={() => save(false)}>Save changes</Button>
          ) : (
            <>
              <Button variant="secondary" loading={busy === 'save'} onClick={() => save(false)}>Save draft</Button>
              {approved && <Button loading={busy === 'publish'} onClick={() => save(true)}>Publish</Button>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, desc, children }: { title: string; desc?: string; children: React.ReactNode }) {
  return (
    <Panel className="space-y-4 p-5 md:p-6">
      <div>
        <h2 className="font-bold">{title}</h2>
        {desc && <p className="mt-0.5 text-[13px] text-muted-foreground">{desc}</p>}
      </div>
      {children}
    </Panel>
  );
}
