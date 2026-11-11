import { useState } from "react";
import { BadgePercent, Gift, Pencil, Plus } from "lucide-react";
import { dayKey, formatDate, money } from "../lib";
import type { Loyalty, Promo } from "../types";
import { useAdmin } from "./context";
import { Badge, Card, DataTable, Empty, Field, FormFooter, Modal, MoneyInput, Segmented, Stat, useSubmit, type Column } from "./ui";

const promoState = (promo: Promo, today: string) => {
  if (promo.active === false) return { label: "O‘chirilgan", tone: "gray" as const };
  if (promo.validUntil && promo.validUntil < today) return { label: "Muddati tugagan", tone: "red" as const };
  if (promo.maxUses && (promo.used ?? 0) >= promo.maxUses) return { label: "Limit tugagan", tone: "red" as const };
  return { label: "Faol", tone: "green" as const };
};

export const promoLabel = (promo: Pick<Promo, "kind" | "value">) => (promo.kind === "percent" ? `${promo.value}%` : money(promo.value));

export function PromosTab() {
  const { data, can, save, notify } = useAdmin();
  const [editing, setEditing] = useState<Promo | "new" | null>(null);
  const writable = can("promos");
  const today = dayKey(new Date());
  const rows = [...data.promos].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const active = rows.filter((promo) => promoState(promo, today).label === "Faol");
  const discounted = data.bookings.filter((booking) => booking.discount);
  const given = discounted.reduce((total, booking) => total + (booking.discount ?? 0), 0);

  const toggle = async (promo: Promo) => {
    try {
      await save("promos", { ...promo, active: promo.active === false });
      notify(promo.active === false ? `${promo.code} yoqildi.` : `${promo.code} o‘chirildi.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  const columns: Column<Promo>[] = [
    { label: "Kod", render: (row) => <div className="a-cell"><b className="a-code">{row.code}</b>{row.note && <small>{row.note}</small>}</div> },
    { label: "Chegirma", render: (row) => <b>{promoLabel(row)}</b> },
    { label: "Amal qiladi", hideOnMobile: true, render: (row) => (row.validUntil ? `${formatDate(row.validUntil)} gacha` : "Muddatsiz") },
    { label: "Ishlatilgan", align: "right", render: (row) => `${row.used ?? 0}${row.maxUses ? ` / ${row.maxUses}` : ""}` },
    { label: "Holat", render: (row) => { const state = promoState(row, today); return <Badge tone={state.tone}>{state.label}</Badge>; } },
    { label: "Amal", render: (row) => writable ? <div className="a-actions">
      <button className="a-btn" onClick={() => setEditing(row)}><Pencil size={15} /> Tahrirlash</button>
      <button className={`a-switch ${row.active !== false ? "on" : ""}`} role="switch" aria-checked={row.active !== false} aria-label={`${row.code} faol`} onClick={() => void toggle(row)}><i /></button>
    </div> : null },
  ];

  return <>
    <div className="a-stats">
      <Stat label="Faol promo-kodlar" value={active.length} tone="gold" icon={<BadgePercent size={17} />} />
      <Stat label="Chegirmali buyurtmalar" value={discounted.length} />
      <Stat label="Berilgan chegirma" value={money(given)} hint="Saytdan kelgan buyurtmalarda" />
    </div>
    <Card title="Promo-kodlar" subtitle="Mijoz saytdagi buyurtma formasida kodni kiritadi, narx o‘zi kamayadi."
      actions={writable ? <button className="a-btn a-btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Promo-kod</button> : undefined}>
      {rows.length ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} />
        : <Empty icon={<BadgePercent size={24} />} title="Hali promo-kod yo‘q" text="Masalan, reklama uchun YANGI10 kodi bilan 10% chegirma bering." action={writable ? <button className="a-btn a-btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Promo-kod yaratish</button> : undefined} />}
    </Card>
    <LoyaltyCard />
    {editing && <PromoForm promo={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
  </>;
}

function PromoForm({ promo, onClose }: { promo?: Promo; onClose: () => void }) {
  const { save, notify } = useAdmin();
  const [code, setCode] = useState(promo?.code ?? "");
  const [kind, setKind] = useState<Promo["kind"]>(promo?.kind ?? "percent");
  const [value, setValue] = useState(promo ? String(promo.value) : "");
  const [validUntil, setValidUntil] = useState(promo?.validUntil ?? "");
  const [maxUses, setMaxUses] = useState(promo?.maxUses ? String(promo.maxUses) : "");
  const [note, setNote] = useState(promo?.note ?? "");
  const { submit, error, setError, busy } = useSubmit(async () => {
    const amount = Number(value);
    if (!/^[A-Za-z0-9-]{3,20}$/.test(code.trim())) { setError("Kod 3–20 ta lotin harf yoki raqam bo‘lsin."); return; }
    if (!Number.isInteger(amount) || amount <= 0 || (kind === "percent" && amount > 90)) { setError(kind === "percent" ? "Foiz 1 dan 90 gacha bo‘lsin." : "Summani kiriting."); return; }
    await save("promos", { ...(promo ?? { active: true }), code: code.trim().toUpperCase(), kind, value: amount, validUntil: validUntil || undefined, maxUses: maxUses ? Number(maxUses) : undefined, note: note.trim() || undefined } as Promo);
    notify(promo ? "Promo-kod yangilandi." : `${code.trim().toUpperCase()} yaratildi.`);
    onClose();
  });
  return <Modal title={promo ? "Promo-kodni tahrirlash" : "Yangi promo-kod"} text="Promo-kod va doimiy mijoz chegirmasi qo‘shilmaydi: kattasi qo‘llanadi." onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Kod" full><input autoFocus value={code} onChange={(event) => setCode(event.target.value.toUpperCase())} placeholder="YANGI10" /></Field>
      <Field label="Chegirma turi" full><Segmented value={kind} onChange={setKind} options={[{ value: "percent", label: "Foiz (%)" }, { value: "amount", label: "Summa (so‘m)" }]} /></Field>
      <Field label={kind === "percent" ? "Foiz" : "Summa (so‘m)"}>{kind === "percent" ? <input type="number" min="1" max="90" value={value} onChange={(event) => setValue(event.target.value)} placeholder="10" /> : <MoneyInput value={value} onChange={(event) => setValue(event.target.value)} placeholder="100 000" />}</Field>
      <Field label="Amal qilish muddati" hint="Bo‘sh qolsa, muddatsiz"><input type="date" value={validUntil} onChange={(event) => setValidUntil(event.target.value)} /></Field>
      <Field label="Necha marta ishlatish mumkin" hint="Bo‘sh qolsa, cheklanmagan"><input type="number" min="1" value={maxUses} onChange={(event) => setMaxUses(event.target.value)} placeholder="Cheklanmagan" /></Field>
      <Field label="Izoh (ichki)"><input value={note} onChange={(event) => setNote(event.target.value)} placeholder="Masalan, Instagram reklamasi" /></Field>
      <div className="full"><FormFooter error={error} busy={busy} label={promo ? "Saqlash" : "Yaratish"} onCancel={onClose} /></div>
    </form>
  </Modal>;
}

function LoyaltyCard() {
  const { data, can, save, notify } = useAdmin();
  const stored = data.settings.find((item) => item.id === "loyalty") as Loyalty | undefined;
  const [form, setForm] = useState({ enabled: stored?.enabled ?? false, afterRentals: String(stored?.afterRentals ?? 3), percent: String(stored?.percent ?? 10) });
  const writable = can("settings");
  const { submit, error, setError, busy } = useSubmit(async () => {
    const afterRentals = Number(form.afterRentals);
    const percent = Number(form.percent);
    if (!Number.isInteger(afterRentals) || afterRentals < 1) { setError("Ijaralar sonini tekshiring."); return; }
    if (!Number.isInteger(percent) || percent < 1 || percent > 50) { setError("Foiz 1 dan 50 gacha bo‘lsin."); return; }
    await save("settings", { id: "loyalty", enabled: form.enabled, afterRentals, percent } as Loyalty);
    notify(form.enabled ? "Doimiy mijoz chegirmasi yoqildi." : "Doimiy mijoz chegirmasi saqlandi.");
  });
  const loyal = data.customers.filter((customer) => data.bookings.filter((booking) => booking.customerId === customer.id && booking.status === "Yakunlangan").length >= Number(form.afterRentals || 1)).length;
  return <Card title="Doimiy mijoz chegirmasi" subtitle="Mijoz belgilangan sondagi ijarani yakunlagach, saytdan keyingi buyurtmasida chegirma o‘zi qo‘llanadi."
    actions={<Badge tone={stored?.enabled ? "green" : "gray"}>{stored?.enabled ? "Yoqilgan" : "O‘chirilgan"}</Badge>}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <div className="a-toggle-row full"><span><b><Gift size={15} /> Chegirmani yoqish</b><small>Hozir shartga mos mijozlar: {loyal} ta</small></span>
        <button type="button" className={`a-switch ${form.enabled ? "on" : ""}`} role="switch" aria-checked={form.enabled} aria-label="Doimiy mijoz chegirmasi" disabled={!writable} onClick={() => setForm((current) => ({ ...current, enabled: !current.enabled }))}><i /></button></div>
      <Field label="Nechta yakunlangan ijaradan keyin"><input type="number" min="1" value={form.afterRentals} disabled={!writable} onChange={(event) => setForm((current) => ({ ...current, afterRentals: event.target.value }))} /></Field>
      <Field label="Chegirma (%)"><input type="number" min="1" max="50" value={form.percent} disabled={!writable} onChange={(event) => setForm((current) => ({ ...current, percent: event.target.value }))} /></Field>
      {error && <div className="a-error full">{error}</div>}
      {writable ? <div className="a-form-actions full"><button className="a-btn a-btn-primary" disabled={busy}>Saqlash</button></div> : <small className="a-muted full">Faqat Direktor o‘zgartira oladi.</small>}
    </form>
  </Card>;
}
