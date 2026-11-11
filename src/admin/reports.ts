import { bookingLedger, carAlerts, carDocs, carProfit, dayKey, depositEffect, depositTimeline, livePayments, rentalDays, revenueEffect, zones } from "../lib";
import type { Activity, Booking, Car, Company, Customer, Employee, Expense, Leave, Me, Model, Payment } from "../types";
import type { AdminData } from "./context";
import { customerStats, segmentOf } from "./Crm";
import { debtRows } from "./Debts";
import type { XSheet, XValue } from "./excel";
import { carStatus, openBooking } from "./Fleet";
import { states, taskState, timeText } from "./Tasks";
import { statusTone, type Tone } from "./ui";

const badge = (value: string | undefined, tone?: Tone): XValue => (value ? { value, tone: tone ?? statusTone[value] ?? "gray" } : null);
const stageTone: Record<string, Tone> = { Yangi: "gold", Aloqada: "blue", Kvalifikatsiya: "blue", Taklif: "blue", Bron: "green", "Yo‘qotildi": "red" };
const price = (value: number | undefined, item: { currency?: "USD" }): XValue => ({ value, type: item.currency === "USD" ? "usd" : "money" });
const shortDay = (iso: string) => { const date = new Date(iso); return `${String(date.getDate()).padStart(2, "0")}.${String(date.getMonth() + 1).padStart(2, "0")}.${date.getFullYear()}`; };
const billable = (booking: Booking) => booking.status !== "Yangi" && booking.status !== "Bekor qilingan";

export function ordersSheet(bookings: Booking[], data: AdminData, filters: string[] = []): XSheet {
  return {
    name: "Buyurtmalar", title: "Buyurtmalar hisoboti", filters,
    columns: [
      { header: "Raqam" }, { header: "Tushgan sana", type: "datetime" }, { header: "Mijoz" }, { header: "Telefon", type: "phone" },
      { header: "Avtomobil" }, { header: "Davlat raqami" }, { header: "Olib ketish", type: "datetime" }, { header: "Qaytarish", type: "datetime" },
      { header: "Kun", type: "number", total: true }, { header: "Hudud" }, { header: "Kanal" }, { header: "Holat", type: "status" },
      { header: "Ijara summasi", type: "money", total: true }, { header: "Chegirma", type: "money", total: true }, { header: "Jarima va zarar", type: "money", total: true },
      { header: "To‘langan", type: "money", total: true }, { header: "Qoldiq", type: "money", total: true }, { header: "Depozit (ushlab turilgan)", type: "money", total: true },
      { header: "Chegirma sababi", width: 30 },
    ],
    rows: bookings.map((booking) => {
      const ledger = bookingLedger(data, booking);
      const counted = booking.status !== "Bekor qilingan";
      const owes = billable(booking);
      return [
        booking.id, booking.createdAt, booking.customer, booking.phone, booking.car,
        data.units.find((unit) => unit.id === booking.vehicleId)?.plate || null,
        booking.startAt, booking.endAt, booking.startAt && booking.endAt ? rentalDays(booking.startAt, booking.endAt) : null,
        booking.zone, booking.channel, badge(booking.status),
        counted ? booking.amount : null, counted ? booking.discount || null : null, owes ? ledger.charges : null, owes ? ledger.paid : null, owes ? ledger.balance : null, ledger.depositHeld || null,
        booking.discountReason ?? booking.promoCode,
      ];
    }),
  };
}

export function customersSheet(customers: Customer[], data: AdminData, filters: string[] = []): XSheet {
  const stats = customerStats(data);
  return {
    name: "Mijozlar", title: "Mijozlar bazasi (CRM)", filters,
    columns: [
      { header: "Ism" }, { header: "Telefon", type: "phone" }, { header: "Turi" }, { header: "Kompaniya" }, { header: "Email" },
      { header: "Manba" }, { header: "Bosqich", type: "status" }, { header: "Segment", type: "status" },
      { header: "Buyurtmalar", type: "number", total: true }, { header: "Jami summa", type: "money", total: true }, { header: "Qarz", type: "money", total: true },
      { header: "Oxirgi buyurtma", type: "date" }, { header: "Qo‘shilgan", type: "date" }, { header: "Pasport" }, { header: "Guvohnoma" }, { header: "Qora ro‘yxat", type: "status" }, { header: "Izoh", width: 36 },
    ],
    rows: customers.map((customer) => {
      const stat = stats.get(customer.id);
      const segment = segmentOf(customer, stat?.orders ?? 0);
      return [
        customer.name, customer.phone, customer.type, customer.company, customer.email, customer.source,
        badge(customer.stage, stageTone[customer.stage]), badge(segment, segment === "VIP" ? "dark" : segment === "Potensial" ? "gray" : "green"),
        stat?.orders ?? 0, stat?.total ?? 0, stat?.debt || null, stat?.last, customer.createdAt, customer.passport, customer.license,
        customer.blacklisted ? badge(`Ha${customer.blacklistReason ? `: ${customer.blacklistReason}` : ""}`, "dark") : null,
        [customer.note, customer.lostReason && `Sabab: ${customer.lostReason}`].filter(Boolean).join(" · "),
      ];
    }),
  };
}

export function tasksSheet(tasks: Activity[], data: AdminData, now: number, filters: string[] = []): XSheet {
  const customer = (id: string) => data.customers.find((item) => item.id === id);
  return {
    name: "Vazifalar", title: "Vazifalar", filters,
    columns: [
      { header: "Vazifa", width: 40 }, { header: "Mijoz" }, { header: "Telefon", type: "phone" }, { header: "Muddat", type: "datetime" },
      { header: "Holat", type: "status" }, { header: "Vaqt" }, { header: "Muallif" }, { header: "Yaratilgan", type: "datetime" }, { header: "Bajarilgan", type: "datetime" },
    ],
    rows: tasks.map((task) => {
      const state = states.find((item) => item.key === taskState(task, now));
      return [task.text, customer(task.customerId)?.name, customer(task.customerId)?.phone, task.dueAt, badge(state?.label, state?.tone), timeText(task, now), task.author, task.createdAt, task.doneAt];
    }),
  };
}

export function fleetSheet(cars: Car[], data: AdminData, filters: string[] = []): XSheet {
  return {
    name: "Avtopark", title: "Avtopark", filters,
    columns: [
      { header: "Avtomobil" }, { header: "Toifa" }, { header: "Davlat raqami" }, { header: "Rang" }, { header: "Yil" }, { header: "Komplektatsiya" },
      { header: "Holat", type: "status" }, { header: "Joriy buyurtma" },
      { header: "Narx: Toshkent shahri", type: "money" }, { header: "Narx: Toshkent viloyati", type: "money" }, { header: "Narx: boshqa viloyatlar", type: "money" }, { header: "Depozit", type: "money" },
      ...carDocs.map((doc) => ({ header: doc.label, type: "date" as const })), { header: "Probeg (km)", type: "number" as const }, { header: "Keyingi moy (km)", type: "number" as const }, { header: "Ogohlantirish", width: 34 },
      { header: "Izoh", width: 32 },
    ],
    rows: cars.map((car) => {
      const booking = openBooking(data.bookings, car);
      const alerts = carAlerts(car);
      return [
        car.name, car.category, car.plate || null, car.color, car.year ? String(car.year) : null, car.trim, badge(carStatus(data.bookings, car)),
        booking ? `${booking.id} · ${booking.customer}` : null,
        price(car.price, car), price(car.priceRegion, car), price(car.priceOther, car), price(car.deposit, car),
        ...carDocs.map((doc) => (car[doc.key] ? `${car[doc.key]}T12:00:00` : null)), car.odometer, car.serviceDueKm,
        alerts.length ? { value: alerts.map((alert) => alert.label).join("; "), type: "status", tone: alerts.some((alert) => alert.level === "late") ? "red" : "gold" } : null,
        [car.state === "Servisda" && car.serviceReason ? `Servis: ${car.serviceReason}` : "", car.note].filter(Boolean).join(" · "),
      ];
    }),
  };
}

export function modelsSheet(models: Model[], data: AdminData): XSheet {
  return {
    name: "Rusumlar", title: "Rusumlar va narxlar", filters: [`Hududlar: ${zones.join(", ")}`],
    columns: [
      { header: "Rusum" }, { header: "Toifa" }, { header: "Toshkent shahri", type: "money" }, { header: "Toshkent viloyati", type: "money" },
      { header: "Boshqa viloyatlar", type: "money" }, { header: "Depozit", type: "money" }, { header: "Avtomobillar", type: "number", total: true }, { header: "Holat", type: "status" },
    ],
    rows: models.map((model) => [
      model.name, model.category, price(model.price, model), price(model.priceRegion, model), price(model.priceOther, model), price(model.deposit, model),
      data.units.filter((unit) => unit.modelId === model.id && !unit.archived).length, badge(model.archived ? "Arxivda" : "Faol"),
    ]),
  };
}

export function paymentsSheet(payments: Payment[], data: AdminData, filters: string[] = []): XSheet {
  const live = new Set(livePayments(data.payments).map((payment) => payment.id));
  const reversed = new Set(data.payments.flatMap((payment) => (payment.reversesId ? [payment.reversesId] : [])));
  const booking = (id: string) => data.bookings.find((item) => item.id === id);
  return {
    name: "To‘lovlar", title: "To‘lovlar reyestri", filters: [...filters, "Bekor qilingan to‘lovlar summaga qo‘shilmaydi"],
    columns: [
      { header: "Sana", type: "datetime" }, { header: "Buyurtma" }, { header: "Mijoz" }, { header: "Turi" }, { header: "Usul" }, { header: "Kvitansiya" },
      { header: "Summa", type: "money" }, { header: "Holati", type: "status" },
      { header: "Tushumga ta’siri", type: "money", total: true }, { header: "Depozitga ta’siri", type: "money", total: true },
      { header: "Kiritgan" }, { header: "Izoh", width: 32 },
    ],
    rows: payments.map((payment) => {
      const active = live.has(payment.id);
      return [
        payment.createdAt, payment.bookingId, booking(payment.bookingId)?.customer, payment.kind, payment.method, payment.reference || null, payment.amount,
        payment.reversesId ? badge("Teskari yozuv", "red") : reversed.has(payment.id) ? badge("Bekor qilingan", "gray") : badge("Amalda", "green"),
        active ? revenueEffect(payment) || null : null, active ? depositEffect(payment) || null : null, payment.createdBy, payment.note,
      ];
    }),
  };
}

export const balanceRows = (data: AdminData) => data.bookings.filter(billable)
  .map((booking) => ({ booking, ...bookingLedger(data, booking) }))
  .filter((row) => row.balance > 0 && row.booking.status !== "Yakunlangan");

export function balancesSheet(rows: ReturnType<typeof balanceRows>, filters: string[] = []): XSheet {
  return {
    name: "Ochiq qoldiqlar", title: "Ochiq qoldiqlar (faol buyurtmalar)", filters,
    columns: [
      { header: "Buyurtma" }, { header: "Mijoz" }, { header: "Telefon", type: "phone" }, { header: "Avtomobil" },
      { header: "Olib ketish", type: "date" }, { header: "Qaytarish", type: "date" }, { header: "Holat", type: "status" },
      { header: "Ijara summasi", type: "money", total: true }, { header: "Jarima va zarar", type: "money", total: true },
      { header: "Jami", type: "money", total: true }, { header: "To‘langan", type: "money", total: true }, { header: "Qoldiq", type: "money", total: true },
    ],
    rows: rows.map((row) => [row.booking.id, row.booking.customer, row.booking.phone, row.booking.car, row.booking.startAt, row.booking.endAt, badge(row.booking.status), row.booking.amount, row.charges || null, row.total, row.paid, row.balance]),
  };
}

export function debtsSheet(rows: ReturnType<typeof debtRows>, filters: string[] = []): XSheet {
  return {
    name: "Qarzdorlar", title: "Qarzdorlar ro‘yxati", filters,
    columns: [
      { header: "Buyurtma" }, { header: "Mijoz" }, { header: "Telefon", type: "phone" }, { header: "Avtomobil" },
      { header: "Jami", type: "money", total: true }, { header: "To‘langan", type: "money", total: true }, { header: "Qarz", type: "money", total: true },
      { header: "To‘lash muddati", type: "datetime" }, { header: "Muddat holati", type: "status" }, { header: "Ushlab turilgan hujjat" }, { header: "To‘lanmasa", width: 32 },
    ],
    rows: rows.map((row) => {
      const held = row.debt?.collateral && !row.debt.collateral.returnedAt ? row.debt.collateral : undefined;
      return [
        row.booking.id, row.booking.customer, row.booking.phone, row.booking.car, row.total, row.paid, row.balance, row.debt?.dueAt,
        row.timing ? badge(row.timing.label, row.timing.state === "late" ? "red" : row.timing.state === "soon" ? "gold" : "blue") : badge("Muddat qo‘yilmagan", "gray"),
        held ? [held.type, held.note].filter(Boolean).join(" · ") : null, row.debt?.consequence,
      ];
    }),
  };
}

export const depositRows = (data: AdminData) => data.bookings.filter(billable)
  .map((booking) => ({ booking, ...bookingLedger(data, booking) }))
  .filter((row) => row.depositHeld > 0 || row.depositMissing > 0);

export function depositsSheet(rows: ReturnType<typeof depositRows>, company: Company | undefined, now: number, filters: string[] = []): XSheet {
  return {
    name: "Depozitlar", title: "Depozitlar", filters: [...filters, "Depozit tushumga kirmaydi"],
    columns: [
      { header: "Buyurtma" }, { header: "Mijoz" }, { header: "Telefon", type: "phone" }, { header: "Avtomobil" }, { header: "Buyurtma holati", type: "status" },
      { header: "Ushlab turilgan", type: "money", total: true }, { header: "Yana olinadi", type: "money", total: true },
      { header: "Qaytarish oralig‘i" }, { header: "Qaytarish holati", type: "status" },
    ],
    rows: rows.map((row) => {
      const timeline = row.booking.status === "Yakunlangan" ? depositTimeline(row.booking, company, now) : null;
      return [
        row.booking.id, row.booking.customer, row.booking.phone, row.booking.car, badge(row.booking.status), row.depositHeld || null, row.depositMissing || null,
        timeline ? `${shortDay(timeline.from)} – ${shortDay(timeline.to)}` : null,
        timeline ? badge(timeline.label, timeline.state === "wait" ? "blue" : timeline.state === "due" ? "gold" : "red") : badge("Ijara davom etmoqda", "gray"),
      ];
    }),
  };
}

export function expensesSheet(expenses: Expense[], data: AdminData, filters: string[] = []): XSheet {
  return {
    name: "Xarajatlar", title: "Xarajatlar", filters,
    columns: [
      { header: "Sana", type: "date" }, { header: "Toifa" }, { header: "Yetkazib beruvchi" }, { header: "Avtomobil" }, { header: "To‘lov usuli" }, { header: "Chek raqami" },
      { header: "Summa", type: "money", total: true }, { header: "Holat", type: "status" }, { header: "Kiritgan" }, { header: "Qaror qilgan" }, { header: "Izoh", width: 34 },
    ],
    rows: expenses.map((expense) => {
      const car = data.cars.find((item) => item.id === expense.vehicleId);
      return [
        expense.date, expense.category, expense.supplier, car ? [car.name, car.plate].filter(Boolean).join(" · ") : "Umumiy", expense.method, expense.receipt || null,
        expense.amount, badge(expense.status), expense.createdBy, expense.decidedBy,
        [expense.note, expense.rejectReason && `Rad sababi: ${expense.rejectReason}`, !expense.receipt && expense.receiptReason && `Cheksiz: ${expense.receiptReason}`].filter(Boolean).join(" · "),
      ];
    }),
  };
}

export const employeeStatus = (employee: Employee, leaves: Leave[], today: string): Employee["status"] =>
  employee.status === "Faol" && leaves.some((leave) => leave.employeeId === employee.id && leave.status === "Tasdiqlangan" && leave.from <= today && leave.to >= today) ? "Ta’tilda" : employee.status;

export function employeesSheet(employees: Employee[], data: AdminData, today: string, filters: string[] = []): XSheet {
  return {
    name: "Xodimlar", title: "Xodimlar", filters,
    columns: [
      { header: "Ism" }, { header: "Lavozim" }, { header: "Bo‘lim" }, { header: "Telefon", type: "phone" }, { header: "Email" },
      { header: "Ishga kirgan", type: "date" }, { header: "Holat", type: "status" }, { header: "Rahbar" }, { header: "Favqulodda aloqa" }, { header: "Ishdan ketgan", type: "date" }, { header: "Izoh", width: 30 },
    ],
    rows: employees.map((employee) => [
      employee.name, employee.position, employee.department, employee.phone, employee.email, employee.hiredAt, badge(employeeStatus(employee, data.leaves, today)),
      employee.manager, employee.emergency, employee.leftAt, employee.note,
    ]),
  };
}

export function leavesSheet(leaves: Leave[], data: AdminData): XSheet {
  const days = (leave: Leave) => Math.round((new Date(leave.to).getTime() - new Date(leave.from).getTime()) / 86_400_000) + 1;
  return {
    name: "Ta’tillar", title: "Ta’til so‘rovlari",
    columns: [
      { header: "Xodim" }, { header: "Turi" }, { header: "Boshlanish", type: "date" }, { header: "Tugash", type: "date" }, { header: "Kun", type: "number", total: true },
      { header: "Sabab", width: 30 }, { header: "Holat", type: "status" }, { header: "Qaror qilgan" },
    ],
    rows: leaves.map((leave) => [data.employees.find((item) => item.id === leave.employeeId)?.name ?? "Xodim", leave.type, `${leave.from}T12:00:00`, `${leave.to}T12:00:00`, days(leave), leave.reason, badge(leave.status), leave.decidedBy]),
  };
}

const monthNames = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];
const monthKey = (iso?: string) => { if (!iso) return ""; const date = new Date(iso); return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`; };

/** Everything the signed-in user may see, one sheet per area, with a summary first. */
export function fullReport(data: AdminData, me: Me, now: number, company: Company | undefined): XSheet[] {
  const can = (collection: string) => me.read.includes(collection);
  const money = can("payments");
  const live = livePayments(data.payments);
  const revenue = live.reduce((sum, payment) => sum + revenueEffect(payment), 0);
  const approved = data.expenses.filter((expense) => expense.status === "Tasdiqlangan");
  const spent = approved.reduce((sum, expense) => sum + expense.amount, 0);
  const debts = debtRows(data, now);
  const open = balanceRows(data);
  const deposits = live.reduce((sum, payment) => sum + depositEffect(payment), 0);
  const cars = data.cars.filter((car) => !car.archived);
  const fleetCount = (status: string) => cars.filter((car) => carStatus(data.bookings, car) === status).length;
  const today = dayKey(new Date(now));
  const count = (value: number): XValue => ({ value, type: "number" });
  const sum = (value: number): XValue => ({ value, type: "money" });

  const summary: XValue[][] = [];
  const section = (title: string) => summary.push([{ value: title, type: "section" }]);
  if (can("bookings")) {
    section("Buyurtmalar");
    summary.push(["Jami buyurtmalar", count(data.bookings.length), null]);
    for (const status of ["Yangi", "Tasdiqlangan", "Ijarada", "Yakunlangan", "Bekor qilingan"] as const) summary.push([`  ${status}`, count(data.bookings.filter((booking) => booking.status === status).length), null]);
    summary.push(["Ijara summasi", sum(data.bookings.filter((booking) => booking.status !== "Bekor qilingan").reduce((total, booking) => total + booking.amount, 0)), "Bekor qilinganlarsiz"]);
  }
  if (money || can("expenses")) section("Moliya");
  if (money) {
    summary.push(["Tushum", sum(revenue), "Qabul qilingan to‘lovlar, qaytimlar ayirilgan"]);
    summary.push(["Ochiq qoldiq", sum(open.reduce((total, row) => total + row.balance, 0)), `${open.length} ta faol buyurtma`]);
    summary.push(["Qarzdorlik", sum(debts.reduce((total, row) => total + row.balance, 0)), `${debts.length} ta qarzdor`]);
    summary.push(["Ushlab turilgan depozit", sum(deposits), "Tushumga kirmaydi"]);
  }
  if (can("expenses")) summary.push(["Tasdiqlangan xarajat", sum(spent), `${approved.length} ta yozuv`]);
  if (money && can("expenses")) summary.push(["Sof natija", sum(revenue - spent), "Tushum minus tasdiqlangan xarajat"]);
  if (can("cars")) {
    section("Avtopark");
    summary.push(["Avtomobillar", count(cars.length), "Arxivdagilarsiz"]);
    for (const status of ["Ijarada", "Band", "Bo‘sh", "Servisda"]) summary.push([`  ${status}`, count(fleetCount(status)), null]);
  }
  if (can("customers") || can("employees")) section("Odamlar");
  if (can("customers")) summary.push(["Mijozlar", count(data.customers.length), `${data.customers.filter((customer) => customer.segment === "VIP").length} ta VIP`]);
  if (can("activities")) summary.push(["Ochiq vazifalar", count(data.activities.filter((task) => task.kind === "Vazifa" && !task.doneAt).length), null]);
  if (can("employees")) summary.push(["Faol xodimlar", count(data.employees.filter((employee) => employee.status !== "Ishdan ketgan").length), null]);

  const sheets: XSheet[] = [{
    name: "Xulosa", title: "To‘liq hisobot: umumiy xulosa", filters: ["Davr: barcha davr", `Holat: ${shortDay(new Date(now).toISOString())} kungi`],
    columns: [{ header: "Ko‘rsatkich", width: 30 }, { header: "Qiymat", width: 22 }, { header: "Izoh", width: 44 }],
    rows: summary, hideCount: true,
  }];

  if (can("bookings") && (money || can("expenses"))) {
    const keys = [...new Set([...data.bookings.map((booking) => monthKey(booking.createdAt)), ...(money ? live.map((payment) => monthKey(payment.createdAt)) : []), ...(can("expenses") ? approved.map((expense) => monthKey(expense.date)) : [])].filter(Boolean))].sort().reverse();
    sheets.push({
      name: "Oylar", title: "Oylar kesimida",
      columns: [
        { header: "Oy" }, { header: "Buyurtmalar", type: "number", total: true }, { header: "Ijara summasi", type: "money", total: true },
        ...(money ? [{ header: "Tushum", type: "money" as const, total: true }] : []),
        ...(can("expenses") ? [{ header: "Xarajat", type: "money" as const, total: true }] : []),
        ...(money && can("expenses") ? [{ header: "Sof natija", type: "money" as const, total: true }] : []),
      ],
      rows: keys.map((key) => {
        const orders = data.bookings.filter((booking) => monthKey(booking.createdAt) === key);
        const income = live.filter((payment) => monthKey(payment.createdAt) === key).reduce((total, payment) => total + revenueEffect(payment), 0);
        const cost = approved.filter((expense) => monthKey(expense.date) === key).reduce((total, expense) => total + expense.amount, 0);
        return [
          `${monthNames[Number(key.slice(5)) - 1]} ${key.slice(0, 4)}`, orders.length, orders.filter((booking) => booking.status !== "Bekor qilingan").reduce((total, booking) => total + booking.amount, 0),
          ...(money ? [income] : []), ...(can("expenses") ? [cost] : []), ...(money && can("expenses") ? [income - cost] : []),
        ];
      }),
    });
  }

  const newest = <T extends { createdAt?: string }>(items: T[]) => [...items].sort((a, b) => (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));
  if (can("bookings")) sheets.push(ordersSheet(newest(data.bookings), data));
  if (can("customers")) sheets.push(customersSheet(newest(data.customers), data));
  if (can("activities")) sheets.push(tasksSheet(data.activities.filter((task) => task.kind === "Vazifa").sort((a, b) => Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) || (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9")), data, now));
  if (can("cars")) sheets.push(fleetSheet(data.cars, data), modelsSheet(data.models, data));
  if (can("cars") && money) sheets.push(profitSheet(carProfit(data, { from: "", to: "" }, now), ["Davr: barcha davr"]));
  if (can("promos")) sheets.push({
    name: "Promo-kodlar", title: "Promo-kodlar",
    columns: [{ header: "Kod" }, { header: "Chegirma" }, { header: "Amal qiladi", type: "date" }, { header: "Ishlatilgan", type: "number", total: true }, { header: "Limit", type: "number" }, { header: "Holat", type: "status" }, { header: "Izoh", width: 30 }],
    rows: data.promos.map((promo) => [promo.code, promo.kind === "percent" ? `${promo.value}%` : { value: promo.value, type: "money" }, promo.validUntil ? `${promo.validUntil}T12:00:00` : null, promo.used ?? 0, promo.maxUses, badge(promo.active === false ? "O‘chirilgan" : "Faol", promo.active === false ? "gray" : "green"), promo.note]),
  });
  if (money) sheets.push(paymentsSheet(newest(data.payments), data), balancesSheet(open), debtsSheet(debts), depositsSheet(depositRows(data), company, now));
  if (can("expenses")) sheets.push(expensesSheet([...data.expenses].sort((a, b) => b.date.localeCompare(a.date)), data));
  if (can("employees")) sheets.push(employeesSheet(data.employees, data, today));
  if (can("leaves")) sheets.push(leavesSheet([...data.leaves].sort((a, b) => b.from.localeCompare(a.from)), data));
  return sheets;
}

export function profitSheet(rows: ReturnType<typeof carProfit>, filters: string[] = []): XSheet {
  return {
    name: "Avtomobillar foydasi", title: "Har bir avtomobil: foyda va bandlik", filters: [...filters, "Umumiy xarajatlar kirmaydi"],
    columns: [
      { header: "Avtomobil" }, { header: "Davlat raqami" }, { header: "Rang" }, { header: "Ijaralar", type: "number", total: true }, { header: "Ijarada (kun)", type: "number", total: true },
      { header: "Bandlik", type: "status" }, { header: "Tushum", type: "money", total: true }, { header: "Xarajat", type: "money", total: true }, { header: "Sof foyda", type: "money", total: true },
    ],
    rows: rows.map((row) => [row.car.name, row.car.plate || null, row.car.color, row.rentals, row.rentedDays, badge(`${row.load}%`, row.load >= 60 ? "green" : row.load >= 30 ? "gold" : "gray"), row.income, row.costs, row.profit]),
  };
}
