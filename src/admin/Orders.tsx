import { useMemo, useState } from "react";
import { Ban, CalendarDays, CarFront, CheckCircle2, ClipboardCheck, Clock3, FileSignature, FileSpreadsheet, FileText, KeyRound, Pencil, Phone, Plus, Radio, ShieldAlert, Wallet } from "lucide-react";
import { bookingLedger, bookingStatuses, carPrice, dayKey, dayToIso, daysFromNow, depositTimeline, findConflict, formatDateTime, formatRange, formatShortDate, inRange, money, normalizePhone, rentalDays, timeAgo, unitDetails, zonePrice, zones, type DateRange } from "../lib";
import type { Booking, BookingStatus, Channel, Customer, Loyalty, Zone } from "../types";
import { useAdmin } from "./context";
import { activeFilters, periodLabel, saveExcel } from "./excel";
import { ordersSheet } from "./reports";
import { Avatar, Badge, Card, DataTable, DateRangeFilter, Drawer, Empty, Field, FormFooter, Modal, MoneyInput, PageHeader, ReasonModal, Row, SearchBox, Segmented, Select, Stat, statusTone, useSubmit, type Column } from "./ui";
import { ChargeForm, DebtBox, DebtForm } from "./Debts";
import { DepositForm, PaymentForm } from "./Finance";
import { HandoverForm, ReturnForm } from "./Rentals";
import { PhotoStrip } from "./Photos";
import { ActPrint, ContractPrint } from "./Print";

export function OrdersPage() {
  const { data, live, can, createOrder, openOrder, freshOrders, now, notify, me } = useAdmin();
  const [status, setStatus] = useState<BookingStatus | "all">("all");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<DateRange>({ from: "", to: "" });
  const [dateField, setDateField] = useState<"created" | "rental">("created");
  const [channel, setChannel] = useState("Barcha kanallar");
  const [car, setCar] = useState("Barcha avtomobillar");

  const matching = useMemo(() => {
    const text = search.trim().toLocaleLowerCase("uz");
    const phone = search.replace(/\D/g, "");
    return data.bookings.filter((booking) => {
      if (channel !== "Barcha kanallar" && booking.channel !== channel) return false;
      if (car !== "Barcha avtomobillar" && booking.car !== car) return false;
      const dateOk = dateField === "created"
        ? inRange(booking.createdAt, range)
        : (!range.from && !range.to) || Boolean(booking.startAt && booking.endAt &&
          (!range.to || dayKey(booking.startAt) <= range.to) && (!range.from || dayKey(booking.endAt) >= range.from));
      if (!dateOk) return false;
      if (!text) return true;
      return `${booking.id} ${booking.customer} ${booking.car}`.toLocaleLowerCase("uz").includes(text) || (phone.length > 2 && booking.phone.replace(/\D/g, "").includes(phone));
    }).sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  }, [data.bookings, search, channel, car, range, dateField]);

  const rows = status === "all" ? matching : matching.filter((booking) => booking.status === status);
  const count = (value: BookingStatus) => matching.filter((booking) => booking.status === value).length;
  const sum = rows.filter((booking) => booking.status !== "Bekor qilingan").reduce((total, booking) => total + booking.amount, 0);
  const filtersOn = Boolean(search || range.from || range.to || channel !== "Barcha kanallar" || car !== "Barcha avtomobillar" || status !== "all");
  const reset = () => {
    setSearch(""); setRange({ from: "", to: "" }); setChannel("Barcha kanallar"); setCar("Barcha avtomobillar"); setStatus("all");
  };

  const exportRows = () => void saveExcel("buyurtmalar", [ordersSheet(rows, data, [
    periodLabel(range, dateField === "created" ? "Tushgan sana" : "Ijara sanasi"),
    ...activeFilters([["Holat", status === "all" ? "" : status, ""], ["Kanal", channel, "Barcha kanallar"], ["Avtomobil", car, "Barcha avtomobillar"], ["Qidiruv", search.trim(), ""]]),
  ])], me.name, notify, `${rows.length} ta buyurtma Excel faylga chiqarildi.`);

  const blacklisted = new Set(data.customers.filter((customer) => customer.blacklisted).map((customer) => customer.id));
  const columns: Column<Booking>[] = [
    { label: "Buyurtma", render: (row) => <div className="a-cell"><b>{row.id}</b><small>{timeAgo(row.createdAt, now)}</small></div> },
    { label: "Mijoz", render: (row) => <div className="a-person"><Avatar name={row.customer} /><div className="a-cell"><b>{row.customer}{blacklisted.has(row.customerId ?? "") && <span className="a-black-tag" title="Qora ro‘yxatda">Qora ro‘yxat</span>}</b><small>{row.phone}</small></div></div> },
    { label: "Avtomobil", render: (row) => <div className="a-cell"><b>{row.car}</b><small>{row.zone ?? "Hudud ko‘rsatilmagan"}</small></div> },
    { label: "Ijara sanasi", render: (row) => <div className="a-cell"><b>{formatRange(row.startAt, row.endAt)}</b><small>{row.startAt ? `${rentalDays(row.startAt, row.endAt)} kun` : ""}</small></div> },
    { label: "Summa", align: "right", render: (row) => <b>{row.amount ? money(row.amount) : "Kiritilmagan"}</b> },
    { label: "Holat", render: (row) => <Badge tone={statusTone[row.status]}>{row.status}</Badge> },
    { label: "Kanal", hideOnMobile: true, render: (row) => row.channel },
  ];

  return (
    <>
      <PageHeader eyebrow="Savdo" title="Buyurtmalar" text="Saytdan va operatorlardan kelgan barcha buyurtmalar real vaqtda shu yerda."
        actions={<>
          <span className={`a-live ${live ? "on" : ""}`}><Radio size={15} />{live ? "Jonli" : "Ulanmoqda..."}</span>
          <button className="a-btn" onClick={exportRows} disabled={!rows.length}><FileSpreadsheet size={16} /> Excel</button>
          {can("bookings") && <button className="a-btn a-btn-primary" onClick={() => createOrder()}><Plus size={16} /> Yangi buyurtma</button>}
        </>} />
      <div className="a-stats">
        <Stat label="Topilgan buyurtmalar" value={rows.length} icon={<FileText size={17} />} />
        <Stat label="Yangi so‘rovlar" value={count("Yangi")} hint="Javob kutilmoqda" tone={count("Yangi") ? "gold" : undefined} onClick={() => setStatus("Yangi")} />
        <Stat label="Faol ijaralar" value={count("Ijarada")} onClick={() => setStatus("Ijarada")} />
        <Stat label="Tanlangan summa" value={money(sum)} hint="Bekor qilinganlarsiz" />
      </div>
      <Card>
        <div className="a-filters">
          <DateRangeFilter value={range} onChange={setRange} />
          <Segmented value={dateField} onChange={setDateField} options={[{ value: "created", label: "Tushgan sana" }, { value: "rental", label: "Ijara sanasi" }]} />
        </div>
        <div className="a-filters">
          <SearchBox value={search} onChange={setSearch} placeholder="Raqam, mijoz, telefon yoki avtomobil" />
          <Select label="Kanal" value={channel} onChange={setChannel} options={["Barcha kanallar", "Sayt", "Telefon", "Telegram", "Ofis"]} />
          <Select label="Avtomobil" value={car} onChange={setCar} options={["Barcha avtomobillar", ...new Set(data.bookings.map((booking) => booking.car))]} />
          {filtersOn && <button className="a-link" onClick={reset}>Filtrlarni tozalash</button>}
        </div>
        <Segmented value={status} onChange={setStatus} options={[{ value: "all", label: "Hammasi", count: matching.length }, ...bookingStatuses.map((value) => ({ value, label: value, count: count(value) }))]} />
        {rows.length
          ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} onRow={(row) => openOrder(row.id)} rowClass={(row) => (freshOrders.has(row.id) ? "fresh" : "")} />
          : <Empty icon={<FileText size={24} />} title="Buyurtma topilmadi" text={filtersOn ? "Filtrlarni o‘zgartirib ko‘ring." : "Yangi buyurtma tushishi bilan shu yerda paydo bo‘ladi."} action={filtersOn ? <button className="a-btn" onClick={reset}>Filtrlarni tozalash</button> : undefined} />}
      </Card>
    </>
  );
}

export function OrderForm({ booking, customerId, onClose }: { booking?: Booking; customerId?: string; onClose: () => void }) {
  const { data, save, notify, openOrder } = useAdmin();
  const models = data.models.filter((model) => !model.archived);
  const [selected, setSelected] = useState(booking?.customerId ?? customerId ?? "new");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [modelId, setModelId] = useState(booking?.modelId ?? models[0]?.id ?? "");
  const [vehicleId, setVehicleId] = useState(booking?.vehicleId ?? "");
  const [start, setStart] = useState(booking?.startAt ? dayKey(booking.startAt) : dayKey(daysFromNow(1)));
  const [end, setEnd] = useState(booking?.endAt ? dayKey(booking.endAt) : dayKey(daysFromNow(3)));
  const [zone, setZone] = useState<Zone>(booking?.zone ?? "Toshkent shahri");
  const [channel, setChannel] = useState<Channel>(booking?.channel ?? "Telefon");
  const [pickup, setPickup] = useState(booking?.pickup ?? "");
  const [note, setNote] = useState(booking?.note ?? "");
  const [manualAmount, setManualAmount] = useState(booking ? String(booking.amount) : "");
  const [manualDeposit, setManualDeposit] = useState(booking?.deposit === undefined ? "" : String(booking.deposit));

  const car = models.find((item) => item.id === modelId);
  const units = data.cars.filter((item) => item.modelId === modelId && !item.archived);
  const startIso = dayToIso(start);
  const endIso = dayToIso(end);
  const days = start && end ? rentalDays(startIso, endIso) : 0;
  const rate = car ? zonePrice(car, zone) : undefined;
  const suggested = car && !car.currency && rate ? rate * days : undefined;
  const conflict = vehicleId && start && end && start < end ? findConflict(data.bookings, vehicleId, startIso, endIso, booking?.id) : undefined;
  const chosen = data.customers.find((item) => item.id === selected);
  const loyalty = data.settings.find((item) => item.id === "loyalty") as Loyalty | undefined;
  const finished = chosen ? data.bookings.filter((item) => item.customerId === chosen.id && item.status === "Yakunlangan").length : 0;
  const loyal = Boolean(loyalty?.enabled && chosen && finished >= (loyalty.afterRentals || 1));

  const { submit, error, setError, busy } = useSubmit(async () => {
    if (!car) { setError("Modelni tanlang."); return; }
    if (!start || !end || start >= end) { setError("Qaytarish sanasi olish sanasidan keyin bo‘lishi kerak."); return; }
    const amount = manualAmount === "" ? suggested : Number(manualAmount);
    if (amount === undefined || !Number.isFinite(amount) || amount < 0) { setError("Summani so‘mda kiriting."); return; }
    let customer: Customer | undefined = data.customers.find((item) => item.id === selected);
    if (!customer) {
      if (name.trim().length < 2 || normalizePhone(phone).length < 9) { setError("Mijoz ismi va telefon raqamini kiriting."); return; }
      customer = data.customers.find((item) => normalizePhone(item.phone) === normalizePhone(phone))
        ?? await save("customers", { type: "Jismoniy", name: name.trim(), phone: phone.trim(), source: channel === "Sayt" ? "Sayt" : channel === "Telegram" ? "Telegram" : "Telefon", stage: "Bron" } as Customer);
    }
    const saved = await save("bookings", {
      ...(booking ?? { status: "Yangi" as const }),
      customerId: customer.id, customer: customer.name, phone: customer.phone, car: car.name, modelId: car.id, vehicleId: vehicleId || undefined,
      startAt: startIso, endAt: endIso, zone, channel, pickup: pickup.trim() || undefined, note: note.trim() || undefined,
      amount, deposit: manualDeposit === "" ? car.deposit ?? 0 : Number(manualDeposit),
    } as Booking);
    notify(booking ? "Buyurtma yangilandi." : `Buyurtma ${saved.id} yaratildi.`);
    onClose();
    if (!booking) openOrder(saved.id);
  });

  return (
    <Modal wide title={booking ? `${booking.id} ni tahrirlash` : "Yangi buyurtma"} text="Narx avtomobil, hudud va kunlar soniga qarab avtomatik hisoblanadi." onClose={onClose}>
      <form className="a-form a-form-grid" onSubmit={submit}>
        <Field label="Mijoz" full>
          <select value={selected} onChange={(event) => setSelected(event.target.value)}>
            <option value="new">+ Yangi mijoz</option>
            {data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name} · {customer.phone}</option>)}
          </select>
        </Field>
        {selected === "new" && <>
          <Field label="Ism familiya"><input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Azizbek Karimov" /></Field>
          <Field label="Telefon"><input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+998 90 123 45 67" /></Field>
        </>}
        <Field label="Model" full>
          <select value={modelId} onChange={(event) => { setModelId(event.target.value); setVehicleId(""); setManualAmount(""); setManualDeposit(""); }}>
            {models.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </Field>
        <Field label="Aniq avtomobil" hint="Rang, raqam va yil bo‘yicha tanlang. Keyinroq ham biriktirish mumkin." full>
          <select value={vehicleId} onChange={(event) => setVehicleId(event.target.value)}>
            <option value="">Keyin biriktiriladi</option>
            {units.map((item) => <option key={item.id} value={item.id}>{unitDetails(item)}{item.state === "Servisda" ? " (servisda)" : findConflict(data.bookings, item.id, startIso, endIso, booking?.id) ? " (band)" : ""}</option>)}
          </select>
        </Field>
        <Field label="Olish sanasi"><input type="date" value={start} onChange={(event) => { setStart(event.target.value); setManualAmount(""); }} /></Field>
        <Field label="Qaytarish sanasi"><input type="date" value={end} min={start} onChange={(event) => { setEnd(event.target.value); setManualAmount(""); }} /></Field>
        <Field label="Hudud"><select value={zone} onChange={(event) => { setZone(event.target.value as Zone); setManualAmount(""); }}>{zones.map((item) => <option key={item}>{item}</option>)}</select></Field>
        <Field label="Kanal"><select value={channel} onChange={(event) => setChannel(event.target.value as Channel)}><option>Telefon</option><option>Telegram</option><option>Ofis</option><option>Sayt</option></select></Field>
        <Field label="Summa (so‘m)" hint={car?.currency ? `Tarif ${carPrice(car, rate)} / kun. So‘mda kiriting.` : suggested ? `${days} kun × ${carPrice(car!, rate)}` : "Bu hudud uchun narx kelishiladi"}>
          <MoneyInput value={manualAmount === "" ? suggested ?? "" : manualAmount} onChange={(event) => setManualAmount(event.target.value)} />
        </Field>
        <Field label="Depozit (so‘m)"><MoneyInput value={manualDeposit === "" ? car?.deposit ?? "" : manualDeposit} onChange={(event) => setManualDeposit(event.target.value)} placeholder="0" /></Field>
        <Field label="Olib ketish joyi" full><input value={pickup} onChange={(event) => setPickup(event.target.value)} placeholder="Ofis yoki yetkazish manzili" /></Field>
        <Field label="Izoh" full><textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
        {chosen?.blacklisted && <div className="a-alert full"><ShieldAlert size={18} /><span><b>{chosen.name} qora ro‘yxatda.</b> {chosen.blacklistReason}</span></div>}
        {loyal && !booking && <div className="a-note full"><span>Doimiy mijoz: {finished} ta ijara. Chegirma <b>{loyalty?.percent}%</b>{suggested ? ` = ${money(Math.floor((suggested * (loyalty?.percent ?? 0)) / 100 / 1000) * 1000)}` : ""}. Summani kerak bo‘lsa o‘zgartiring.</span></div>}
        {conflict && <div className="a-warn full">Bu sanalarda {conflict.id} ({conflict.customer}) band qilgan. Bu buyurtmani tasdiqlab bo‘lmaydi.</div>}
        <div className="full"><FormFooter error={error} busy={busy} label={booking ? "Saqlash" : "Buyurtma yaratish"} onCancel={onClose} /></div>
      </form>
    </Modal>
  );
}

export function OrderDrawer({ id }: { id: string }) {
  const { data, me, can, save, notify, closeOrder, openCustomer, canSee, company, now, startAssign } = useAdmin();
  const [panel, setPanel] = useState<"edit" | "cancel" | "pay" | "depositIn" | "handover" | "return" | "deposit" | "charge" | "debt" | "contract" | "act" | null>(null);
  const booking = data.bookings.find((item) => item.id === id);
  if (!booking) return null;
  const ledger = bookingLedger(data, booking);
  const writable = can("bookings");
  const unit = data.cars.find((car) => car.id === booking.vehicleId);
  const open = booking.status !== "Yakunlangan" && booking.status !== "Bekor qilingan";
  const timeline = booking.status === "Yakunlangan" && ledger.depositHeld > 0 ? depositTimeline(booking, company, now) : null;
  const customer = data.customers.find((item) => item.id === booking.customerId);

  const setStatus = async (status: BookingStatus, message: string) => {
    try {
      await save("bookings", { ...booking, status });
      notify(message);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  return (
    <>
      <Drawer title={booking.id} subtitle={<><Badge tone={statusTone[booking.status]}>{booking.status}</Badge><span>{booking.channel} · {formatDateTime(booking.createdAt)}</span></>} onClose={closeOrder}
        actions={writable && open ? <>
          {booking.status === "Yangi" && <button className="a-btn a-btn-primary" onClick={() => (booking.vehicleId ? void setStatus("Tasdiqlangan", "Buyurtma tasdiqlandi.") : startAssign(booking.id, true))}><CheckCircle2 size={16} /> Tasdiqlash</button>}
          {booking.status === "Tasdiqlangan" && <button className="a-btn a-btn-primary" onClick={() => setPanel("handover")}><KeyRound size={16} /> Topshirish</button>}
          {booking.status === "Ijarada" && <button className="a-btn a-btn-primary" onClick={() => setPanel("return")}><KeyRound size={16} /> Qaytarib olish</button>}
          <button className="a-btn" onClick={() => setPanel("edit")}><Pencil size={15} /> Tahrirlash</button>
          {booking.status !== "Ijarada" && <button className="a-btn a-btn-danger" onClick={() => setPanel("cancel")}><Ban size={15} /> Bekor qilish</button>}
        </> : undefined}>
        {customer?.blacklisted && <div className="a-alert"><ShieldAlert size={18} /><span><b>Mijoz qora ro‘yxatda.</b> {customer.blacklistReason}</span></div>}
        <div className="a-drawer-section">
          <div className="a-person a-person-lg"><Avatar name={booking.customer} /><div className="a-cell"><b>{booking.customer}</b><small>{booking.phone}</small></div>
            <a className="a-icon" aria-label="Qo‘ng‘iroq qilish" href={`tel:${booking.phone.replace(/[^\d+]/g, "")}`}><Phone size={16} /></a></div>
          {booking.customerId && canSee("crm") && <button className="a-link" onClick={() => { closeOrder(); openCustomer(booking.customerId!); }}>Mijoz kartasini ochish</button>}
        </div>
        <div className="a-drawer-section">
          <h3><CarFront size={16} /> Ijara</h3>
          {booking.requestedCar && booking.requestedCar !== booking.car && <Row label="So‘ralgan">{booking.requestedCar}</Row>}
          <Row label={booking.vehicleId ? "Berilgan" : "So‘ralgan"}>{booking.car}</Row>
          <Row label="Aniq avtomobil">{unit ? unitDetails(unit) : <span className="a-text-red">Biriktirilmagan</span>}</Row>
          {writable && (booking.status === "Yangi" || booking.status === "Tasdiqlangan") && <button className="a-link" onClick={() => startAssign(booking.id, booking.status === "Yangi" && !booking.vehicleId)}>{unit ? "Boshqa avtomobilga almashtirish" : "Avtomobil biriktirish"}</button>}
          <Row label="Sana">{formatRange(booking.startAt, booking.endAt)}</Row>
          <Row label="Davomiyligi">{booking.startAt ? `${rentalDays(booking.startAt, booking.endAt)} kun` : "—"}</Row>
          <Row label="Hudud">{booking.zone ?? "—"}</Row>
          {booking.pickup && <Row label="Olib ketish joyi">{booking.pickup}</Row>}
          {booking.note && <Row label="Izoh">{booking.note}</Row>}
          {booking.cancelReason && <Row label="Bekor qilish sababi">{booking.cancelReason}</Row>}
          {booking.handover && <Row label="Topshirilgan">{formatDateTime(booking.handover.at)}{booking.handover.odometer ? ` · ${booking.handover.odometer} km` : ""}</Row>}
          <PhotoStrip ids={booking.handover?.photos} />
          {booking.returned && <Row label="Qaytarilgan">{formatDateTime(booking.returned.at)}{booking.returned.odometer ? ` · ${booking.returned.odometer} km` : ""}</Row>}
          <PhotoStrip ids={booking.returned?.photos} />
        </div>
        {booking.status !== "Bekor qilingan" && <div className="a-drawer-section">
          <h3><FileSignature size={16} /> Hujjatlar</h3>
          <div className="a-money-actions">
            <button className="a-btn" onClick={() => setPanel("contract")}><FileSignature size={15} /> Ijara shartnomasi</button>
            <button className="a-btn" onClick={() => setPanel("act")} disabled={!booking.handover}><ClipboardCheck size={15} /> Topshirish dalolatnomasi</button>
          </div>
          {!booking.handover && <small className="a-muted">Dalolatnoma avtomobil topshirilgandan keyin chiqadi.</small>}
        </div>}
        <div className="a-drawer-section">
          <h3><Wallet size={16} /> Hisob</h3>
          {booking.discount ? <>
            <Row label="Narx">{money(booking.grossAmount ?? booking.amount + booking.discount)}</Row>
            <Row label="Chegirma"><span className="a-text-green">−{money(booking.discount)}</span></Row>
            <small className="a-muted">{booking.discountReason}</small>
          </> : null}
          {booking.promoCode && !booking.discount && <Row label="Promo-kod">{booking.promoCode}</Row>}
          <Row label="Ijara summasi">{money(booking.amount)}</Row>
          {me.read.includes("payments") && <>
            {ledger.charges > 0 && <Row label="Jarima va zarar">{money(ledger.charges)}</Row>}
            <Row label="To‘langan">{money(ledger.paid)}</Row>
            <Row label={booking.status === "Yakunlangan" ? "Qarz" : "Qoldiq"}><span className={ledger.balance > 0 ? "a-text-red" : "a-text-green"}>{money(ledger.balance)}</span></Row>
            <Row label="Depozit kerak">{money(booking.deposit ?? 0)}</Row>
            <Row label="Depozit olingan">{money(ledger.depositHeld)}</Row>
            {ledger.depositMissing > 0 && <Row label="Yana olinadi"><span className="a-text-red">{money(ledger.depositMissing)}</span></Row>}
            {timeline && <Row label="Depozit qaytarish muddati">{formatShortDate(timeline.from)} – {formatShortDate(timeline.to)} · {timeline.label}</Row>}
          </>}
          {can("payments") && canSee("finance") && booking.status !== "Yangi" && booking.status !== "Bekor qilingan" && <div className="a-money-actions">
            {timeline && <button className="a-btn a-btn-primary" onClick={() => setPanel("deposit")}><Wallet size={15} /> Depozitni qaytarish</button>}
            <button className="a-btn" onClick={() => setPanel("pay")}><Plus size={15} /> To‘lov qo‘shish</button>
            {ledger.depositMissing > 0 && <button className="a-btn" onClick={() => setPanel("depositIn")}><Plus size={15} /> Depozit qo‘shish</button>}
            <button className="a-btn" onClick={() => setPanel("charge")}><Plus size={15} /> Jarima / zarar</button>
            {ledger.balance > 0 && <button className="a-btn" onClick={() => setPanel("debt")}><Clock3 size={15} /> Qarzga kiritish</button>}
          </div>}
          {me.read.includes("payments") && <DebtBox booking={booking} onEdit={() => setPanel("debt")} />}
        </div>
        <div className="a-drawer-section">
          <h3><CalendarDays size={16} /> Tarix</h3>
          <ol className="a-timeline">{[...(booking.history ?? [])].reverse().map((entry, index) => <li key={index}><b>{entry.text}</b><small>{entry.actor} · {formatDateTime(entry.at)}</small></li>)}</ol>
        </div>
      </Drawer>
      {panel === "edit" && <OrderForm booking={booking} onClose={() => setPanel(null)} />}
      {panel === "pay" && <PaymentForm bookingId={booking.id} onClose={() => setPanel(null)} />}
      {panel === "depositIn" && <PaymentForm bookingId={booking.id} initialKind="Depozit qabul" onClose={() => setPanel(null)} />}
      {panel === "charge" && <ChargeForm booking={booking} onClose={() => setPanel(null)} />}
      {panel === "debt" && <DebtForm booking={booking} onClose={() => setPanel(null)} />}
      {panel === "handover" && <HandoverForm booking={booking} onClose={() => setPanel(null)} />}
      {panel === "return" && <ReturnForm booking={booking} onClose={() => setPanel(null)} />}
      {panel === "deposit" && <DepositForm booking={booking} onClose={() => setPanel(null)} />}
      {panel === "contract" && <ContractPrint booking={booking} onClose={() => setPanel(null)} />}
      {panel === "act" && <ActPrint booking={booking} onClose={() => setPanel(null)} />}
      {panel === "cancel" && <ReasonModal title={`${booking.id} ni bekor qilish`} text="Sabab buyurtma tarixida saqlanadi." label="Bekor qilish sababi" confirm="Bekor qilish" onClose={() => setPanel(null)}
        onConfirm={async (reason) => { await save("bookings", { ...booking, status: "Bekor qilingan", cancelReason: reason }); notify("Buyurtma bekor qilindi."); setPanel(null); }} />}
    </>
  );
}
