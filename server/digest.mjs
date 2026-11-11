/** Texts the Telegram bot sends: morning summary, new orders and one-off alerts. */

const DAY = 86_400_000;
const months = ["yanvar", "fevral", "mart", "aprel", "may", "iyun", "iyul", "avgust", "sentabr", "oktabr", "noyabr", "dekabr"];
const weekdays = ["yakshanba", "dushanba", "seshanba", "chorshanba", "payshanba", "juma", "shanba"];

/** Wall-clock parts in Tashkent, whatever time zone the server runs in. */
export function tashkent(date = new Date()) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Tashkent", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", weekday: "short", hourCycle: "h23" })
    .formatToParts(date).map((part) => [part.type, part.value]));
  return { day: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour), minute: Number(parts.minute) };
}

const esc = (text) => String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const sum = (amount) => `${String(Math.round(amount)).replace(/\B(?=(\d{3})+$)/g, " ")} so‘m`;
const local = (iso) => new Date(new Date(iso).getTime() + 5 * 3_600_000);
export const dayText = (iso) => { const d = local(iso); return `${d.getUTCDate()}-${months[d.getUTCMonth()]}`; };
export const timeText = (iso) => { const d = local(iso); return `${String(d.getUTCHours()).padStart(2, "0")}:${String(d.getUTCMinutes()).padStart(2, "0")}`; };
const dayKey = (iso) => tashkent(new Date(iso)).day;

export const carDocs = [
  { key: "insuranceUntil", label: "Sug‘urta (OSAGO)" },
  { key: "inspectionUntil", label: "Texnik ko‘rik" },
  { key: "attorneyUntil", label: "Ishonchnoma" },
  { key: "tintUntil", label: "Tonirovka ruxsati" },
];

/** Documents that expire within two weeks and oil changes due within 500 km. */
export function carAlerts(car, now = Date.now()) {
  const list = [];
  for (const doc of carDocs) {
    const until = car[doc.key];
    if (!until) continue;
    const days = Math.round((Date.parse(until) - Date.parse(tashkent(new Date(now)).day)) / DAY);
    if (days < 0) list.push({ key: `${doc.key}:${until}`, level: "late", text: `${doc.label} muddati o‘tgan (${dayText(`${until}T12:00:00+05:00`)})` });
    else if (days <= 14) list.push({ key: `${doc.key}:${until}`, level: "soon", text: `${doc.label}: ${days ? `${days} kun qoldi` : "bugun tugaydi"} (${dayText(`${until}T12:00:00+05:00`)})` });
  }
  if (car.serviceDueKm && car.odometer !== undefined) {
    const left = car.serviceDueKm - car.odometer;
    if (left <= 0) list.push({ key: `service:${car.serviceDueKm}`, level: "late", text: `Moy almashtirish vaqti o‘tgan: ${Math.abs(left)} km oshib ketdi` });
    else if (left <= 500) list.push({ key: `service:${car.serviceDueKm}`, level: "soon", text: `Moy almashtirishga ${left} km qoldi` });
  }
  return list;
}

const unitName = (data, booking) => {
  const unit = data.cars.find((car) => car.id === booking.vehicleId);
  return `${esc(booking.car)}${unit?.plate ? ` (${esc(unit.plate)})` : ""}`;
};

export function newOrderText(data, booking, blacklisted) {
  const days = booking.startAt && booking.endAt ? Math.max(1, Math.ceil((new Date(booking.endAt) - new Date(booking.startAt)) / DAY)) : 0;
  const lines = [
    `🆕 <b>Yangi buyurtma ${esc(booking.id)}</b>`,
    `👤 ${esc(booking.customer)}, ${esc(booking.phone)}`,
    `🚗 ${esc(booking.car)}`,
    booking.startAt ? `📅 ${dayText(booking.startAt)} – ${dayText(booking.endAt)} (${days} kun)` : "",
    booking.zone ? `📍 ${esc(booking.zone)}` : "",
    booking.amount ? `💰 ${sum(booking.amount)}${booking.discount ? ` (chegirma ${sum(booking.discount)}: ${esc(booking.discountReason)})` : ""}` : "💰 Narx kelishiladi",
    booking.promoCode && !booking.discount ? `🏷 Promo-kod: ${esc(booking.promoCode)}` : "",
    booking.note ? `📝 ${esc(booking.note)}` : "",
    blacklisted ? `\n⚠️ <b>DIQQAT: mijoz qora ro‘yxatda.</b>${blacklisted.blacklistReason ? ` Sabab: ${esc(blacklisted.blacklistReason)}` : ""}` : "",
  ];
  if (process.env.PUBLIC_URL) lines.push(`\n<a href="${process.env.PUBLIC_URL}/#/kabinet/orders">Kabinetda ochish</a>`);
  return lines.filter(Boolean).join("\n");
}

/** Morning summary of what needs attention today. */
export function digestText(data, ledger, now = Date.now()) {
  const today = tashkent(new Date(now)).day;
  const yesterday = tashkent(new Date(now - DAY)).day;
  const company = data.settings.find((item) => item.id === "company");
  const minDays = company?.depositMinDays ?? 7;
  const block = (title, rows) => (rows.length ? `\n${title} (${rows.length})\n${rows.slice(0, 12).map((row) => `• ${row}`).join("\n")}${rows.length > 12 ? `\n• … yana ${rows.length - 12} ta` : ""}` : "");

  const pickups = data.bookings.filter((b) => b.status === "Tasdiqlangan" && b.startAt && dayKey(b.startAt) <= today)
    .map((b) => `${unitName(data, b)} — ${esc(b.customer)}, ${dayKey(b.startAt) < today ? `${dayText(b.startAt)} dan kechikdi` : timeText(b.startAt)}`);
  const returns = data.bookings.filter((b) => b.status === "Ijarada" && b.endAt && dayKey(b.endAt) === today && new Date(b.endAt).getTime() >= now)
    .map((b) => `${unitName(data, b)} — ${esc(b.customer)}, ${timeText(b.endAt)}`);
  const late = data.bookings.filter((b) => b.status === "Ijarada" && b.endAt && new Date(b.endAt).getTime() < now)
    .map((b) => `${unitName(data, b)} — ${esc(b.customer)}, ${esc(b.phone)} (muddat ${dayText(b.endAt)})`);
  const debts = data.debts.flatMap((debt) => {
    const booking = data.bookings.find((b) => b.id === debt.bookingId);
    if (!booking || !debt.dueAt) return [];
    const left = ledger(booking).balance;
    const dueIn = new Date(debt.dueAt).getTime() - now;
    if (left <= 0 || dueIn > 2 * DAY) return [];
    return [`${esc(booking.customer)}: ${sum(left)} — ${dueIn < 0 ? "muddati o‘tgan" : `muddat ${dayText(debt.dueAt)} ${timeText(debt.dueAt)}`}`];
  });
  const deposits = data.bookings.filter((b) => b.status === "Yakunlangan" && ledger(b).depositHeld > 0 && (b.returned?.at ?? b.endAt) &&
    new Date(b.returned?.at ?? b.endAt).getTime() + minDays * DAY <= now)
    .map((b) => `${esc(b.customer)}: ${sum(ledger(b).depositHeld)} (${esc(b.id)})`);
  const cars = data.cars.filter((car) => !car.archived).flatMap((car) => {
    const model = data.models.find((item) => item.id === car.modelId);
    return carAlerts(car, now).map((alert) => `${esc(model?.name ?? "Avtomobil")} ${esc(car.plate ?? "")}: ${alert.text}`);
  });
  const fresh = data.bookings.filter((b) => b.status === "Yangi");
  const tasks = data.activities.filter((task) => task.kind === "Vazifa" && !task.doneAt);
  const lateTasks = tasks.filter((task) => task.dueAt && new Date(task.dueAt).getTime() < now);
  const reversed = new Set(data.payments.flatMap((p) => (p.reversesId ? [p.reversesId] : [])));
  const income = data.payments.filter((p) => !p.reversesId && !reversed.has(p.id) && p.createdAt && dayKey(p.createdAt) === yesterday)
    .reduce((total, p) => total + (p.kind === "Ijara to‘lovi" || p.kind === "Depozit ushlab qolish" ? p.amount : p.kind === "Qaytim" ? -p.amount : 0), 0);

  const date = local(new Date(now).toISOString());
  const body = [
    block("🔑 <b>Bugun topshiriladi</b>", pickups),
    block("↩️ <b>Bugun qaytariladi</b>", returns),
    block("⏰ <b>Muddati o‘tgan ijaralar</b>", late),
    block("💸 <b>Qarz muddati</b>", debts),
    block("🏦 <b>Depozit qaytarish vaqti kelgan</b>", deposits),
    block("🚗 <b>Avtomobil hujjatlari va xizmat</b>", cars),
  ].join("");
  return [
    `☀️ <b>Umar Rent Car — ${date.getUTCDate()}-${months[date.getUTCMonth()]}, ${weekdays[date.getUTCDay()]}</b>`,
    body || "\n✅ Bugun shoshilinch ish yo‘q.",
    `\n🆕 Javob kutayotgan buyurtmalar: ${fresh.length}`,
    `📋 Ochiq vazifalar: ${tasks.length}${lateTasks.length ? ` (kechikkan: ${lateTasks.length})` : ""}`,
    `💵 Kechagi tushum: ${sum(income)}`,
  ].join("\n");
}

/** Things worth an immediate message, each with a key so it is sent only once. */
export function pendingAlerts(data, ledger, now = Date.now()) {
  const alerts = [];
  for (const b of data.bookings) {
    if (b.status === "Ijarada" && b.endAt && new Date(b.endAt).getTime() + 30 * 60_000 < now) {
      alerts.push({ key: `late:${b.id}:${b.endAt}`, text: `⏰ <b>Ijara muddati o‘tdi</b>\n${unitName(data, b)}\n👤 ${esc(b.customer)}, ${esc(b.phone)}\nMuddat: ${dayText(b.endAt)} ${timeText(b.endAt)}` });
    }
  }
  for (const debt of data.debts) {
    const b = data.bookings.find((item) => item.id === debt.bookingId);
    if (!b || !debt.dueAt || new Date(debt.dueAt).getTime() > now) continue;
    const left = ledger(b).balance;
    if (left > 0) alerts.push({ key: `debt:${debt.id}:${debt.dueAt}`, text: `💸 <b>Qarz muddati o‘tdi</b>\n👤 ${esc(b.customer)}, ${esc(b.phone)}\nQarz: ${sum(left)} (${esc(b.id)})${debt.consequence ? `\nKelishuv: ${esc(debt.consequence)}` : ""}` });
  }
  for (const car of data.cars.filter((item) => !item.archived)) {
    const model = data.models.find((item) => item.id === car.modelId);
    for (const alert of carAlerts(car, now)) {
      alerts.push({ key: `car:${car.id}:${alert.key}:${alert.level}`, text: `🚗 <b>${esc(model?.name ?? "Avtomobil")} ${esc(car.plate ?? "")}</b>\n${alert.text}` });
    }
  }
  return alerts;
}
