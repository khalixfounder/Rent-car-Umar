import { useMemo, useState } from "react";
import { AlertTriangle, ArrowRight, CalendarCheck, CarFront, FileSpreadsheet, FileText, Gauge, KeyRound, Plus, Radio, Wallet } from "lucide-react";
import { bookingLedger, compactMoney, dayKey, daysFromNow, depositTimeline, formatRange, inRange, livePayments, longToday, money, rangePresets, revenueEffect, shortWeekdays, timeAgo, type DateRange } from "../lib";
import { useAdmin } from "./context";
import { debtRows } from "./Debts";
import { saveExcel } from "./excel";
import { fullReport } from "./reports";
import { Avatar, Badge, Card, DateRangeFilter, Empty, PageHeader, Stat, statusTone } from "./ui";

export function DashboardPage() {
  const { data, me, live, now, navigate, canSee, can, createOrder, openOrder, freshOrders, company, notify } = useAdmin();
  const [range, setRange] = useState<DateRange>(rangePresets[1].range());
  const seesMoney = me.read.includes("payments");

  const payments = useMemo(() => livePayments(data.payments), [data.payments]);
  const revenue = payments.filter((payment) => inRange(payment.createdAt, range)).reduce((sum, payment) => sum + revenueEffect(payment), 0);
  const orders = data.bookings.filter((booking) => inRange(booking.createdAt, range));
  const newOrders = data.bookings.filter((booking) => booking.status === "Yangi");
  const cars = data.cars.filter((car) => !car.archived);
  const rented = cars.filter((car) => data.bookings.some((booking) => booking.vehicleId === car.id && booking.status === "Ijarada"));
  const service = cars.filter((car) => car.state === "Servisda" && !rented.includes(car));
  const reserved = cars.filter((car) => !rented.includes(car) && !service.includes(car) && data.bookings.some((booking) => booking.vehicleId === car.id && booking.status === "Tasdiqlangan"));
  const free = cars.length - rented.length - service.length - reserved.length;
  const load = cars.length ? Math.round((rented.length / cars.length) * 100) : 0;
  const open = data.bookings.filter((booking) => booking.status !== "Yangi" && booking.status !== "Bekor qilingan");
  const balance = open.reduce((sum, booking) => sum + Math.max(0, bookingLedger(data, booking).balance), 0);

  const week = Array.from({ length: 7 }, (_, index) => daysFromNow(index - 6));
  const daily = week.map((day) => payments.filter((payment) => dayKey(payment.createdAt ?? "") === dayKey(day)).reduce((sum, payment) => sum + revenueEffect(payment), 0));
  const peak = Math.max(...daily, 1);

  const today = dayKey(new Date());
  const overdue = data.bookings.filter((booking) => booking.status === "Ijarada" && booking.endAt && new Date(booking.endAt).getTime() < now);
  const pickups = data.bookings.filter((booking) => booking.status === "Tasdiqlangan" && booking.startAt && dayKey(booking.startAt) <= today);
  const returns = data.bookings.filter((booking) => booking.status === "Ijarada" && booking.endAt && dayKey(booking.endAt) === today);
  const depositsDue = data.bookings.filter((booking) => booking.status === "Yakunlangan" && bookingLedger(data, booking).depositHeld > 0 && depositTimeline(booking, company, now)?.state !== "wait");
  const agenda = [
    ...overdue.map((booking) => ({ booking, tone: "red" as const, label: "Muddati o‘tgan", icon: <AlertTriangle size={16} /> })),
    ...debtRows(data, now).filter((row) => row.timing && row.timing.state !== "wait").map((row) => ({ booking: row.booking, tone: "red" as const, label: row.timing?.state === "late" ? "Qarz muddati o‘tgan" : "Qarz muddati yaqin", icon: <Wallet size={16} /> })),
    ...depositsDue.map((booking) => ({ booking, tone: "gold" as const, label: "Depozit qaytarish", icon: <Wallet size={16} /> })),
    ...newOrders.map((booking) => ({ booking, tone: "gold" as const, label: "Javob kutmoqda", icon: <FileText size={16} /> })),
    ...pickups.map((booking) => ({ booking, tone: "green" as const, label: "Topshirish", icon: <KeyRound size={16} /> })),
    ...returns.filter((booking) => !overdue.includes(booking)).map((booking) => ({ booking, tone: "blue" as const, label: "Qaytarish", icon: <CalendarCheck size={16} /> })),
  ].slice(0, 6);
  const feed = [...data.bookings].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? "")).slice(0, 6);
  const share = (count: number) => `${cars.length ? (count / cars.length) * 100 : 0}%`;

  return (
    <>
      <PageHeader eyebrow={longToday()} title={`Xush kelibsiz, ${me.name.split(" ")[0]}`} text="Bugungi biznes holati."
        actions={<>
          <button className="a-btn" onClick={() => void saveExcel("toliq-hisobot", fullReport(data, me, now, company), me.name, notify, "To‘liq hisobot Excel faylga chiqarildi.")}><FileSpreadsheet size={16} /> To‘liq hisobot</button>
          {can("bookings") && <button className="a-btn a-btn-primary" onClick={() => createOrder()}><Plus size={16} /> Yangi buyurtma</button>}
        </>} />
      <Card className="a-card-slim"><div className="a-filters"><DateRangeFilter value={range} onChange={setRange} /></div></Card>
      <div className="a-stats">
        {seesMoney && <Stat label="Tushum" value={money(revenue)} hint="Qabul qilingan to‘lovlar" icon={<Wallet size={17} />} tone="gold" onClick={canSee("finance") ? () => navigate("finance") : undefined} />}
        <Stat label="Buyurtmalar" value={orders.length} hint={`${newOrders.length} tasi javob kutmoqda`} icon={<FileText size={17} />} onClick={() => navigate("orders")} />
        <Stat label="Faol ijaralar" value={rented.length} hint={overdue.length ? `${overdue.length} tasi kechikkan` : "Hammasi vaqtida"} icon={<KeyRound size={17} />} tone={overdue.length ? "red" : undefined} onClick={canSee("rentals") ? () => navigate("rentals") : undefined} />
        <Stat label="Avtopark bandligi" value={`${load}%`} hint={`${rented.length} / ${cars.length} avtomobil`} icon={<Gauge size={17} />} onClick={() => navigate("fleet")} />
      </div>
      <div className="a-grid-2">
        {seesMoney ? <Card title="Haftalik tushum" subtitle={`Ochiq qoldiq: ${money(balance)}`}>
          {daily.some(Boolean) ? <div className="a-bars">{daily.map((value, index) => <div key={index} className={index === 6 ? "today" : ""}><span>{value ? compactMoney(value) : ""}</span><i style={{ height: `${Math.max(3, (Math.max(value, 0) / peak) * 100)}%` }} /><small>{shortWeekdays[week[index].getDay()]}</small></div>)}</div>
            : <Empty icon={<Wallet size={22} />} title="Bu hafta to‘lov qayd etilmagan" />}
        </Card> : <Card title="Avtopark" subtitle={`${free} ta avtomobil bo‘sh`}><p className="a-muted">Moliya ma’lumotlari sizning rolingizda ko‘rinmaydi.</p></Card>}
        <Card title="Bugungi ishlar" subtitle="Avval e’tibor kerak bo‘lganlari">
          {agenda.length ? <div className="a-list">{agenda.map(({ booking, tone, label, icon }) => <button className="a-list-row a-list-button" key={`${label}${booking.id}`} onClick={() => openOrder(booking.id)}>
            <span className={`a-dot-icon a-dot-${tone}`}>{icon}</span><span className="a-list-main"><b>{label}: {booking.car}</b><small>{booking.customer} · {booking.id}</small></span><ArrowRight size={15} />
          </button>)}</div> : <Empty icon={<CalendarCheck size={22} />} title="Hozircha ish yo‘q" text="Hammasi nazoratda." />}
        </Card>
      </div>
      <div className="a-grid-2">
        <Card title="Jonli buyurtmalar" subtitle="Yangi buyurtma tushishi bilan shu yerda chiqadi" actions={<span className={`a-live ${live ? "on" : ""}`}><Radio size={15} />{live ? "Jonli" : "Ulanmoqda..."}</span>}>
          {feed.length ? <div className="a-list">{feed.map((booking) => <button className={`a-list-row a-list-button ${freshOrders.has(booking.id) ? "fresh" : ""}`} key={booking.id} onClick={() => openOrder(booking.id)}>
            <Avatar name={booking.customer} /><span className="a-list-main"><b>{booking.customer} · {booking.car}</b><small>{booking.id} · {formatRange(booking.startAt, booking.endAt)} · {timeAgo(booking.createdAt, now)}</small></span><Badge tone={statusTone[booking.status]}>{booking.status}</Badge>
          </button>)}</div> : <Empty icon={<FileText size={22} />} title="Hali buyurtma yo‘q" />}
          <button className="a-link" onClick={() => navigate("orders")}>Barcha buyurtmalar <ArrowRight size={14} /></button>
        </Card>
        <Card title="Avtopark holati" subtitle={`Jami ${cars.length} ta avtomobil`} actions={<button className="a-link" onClick={() => navigate("fleet")}>Ochish <ArrowRight size={14} /></button>}>
          <div className="a-fleet-bar"><i className="rented" style={{ width: share(rented.length) }} /><i className="reserved" style={{ width: share(reserved.length) }} /><i className="free" style={{ width: share(free) }} /><i className="service" style={{ width: share(service.length) }} /></div>
          <div className="a-fleet-legend">
            <div><i className="rented" /><span>Ijarada</span><b>{rented.length}</b></div>
            <div><i className="reserved" /><span>Band</span><b>{reserved.length}</b></div>
            <div><i className="free" /><span>Bo‘sh</span><b>{free}</b></div>
            <div><i className="service" /><span>Servisda</span><b>{service.length}</b></div>
          </div>
          <div className="a-note"><CarFront size={15} /> Bandlik ijaradagi avtomobillar bo‘yicha hisoblanadi.</div>
        </Card>
      </div>
    </>
  );
}
