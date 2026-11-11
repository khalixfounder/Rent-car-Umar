import { useState } from "react";
import { Clock3, FileCheck2, Pencil, Plus, Undo2, Wallet } from "lucide-react";
import { bookingLedger, dayKey, daysFromNow, debtState, formatDateTime, money } from "../lib";
import type { Booking, Charge, Collateral, Debt } from "../types";
import { useAdmin, type AdminData } from "./context";
import { Badge, DataTable, Empty, Field, FormFooter, Modal, MoneyInput, ReasonModal, Row, useSubmit, type Column } from "./ui";

const collateralTypes = ["Pasport", "Haydovchilik guvohnomasi", "Boshqa hujjat"];

/** A debt is what remains unpaid once the rental is over, or anything explicitly put on the debt list. */
export const debtRows = (data: AdminData, now: number) => data.bookings.flatMap((booking) => {
  if (booking.status === "Yangi" || booking.status === "Bekor qilingan") return [];
  const ledger = bookingLedger(data, booking);
  const debt = data.debts.find((item) => item.bookingId === booking.id);
  if (ledger.balance <= 0 || (booking.status !== "Yakunlangan" && !debt)) return [];
  return [{ booking, debt, timing: debtState(debt, now), ...ledger }];
}).sort((a, b) => (a.debt?.dueAt ?? "9").localeCompare(b.debt?.dueAt ?? "9"));

type DebtRow = ReturnType<typeof debtRows>[number];

export function DebtsTab({ search, onPay }: { search: string; onPay: (bookingId: string) => void }) {
  const { data, now, can, openOrder } = useAdmin();
  const [editing, setEditing] = useState<Booking | null>(null);
  const rows = debtRows(data, now).filter((row) => `${row.booking.id} ${row.booking.customer} ${row.booking.phone}`.toLocaleLowerCase("uz").includes(search));

  const columns: Column<DebtRow>[] = [
    { label: "Mijoz", render: (row) => <div className="a-cell"><b>{row.booking.customer}</b><small>{row.booking.phone} · {row.booking.id}</small></div> },
    { label: "Jami", align: "right", hideOnMobile: true, render: (row) => money(row.total) },
    { label: "To‘langan", align: "right", hideOnMobile: true, render: (row) => money(row.paid) },
    { label: "Qarz", align: "right", render: (row) => <b className="a-text-red">{money(row.balance)}</b> },
    { label: "Muddat", render: (row) => (row.timing ? <div className="a-cell"><Badge tone={row.timing.state === "late" ? "red" : row.timing.state === "soon" ? "gold" : "blue"}>{row.timing.label}</Badge><small>{formatDateTime(row.debt?.dueAt)}</small></div> : <Badge tone="gray">Muddat qo‘yilmagan</Badge>) },
    { label: "Hujjat", render: (row) => (row.debt?.collateral && !row.debt.collateral.returnedAt ? <Badge tone="dark">{row.debt.collateral.type}</Badge> : "—") },
    { label: "Amal", render: (row) => can("payments") ? <div className="a-actions">
      <button className="a-btn" onClick={(event) => { event.stopPropagation(); onPay(row.booking.id); }}><Plus size={15} /> To‘lov</button>
      <button className="a-icon" aria-label={`${row.booking.customer} qarz muddati`} title="Muddat va hujjat" onClick={(event) => { event.stopPropagation(); setEditing(row.booking); }}><Clock3 size={15} /></button>
    </div> : null },
  ];

  return <>
    {rows.length ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.booking.id} onRow={(row) => openOrder(row.booking.id)} rowClass={(row) => (row.timing?.state === "late" ? "a-row-late" : "")} />
      : <Empty icon={<Wallet size={24} />} title="Qarzdor yo‘q" text="Ijara yopilgach to‘lanmagan summa shu yerga tushadi." />}
    {editing && <DebtForm booking={editing} onClose={() => setEditing(null)} />}
  </>;
}

export function ChargeForm({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { save, notify, me } = useAdmin();
  const [kind, setKind] = useState<Charge["kind"]>("Jarima");
  const [amount, setAmount] = useState("");
  const [reason, setReason] = useState("");
  const { submit, error, setError, busy } = useSubmit(async () => {
    const value = Number(amount);
    if (!Number.isInteger(value) || value <= 0) { setError("Summani to‘g‘ri kiriting."); return; }
    if (reason.trim().length < 3) { setError("Sababini yozing."); return; }
    await save("charges", { bookingId: booking.id, kind, amount: value, reason: reason.trim(), createdBy: me.name } as Charge);
    notify(`${kind} qo‘shildi: ${money(value)}.`);
    onClose();
  });
  return <Modal title="Jarima yoki zarar qo‘shish" text={`${booking.customer} · ${booking.id}`} onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Turi"><select value={kind} onChange={(event) => setKind(event.target.value as Charge["kind"])}><option>Jarima</option><option>Zarar</option><option>Kechikish</option><option>Yoqilg‘i</option><option>Boshqa</option></select></Field>
      <Field label="Summa (so‘m)"><MoneyInput autoFocus value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
      <Field label="Sababi" full><textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Masalan, YPX jarimasi yoki bamper ta’miri" /></Field>
      <div className="full"><FormFooter error={error} busy={busy} label="Qo‘shish" onCancel={onClose} /></div>
    </form>
  </Modal>;
}

export function DebtForm({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { data, save, notify, me } = useAdmin();
  const debt = data.debts.find((item) => item.bookingId === booking.id);
  const ledger = bookingLedger(data, booking);
  const initial = debt?.dueAt ? new Date(new Date(debt.dueAt).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : `${dayKey(daysFromNow(7))}T18:00`;
  const held = debt?.collateral && !debt.collateral.returnedAt ? debt.collateral : undefined;
  const [due, setDue] = useState(initial);
  const [consequence, setConsequence] = useState(debt?.consequence ?? "");
  const [type, setType] = useState(held?.type ?? "");
  const [note, setNote] = useState(held?.note ?? "");
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (!due) { setError("Muddatni tanlang."); return; }
    const collateral: Collateral | undefined = type ? { type, note: note.trim() || undefined, heldAt: held?.heldAt ?? new Date().toISOString(), heldBy: held?.heldBy ?? me.name } : undefined;
    await save("debts", { ...(debt ?? { id: `debt-${booking.id}` }), bookingId: booking.id, customerId: booking.customerId, dueAt: new Date(due).toISOString(), consequence: consequence.trim() || undefined, collateral } as Debt);
    notify("Qarz yozildi. Muddat Vazifalarda ko‘rinadi.");
    onClose();
  });
  return <Modal wide title="Qarzga kiritish" text={`${booking.customer} · ${money(ledger.balance)} qarz`} onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="To‘lash muddati" hint="Muddatdan 2 kun oldin va o‘tgach eslatma chiqadi" full><input type="datetime-local" value={due} onChange={(event) => setDue(event.target.value)} /></Field>
      <Field label="Muddat o‘tsa nima qilinadi" full><textarea rows={2} value={consequence} onChange={(event) => setConsequence(event.target.value)} placeholder="Masalan, sudga murojaat qilinadi" /></Field>
      <Field label="Qabul qilingan hujjat"><select value={type} onChange={(event) => setType(event.target.value)}><option value="">Hujjat olinmagan</option>{collateralTypes.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Izoh (hujjat raqamini yozmang)"><input value={note} onChange={(event) => setNote(event.target.value)} disabled={!type} /></Field>
      <div className="full"><FormFooter error={error} busy={busy} label="Saqlash" onCancel={onClose} /></div>
    </form>
  </Modal>;
}

export function DebtBox({ booking, onEdit }: { booking: Booking; onEdit: () => void }) {
  const { data, can, save, notify, now, me } = useAdmin();
  const [voiding, setVoiding] = useState<Charge | null>(null);
  const debt = data.debts.find((item) => item.bookingId === booking.id);
  const charges = data.charges.filter((charge) => charge.bookingId === booking.id);
  const payments = data.payments.filter((payment) => payment.bookingId === booking.id);
  const ledger = bookingLedger(data, booking);
  const timing = ledger.balance > 0 ? debtState(debt, now) : null;
  const collateral = debt?.collateral;

  const giveBack = async () => {
    if (!debt || !collateral) return;
    try {
      await save("debts", { ...debt, collateral: { ...collateral, returnedAt: new Date().toISOString(), returnedBy: me.name } });
      notify(`${collateral.type} mijozga qaytarildi.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  return <>
    {debt && (timing || (collateral && !collateral.returnedAt)) && <div className="a-debt-box">
      <h4>Qarz nazorati</h4>
      {timing && <Row label={timing.state === "late" ? "Muddat o‘tdi" : "To‘lash muddati"}>{formatDateTime(debt.dueAt)} · {timing.label}</Row>}
      {debt.consequence && <p>Muddat o‘tsa: {debt.consequence}</p>}
      {collateral && <Row label="Qabul qilingan hujjat">{collateral.returnedAt ? `Qaytarilgan: ${formatDateTime(collateral.returnedAt)}` : `${collateral.type} · ${formatDateTime(collateral.heldAt)}`}</Row>}
      {can("debts") && <div className="a-actions">
        <button className="a-btn" onClick={onEdit}><Pencil size={15} /> O‘zgartirish</button>
        {collateral && !collateral.returnedAt && <button className="a-btn" onClick={() => void giveBack()}><FileCheck2 size={15} /> Hujjat qaytarildi</button>}
      </div>}
    </div>}
    {charges.length > 0 && <div className="a-charges"><h3>Jarima va zararlar</h3>{charges.map((charge) => <div key={charge.id} className={`a-charge-row ${charge.voidReason ? "void" : ""}`}>
      <span>{charge.kind}: {charge.reason}</span><b>{money(charge.amount)}</b>
      {!charge.voidReason && can("charges") && <button className="a-icon" aria-label="Jarimani bekor qilish" onClick={() => setVoiding(charge)}><Undo2 size={14} /></button>}
    </div>)}</div>}
    {payments.length > 0 && <div className="a-charges"><h3>To‘lovlar tarixi</h3>{payments.map((payment) => <div key={payment.id} className={`a-charge-row ${payment.reversesId ? "void" : ""}`}>
      <span>{formatDateTime(payment.createdAt)} · {payment.reversesId ? "Teskari yozuv" : payment.kind}</span><b>{money(payment.amount)}</b>
    </div>)}</div>}
    {voiding && <ReasonModal title="Jarimani bekor qilish" text={`${voiding.kind}, ${money(voiding.amount)}. Yozuv tarixda qoladi.`} label="Sabab" confirm="Bekor qilish" onClose={() => setVoiding(null)}
      onConfirm={async (reason) => { await save("charges", { ...voiding, voidReason: reason }); notify("Jarima bekor qilindi."); setVoiding(null); }} />}
  </>;
}
