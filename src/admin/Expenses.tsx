import { useMemo, useState } from "react";
import { Check, FileSpreadsheet, Plus, Receipt, X } from "lucide-react";
import { dayKey, dayToIso, formatDate, inRange, money, rangePresets, type DateRange } from "../lib";
import type { Expense, PaymentMethod } from "../types";
import { useAdmin } from "./context";
import { activeFilters, periodLabel, saveExcel } from "./excel";
import { expensesSheet } from "./reports";
import { Badge, Card, DataTable, DateRangeFilter, Empty, Field, FormFooter, Modal, MoneyInput, PageHeader, ReasonModal, SearchBox, Segmented, Select, Stat, statusTone, useSubmit, type Column } from "./ui";

const categories = ["Avto ekspluatatsiya", "Servis", "Operatsion", "Ofis / HR", "Mijozga qayta undirish"];

export function ExpensesPage() {
  const { data, can, save, notify, me } = useAdmin();
  const [range, setRange] = useState<DateRange>(rangePresets[3].range());
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Barcha toifalar");
  const [status, setStatus] = useState<Expense["status"] | "all">("all");
  const [adding, setAdding] = useState(false);
  const [rejecting, setRejecting] = useState<Expense | null>(null);

  const carName = (id?: string) => data.cars.find((car) => car.id === id)?.name ?? "";
  const matching = data.expenses.filter((expense) => inRange(expense.date, range) && (category === "Barcha toifalar" || expense.category === category) &&
    `${expense.supplier} ${expense.receipt ?? ""} ${carName(expense.vehicleId)}`.toLocaleLowerCase("uz").includes(search.trim().toLocaleLowerCase("uz")))
    .sort((a, b) => b.date.localeCompare(a.date));
  const rows = status === "all" ? matching : matching.filter((expense) => expense.status === status);
  const total = (value: Expense["status"]) => matching.filter((expense) => expense.status === value).reduce((sum, expense) => sum + expense.amount, 0);
  const count = (value: Expense["status"]) => matching.filter((expense) => expense.status === value).length;

  const duplicates = useMemo(() => {
    const seen = new Map<string, number>();
    const key = (expense: Expense) => (expense.receipt ? `r:${expense.receipt}` : `s:${dayKey(expense.date)}:${expense.amount}:${expense.supplier}`);
    data.expenses.filter((expense) => expense.status !== "Rad etilgan").forEach((expense) => seen.set(key(expense), (seen.get(key(expense)) ?? 0) + 1));
    return new Set(data.expenses.filter((expense) => (seen.get(key(expense)) ?? 0) > 1).map((expense) => expense.id));
  }, [data.expenses]);

  const approve = async (expense: Expense) => {
    try {
      await save("expenses", { ...expense, status: "Tasdiqlangan" });
      notify("Xarajat tasdiqlandi.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  const columns: Column<Expense>[] = [
    { label: "Sana", render: (row) => formatDate(row.date) },
    { label: "Yetkazib beruvchi", render: (row) => <div className="a-cell"><b>{row.supplier}</b><small>{row.category}</small></div> },
    { label: "Avtomobil", hideOnMobile: true, render: (row) => carName(row.vehicleId) || "Umumiy" },
    { label: "Chek", hideOnMobile: true, render: (row) => row.receipt || <span title={row.receiptReason}>Cheksiz</span> },
    { label: "Summa", align: "right", render: (row) => <b>{money(row.amount)}</b> },
    { label: "Holat", render: (row) => <div className="a-badges"><Badge tone={statusTone[row.status]}>{row.status}</Badge>{duplicates.has(row.id) && <Badge tone="red">Dublikatmi?</Badge>}</div> },
    { label: "Kiritgan", hideOnMobile: true, render: (row) => <div className="a-cell"><b>{row.createdBy}</b>{row.decidedBy && <small>Qaror: {row.decidedBy}</small>}</div> },
    { label: "Amal", render: (row) => row.status === "Loyiha" && can("expenses") && (row.createdBy !== me.name || me.role === "Direktor") ? <div className="a-actions">
      <button className="a-btn" onClick={() => void approve(row)}><Check size={15} /> Tasdiqlash</button>
      <button className="a-icon" aria-label="Rad etish" onClick={() => setRejecting(row)}><X size={16} /></button>
    </div> : null },
  ];

  const exportRows = () => void saveExcel("xarajatlar", [expensesSheet(rows, data, [
    periodLabel(range),
    ...activeFilters([["Toifa", category, "Barcha toifalar"], ["Holat", status === "all" ? "" : status, ""], ["Qidiruv", search.trim(), ""]]),
  ])], me.name, notify, `${rows.length} ta xarajat Excel faylga chiqarildi.`);

  return (
    <>
      <PageHeader eyebrow="Operatsion nazorat" title="Xarajatlar" text="Har bir xarajat chek bilan kiritiladi va tasdiqdan o‘tadi."
        actions={<>
          <button className="a-btn" onClick={exportRows} disabled={!rows.length}><FileSpreadsheet size={16} /> Excel</button>
          {can("expenses") && <button className="a-btn a-btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Xarajat qo‘shish</button>}
        </>} />
      <div className="a-stats">
        <Stat label="Tasdiqlangan" value={money(total("Tasdiqlangan"))} icon={<Receipt size={17} />} onClick={() => setStatus("Tasdiqlangan")} />
        <Stat label="Tasdiq kutmoqda" value={money(total("Loyiha"))} hint={`${count("Loyiha")} ta yozuv`} tone={count("Loyiha") ? "gold" : undefined} onClick={() => setStatus("Loyiha")} />
        <Stat label="Rad etilgan" value={count("Rad etilgan")} onClick={() => setStatus("Rad etilgan")} />
        <Stat label="Ehtimoliy dublikat" value={duplicates.size} tone={duplicates.size ? "red" : undefined} />
      </div>
      <Card>
        <div className="a-filters"><DateRangeFilter value={range} onChange={setRange} /></div>
        <div className="a-filters">
          <SearchBox value={search} onChange={setSearch} placeholder="Yetkazib beruvchi, chek yoki avtomobil" />
          <Select label="Toifa" value={category} onChange={setCategory} options={["Barcha toifalar", ...categories]} />
        </div>
        <Segmented value={status} onChange={setStatus} options={[{ value: "all", label: "Hammasi", count: matching.length }, { value: "Loyiha", label: "Kutilmoqda", count: count("Loyiha") }, { value: "Tasdiqlangan", label: "Tasdiqlangan", count: count("Tasdiqlangan") }, { value: "Rad etilgan", label: "Rad etilgan", count: count("Rad etilgan") }]} />
        {rows.length ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} /> : <Empty icon={<Receipt size={24} />} title="Xarajat topilmadi" text="Davr yoki filtrlarni o‘zgartirib ko‘ring." />}
      </Card>
      {adding && <ExpenseForm onClose={() => setAdding(false)} />}
      {rejecting && <ReasonModal title="Xarajatni rad etish" label="Rad etish sababi" confirm="Rad etish" onClose={() => setRejecting(null)}
        onConfirm={async (reason) => { await save("expenses", { ...rejecting, status: "Rad etilgan", rejectReason: reason }); notify("Xarajat rad etildi."); setRejecting(null); }} />}
    </>
  );
}

function ExpenseForm({ onClose }: { onClose: () => void }) {
  const { data, save, notify, me } = useAdmin();
  const [date, setDate] = useState(dayKey(new Date()));
  const [category, setCategory] = useState(categories[0]);
  const [supplier, setSupplier] = useState("");
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<PaymentMethod>("Naqd");
  const [vehicleId, setVehicleId] = useState("");
  const [receipt, setReceipt] = useState("");
  const [receiptReason, setReceiptReason] = useState("");
  const [note, setNote] = useState("");
  const { submit, error, setError, busy } = useSubmit(async () => {
    const value = Number(amount);
    if (supplier.trim().length < 2) { setError("Yetkazib beruvchini kiriting."); return; }
    if (!Number.isInteger(value) || value <= 0) { setError("Summani to‘g‘ri kiriting."); return; }
    if (!receipt.trim() && receiptReason.trim().length < 3) { setError("Chek raqamini yoki cheksiz sababini kiriting."); return; }
    await save("expenses", { date: dayToIso(date, 12), category, supplier: supplier.trim(), amount: value, method, vehicleId: vehicleId || undefined, receipt: receipt.trim() || undefined, receiptReason: receiptReason.trim() || undefined, note: note.trim() || undefined, createdBy: me.name, status: "Loyiha" } as Expense);
    notify("Xarajat tasdiqqa yuborildi.");
    onClose();
  });
  return <Modal title="Xarajat qo‘shish" text="Yozuv tasdiq uchun yuboriladi." onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Sana"><input type="date" value={date} onChange={(event) => setDate(event.target.value)} /></Field>
      <Field label="Toifa"><select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Yetkazib beruvchi" full><input autoFocus value={supplier} onChange={(event) => setSupplier(event.target.value)} /></Field>
      <Field label="Summa (so‘m)"><MoneyInput value={amount} onChange={(event) => setAmount(event.target.value)} /></Field>
      <Field label="To‘lov usuli"><select value={method} onChange={(event) => setMethod(event.target.value as PaymentMethod)}><option>Naqd</option><option>Bank o‘tkazma</option><option>Terminal</option><option>Boshqa</option></select></Field>
      <Field label="Avtomobil" full><select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}><option value="">Umumiy xarajat</option>{data.cars.filter((car) => !car.archived).map((car) => <option key={car.id} value={car.id}>{car.name} · {car.plate || car.color || "raqamsiz"}</option>)}</select></Field>
      <Field label="Chek raqami"><input value={receipt} onChange={(event) => setReceipt(event.target.value)} /></Field>
      <Field label="Chek bo‘lmasa, sababi"><input value={receiptReason} onChange={(event) => setReceiptReason(event.target.value)} disabled={Boolean(receipt)} /></Field>
      <Field label="Izoh" full><textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <div className="full"><FormFooter error={error} busy={busy} label="Yuborish" onCancel={onClose} /></div>
    </form>
  </Modal>;
}
