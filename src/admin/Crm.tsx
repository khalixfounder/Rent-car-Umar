import { useMemo, useState, type DragEvent } from "react";
import { Building2, FileSpreadsheet, IdCard, Mail, MessageSquare, Pencil, Phone, Plus, Send, ShieldAlert, ShieldCheck, Star, UserPlus, Users } from "lucide-react";
import { bookingLedger, dayKey, daysFromNow, formatDate, formatDateTime, formatRange, formatShortDate, inRange, money, normalizePhone, timeAgo, type DateRange } from "../lib";
import type { Activity, Customer, Stage } from "../types";
import { useAdmin, type AdminData } from "./context";
import { activeFilters, periodLabel, saveExcel } from "./excel";
import { customersSheet } from "./reports";
import { Avatar, Badge, Card, DataTable, DateRangeFilter, Drawer, Empty, Field, FormFooter, Modal, PageHeader, ReasonModal, Row, SearchBox, Segmented, Select, Stat, statusTone, useSubmit, type Column, type Tone } from "./ui";

export const stages: Stage[] = ["Yangi", "Aloqada", "Kvalifikatsiya", "Taklif", "Bron", "Yo‘qotildi"];
const stageTone: Record<Stage, Tone> = { Yangi: "gold", Aloqada: "blue", Kvalifikatsiya: "blue", Taklif: "dark", Bron: "green", "Yo‘qotildi": "red" };
const sources: Customer["source"][] = ["Sayt", "Telefon", "Telegram", "Tavsiya", "Boshqa"];

export const customerStats = (data: AdminData) => {
    const stats = new Map<string, { orders: number; total: number; balance: number; debt: number; last?: string }>();
    for (const booking of data.bookings) {
      if (!booking.customerId || booking.status === "Bekor qilingan") continue;
      const entry = stats.get(booking.customerId) ?? { orders: 0, total: 0, balance: 0, debt: 0 };
      entry.orders += 1;
      entry.total += booking.amount;
      if (booking.status !== "Yangi") entry.balance += bookingLedger(data, booking).balance;
      if (booking.status === "Yakunlangan") entry.debt += bookingLedger(data, booking).balance;
      if (!entry.last || (booking.createdAt ?? "") > entry.last) entry.last = booking.createdAt;
      stats.set(booking.customerId, entry);
    }
    return stats;
};

const useCustomerStats = () => {
  const { data } = useAdmin();
  return useMemo(() => customerStats(data), [data]);
};

export const segmentOf = (customer: Customer, orders: number) => (customer.segment === "VIP" ? "VIP" : orders >= 2 ? "Takroriy" : orders === 1 ? "Mijoz" : "Potensial");

export function CrmPage() {
  const { data, can, openCustomer, save, notify, now, navigate, me } = useAdmin();
  const stats = useCustomerStats();
  const [view, setView] = useState<"list" | "pipeline">("list");
  const [search, setSearch] = useState("");
  const [stage, setStage] = useState("Barcha bosqichlar");
  const [source, setSource] = useState("Barcha manbalar");
  const [type, setType] = useState("Barcha turlar");
  const [range, setRange] = useState<DateRange>({ from: "", to: "" });
  const [adding, setAdding] = useState(false);
  const [lost, setLost] = useState<Customer | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  const rows = useMemo(() => {
    const text = search.trim().toLocaleLowerCase("uz");
    const digits = search.replace(/\D/g, "");
    return data.customers.filter((customer) =>
      (stage === "Barcha bosqichlar" || customer.stage === stage) &&
      (source === "Barcha manbalar" || customer.source === source) &&
      (type === "Barcha turlar" || customer.type === type) &&
      inRange(customer.createdAt, range) &&
      (!text || `${customer.name} ${customer.company ?? ""} ${customer.email ?? ""}`.toLocaleLowerCase("uz").includes(text) || (digits.length > 2 && customer.phone.replace(/\D/g, "").includes(digits))));
  }, [data.customers, search, stage, source, type, range]);

  const tasks = data.activities.filter((activity) => activity.kind === "Vazifa" && !activity.doneAt).sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
  const overdue = tasks.filter((task) => task.dueAt && new Date(task.dueAt).getTime() < now);
  const won = data.customers.filter((customer) => customer.stage === "Bron").length;
  const closed = won + data.customers.filter((customer) => customer.stage === "Yo‘qotildi").length;

  const moveStage = async (customer: Customer, next: Stage) => {
    if (customer.stage === next) return;
    if (next === "Yo‘qotildi") { setLost(customer); return; }
    try {
      await save("customers", { ...customer, stage: next });
      await save("activities", { customerId: customer.id, kind: "Izoh", text: `Bosqich: ${customer.stage} → ${next}`, author: "Tizim" } as Activity);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  const exportRows = () => void saveExcel("mijozlar", [customersSheet(rows, data, [
    periodLabel(range, "Qo‘shilgan"),
    ...activeFilters([["Bosqich", stage, "Barcha bosqichlar"], ["Manba", source, "Barcha manbalar"], ["Turi", type, "Barcha turlar"], ["Qidiruv", search.trim(), ""]]),
  ])], me.name, notify, `${rows.length} ta mijoz Excel faylga chiqarildi.`);

  const columns: Column<Customer>[] = [
    { label: "Mijoz", render: (row) => <div className="a-person"><Avatar name={row.name} /><div className="a-cell"><b>{row.name}{row.segment === "VIP" && <Star size={13} className="a-star" />}</b><small>{row.type === "Korporativ" ? row.company || "Korporativ" : row.email || row.source}</small></div></div> },
    { label: "Telefon", render: (row) => row.phone },
    { label: "Bosqich", render: (row) => <div className="a-badges"><Badge tone={stageTone[row.stage]}>{row.stage}</Badge>{(stats.get(row.id)?.debt ?? 0) > 0 && <Badge tone="red">Qarzdor</Badge>}{row.blacklisted && <Badge tone="dark">Qora ro‘yxat</Badge>}</div> },
    { label: "Segment", hideOnMobile: true, render: (row) => segmentOf(row, stats.get(row.id)?.orders ?? 0) },
    { label: "Buyurtmalar", align: "right", render: (row) => stats.get(row.id)?.orders ?? 0 },
    { label: "Jami summa", align: "right", render: (row) => <b>{money(stats.get(row.id)?.total ?? 0)}</b> },
    { label: "Oxirgi faollik", hideOnMobile: true, render: (row) => timeAgo(stats.get(row.id)?.last ?? row.updatedAt, now) },
  ];

  const drop = (event: DragEvent, next: Stage) => {
    event.preventDefault();
    const customer = data.customers.find((item) => item.id === dragging);
    setDragging(null);
    if (customer) void moveStage(customer, next);
  };

  return (
    <>
      <PageHeader eyebrow="Mijozlar bilan ishlash" title="Mijozlar CRM" text="Har bir mijoz, savdo bosqichi, qo‘ng‘iroq va vazifa bir joyda."
        actions={<>
          <button className="a-btn" onClick={exportRows} disabled={!rows.length}><FileSpreadsheet size={16} /> Excel</button>
          {can("customers") && <button className="a-btn a-btn-primary" onClick={() => setAdding(true)}><UserPlus size={16} /> Yangi mijoz</button>}
        </>} />
      <div className="a-stats">
        <Stat label="Jami mijozlar" value={data.customers.length} icon={<Users size={17} />} />
        <Stat label="Yangi lidlar" value={data.customers.filter((customer) => customer.stage === "Yangi").length} tone="gold" hint="Birinchi javob kerak" onClick={() => { setStage("Yangi"); setView("list"); }} />
        <Stat label="Muddati o‘tgan vazifalar" value={overdue.length} tone={overdue.length ? "red" : undefined} hint={`${tasks.length} ta ochiq vazifa`} onClick={() => navigate("tasks")} />
        <Stat label="Bronga aylanish" value={closed ? `${Math.round((won / closed) * 100)}%` : "—"} hint="Yopilgan lidlar ichida" />
      </div>
      <Card>
        <Segmented value={view} onChange={setView} options={[{ value: "list", label: "Mijozlar", count: rows.length }, { value: "pipeline", label: "Savdo voronkasi" }]} />
        <>
          <div className="a-filters">
            <SearchBox value={search} onChange={setSearch} placeholder="Ism, telefon, kompaniya" />
            {view === "list" && <Select label="Bosqich" value={stage} onChange={setStage} options={["Barcha bosqichlar", ...stages]} />}
            <Select label="Manba" value={source} onChange={setSource} options={["Barcha manbalar", ...sources]} />
            <Select label="Tur" value={type} onChange={setType} options={["Barcha turlar", "Jismoniy", "Korporativ"]} />
          </div>
          <div className="a-filters"><DateRangeFilter value={range} onChange={setRange} /></div>
        </>
        {view === "list" && (rows.length
          ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} onRow={(row) => openCustomer(row.id)} />
          : <Empty icon={<Users size={24} />} title="Mijoz topilmadi" text="Filtrlarni o‘zgartiring yoki yangi mijoz qo‘shing." action={can("customers") ? <button className="a-btn a-btn-primary" onClick={() => setAdding(true)}><UserPlus size={16} /> Yangi mijoz</button> : undefined} />)}
        {view === "pipeline" && <div className="a-kanban">{stages.map((column) => {
          const items = rows.filter((customer) => customer.stage === column);
          return <div key={column} className="a-kanban-col" onDragOver={(event) => event.preventDefault()} onDrop={(event) => drop(event, column)}>
            <header><Badge tone={stageTone[column]}>{column}</Badge><span>{items.length}</span></header>
            {items.map((customer) => <article key={customer.id} draggable={can("customers")} onDragStart={() => setDragging(customer.id)} onClick={() => openCustomer(customer.id)}>
              <b>{customer.name}</b><small>{customer.phone}</small>
              <div><span>{money(stats.get(customer.id)?.total ?? 0)}</span>
                <select aria-label="Bosqichni o‘zgartirish" value={customer.stage} onClick={(event) => event.stopPropagation()} onChange={(event) => void moveStage(customer, event.target.value as Stage)} disabled={!can("customers")}>{stages.map((item) => <option key={item}>{item}</option>)}</select></div>
            </article>)}
            {!items.length && <p>Bo‘sh</p>}
          </div>;
        })}</div>}
      </Card>
      {adding && <CustomerForm onClose={() => setAdding(false)} onSaved={(id) => { setAdding(false); openCustomer(id); }} />}
      {lost && <ReasonModal title={`${lost.name}: yo‘qotildi`} text="Sabab hisobotlar uchun saqlanadi." label="Yo‘qotish sababi" confirm="Saqlash" onClose={() => setLost(null)}
        onConfirm={async (reason) => { await save("customers", { ...lost, stage: "Yo‘qotildi", lostReason: reason }); setLost(null); notify("Bosqich yangilandi."); }} />}
    </>
  );
}

export function CustomerForm({ customer, onClose, onSaved, withDocs }: { customer?: Customer; onClose: () => void; onSaved?: (id: string) => void; withDocs?: boolean }) {
  const { data, save, notify } = useAdmin();
  const [form, setForm] = useState({
    type: customer?.type ?? "Jismoniy", name: customer?.name ?? "", phone: customer?.phone ?? "", email: customer?.email ?? "", company: customer?.company ?? "",
    source: customer?.source ?? "Telefon", stage: customer?.stage ?? "Yangi", segment: customer?.segment ?? "Oddiy", note: customer?.note ?? "",
    passport: customer?.passport ?? "", passportIssued: customer?.passportIssued ?? "", birthDate: customer?.birthDate ?? "", address: customer?.address ?? "", license: customer?.license ?? "",
  });
  const [docs, setDocs] = useState(Boolean(withDocs || customer?.passport || customer?.license));
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const duplicate = normalizePhone(form.phone).length >= 9 ? data.customers.find((item) => item.id !== customer?.id && normalizePhone(item.phone) === normalizePhone(form.phone)) : undefined;

  const { submit, error, setError, busy } = useSubmit(async () => {
    if (form.name.trim().length < 2) { setError("Mijoz ismini kiriting."); return; }
    if (normalizePhone(form.phone).length < 9) { setError("Telefon raqamini to‘liq kiriting."); return; }
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) { setError("Email manzilini tekshiring."); return; }
    const saved = await save("customers", {
      ...(customer ?? {}), ...form, name: form.name.trim(), phone: form.phone.trim(),
      email: form.email.trim() || undefined, company: form.company.trim() || undefined, note: form.note.trim() || undefined,
      passport: form.passport.trim().toUpperCase() || undefined, passportIssued: form.passportIssued.trim() || undefined, birthDate: form.birthDate || undefined,
      address: form.address.trim() || undefined, license: form.license.trim().toUpperCase() || undefined,
    } as Customer);
    notify(customer ? "Mijoz ma’lumotlari yangilandi." : `${saved.name} CRM’ga qo‘shildi.`);
    if (onSaved) onSaved(saved.id);
    else onClose();
  });

  return (
    <Modal wide title={customer ? "Mijozni tahrirlash" : "Yangi mijoz"} text="Faqat ish uchun kerakli ma’lumotlarni kiriting." onClose={onClose}>
      <form className="a-form a-form-grid" onSubmit={submit}>
        <Field label="Mijoz turi" full>
          <Segmented value={form.type} onChange={(type) => setForm((current) => ({ ...current, type }))} options={[{ value: "Jismoniy", label: "Jismoniy shaxs" }, { value: "Korporativ", label: "Kompaniya" }]} />
        </Field>
        <Field label="Ism familiya"><input autoFocus value={form.name} onChange={set("name")} placeholder="Azizbek Karimov" /></Field>
        <Field label="Telefon"><input type="tel" value={form.phone} onChange={set("phone")} placeholder="+998 90 123 45 67" /></Field>
        {form.type === "Korporativ" && <Field label="Kompaniya nomi" full><input value={form.company} onChange={set("company")} /></Field>}
        <Field label="Email (ixtiyoriy)"><input type="email" value={form.email} onChange={set("email")} placeholder="mijoz@example.uz" /></Field>
        <Field label="Manba"><select value={form.source} onChange={set("source")}>{sources.map((item) => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Bosqich"><select value={form.stage} onChange={set("stage")}>{stages.filter((item) => item !== "Yo‘qotildi" || customer?.stage === item).map((item) => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Segment"><select value={form.segment} onChange={set("segment")}><option>Oddiy</option><option>VIP</option></select></Field>
        <Field label="Izoh" full><textarea rows={3} value={form.note} onChange={set("note")} placeholder="Mijoz xohishlari, kelishuvlar" /></Field>
        {!docs && <button type="button" className="a-link full" onClick={() => setDocs(true)}><IdCard size={15} /> Pasport va guvohnoma (shartnoma uchun)</button>}
        {docs && <>
          <Field label="Pasport seriya va raqami"><input value={form.passport} onChange={set("passport")} placeholder="AA 1234567" /></Field>
          <Field label="Kim va qachon bergan"><input value={form.passportIssued} onChange={set("passportIssued")} placeholder="Chilonzor IIB, 12.03.2019" /></Field>
          <Field label="Tug‘ilgan sana"><input type="date" value={form.birthDate} onChange={set("birthDate")} /></Field>
          <Field label="Haydovchilik guvohnomasi"><input value={form.license} onChange={set("license")} placeholder="AF 1234567" /></Field>
          <Field label="Yashash manzili" full><input value={form.address} onChange={set("address")} placeholder="Shahar, tuman, ko‘cha, uy" /></Field>
        </>}
        {duplicate && <div className="a-warn full">Bu raqam {duplicate.name} kartasida mavjud. Takroriy mijoz yaratilmaydi.</div>}
        <div className="full"><FormFooter error={error} busy={busy} label={customer ? "Saqlash" : "Mijozni qo‘shish"} onCancel={onClose} /></div>
      </form>
    </Modal>
  );
}

export function CustomerDrawer({ id }: { id: string }) {
  const { data, me, can, save, notify, closeCustomer, openOrder, createOrder, now } = useAdmin();
  const stats = useCustomerStats();
  const [editing, setEditing] = useState<false | "all" | "docs">(false);
  const [blocking, setBlocking] = useState(false);
  const [kind, setKind] = useState<Activity["kind"]>("Izoh");
  const [text, setText] = useState("");
  const [due, setDue] = useState(`${dayKey(daysFromNow(1))}T10:00`);
  const customer = data.customers.find((item) => item.id === id);

  const { submit, error, setError, busy } = useSubmit(async () => {
    if (text.trim().length < 2) { setError("Matnni kiriting."); return; }
    await save("activities", { customerId: id, kind, text: text.trim(), author: me.name, dueAt: kind === "Vazifa" && due ? new Date(due).toISOString() : undefined } as Activity);
    setText("");
    notify(kind === "Vazifa" ? "Vazifa qo‘shildi." : "Faoliyat qayd etildi.");
  });

  if (!customer) return null;
  const orders = data.bookings.filter((booking) => booking.customerId === id).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const timeline = data.activities.filter((activity) => activity.customerId === id).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  const stat = stats.get(id);
  const writable = can("customers");

  return (
    <>
      <Drawer title={customer.name} subtitle={<><Badge tone={stageTone[customer.stage]}>{customer.stage}</Badge><span>{segmentOf(customer, stat?.orders ?? 0)} · {customer.source}</span></>} onClose={closeCustomer}
        actions={<>
          {can("bookings") && <button className="a-btn a-btn-primary" onClick={() => { closeCustomer(); createOrder(id); }}><Plus size={16} /> Buyurtma</button>}
          {writable && <button className="a-btn" onClick={() => setEditing("all")}><Pencil size={15} /> Tahrirlash</button>}
          {writable && (customer.blacklisted
            ? <button className="a-btn" onClick={() => { if (window.confirm(`${customer.name} qora ro‘yxatdan chiqarilsinmi?`)) void save("customers", { ...customer, blacklisted: false, blacklistReason: undefined, blacklistedBy: undefined, blacklistedAt: undefined }).then(() => notify("Mijoz qora ro‘yxatdan chiqarildi.")); }}><ShieldCheck size={15} /> Qora ro‘yxatdan chiqarish</button>
            : <button className="a-btn a-btn-danger" onClick={() => setBlocking(true)}><ShieldAlert size={15} /> Qora ro‘yxat</button>)}
        </>}>
        {customer.blacklisted && <div className="a-alert"><ShieldAlert size={18} /><span><b>Qora ro‘yxatda.</b> {customer.blacklistReason}{customer.blacklistedBy ? ` · ${customer.blacklistedBy}, ${formatDate(customer.blacklistedAt)}` : ""}</span></div>}
        <div className="a-quick">
          <a className="a-btn" href={`tel:${customer.phone.replace(/[^\d+]/g, "")}`}><Phone size={15} /> Qo‘ng‘iroq</a>
          <a className="a-btn" href={`https://t.me/+${customer.phone.replace(/\D/g, "")}`} target="_blank" rel="noreferrer"><Send size={15} /> Telegram</a>
          {customer.email && <a className="a-btn" href={`mailto:${customer.email}`}><Mail size={15} /> Email</a>}
        </div>
        <div className="a-mini-stats">
          <div><b>{stat?.orders ?? 0}</b><small>Buyurtma</small></div>
          <div><b>{money(stat?.total ?? 0)}</b><small>Jami summa</small></div>
          <div><b className={(stat?.balance ?? 0) > 0 ? "a-text-red" : ""}>{money(stat?.balance ?? 0)}</b><small>Qoldiq</small></div>
        </div>
        <div className="a-drawer-section">
          <h3><Building2 size={16} /> Ma’lumotlar</h3>
          <Row label="Telefon">{customer.phone}</Row>
          <Row label="Tur">{customer.type}</Row>
          {customer.company && <Row label="Kompaniya">{customer.company}</Row>}
          {customer.email && <Row label="Email">{customer.email}</Row>}
          <Row label="Qo‘shilgan">{formatDate(customer.createdAt)}</Row>
          {customer.lostReason && <Row label="Yo‘qotish sababi">{customer.lostReason}</Row>}
          {customer.note && <Row label="Izoh">{customer.note}</Row>}
          {customer.passport && <Row label="Pasport">{customer.passport}{customer.passportIssued ? ` · ${customer.passportIssued}` : ""}</Row>}
          {customer.birthDate && <Row label="Tug‘ilgan sana">{formatDate(customer.birthDate)}</Row>}
          {customer.license && <Row label="Guvohnoma">{customer.license}</Row>}
          {customer.address && <Row label="Manzil">{customer.address}</Row>}
          {!customer.passport && writable && <button className="a-link" onClick={() => setEditing("docs")}><IdCard size={15} /> Pasport ma’lumotini qo‘shish (shartnoma uchun)</button>}
        </div>
        <div className="a-drawer-section">
          <h3><Star size={16} /> Buyurtmalar</h3>
          {orders.length ? <div className="a-list">{orders.map((order) => <button className="a-list-row a-list-button" key={order.id} onClick={() => { closeCustomer(); openOrder(order.id); }}>
            <span className="a-list-main"><b>{order.id} · {order.car}</b><small>{formatRange(order.startAt, order.endAt)} · {money(order.amount)}</small></span><Badge tone={statusTone[order.status]}>{order.status}</Badge>
          </button>)}</div> : <p className="a-muted">Hali buyurtma yo‘q.</p>}
        </div>
        <div className="a-drawer-section">
          <h3><MessageSquare size={16} /> Faoliyat</h3>
          {writable || can("activities") ? <form className="a-composer" onSubmit={submit}>
            <Segmented value={kind} onChange={setKind} options={(["Izoh", "Qo‘ng‘iroq", "Xabar", "Uchrashuv", "Vazifa"] as const).map((value) => ({ value, label: value }))} />
            <textarea rows={2} aria-label="Faoliyat matni" value={text} onChange={(event) => setText(event.target.value)} placeholder={kind === "Vazifa" ? "Nima qilish kerak?" : "Natijani yozing"} />
            <div>{kind === "Vazifa" && <input type="datetime-local" aria-label="Vazifa muddati" value={due} onChange={(event) => setDue(event.target.value)} />}<button className="a-btn a-btn-primary" disabled={busy}>Qo‘shish</button></div>
            {error && <div className="a-error">{error}</div>}
          </form> : null}
          {timeline.length ? <ol className="a-timeline">{timeline.map((entry) => <li key={entry.id} className={entry.doneAt ? "done" : ""}>
            <b>{entry.kind}: {entry.text}</b>
            <small>{entry.author} · {formatDateTime(entry.createdAt)}{entry.dueAt ? ` · muddat ${formatShortDate(entry.dueAt)}` : ""}{entry.kind === "Vazifa" && !entry.doneAt && entry.dueAt && new Date(entry.dueAt).getTime() < now ? " · kechikkan" : ""}</small>
            {entry.kind === "Vazifa" && !entry.doneAt && <button className="a-link" onClick={() => void save("activities", { ...entry, doneAt: new Date().toISOString() })}>Bajarildi</button>}
          </li>)}</ol> : <p className="a-muted">Hali faoliyat yo‘q.</p>}
        </div>
      </Drawer>
      {editing && <CustomerForm customer={customer} withDocs={editing === "docs"} onClose={() => setEditing(false)} />}
      {blocking && <ReasonModal title={`${customer.name}: qora ro‘yxat`} text="Bu mijoz yangi buyurtma bersa, kabinetda va Telegramda ogohlantirish chiqadi." label="Sabab" confirm="Qora ro‘yxatga qo‘shish" onClose={() => setBlocking(false)}
        onConfirm={async (reason) => { await save("customers", { ...customer, blacklisted: true, blacklistReason: reason, blacklistedBy: me.name, blacklistedAt: new Date().toISOString() }); setBlocking(false); notify("Mijoz qora ro‘yxatga qo‘shildi."); }} />}
    </>
  );
}
