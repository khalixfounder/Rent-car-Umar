import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, CarFront, CheckCircle2, KeyRound, Phone, TimerReset, Undo2, Wallet } from "lucide-react";
import { bookingLedger, dayKey, dayToIso, daysFromNow, depositTimeline, formatDateTime, formatRange, formatShortDate, money, rentalDays, shortWeekdays, unitDetails, zonePrice } from "../lib";
import type { Booking } from "../types";
import { useAdmin } from "./context";
import { DepositForm } from "./Finance";
import { PhotoUploader } from "./Photos";
import { Avatar, Badge, Card, Empty, Field, FormFooter, Modal, MoneyInput, PageHeader, Segmented, Stat, useSubmit, type Tone } from "./ui";

const fuelLevels = ["To‘liq", "3/4", "1/2", "1/4", "Kam"];

const remaining = (end: string | undefined, now: number) => {
  if (!end) return { text: "Muddat kiritilmagan", late: false };
  const diff = new Date(end).getTime() - now;
  const value = Math.abs(diff);
  const label = `${Math.floor(value / 86_400_000)} kun ${Math.floor((value % 86_400_000) / 3_600_000)} soat`;
  return { text: diff >= 0 ? `Qaytarishgacha ${label}` : `${label} kechikdi`, late: diff < 0 };
};

export function RentalsPage() {
  const { data, now, can, openOrder, save, me, company } = useAdmin();
  const [view, setView] = useState<"active" | "returned" | "calendar">("active");
  const [handover, setHandover] = useState<Booking | null>(null);
  const [returning, setReturning] = useState<Booking | null>(null);
  const [extending, setExtending] = useState<Booking | null>(null);
  const active = data.bookings.filter((booking) => booking.status === "Ijarada");
  const upcoming = data.bookings.filter((booking) => booking.status === "Tasdiqlangan").sort((a, b) => (a.startAt ?? "").localeCompare(b.startAt ?? ""));
  const overdue = active.filter((booking) => remaining(booking.endAt, now).late);
  const today = dayKey(new Date());
  const writable = can("bookings");
  const seesMoney = me.read.includes("payments");
  const returned = data.bookings.filter((booking) => booking.status === "Yakunlangan").sort((a, b) => (b.returned?.at ?? b.endAt ?? "").localeCompare(a.returned?.at ?? a.endAt ?? ""));
  const depositsDue = seesMoney ? returned.filter((booking) => bookingLedger(data, booking).depositHeld > 0 && depositTimeline(booking, company, now)?.state !== "wait").length : 0;

  const calledNow = (booking: Booking) => void save("bookings", { ...booking, lastFollowUpAt: new Date().toISOString() });

  return (
    <>
      <PageHeader eyebrow="Ijara operatsiyasi" title="Ijaralar" text="Topshirish, qaytarish, muddat va avtomobillar bandligi." />
      {overdue.length > 0 && <div className="a-alert"><AlertTriangle size={18} /><span><b>{overdue.length} ta ijara muddati o‘tgan.</b> Mijoz bilan bog‘laning. Ijara yopilmaguncha avtomobil band qoladi.</span></div>}
      <div className="a-stats">
        <Stat label="Faol ijaralar" value={active.length} icon={<KeyRound size={17} />} />
        <Stat label="Muddati o‘tgan" value={overdue.length} tone={overdue.length ? "red" : undefined} />
        <Stat label="Bugun topshiriladi" value={upcoming.filter((booking) => booking.startAt && dayKey(booking.startAt) === today).length} tone="gold" />
        <Stat label="Bugun qaytariladi" value={active.filter((booking) => booking.endAt && dayKey(booking.endAt) === today).length} />
      </div>
      <Segmented value={view} onChange={setView} options={[{ value: "active", label: "Ijaralar", count: active.length + upcoming.length }, { value: "returned", label: "Qaytarilganlar", count: depositsDue || undefined }, { value: "calendar", label: "Bandlik jadvali" }]} />
      {view === "calendar" ? <RentalCalendar /> : view === "returned" ? <ReturnedList rows={returned} /> : <>
        <Card title="Faol ijaralar" subtitle="Muddat o‘tsa ham ijara o‘zi yopilmaydi.">
          {active.length ? <div className="a-rentals">{active.map((booking) => {
            const left = remaining(booking.endAt, now);
            return <article key={booking.id} className={left.late ? "late" : ""}>
              <button className="a-person" onClick={() => openOrder(booking.id)}><Avatar name={booking.customer} /><span className="a-cell"><b>{booking.car}</b><small>{booking.customer} · {booking.id}</small></span></button>
              <div className="a-cell"><b className={left.late ? "a-text-red" : ""}>{left.text}</b><small>{formatRange(booking.startAt, booking.endAt)}{booking.lastFollowUpAt ? ` · aloqa ${formatDateTime(booking.lastFollowUpAt)}` : ""}</small></div>
              {writable && <div className="a-actions">
                <a className="a-btn" href={`tel:${booking.phone.replace(/[^\d+]/g, "")}`} onClick={() => calledNow(booking)}><Phone size={15} /> Aloqa</a>
                <button className="a-btn" onClick={() => setExtending(booking)}><TimerReset size={15} /> Uzaytirish</button>
                <button className="a-btn a-btn-primary" onClick={() => setReturning(booking)}><CheckCircle2 size={15} /> Qaytarib olish</button>
              </div>}
            </article>;
          })}</div> : <Empty icon={<CarFront size={24} />} title="Faol ijara yo‘q" text="Tasdiqlangan bron topshirilgach shu yerda ko‘rinadi." />}
        </Card>
        <Card title="Topshirishni kutayotgan bronlar" subtitle="Tasdiqlangan, hali kalit berilmagan.">
          {upcoming.length ? <div className="a-rentals">{upcoming.map((booking) => <article key={booking.id}>
            <button className="a-person" onClick={() => openOrder(booking.id)}><Avatar name={booking.customer} /><span className="a-cell"><b>{booking.car}</b><small>{booking.customer} · {booking.id}</small></span></button>
            <div className="a-cell"><b>{formatRange(booking.startAt, booking.endAt)}</b><small>{rentalDays(booking.startAt, booking.endAt)} kun · {booking.pickup ?? booking.zone ?? ""}</small></div>
            {writable && <div className="a-actions"><button className="a-btn a-btn-primary" onClick={() => setHandover(booking)}><KeyRound size={15} /> Topshirish</button></div>}
          </article>)}</div> : <Empty icon={<CalendarClock size={24} />} title="Kutilayotgan bron yo‘q" />}
        </Card>
      </>}
      {handover && <HandoverForm booking={handover} onClose={() => setHandover(null)} />}
      {returning && <ReturnForm booking={returning} onClose={() => setReturning(null)} />}
      {extending && <ExtendForm booking={extending} onClose={() => setExtending(null)} />}
    </>
  );
}

const depositTone: Record<string, Tone> = { wait: "blue", due: "gold", late: "red" };

function ReturnedList({ rows }: { rows: Booking[] }) {
  const { data, me, can, openOrder, company, now } = useAdmin();
  const [settling, setSettling] = useState<Booking | null>(null);
  const seesMoney = me.read.includes("payments");
  return <Card title="Qaytarilgan avtomobillar" subtitle="Depozit mashina qaytgandan keyin belgilangan muddatda to‘liq yoki qisman qaytariladi.">
    {rows.length ? <div className="a-rentals a-rentals-returned">{rows.map((booking) => {
      const ledger = bookingLedger(data, booking);
      const timeline = depositTimeline(booking, company, now);
      const held = ledger.depositHeld;
      const settled = data.payments.some((payment) => payment.bookingId === booking.id && payment.kind.startsWith("Depozit"));
      const start = booking.handover?.odometer;
      const end = booking.returned?.odometer;
      return <article key={booking.id}>
        <button className="a-person" onClick={() => openOrder(booking.id)}><Avatar name={booking.customer} /><span className="a-cell"><b>{booking.car}</b><small>{booking.customer} · {booking.id}</small></span></button>
        <div className="a-cell"><b>{booking.returned ? formatDateTime(booking.returned.at) : formatShortDate(booking.endAt)}</b><small>{start !== undefined && end !== undefined ? `${end - start} km yurgan` : "Qaytarilgan vaqt"}{booking.returned?.fuel ? ` · yoqilg‘i ${booking.returned.fuel}` : ""}{booking.returned?.note ? ` · ${booking.returned.note}` : ""}</small></div>
        {seesMoney && <div className="a-cell"><b>{held > 0 ? money(held) : "—"}</b><small>{held > 0 && timeline ? `Muddat: ${formatShortDate(timeline.from)} – ${formatShortDate(timeline.to)}` : "Depozit"}</small></div>}
        {seesMoney && <div className="a-actions">
          {held > 0 && timeline && <Badge tone={depositTone[timeline.state]}>{timeline.label}</Badge>}
          {held === 0 && <Badge tone={settled ? "green" : "gray"}>{settled ? "Depozit yopilgan" : "Depozit qayd etilmagan"}</Badge>}
          {held > 0 && can("payments") && <button className="a-btn a-btn-primary" onClick={() => setSettling(booking)}><Wallet size={15} /> Depozitni qaytarish</button>}
        </div>}
      </article>;
    })}</div> : <Empty icon={<Undo2 size={24} />} title="Hali qaytarilgan avtomobil yo‘q" text="Mashina qaytarib olingach shu yerda ko‘rinadi." />}
    {settling && <DepositForm booking={settling} onClose={() => setSettling(null)} />}
  </Card>;
}

function RentalCalendar() {
  const { data, openOrder } = useAdmin();
  const days = useMemo(() => Array.from({ length: 14 }, (_, index) => daysFromNow(index - 1)), []);
  const keys = days.map(dayKey);
  const cars = data.cars.filter((car) => !car.archived);
  const items = data.bookings.filter((booking) => (booking.status === "Tasdiqlangan" || booking.status === "Ijarada") && booking.startAt && booking.endAt);
  return (
    <Card title="Bandlik jadvali" subtitle="Keyingi 2 hafta. Blokni bosib buyurtmani oching.">
      <div className="a-calendar-wrap"><div className="a-calendar" style={{ gridTemplateColumns: `240px repeat(${days.length}, minmax(44px, 1fr))` }}>
        <div className="a-cal-head" />
        {days.map((day) => <div key={day.toISOString()} className={`a-cal-head ${dayKey(day) === dayKey(new Date()) ? "today" : ""}`}><small>{shortWeekdays[day.getDay()]}</small><b>{day.getDate()}</b></div>)}
        {cars.map((car, row) => {
          const line = row + 2;
          const blocks = items.filter((booking) => booking.vehicleId === car.id).flatMap((booking) => {
            const startIndex = keys.findIndex((key) => key >= dayKey(booking.startAt!));
            const endKey = dayKey(booking.endAt!);
            if (endKey < keys[0] || startIndex < 0) return [];
            const lastIndex = keys.reduce((last, key, index) => (key <= endKey ? index : last), 0);
            return [{ booking, startIndex, lastIndex }];
          });
          return [
            <div key={car.id} className="a-cal-car" style={{ gridRow: line }} title={unitDetails(car)}><span><b>{car.name}</b><small>{car.color ?? ""}{car.color && car.plate ? " · " : ""}{car.plate}</small></span></div>,
            ...keys.map((key, column) => <div key={`${car.id}${key}`} className={`a-cal-cell ${car.state === "Servisda" ? "service" : ""}`} style={{ gridRow: line, gridColumn: column + 2 }} />),
            ...blocks.map(({ booking, startIndex, lastIndex }) => <button key={booking.id} className={`a-cal-block ${booking.status === "Ijarada" ? "active" : ""}`} style={{ gridRow: line, gridColumn: `${startIndex + 2} / ${lastIndex + 3}` }} onClick={() => openOrder(booking.id)}>{booking.customer}</button>),
          ];
        })}
      </div></div>
      <div className="a-legend"><span><i className="active" /> Ijarada</span><span><i /> Bron</span><span><i className="service" /> Servisda</span></div>
    </Card>
  );
}

export function HandoverForm({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { data, me, save, notify } = useAdmin();
  const [photos, setPhotos] = useState<string[]>([]);
  const customer = data.customers.find((item) => item.id === booking.customerId);
  const unit = data.cars.find((item) => item.id === booking.vehicleId);
  const [odometer, setOdometer] = useState(unit?.odometer !== undefined ? String(unit.odometer) : "");
  const [fuel, setFuel] = useState("To‘liq");
  const [note, setNote] = useState("");
  const checks = ["Avtomobil toza va tayyor", "Hujjatlar va kalit tekshirildi", "Shartnoma imzolandi", "To‘lov va depozit kelishildi"];
  const [done, setDone] = useState<string[]>([]);
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (done.length < checks.length) { setError("Topshirishdan oldin barcha bandlarni belgilang."); return; }
    await save("bookings", { ...booking, status: "Ijarada", handover: { at: new Date().toISOString(), odometer: odometer ? Number(odometer) : undefined, fuel, note: note.trim() || undefined, by: me.name, photos: photos.length ? photos : undefined } });
    notify("Avtomobil topshirildi, ijara boshlandi.");
    onClose();
  });
  return <Modal title="Avtomobilni topshirish" text={`${booking.car} · ${booking.customer}`} onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <div className="a-checklist full">{checks.map((item) => <label key={item}><input type="checkbox" checked={done.includes(item)} onChange={(event) => setDone((current) => event.target.checked ? [...current, item] : current.filter((value) => value !== item))} /><span>{item}</span></label>)}</div>
      <Field label="Odometr (km)"><MoneyInput value={odometer} onChange={(event) => setOdometer(event.target.value)} /></Field>
      <Field label="Yoqilg‘i"><select value={fuel} onChange={(event) => setFuel(event.target.value)}>{fuelLevels.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Mavjud shikastlar / izoh" full><textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <PhotoUploader value={photos} onChange={setPhotos} onError={setError} />
      {customer?.blacklisted && <div className="a-alert full"><b>Mijoz qora ro‘yxatda.</b> {customer.blacklistReason}</div>}
      <div className="full"><FormFooter error={error} busy={busy} label="Ijarani boshlash" onCancel={onClose} /></div>
    </form>
  </Modal>;
}

const localNow = () => {
  const date = new Date();
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

export function ReturnForm({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { data, me, save, notify, company } = useAdmin();
  const [returnedAt, setReturnedAt] = useState(localNow);
  const [odometer, setOdometer] = useState("");
  const [fuel, setFuel] = useState("To‘liq");
  const [note, setNote] = useState("");
  const [extra, setExtra] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const checks = ["Kalit va hujjatlar qaytarildi", "Avtomobil ko‘zdan kechirildi", "Aksessuarlar joyida"];
  const [done, setDone] = useState<string[]>([]);

  const iso = returnedAt ? new Date(returnedAt).toISOString() : "";
  const car = data.cars.find((item) => item.id === booking.vehicleId);
  const rate = car && !car.currency && booking.zone ? zonePrice(car, booking.zone) : undefined;
  const lateDays = iso && booking.endAt && iso > booking.endAt ? rentalDays(booking.endAt, iso) : 0;
  const suggested = lateDays && rate ? lateDays * rate : 0;
  const preview = iso ? depositTimeline({ ...booking, returned: { at: iso } }, company) : null;
  const held = me.read.includes("payments") ? bookingLedger(data, booking).depositHeld : booking.deposit ?? 0;

  const { submit, error, setError, busy } = useSubmit(async () => {
    if (done.length < checks.length) { setError("Qabul qilishdan oldin barcha bandlarni belgilang."); return; }
    if (!iso || new Date(iso).getTime() > Date.now() + 60_000) { setError("Qaytarilgan vaqt kelajakda bo‘lmasligi kerak."); return; }
    const earliest = booking.handover?.at ?? booking.startAt;
    if (earliest && new Date(iso).getTime() < new Date(earliest).getTime() - 60_000) { setError("Qaytarilgan vaqt topshirilgan vaqtdan oldin bo‘lmasligi kerak."); return; }
    const start = booking.handover?.odometer;
    if (odometer && start !== undefined && Number(odometer) < start) { setError(`Odometr topshirishdagi ${start} km dan kam bo‘lmasligi kerak.`); return; }
    const charge = extra === "" ? suggested : Number(extra);
    if (!Number.isFinite(charge) || charge < 0) { setError("Qo‘shimcha summani tekshiring."); return; }
    await save("bookings", { ...booking, status: "Yakunlangan", amount: booking.amount + charge, returned: { at: iso, odometer: odometer ? Number(odometer) : undefined, fuel, note: note.trim() || undefined, by: me.name, photos: photos.length ? photos : undefined } });
    notify(held > 0 && preview ? `Avtomobil qabul qilindi. Depozit ${formatShortDate(preview.from)} – ${formatShortDate(preview.to)} oralig‘ida qaytariladi.` : "Avtomobil qabul qilindi, ijara yopildi.");
    onClose();
  });

  return <Modal wide title="Avtomobilni qaytarib olish" text={`${booking.car} · ${booking.customer} · ${booking.id}`} onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <div className="a-checklist full">{checks.map((item) => <label key={item}><input type="checkbox" checked={done.includes(item)} onChange={(event) => setDone((current) => event.target.checked ? [...current, item] : current.filter((value) => value !== item))} /><span>{item}</span></label>)}</div>
      <Field label="Qaytarilgan vaqt" hint={booking.endAt ? `Kelishilgan muddat: ${formatDateTime(booking.endAt)}` : undefined} full><input type="datetime-local" value={returnedAt} onChange={(event) => setReturnedAt(event.target.value)} /></Field>
      <Field label="Odometr (km)" hint={booking.handover?.odometer ? `Topshirishda: ${booking.handover.odometer} km` : undefined}><MoneyInput value={odometer} onChange={(event) => setOdometer(event.target.value)} /></Field>
      <Field label="Yoqilg‘i" hint={booking.handover?.fuel ? `Topshirishda: ${booking.handover.fuel}` : undefined}><select value={fuel} onChange={(event) => setFuel(event.target.value)}>{fuelLevels.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Qo‘shimcha summa (so‘m)" hint={lateDays ? `${lateDays} kun kechikdi${suggested ? `. Taklif: ${money(suggested)}` : ""}` : "Kechikish yoki qo‘shimcha xizmat"} full><MoneyInput value={extra === "" ? suggested || "" : extra} onChange={(event) => setExtra(event.target.value)} placeholder="0" /></Field>
      <Field label="Yangi shikastlar / izoh" full><textarea rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></Field>
      <PhotoUploader value={photos} onChange={setPhotos} onError={setError} />
      {held > 0 && preview && <div className="a-note full"><Wallet size={15} /><span>Depozit <b>{money(held)}</b> {formatShortDate(preview.from)} – {formatShortDate(preview.to)} oralig‘ida to‘liq yoki qisman qaytariladi.</span></div>}
      <div className="full"><FormFooter error={error} busy={busy} label="Qabul qilib, ijarani yopish" onCancel={onClose} /></div>
    </form>
  </Modal>;
}

function ExtendForm({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { data, save, notify } = useAdmin();
  const [end, setEnd] = useState(booking.endAt ? dayKey(booking.endAt) : dayKey(daysFromNow(1)));
  const car = data.cars.find((item) => item.id === booking.vehicleId);
  const rate = car && !car.currency && booking.zone ? zonePrice(car, booking.zone) : undefined;
  const newEnd = end ? dayToIso(end) : "";
  const extraDays = booking.endAt && newEnd ? Math.max(0, rentalDays(booking.endAt, newEnd)) : 0;
  const suggested = rate && newEnd > (booking.endAt ?? "") ? rate * extraDays : 0;
  const [extra, setExtra] = useState("");
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (!end || (booking.startAt && newEnd <= booking.startAt)) { setError("Yangi sanani tekshiring."); return; }
    const charge = extra === "" ? suggested : Number(extra);
    if (!Number.isFinite(charge) || charge < 0) { setError("Summani tekshiring."); return; }
    await save("bookings", { ...booking, endAt: newEnd, amount: booking.amount + charge });
    notify("Ijara muddati uzaytirildi.");
    onClose();
  });
  return <Modal title="Muddatni uzaytirish" text={`Hozirgi muddat: ${formatShortDate(booking.endAt)}`} onClose={onClose}>
    <form className="a-form" onSubmit={submit}>
      <Field label="Yangi qaytarish sanasi"><input type="date" value={end} onChange={(event) => setEnd(event.target.value)} /></Field>
      <Field label="Qo‘shimcha summa (so‘m)" hint={suggested ? `Taklif: ${money(suggested)}` : undefined}><MoneyInput value={extra === "" ? suggested || "" : extra} onChange={(event) => setExtra(event.target.value)} placeholder="0" /></Field>
      <FormFooter error={error} busy={busy} label="Saqlash" onCancel={onClose} />
    </form>
  </Modal>;
}
