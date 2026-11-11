import { useEffect, useMemo, useState } from "react";
import { ArrowDownRight, Bell, CalendarDays, CarFront, Check, CircleAlert, CircleHelp, Command, ExternalLink, FileText, Globe, LayoutDashboard, ListChecks, LogOut, Menu, Radio, Search, Settings, ShieldCheck, UserRound, Users, Wallet, X } from "lucide-react";
import { contact, pageLabels } from "../data";
import { bookingLedger, carAlerts, depositTimeline, money, timeAgo } from "../lib";
import type { PageKey } from "../types";
import { useAdmin } from "./context";
import { CrmPage, CustomerDrawer } from "./Crm";
import { DashboardPage } from "./Dashboard";
import { debtRows } from "./Debts";
import { ExpensesPage } from "./Expenses";
import { FinancePage } from "./Finance";
import { FleetPage } from "./Fleet";
import { HrPage } from "./Hr";
import { OrderDrawer, OrderForm, OrdersPage } from "./Orders";
import { RentalsPage } from "./Rentals";
import { SettingsPage } from "./Settings";
import { SitePage } from "./Site";
import { TasksPage } from "./Tasks";
import { Avatar, Empty } from "./ui";
import { UsersPage } from "./Users";

const icons = { overview: LayoutDashboard, site: Globe, orders: FileText, fleet: CarFront, rentals: CalendarDays, crm: Users, tasks: ListChecks, finance: Wallet, expenses: ArrowDownRight, hr: UserRound, users: ShieldCheck, settings: Settings };
const groups: { title: string; pages: PageKey[] }[] = [
  { title: "Ish stoli", pages: ["overview", "orders", "fleet"] },
  { title: "Biznes", pages: ["rentals", "crm", "tasks", "finance", "expenses", "hr"] },
  { title: "Veb-sayt", pages: ["site"] },
  { title: "Tizim", pages: ["users", "settings"] },
];

const pageViews: Record<PageKey, () => React.JSX.Element> = {
  overview: DashboardPage, site: SitePage, orders: OrdersPage, fleet: FleetPage, rentals: RentalsPage, crm: CrmPage, tasks: TasksPage, finance: FinancePage, expenses: ExpensesPage, hr: HrPage, users: UsersPage, settings: SettingsPage,
};

export function AdminShell() {
  const { me, page, navigate, canSee, data, live, loading, now, toasts, orderId, customerId, orderForm, closeOrderForm, logout, company } = useAdmin();
  const [menu, setMenu] = useState(false);
  const [palette, setPalette] = useState(false);
  const [bell, setBell] = useState(false);
  const newCount = data.bookings.filter((booking) => booking.status === "Yangi").length;
  const lateTasks = data.activities.filter((task) => task.kind === "Vazifa" && !task.doneAt && task.dueAt && new Date(task.dueAt).getTime() < now).length;
  const allowed = canSee(page);
  const fallback = (["overview", "fleet", "crm", "finance", "expenses", "hr", "site", "settings"] as PageKey[]).find(canSee);
  useEffect(() => { if (!loading && !allowed && fallback) navigate(fallback); }, [loading, allowed, fallback, navigate]);

  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPalette(true);
      }
    };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const View = pageViews[page];
  const go = (target: PageKey) => { navigate(target); setMenu(false); };

  return (
    <div className="a-shell">
      {menu && <button className="a-scrim" aria-label="Menyuni yopish" onClick={() => setMenu(false)} />}
      <aside className={`a-side ${menu ? "open" : ""}`}>
        <a className="a-brand" href="#/kabinet/overview"><img src="/Images/Umar%20Rent%20Car%20-%20Logo.svg" alt="Umar Rent Car" /></a>
        <nav aria-label="Asosiy navigatsiya">{groups.map((group) => {
          const items = group.pages.filter(canSee);
          if (!items.length) return null;
          return <div key={group.title}><span className="a-nav-title">{group.title}</span>{items.map((key) => {
            const Icon = icons[key];
            return <button key={key} className={page === key ? "active" : ""} aria-current={page === key ? "page" : undefined} onClick={() => go(key)}>
              <Icon size={18} strokeWidth={1.8} /><span>{pageLabels[key]}</span>{key === "orders" && newCount > 0 && <em>{newCount}</em>}{key === "tasks" && lateTasks > 0 && <em className="late">{lateTasks}</em>}
            </button>;
          })}</div>;
        })}</nav>
        <div className="a-side-foot">
          <div className="a-help"><CircleHelp size={17} /><span><a href={`tel:${contact.phone}`}><b>{company?.phone || contact.phoneLabel}</b></a><a href={contact.telegramUrl} target="_blank" rel="noreferrer"><small>{company?.telegram || contact.telegram}</small></a></span></div>
          <button className="a-profile" aria-label="Tizimdan chiqish" onClick={logout}><Avatar name={me.name} /><span><b>{me.name}</b><small>{me.role}</small></span><LogOut size={17} /></button>
        </div>
      </aside>
      <div className="a-main">
        <header className="a-top">
          <button className="a-icon a-menu" aria-label="Menyuni ochish" onClick={() => setMenu(true)}><Menu size={20} /></button>
          <button className="a-palette-open" onClick={() => setPalette(true)}><Search size={16} /><span>Qidirish...</span><kbd><Command size={11} /> K</kbd></button>
          <div className="a-top-actions">
            <span className={`a-live ${live ? "on" : ""}`} title={live ? "Jonli ulangan" : "Qayta ulanmoqda"}><Radio size={15} /><span>{live ? "Jonli" : "Ulanmoqda..."}</span></span>
            <Notifications open={bell} setOpen={setBell} />
            <a className="a-btn a-site-link" href="#" onClick={() => window.scrollTo(0, 0)}><ExternalLink size={15} /> <span>Sayt</span></a>
          </div>
        </header>
        <main className="a-content">
          {loading ? <div className="a-skeleton"><i /><i /><i /><i /></div> : allowed ? <View /> : <Empty title="Bu bo‘limga ruxsatingiz yo‘q" />}
        </main>
      </div>
      {orderId && <OrderDrawer id={orderId} />}
      {customerId && <CustomerDrawer id={customerId} />}
      {orderForm && <OrderForm customerId={orderForm.customerId} onClose={closeOrderForm} />}
      {palette && <Palette onClose={() => setPalette(false)} />}
      <div className="a-toasts" aria-live="polite">{toasts.map((toast) => <div key={toast.id} className={`a-toast ${toast.tone}`}>{toast.tone === "error" ? <CircleAlert size={17} /> : toast.tone === "live" ? <Bell size={17} /> : <Check size={17} />}<span>{toast.text}</span></div>)}</div>
    </div>
  );
}

function Notifications({ open, setOpen }: { open: boolean; setOpen: (open: boolean) => void }) {
  const { data, now, openOrder, openCustomer, navigate, canSee, company } = useAdmin();
  const items = useMemo(() => {
    const list: { key: string; title: string; text: string; onClick: () => void }[] = [];
    data.bookings.filter((booking) => booking.status === "Ijarada" && booking.endAt && new Date(booking.endAt).getTime() < now)
      .forEach((booking) => list.push({ key: `late${booking.id}`, title: "Muddati o‘tgan ijara", text: `${booking.car} · ${booking.customer}`, onClick: () => openOrder(booking.id) }));
    data.bookings.filter((booking) => booking.status === "Yangi")
      .forEach((booking) => list.push({ key: `new${booking.id}`, title: "Yangi buyurtma", text: `${booking.customer} · ${timeAgo(booking.createdAt, now)}`, onClick: () => openOrder(booking.id) }));
    data.activities.filter((task) => task.kind === "Vazifa" && !task.doneAt && task.dueAt && new Date(task.dueAt).getTime() < now)
      .forEach((task) => list.push({ key: task.id, title: "Kechikkan vazifa", text: task.text, onClick: () => navigate("tasks") }));
    data.bookings.filter((booking) => booking.status === "Yakunlangan" && bookingLedger(data, booking).depositHeld > 0).forEach((booking) => {
      const timeline = depositTimeline(booking, company, now);
      if (timeline && timeline.state !== "wait") list.push({ key: `dep${booking.id}`, title: timeline.state === "late" ? "Depozit muddati o‘tgan" : "Depozit qaytarish vaqti keldi", text: `${booking.customer} · ${booking.id}`, onClick: () => openOrder(booking.id) });
    });
    debtRows(data, now).filter((row) => row.timing && row.timing.state !== "wait").forEach((row) => list.push({
      key: `debt${row.booking.id}`, title: row.timing?.state === "late" ? "Qarz muddati o‘tdi" : "Qarz muddati yaqin",
      text: `${row.booking.customer} · ${money(row.balance)}${row.debt?.consequence ? ` · ${row.debt.consequence}` : ""}`, onClick: () => openOrder(row.booking.id),
    }));
    data.debts.filter((debt) => debt.collateral && !debt.collateral.returnedAt).forEach((debt) => {
      const booking = data.bookings.find((item) => item.id === debt.bookingId);
      if (booking && bookingLedger(data, booking).balance === 0) list.push({ key: `doc${debt.id}`, title: "Hujjatni qaytaring", text: `${booking.customer}: qarz yopildi, ${debt.collateral?.type} qaytarilmagan`, onClick: () => openOrder(booking.id) });
    });
    if (canSee("fleet")) data.cars.filter((car) => !car.archived).forEach((car) => carAlerts(car, now).forEach((alert) => list.push({
      key: `car${car.id}${alert.label}`, title: alert.level === "late" ? "Avtomobil: muddat o‘tgan" : "Avtomobil: muddat yaqin", text: `${car.name}${car.plate ? ` (${car.plate})` : ""}: ${alert.label}`, onClick: () => navigate("fleet"),
    })));
    const expenses = data.expenses.filter((expense) => expense.status === "Loyiha").length;
    if (expenses && canSee("expenses")) list.push({ key: "expenses", title: "Xarajat tasdiq kutmoqda", text: `${expenses} ta yozuv`, onClick: () => navigate("expenses") });
    const leaves = data.leaves.filter((leave) => leave.status === "Kutilmoqda").length;
    if (leaves && canSee("hr")) list.push({ key: "leaves", title: "Ta’til so‘rovi", text: `${leaves} ta so‘rov`, onClick: () => navigate("hr") });
    return list;
  }, [data, now, openOrder, openCustomer, navigate, canSee, company]);
  return <div className="a-bell">
    <button className="a-icon" aria-label="Bildirishnomalar" aria-expanded={open} onClick={() => setOpen(!open)}><Bell size={18} />{items.length > 0 && <em>{items.length}</em>}</button>
    {open && <div className="a-popover"><h3>Bildirishnomalar</h3>{items.length ? items.slice(0, 8).map((item) => <button key={item.key} onClick={() => { setOpen(false); item.onClick(); }}><b>{item.title}</b><small>{item.text}</small></button>) : <p className="a-muted">Yangi bildirishnoma yo‘q.</p>}</div>}
  </div>;
}

function Palette({ onClose }: { onClose: () => void }) {
  const { data, navigate, openOrder, openCustomer, canSee } = useAdmin();
  const [query, setQuery] = useState("");
  const text = query.trim().toLocaleLowerCase("uz");
  const digits = query.replace(/\D/g, "");
  const has = (value: string, phone?: string) => value.toLocaleLowerCase("uz").includes(text) || Boolean(phone && digits.length > 2 && phone.replace(/\D/g, "").includes(digits));
  const results = !text ? (Object.keys(pageLabels) as PageKey[]).filter(canSee).map((key) => ({ key, group: "Bo‘lim", title: pageLabels[key], text: "", run: () => navigate(key) })) : [
    ...data.bookings.filter((item) => has(`${item.id} ${item.customer} ${item.car}`, item.phone)).slice(0, 5).map((item) => ({ key: item.id, group: "Buyurtma", title: `${item.id} · ${item.customer}`, text: item.car, run: () => openOrder(item.id) })),
    ...data.customers.filter((item) => has(item.name, item.phone)).slice(0, 5).map((item) => ({ key: item.id, group: "Mijoz", title: item.name, text: item.phone, run: () => openCustomer(item.id) })),
    ...data.cars.filter((item) => has(`${item.name} ${item.plate} ${item.color ?? ""}`)).slice(0, 5).map((item) => ({ key: item.id, group: "Avtomobil", title: item.name, text: [item.color, item.plate].filter(Boolean).join(" · "), run: () => navigate("fleet") })),
    ...data.employees.filter((item) => has(`${item.name} ${item.position}`, item.phone)).slice(0, 3).map((item) => ({ key: item.id, group: "Xodim", title: item.name, text: item.position, run: () => navigate("hr") })),
  ];
  const run = (index: number) => {
    const item = results[index];
    if (!item) return;
    onClose();
    item.run();
  };
  return <div className="a-overlay a-overlay-top" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="a-palette" role="dialog" aria-modal="true" aria-label="Qidiruv">
      <label><Search size={18} /><input autoFocus aria-label="Qidiruv" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") run(0); if (event.key === "Escape") onClose(); }} placeholder="Buyurtma, mijoz, avtomobil yoki xodim" /><button className="a-icon" aria-label="Yopish" onClick={onClose}><X size={16} /></button></label>
      <div>{results.length ? results.map((item, index) => <button key={`${item.group}${item.key}`} onClick={() => run(index)}><small>{item.group}</small><b>{item.title}</b><span>{item.text}</span></button>) : <p className="a-muted">Hech narsa topilmadi.</p>}</div>
    </section>
  </div>;
}
