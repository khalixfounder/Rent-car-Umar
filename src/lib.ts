import type { Booking, BookingStatus, Car, Charge, Company, Debt, Payment, Zone } from "./types";

export const zones: Zone[] = ["Toshkent shahri", "Toshkent viloyati", "Boshqa viloyatlar"];
export const bookingStatuses: BookingStatus[] = ["Yangi", "Tasdiqlangan", "Ijarada", "Yakunlangan", "Bekor qilingan"];

const number = (value: number) => new Intl.NumberFormat("uz-UZ").format(value).replace(/,/g, " ");

export const money = (amount: number) => `${number(amount)} so‘m`;

export const compactMoney = (amount: number) => {
  if (Math.abs(amount) >= 1_000_000) return `${(amount / 1_000_000).toFixed(1).replace(".0", "")} mln`;
  if (Math.abs(amount) >= 1_000) return `${Math.round(amount / 1_000)} ming`;
  return String(amount);
};

export const carPrice = (car: Pick<Car, "currency">, amount?: number) => {
  if (amount === undefined) return "Kelishiladi";
  return car.currency === "USD" ? `$${amount}` : money(amount);
};

const months = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const weekdays = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];
export const shortWeekdays = ["Ya", "Du", "Se", "Cho", "Pa", "Ju", "Sha"];

export const formatDate = (value?: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return `${date.getDate()}-${months[date.getMonth()]} ${date.getFullYear()}`;
};

export const formatShortDate = (value?: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return `${date.getDate()}-${months[date.getMonth()]}`;
};

export const formatDateTime = (value?: string) => {
  if (!value) return "—";
  const date = new Date(value);
  return `${formatShortDate(value)}, ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
};

export const formatRange = (start?: string, end?: string) => (start && end ? `${formatShortDate(start)} – ${formatShortDate(end)}` : "Sana kelishiladi");

export const longToday = () => {
  const date = new Date();
  return `${date.getDate()}-${months[date.getMonth()]}, ${weekdays[date.getDay()]}`;
};

export const timeAgo = (value?: string, now = Date.now()) => {
  if (!value) return "";
  const minutes = Math.floor((now - new Date(value).getTime()) / 60_000);
  if (minutes < 1) return "hozir";
  if (minutes < 60) return `${minutes} daqiqa oldin`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)} soat oldin`;
  return `${Math.floor(minutes / 1440)} kun oldin`;
};

export const dayKey = (value: Date | string) => {
  const date = new Date(value);
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};

export const daysFromNow = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date;
};

export const dayToIso = (key: string, hour = 10) => new Date(`${key}T${String(hour).padStart(2, "0")}:00:00`).toISOString();

export type DateRange = { from: string; to: string };

export const rangePresets: { label: string; range: () => DateRange }[] = [
  { label: "Bugun", range: () => ({ from: dayKey(new Date()), to: dayKey(new Date()) }) },
  { label: "7 kun", range: () => ({ from: dayKey(daysFromNow(-6)), to: dayKey(new Date()) }) },
  { label: "30 kun", range: () => ({ from: dayKey(daysFromNow(-29)), to: dayKey(new Date()) }) },
  { label: "Bu oy", range: () => { const now = new Date(); return { from: dayKey(new Date(now.getFullYear(), now.getMonth(), 1)), to: dayKey(now) }; } },
  { label: "Hammasi", range: () => ({ from: "", to: "" }) },
];

export const inRange = (value: string | undefined, range: DateRange) => {
  if (!range.from && !range.to) return true;
  if (!value) return false;
  const key = dayKey(value);
  return (!range.from || key >= range.from) && (!range.to || key <= range.to);
};

export const normalizePhone = (phone: string) => phone.replace(/\D/g, "").slice(-9);

export const rentalDays = (start?: string, end?: string) => {
  if (!start || !end) return 0;
  return Math.max(1, Math.ceil((new Date(end).getTime() - new Date(start).getTime()) / 86_400_000));
};

export const zonePrice = (car: Pick<Car, "price" | "priceRegion" | "priceOther">, zone: Zone) =>
  zone === "Toshkent shahri" ? car.price : zone === "Toshkent viloyati" ? car.priceRegion : car.priceOther;

export const unitDetails = (car: Pick<Car, "color" | "plate" | "year" | "trim">) =>
  [car.color, car.plate || "Raqam kiritilmagan", car.year, car.trim].filter(Boolean).join(" · ");

export const blocksCar = (booking: Booking) => booking.status === "Tasdiqlangan" || booking.status === "Ijarada";

export const findConflict = (bookings: Booking[], vehicleId: string, start: string, end: string, ignoreId?: string) =>
  bookings.find((other) =>
    other.id !== ignoreId && other.vehicleId === vehicleId && blocksCar(other) && other.startAt && other.endAt &&
    new Date(start) < new Date(other.endAt) && new Date(other.startAt) < new Date(end));

/** Payments stay in the ledger forever; a reversal row cancels the original for all totals. */
export const livePayments = (payments: Payment[]) => {
  const reversed = new Set(payments.flatMap((payment) => (payment.reversesId ? [payment.reversesId] : [])));
  return payments.filter((payment) => !payment.reversesId && !reversed.has(payment.id));
};

export const revenueEffect = (payment: Payment) =>
  payment.kind === "Ijara to‘lovi" || payment.kind === "Depozit ushlab qolish" ? payment.amount : payment.kind === "Qaytim" ? -payment.amount : 0;

export const depositEffect = (payment: Payment) =>
  payment.kind === "Depozit qabul" ? payment.amount : payment.kind === "Depozit qaytim" || payment.kind === "Depozit ushlab qolish" ? -payment.amount : 0;

export const bookingLedger = (data: { payments: Payment[]; charges: Charge[] }, booking: Booking) => {
  const rows = livePayments(data.payments).filter((payment) => payment.bookingId === booking.id);
  const paid = rows.reduce((sum, payment) => sum + revenueEffect(payment), 0);
  const depositHeld = rows.reduce((sum, payment) => sum + depositEffect(payment), 0);
  const charges = data.charges.filter((charge) => charge.bookingId === booking.id && !charge.voidReason).reduce((sum, charge) => sum + charge.amount, 0);
  const total = booking.amount + charges;
  const depositTaken = rows.some((payment) => payment.kind.startsWith("Depozit") && payment.kind !== "Depozit qabul");
  return { paid, depositHeld, charges, total, balance: Math.max(0, total - paid), depositMissing: depositTaken ? 0 : Math.max(0, (booking.deposit ?? 0) - depositHeld) };
};

export const debtState = (debt: Debt | undefined, now = Date.now()) => {
  if (!debt?.dueAt) return null;
  const left = new Date(debt.dueAt).getTime() - now;
  const days = Math.floor(Math.abs(left) / 86_400_000);
  const hours = Math.floor((Math.abs(left) % 86_400_000) / 3_600_000);
  const span = days ? `${days} kun ${hours} soat` : `${Math.max(hours, 1)} soat`;
  return left < 0
    ? { state: "late" as const, label: `${span} kechikdi` }
    : { state: left <= 2 * 86_400_000 ? "soon" as const : "wait" as const, label: `${span} qoldi` };
};

export const depositDays = (company?: Company) => ({ min: company?.depositMinDays ?? 7, max: company?.depositMaxDays ?? 10 });

/** The deposit is settled between min and max days after the car actually came back. */
export const depositTimeline = (booking: Booking, company?: Company, now = Date.now()) => {
  const base = booking.returned?.at ?? booking.endAt;
  if (!base) return null;
  const { min, max } = depositDays(company);
  const from = new Date(base).getTime() + min * 86_400_000;
  const to = new Date(base).getTime() + max * 86_400_000;
  const state: "wait" | "due" | "late" = now < from ? "wait" : now <= to ? "due" : "late";
  return {
    state,
    from: new Date(from).toISOString(),
    to: new Date(to).toISOString(),
    daysLeft: Math.max(1, Math.ceil((from - now) / 86_400_000)),
    label: state === "wait" ? `${Math.max(1, Math.ceil((from - now) / 86_400_000))} kun qoldi` : state === "due" ? "Qaytarish vaqti keldi" : "Muddati o‘tgan",
  };
};

export const readCarImage = (file: File) => new Promise<string>((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(url);
    const scale = Math.min(1, 1000 / image.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      reject(new Error("Rasmni qayta ishlab bo‘lmadi."));
      return;
    }
    const transparent = file.type === "image/png" || file.type === "image/webp";
    if (!transparent) {
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    resolve(transparent ? canvas.toDataURL("image/webp", 0.86) : canvas.toDataURL("image/jpeg", 0.82));
  };
  image.onerror = () => {
    URL.revokeObjectURL(url);
    reject(new Error("Rasm faylini o‘qib bo‘lmadi."));
  };
  image.src = url;
});

/** Phone photos at handover and return: always JPEG, long side up to 1280 px. */
export const readPhoto = (file: File) => new Promise<string>((resolve, reject) => {
  const url = URL.createObjectURL(file);
  const image = new Image();
  image.onload = () => {
    URL.revokeObjectURL(url);
    const scale = Math.min(1, 1280 / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(image.width * scale);
    canvas.height = Math.round(image.height * scale);
    const context = canvas.getContext("2d");
    if (!context) { reject(new Error("Rasmni qayta ishlab bo‘lmadi.")); return; }
    context.fillStyle = "#fff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    resolve(canvas.toDataURL("image/jpeg", 0.8));
  };
  image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Rasmni o‘qib bo‘lmadi.")); };
  image.src = url;
});

export const photoUrl = (id: string) => `/api/admin/photos/${id}`;

export const carDocs = [
  { key: "insuranceUntil", label: "Sug‘urta (OSAGO)" },
  { key: "inspectionUntil", label: "Texnik ko‘rik" },
  { key: "attorneyUntil", label: "Ishonchnoma" },
  { key: "tintUntil", label: "Tonirovka ruxsati" },
] as const;

export type CarAlert = { label: string; level: "soon" | "late" };

/** Documents ending within 14 days and oil changes due within 500 km. Same rules as the Telegram bot. */
export const carAlerts = (car: Pick<Car, "insuranceUntil" | "inspectionUntil" | "attorneyUntil" | "tintUntil" | "odometer" | "serviceDueKm">, now = Date.now()): CarAlert[] => {
  const list: CarAlert[] = [];
  for (const doc of carDocs) {
    const until = car[doc.key];
    if (!until) continue;
    const days = Math.round((Date.parse(until) - Date.parse(dayKey(new Date(now)))) / 86_400_000);
    if (days < 0) list.push({ label: `${doc.label} muddati o‘tgan`, level: "late" });
    else if (days <= 14) list.push({ label: `${doc.label}: ${days ? `${days} kun qoldi` : "bugun tugaydi"}`, level: "soon" });
  }
  if (car.serviceDueKm && car.odometer !== undefined) {
    const left = car.serviceDueKm - car.odometer;
    if (left <= 0) list.push({ label: `Moy almashtirish: ${Math.abs(left)} km o‘tib ketdi`, level: "late" });
    else if (left <= 500) list.push({ label: `Moy almashtirishga ${left} km`, level: "soon" });
  }
  return list;
};

/** Days of a booking that fall inside [from, to). */
const overlapDays = (start: string, end: string, from: number, to: number) =>
  Math.max(0, (Math.min(new Date(end).getTime(), to) - Math.max(new Date(start).getTime(), from)) / 86_400_000);

/** Earnings, costs and utilisation of each car over a period. Payments count on the day they were received. */
export const carProfit = (data: { cars: Car[]; bookings: Booking[]; payments: Payment[]; expenses: { vehicleId?: string; amount: number; status: string; date: string }[] }, range: DateRange, now = Date.now()) => {
  const live = livePayments(data.payments);
  const firstDay = (car: Car) => Math.min(new Date(car.createdAt ?? now).getTime(), ...data.bookings.filter((booking) => booking.vehicleId === car.id && booking.startAt).map((booking) => new Date(booking.handover?.at ?? booking.startAt!).getTime()));
  return data.cars.filter((car) => !car.archived || data.bookings.some((booking) => booking.vehicleId === car.id)).map((car) => {
    const from = range.from ? new Date(`${range.from}T00:00:00`).getTime() : firstDay(car);
    const to = range.to ? Math.min(new Date(`${range.to}T23:59:59`).getTime(), now) : now;
    const span = Math.max(1, (to - from) / 86_400_000);
    const bookings = data.bookings.filter((booking) => booking.vehicleId === car.id);
    const ids = new Set(bookings.map((booking) => booking.id));
    const rentedDays = bookings.filter((booking) => booking.status === "Ijarada" || booking.status === "Yakunlangan")
      .reduce((total, booking) => total + overlapDays(booking.handover?.at ?? booking.startAt ?? "", booking.status === "Ijarada" ? new Date(now).toISOString() : booking.returned?.at ?? booking.endAt ?? "", from, to), 0);
    const income = live.filter((payment) => ids.has(payment.bookingId) && inRange(payment.createdAt, range)).reduce((total, payment) => total + revenueEffect(payment), 0);
    const costs = data.expenses.filter((expense) => expense.vehicleId === car.id && expense.status === "Tasdiqlangan" && inRange(expense.date, range)).reduce((total, expense) => total + expense.amount, 0);
    return { car, rentals: bookings.filter((booking) => (booking.status === "Ijarada" || booking.status === "Yakunlangan") && inRange(booking.startAt, range)).length, rentedDays: Math.round(rentedDays), load: Math.min(100, Math.round((rentedDays / span) * 100)), income, costs, profit: income - costs };
  }).sort((a, b) => b.profit - a.profit);
};
