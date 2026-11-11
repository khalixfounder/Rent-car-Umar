import { useMemo, useState } from "react";
import { FileSpreadsheet, Landmark, Plus, Undo2, Wallet } from "lucide-react";
import { bookingLedger, compactMoney, dayKey, depositEffect, depositTimeline, formatDateTime, formatRange, formatShortDate, inRange, livePayments, money, rangePresets, revenueEffect, type DateRange } from "../lib";
import type { Booking, Payment, PaymentKind, PaymentMethod } from "../types";
import { DebtsTab, debtRows } from "./Debts";
import { useAdmin } from "./context";
import { activeFilters, periodLabel, saveExcel } from "./excel";
import { balancesSheet, debtsSheet, depositsSheet, paymentsSheet } from "./reports";
import { Badge, Card, DataTable, DateRangeFilter, Empty, Field, FormFooter, Modal, MoneyInput, PageHeader, ReasonModal, SearchBox, Segmented, Select, Stat, useSubmit, type Column } from "./ui";

const kinds: PaymentKind[] = ["Ijara to‘lovi", "Qaytim", "Depozit qabul", "Depozit qaytim", "Depozit ushlab qolish"];
const methods: PaymentMethod[] = ["Naqd", "Bank o‘tkazma", "Terminal", "Boshqa"];

export function FinancePage() {
  const { data, can, save, notify, openOrder, me, company, now } = useAdmin();
  const [tab, setTab] = useState<"balances" | "debts" | "payments" | "deposits">("balances");
  const [range, setRange] = useState<DateRange>(rangePresets[3].range());
  const [search, setSearch] = useState("");
  const [method, setMethod] = useState("Barcha usullar");
  const [paying, setPaying] = useState<string | "new" | null>(null);
  const [payKind, setPayKind] = useState<PaymentKind>("Ijara to‘lovi");
  const [reversing, setReversing] = useState<Payment | null>(null);
  const [settling, setSettling] = useState<Booking | null>(null);

  const live = useMemo(() => livePayments(data.payments), [data.payments]);
  const reversedIds = useMemo(() => new Set(data.payments.flatMap((payment) => (payment.reversesId ? [payment.reversesId] : []))), [data.payments]);
  const inPeriod = live.filter((payment) => inRange(payment.createdAt, range));
  const revenue = inPeriod.reduce((sum, payment) => sum + revenueEffect(payment), 0);
  const approvedExpenses = data.expenses.filter((expense) => expense.status === "Tasdiqlangan" && inRange(expense.date, range)).reduce((sum, expense) => sum + expense.amount, 0);
  const deposits = live.reduce((sum, payment) => sum + depositEffect(payment), 0);
  const billable = data.bookings.filter((booking) => booking.status !== "Yangi" && booking.status !== "Bekor qilingan");
  const balances = billable.map((booking) => ({ booking, ...bookingLedger(data, booking) }));
  const open = balances.filter((row) => row.balance > 0 && row.booking.status !== "Yakunlangan");
  const debtors = debtRows(data, now);
  const debtTotal = debtors.reduce((sum, row) => sum + row.balance, 0);
  const openTotal = open.reduce((sum, row) => sum + row.balance, 0);
  const depositsDue = balances.filter((row) => row.depositHeld > 0 && row.booking.status === "Yakunlangan" && depositTimeline(row.booking, company, now)?.state !== "wait").length;

  const days = useMemo(() => {
    const keys = [...new Set(inPeriod.map((payment) => dayKey(payment.createdAt ?? "")))].sort().slice(-14);
    return keys.map((key) => ({ key, value: inPeriod.filter((payment) => dayKey(payment.createdAt ?? "") === key).reduce((sum, payment) => sum + revenueEffect(payment), 0) }));
  }, [inPeriod]);
  const peak = Math.max(...days.map((day) => day.value), 1);

  const text = search.trim().toLocaleLowerCase("uz");
  const bookingOf = (id: string) => data.bookings.find((booking) => booking.id === id);
  const ledgerRows = data.payments.filter((payment) => inRange(payment.createdAt, range) &&
    (method === "Barcha usullar" || payment.method === method) &&
    (!text || `${payment.bookingId} ${payment.reference} ${bookingOf(payment.bookingId)?.customer ?? ""}`.toLocaleLowerCase("uz").includes(text)))
    .sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const balanceRows = open.filter((row) => !text || `${row.booking.id} ${row.booking.customer}`.toLocaleLowerCase("uz").includes(text));
  const depositRows = balances.filter((row) => (row.depositHeld > 0 || row.depositMissing > 0) && (!text || `${row.booking.id} ${row.booking.customer}`.toLocaleLowerCase("uz").includes(text)));

  const balanceColumns: Column<(typeof open)[number]>[] = [
    { label: "Buyurtma", render: (row) => <div className="a-cell"><b>{row.booking.id}</b><small>{row.booking.customer}</small></div> },
    { label: "Avtomobil", render: (row) => <div className="a-cell"><b>{row.booking.car}</b><small>{formatRange(row.booking.startAt, row.booking.endAt)}</small></div> },
    { label: "Summa", align: "right", render: (row) => money(row.booking.amount) },
    { label: "To‘langan", align: "right", render: (row) => money(row.paid) },
    { label: "Qoldiq", align: "right", render: (row) => <b className="a-text-red">{money(row.balance)}</b> },
    { label: "Amal", render: (row) => can("payments") ? <button className="a-btn" onClick={(event) => { event.stopPropagation(); setPaying(row.booking.id); }}><Plus size={15} /> To‘lov</button> : null },
  ];
  const ledgerColumns: Column<Payment>[] = [
    { label: "Sana", render: (row) => <div className="a-cell"><b>{formatDateTime(row.createdAt)}</b><small>{row.createdBy}</small></div> },
    { label: "Buyurtma", render: (row) => <div className="a-cell"><b>{row.bookingId}</b><small>{bookingOf(row.bookingId)?.customer ?? ""}</small></div> },
    { label: "Turi", render: (row) => (row.reversesId ? <Badge tone="red">Teskari yozuv</Badge> : reversedIds.has(row.id) ? <Badge tone="gray">{row.kind} (bekor)</Badge> : <Badge tone={row.kind.startsWith("Depozit") ? "blue" : row.kind === "Qaytim" ? "gold" : "green"}>{row.kind}</Badge>) },
    { label: "Usul", hideOnMobile: true, render: (row) => row.method },
    { label: "Kvitansiya", render: (row) => row.reference || "—" },
    { label: "Summa", align: "right", render: (row) => <b>{money(row.amount)}</b> },
    { label: "Amal", render: (row) => can("payments") && !row.reversesId && !reversedIds.has(row.id) ? <button className="a-btn" onClick={(event) => { event.stopPropagation(); setReversing(row); }}><Undo2 size={15} /> Bekor</button> : null },
  ];
  const depositColumns: Column<(typeof open)[number]>[] = [
    { label: "Buyurtma", render: (row) => <div className="a-cell"><b>{row.booking.id}</b><small>{row.booking.customer}</small></div> },
    { label: "Avtomobil", render: (row) => row.booking.car },
    { label: "Ushlab turilgan", align: "right", render: (row) => <b>{money(row.depositHeld)}</b> },
    { label: "Yana olinadi", align: "right", render: (row) => (row.depositMissing ? <b className="a-text-red">{money(row.depositMissing)}</b> : "—") },
    { label: "Qaytarish muddati", render: (row) => {
      if (row.booking.status !== "Yakunlangan") return <Badge tone="gray">{row.booking.status}</Badge>;
      const timeline = depositTimeline(row.booking, company, now);
      return timeline ? <div className="a-cell"><Badge tone={timeline.state === "wait" ? "blue" : timeline.state === "due" ? "gold" : "red"}>{timeline.label}</Badge><small>{formatShortDate(timeline.from)} – {formatShortDate(timeline.to)}</small></div> : "—";
    } },
    { label: "Amal", render: (row) => !can("payments") ? null : <div className="a-actions">
      {row.depositMissing > 0 && <button className="a-btn" onClick={(event) => { event.stopPropagation(); setPayKind("Depozit qabul"); setPaying(row.booking.id); }}><Plus size={15} /> Qo‘shish</button>}
      {row.booking.status === "Yakunlangan" && row.depositHeld > 0 && <button className="a-btn" onClick={(event) => { event.stopPropagation(); setSettling(row.booking); }}><Undo2 size={15} /> Qaytarish</button>}
    </div> },
  ];

  const debtExport = debtors.filter((row) => !text || `${row.booking.id} ${row.booking.customer} ${row.booking.phone}`.toLocaleLowerCase("uz").includes(text));
  const exportCount = { balances: balanceRows.length, debts: debtExport.length, payments: ledgerRows.length, deposits: depositRows.length }[tab];
  const exportRows = () => {
    const searched = activeFilters([["Qidiruv", search.trim(), ""]]);
    const sheet = tab === "payments" ? paymentsSheet(ledgerRows, data, [periodLabel(range), ...activeFilters([["Usul", method, "Barcha usullar"]]), ...searched])
      : tab === "debts" ? debtsSheet(debtExport, searched)
        : tab === "deposits" ? depositsSheet(depositRows, company, now, searched)
          : balancesSheet(balanceRows, searched);
    void saveExcel({ balances: "ochiq-qoldiqlar", debts: "qarzdorlar", payments: "tolovlar", deposits: "depozitlar" }[tab], [sheet], me.name, notify, `${exportCount} ta yozuv Excel faylga chiqarildi.`);
  };

  return (
    <>
      <PageHeader eyebrow="Pul harakati" title="Moliya" text="To‘lovlar o‘chirilmaydi: xato yozuv teskari yozuv bilan bekor qilinadi."
        actions={<>
          <button className="a-btn" onClick={exportRows} disabled={!exportCount}><FileSpreadsheet size={16} /> Excel</button>
          {can("payments") && <button className="a-btn a-btn-primary" onClick={() => setPaying("new")}><Plus size={16} /> To‘lov qayd etish</button>}
        </>} />
      <Card><div className="a-filters"><DateRangeFilter value={range} onChange={setRange} /></div></Card>
      <div className="a-stats">
        <Stat label="Tushum" value={money(revenue)} hint="Tanlangan davr" icon={<Wallet size={17} />} tone="gold" />
        <Stat label="Tasdiqlangan xarajat" value={money(approvedExpenses)} hint={`Sof: ${money(revenue - approvedExpenses)}`} />
        <Stat label="Ochiq qoldiq" value={money(openTotal)} hint={`${open.length} ta faol buyurtma`} onClick={() => setTab("balances")} />
        <Stat label="Qarzdorlar" value={money(debtTotal)} hint={`${debtors.length} ta mijoz qarzi`} tone={debtTotal ? "red" : undefined} onClick={() => setTab("debts")} />
        <Stat label="Ushlab turilgan depozit" value={money(deposits)} hint={depositsDue ? `${depositsDue} tasini qaytarish vaqti keldi` : "Tushumga kirmaydi"} tone={depositsDue ? "gold" : undefined} icon={<Landmark size={17} />} onClick={() => setTab("deposits")} />
      </div>
      {days.length > 0 && <Card title="Kunlik tushum" subtitle="Tanlangan davrdagi oxirgi 14 ta faol kun"><div className="a-bars">{days.map((day) => <div key={day.key}><span>{compactMoney(day.value)}</span><i style={{ height: `${Math.max(4, (Math.max(day.value, 0) / peak) * 100)}%` }} /><small>{day.key.slice(8)}.{day.key.slice(5, 7)}</small></div>)}</div></Card>}
      <Card>
        <Segmented value={tab} onChange={setTab} options={[{ value: "balances", label: "Ochiq qoldiqlar", count: open.length }, { value: "debts", label: "Qarzdorlar", count: debtors.length }, { value: "payments", label: "To‘lovlar reyestri", count: ledgerRows.length }, { value: "deposits", label: "Depozitlar", count: depositRows.length }]} />
        <div className="a-filters">
          <SearchBox value={search} onChange={setSearch} placeholder="Buyurtma, mijoz yoki kvitansiya" />
          {tab === "payments" && <Select label="To‘lov usuli" value={method} onChange={setMethod} options={["Barcha usullar", ...methods]} />}
        </div>
        {tab === "debts" && <DebtsTab search={text} onPay={(id) => { setPayKind("Ijara to‘lovi"); setPaying(id); }} />}
        {tab === "balances" && (balanceRows.length ? <DataTable columns={balanceColumns} rows={balanceRows} rowKey={(row) => row.booking.id} onRow={(row) => openOrder(row.booking.id)} /> : <Empty icon={<Wallet size={24} />} title="Ochiq qoldiq yo‘q" text="Barcha tasdiqlangan buyurtmalar to‘langan." />)}
        {tab === "payments" && (ledgerRows.length ? <DataTable columns={ledgerColumns} rows={ledgerRows} rowKey={(row) => row.id} onRow={(row) => openOrder(row.bookingId)} /> : <Empty icon={<Wallet size={24} />} title="To‘lov topilmadi" text="Davr yoki filtrlarni o‘zgartirib ko‘ring." />)}
        {tab === "deposits" && (depositRows.length ? <DataTable columns={depositColumns} rows={depositRows} rowKey={(row) => row.booking.id} onRow={(row) => openOrder(row.booking.id)} /> : <Empty icon={<Landmark size={24} />} title="Ushlab turilgan depozit yo‘q" />)}
      </Card>
      {paying && <PaymentForm bookingId={paying === "new" ? undefined : paying} initialKind={payKind} onClose={() => { setPaying(null); setPayKind("Ijara to‘lovi"); }} />}
      {settling && <DepositForm booking={settling} onClose={() => setSettling(null)} />}
      {reversing && <ReasonModal title="To‘lovni bekor qilish" text={`${reversing.kind}, ${money(reversing.amount)}. Asl yozuv saqlanib qoladi.`} label="Sabab" confirm="Teskari yozuv yaratish" onClose={() => setReversing(null)}
        onConfirm={async (reason) => {
          const booking = bookingOf(reversing.bookingId);
          const after = [...data.payments, { ...reversing, id: "preview", reversesId: reversing.id }];
          if (booking) {
            const ledger = bookingLedger({ payments: after, charges: data.charges }, booking);
            if (ledger.paid < 0 || ledger.depositHeld < 0) throw new Error("Avval shu buyurtmadagi qaytim yozuvini bekor qiling.");
          }
          await save("payments", { bookingId: reversing.bookingId, amount: reversing.amount, kind: reversing.kind, method: reversing.method, reference: reversing.reference ? `REV-${reversing.reference}` : "", note: reason, createdBy: me.name, reversesId: reversing.id } as Payment);
          notify("Teskari yozuv yaratildi.");
          setReversing(null);
        }} />}
    </>
  );
}

export function PaymentForm({ bookingId, initialKind = "Ijara to‘lovi", onClose }: { bookingId?: string; initialKind?: PaymentKind; onClose: () => void }) {
  const { data, save, notify, me } = useAdmin();
  const billable = data.bookings.filter((booking) => booking.status !== "Yangi" && booking.status !== "Bekor qilingan");
  const [selected, setSelected] = useState(bookingId ?? billable[0]?.id ?? "");
  const [kind, setKind] = useState<PaymentKind>(initialKind);
  const [method, setMethod] = useState<PaymentMethod>("Naqd");
  const [amount, setAmount] = useState("");
  const [reference, setReference] = useState("");
  const [note, setNote] = useState("");
  const booking: Booking | undefined = data.bookings.find((item) => item.id === selected);
  const ledger = booking ? bookingLedger(data, booking) : undefined;

  const { submit, error, setError, busy } = useSubmit(async () => {
    const value = Number(amount);
    if (!booking || !ledger) { setError("Buyurtmani tanlang."); return; }
    if (!Number.isInteger(value) || value <= 0) { setError("Summani to‘g‘ri kiriting."); return; }
    if (kind === "Ijara to‘lovi" && value > ledger.balance) { setError(`Summa qoldiqdan katta. Qoldiq: ${money(ledger.balance)}.`); return; }
    if (kind === "Qaytim" && value > ledger.paid) { setError(`Qaytim to‘langan summadan katta bo‘lmaydi: ${money(ledger.paid)}.`); return; }
    if ((kind === "Depozit qaytim" || kind === "Depozit ushlab qolish") && value > ledger.depositHeld) { setError(`Ushlab turilgan depozit: ${money(ledger.depositHeld)}.`); return; }
    if (kind !== "Ijara to‘lovi" && kind !== "Depozit qabul" && note.trim().length < 3) { setError("Bu amal uchun sababni yozing."); return; }
    if (reference.trim() && data.payments.some((payment) => payment.bookingId === booking.id && payment.reference === reference.trim() && payment.amount === value && payment.kind === kind)) { setError("Bu kvitansiya allaqachon qayd etilgan."); return; }
    await save("payments", { bookingId: booking.id, amount: value, kind, method, reference: reference.trim(), note: note.trim() || undefined, createdBy: me.name } as Payment);
    notify("To‘lov qayd etildi.");
    onClose();
  });

  return <Modal title="To‘lov qayd etish" text="Yozuv saqlangandan keyin o‘zgartirilmaydi." onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Buyurtma" full><select value={selected} onChange={(event) => setSelected(event.target.value)}>{billable.map((item) => <option key={item.id} value={item.id}>{item.id} · {item.customer} · {item.car}</option>)}</select></Field>
      {ledger && <div className="a-note full"><span>Qoldiq: <b>{money(ledger.balance)}</b> · Depozit: <b>{money(ledger.depositHeld)}</b>{ledger.depositMissing > 0 ? <> · yana olinadi: <b>{money(ledger.depositMissing)}</b></> : null}</span></div>}
      <Field label="Turi"><select value={kind} onChange={(event) => setKind(event.target.value as PaymentKind)}>{kinds.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Usul"><select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>{methods.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Summa (so‘m)"><MoneyInput autoFocus value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
      <Field label="Kvitansiya raqami (ixtiyoriy)"><input value={reference} onChange={(event) => setReference(event.target.value)} /></Field>
      <Field label="Izoh" full><textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <div className="full"><FormFooter error={error} busy={busy} label="Saqlash" onCancel={onClose} /></div>
    </form>
  </Modal>;
}

export function DepositForm({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { data, save, notify, me, company, now } = useAdmin();
  const { depositHeld: held, balance: owed } = bookingLedger(data, booking);
  const timeline = depositTimeline(booking, company, now);
  const [mode, setMode] = useState<"full" | "partial">(owed > 0 ? "partial" : "full");
  const [refund, setRefund] = useState(owed > 0 ? String(Math.max(0, held - owed)) : "");
  const [reason, setReason] = useState(owed > 0 ? "Qarz hisobiga" : "");
  const [method, setMethod] = useState<PaymentMethod>("Naqd");
  const [reference, setReference] = useState(`DEP-${booking.id}`);
  const refundAmount = mode === "full" ? held : Number(refund || 0);
  const withheld = held - refundAmount;

  const { submit, error, setError, busy } = useSubmit(async () => {
    if (held <= 0) { setError("Bu buyurtmada ushlab turilgan depozit yo‘q."); return; }
    if (mode === "partial") {
      if (refund === "" || !Number.isInteger(refundAmount) || refundAmount < 0) { setError("Qaytariladigan summani kiriting. Hech narsa qaytmasa, 0 yozing."); return; }
      if (refundAmount >= held) { setError(`Qisman qaytarish ${money(held)} dan kam bo‘lishi kerak.`); return; }
      if (reason.trim().length < 3) { setError("Ushlab qolish sababini yozing."); return; }
    }
    const common = { bookingId: booking.id, method, createdBy: me.name };
    if (withheld > 0) await save("payments", { ...common, amount: withheld, kind: "Depozit ushlab qolish", reference: reference.trim() ? `${reference.trim()}-U` : "", note: reason.trim() } as Payment);
    if (refundAmount > 0) await save("payments", { ...common, amount: refundAmount, kind: "Depozit qaytim", reference: reference.trim(), note: reason.trim() || undefined } as Payment);
    notify(withheld > 0 ? `${money(refundAmount)} qaytarildi, ${money(withheld)} ushlab qolindi.` : `Depozit to‘liq qaytarildi: ${money(refundAmount)}.`);
    onClose();
  });

  return <Modal title="Depozitni qaytarish" text={`${booking.customer} · ${booking.car} · ${booking.id}`} onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <div className="a-mini-stats full a-mini-stats-2">
        <div><b>{money(held)}</b><small>Ushlab turilgan</small></div>
        <div><b>{timeline ? `${formatShortDate(timeline.from)} – ${formatShortDate(timeline.to)}` : "—"}</b><small>Qaytarish muddati</small></div>
      </div>
      {booking.returned?.note && <div className="a-note full">Qaytarishdagi izoh: {booking.returned.note}</div>}
      {owed > 0 && <div className="a-warn full">Mijozning {money(owed)} qarzi bor. Depozit avval shu qarzni yopadi{held < owed ? `, keyin ${money(owed - held)} qarz qoladi` : ""}.</div>}
      {timeline?.state === "wait" && <div className="a-warn full">Muddat hali kelmagan: {timeline.label}. Muddatdan oldin qaytarishga ishonchingiz komilmi?</div>}
      <div className="full"><Segmented value={mode} onChange={setMode} options={[{ value: "full", label: "To‘liq qaytarish" }, { value: "partial", label: "Qisman qaytarish" }]} /></div>
      {mode === "partial" && <>
        <Field label="Qaytariladigan summa (so‘m)" full><MoneyInput autoFocus value={refund} onChange={(event) => setRefund(event.target.value)} /></Field>
        <Field label="Ushlab qolish sababi" full><textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Masalan, shikast, jarima yoki yoqilg‘i" /></Field>
      </>}
      <Field label="To‘lov usuli"><select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}>{methods.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Kvitansiya raqami (ixtiyoriy)"><input value={reference} onChange={(event) => setReference(event.target.value)} /></Field>
      <div className="a-settle full">
        <div><span>Mijozga qaytariladi</span><b>{money(Math.max(0, refundAmount))}</b></div>
        <div><span>Ushlab qolinadi</span><b className={withheld > 0 ? "a-text-red" : ""}>{money(Math.max(0, withheld))}</b></div>
      </div>
      <div className="full"><FormFooter error={error} busy={busy} label="Tasdiqlash" onCancel={onClose} /></div>
    </form>
  </Modal>;
}
