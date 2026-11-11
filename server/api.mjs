import { randomBytes, randomInt, randomUUID, scryptSync, timingSafeEqual, createHash } from "node:crypto";
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { digestText, newOrderText, pendingAlerts, sum, tashkent, timeText, dayText } from "./digest.mjs";
import { fillTemplate, smsSend, telegramChats, telegramCheck, telegramDocument, telegramSend } from "./notify.mjs";
import { renderPage, robotsTxt, sitemapXml, slugify } from "./seo.mjs";
import { createSeed } from "./seed.mjs";

const DATA_DIR = process.env.DATA_DIR || join(process.cwd(), "data");
const STORE_FILE = join(DATA_DIR, "store.json");
const SESSION_MS = 12 * 3_600_000;
const MAX_BODY = 8 * 1024 * 1024;
const COOKIE = "urc_session";
const OWNER_EMAIL = "khalixfounder@gmail.com";
const RESET_MS = 15 * 60_000;

const COLLECTIONS = ["siteCars", "promos", "models", "cars", "bookings", "customers", "activities", "payments", "charges", "debts", "expenses", "employees", "leaves", "settings"];
const SECTIONS = {
  orders: { own: ["bookings"], needs: ["cars", "customers"] },
  fleet: { own: ["cars", "models"], needs: ["bookings"] },
  crm: { own: ["customers", "activities"], needs: ["bookings", "cars"] },
  finance: { own: ["payments", "charges", "debts"], needs: ["bookings", "customers", "cars", "expenses"] },
  expenses: { own: ["expenses"], needs: ["cars"] },
  hr: { own: ["employees", "leaves"], needs: [] },
  site: { own: ["siteCars", "promos"], needs: ["models"] },
};
const ROLE_SECTIONS = {
  Direktor: { orders: "edit", fleet: "edit", crm: "edit", finance: "edit", expenses: "edit", hr: "edit", site: "edit" },
  Menejer: { orders: "edit", fleet: "edit", crm: "edit", finance: "view", expenses: "edit", hr: "none", site: "edit" },
  Operator: { orders: "edit", fleet: "view", crm: "edit", finance: "none", expenses: "none", hr: "none", site: "none" },
  Hisobchi: { orders: "view", fleet: "view", crm: "view", finance: "edit", expenses: "edit", hr: "none", site: "none" },
  HR: { orders: "none", fleet: "none", crm: "none", finance: "none", expenses: "none", hr: "edit", site: "none" },
  Xodim: { orders: "none", fleet: "none", crm: "none", finance: "none", expenses: "none", hr: "none", site: "none" },
};

function accessOf(user) {
  if (user.role === "Direktor") return { sections: ROLE_SECTIONS.Direktor, read: COLLECTIONS, write: COLLECTIONS };
  const sections = { ...ROLE_SECTIONS[user.role], ...(user.sections ?? {}) };
  const read = new Set(["settings"]);
  const write = new Set();
  for (const [key, level] of Object.entries(sections)) {
    if (level === "none") continue;
    for (const collection of [...SECTIONS[key].own, ...SECTIONS[key].needs]) read.add(collection);
    if (level === "edit") for (const collection of SECTIONS[key].own) write.add(collection);
  }
  if (read.has("cars")) read.add("models");
  return { sections, read: [...read], write: [...write] };
}

const cleanSections = (input) => Object.fromEntries(Object.keys(SECTIONS).map((key) => [key, ["none", "view", "edit"].includes(input?.[key]) ? input[key] : "none"]));

class HttpError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const hashPassword = (password, salt = randomBytes(16).toString("hex")) =>
  `${salt}:${scryptSync(password, salt, 32).toString("hex")}`;

const verifyPassword = (password, stored) => {
  const [salt, hash] = stored.split(":");
  return timingSafeEqual(Buffer.from(hash, "hex"), scryptSync(password, salt, 32));
};

const normalizePhone = (phone) => String(phone ?? "").replace(/\D/g, "").slice(-9);
const hashToken = (token) => createHash("sha256").update(token).digest("hex");

/** Splits the old one-record-per-car list into site models and internal cars. */
function splitModels(data) {
  data.models = [];
  data.cars = data.cars.map((car, index) => {
    const modelId = `model-${car.id.replace(/^car-/, "")}`;
    data.models.push({
      id: modelId, name: car.name, category: car.category, price: car.price, priceRegion: car.priceRegion, priceOther: car.priceOther, currency: car.currency,
      deposit: car.deposit, image: car.image, year: car.year, transmission: car.transmission, fuel: car.fuel, seats: car.seats, description: car.description,
      onSite: !car.archived, siteOrder: index, createdAt: car.createdAt, updatedAt: car.updatedAt,
    });
    return { id: car.id, modelId, plate: car.plate ?? "", year: car.year, state: car.state, serviceReason: car.serviceReason, archived: car.archived, createdAt: car.createdAt, updatedAt: car.updatedAt };
  });
  for (const booking of data.bookings) booking.modelId = data.cars.find((car) => car.id === booking.vehicleId)?.modelId;
}

/** Website cards become their own records, independent from the internal fleet. */
function splitSite(data) {
  data.siteCars = data.models.map((model, index) => ({
    id: `site-${model.id.replace(/^model-/, "")}`, modelId: model.id, name: model.name, category: model.category, price: model.price, priceRegion: model.priceRegion, priceOther: model.priceOther,
    currency: model.currency, deposit: model.deposit, image: model.image, year: model.year, transmission: model.transmission, fuel: model.fuel, seats: model.seats, description: model.description,
    published: Boolean(model.onSite) && !model.archived, order: model.siteOrder ?? index,
  }));
  data.models = data.models.map(({ image: _image, onSite: _onSite, siteOrder: _order, description: _text, transmission: _gear, fuel: _fuel, seats: _seats, year: _year, ...model }) => model);
}

function addSlugs(data) {
  const used = new Set(data.siteCars.map((card) => card.slug).filter(Boolean));
  for (const card of data.siteCars) {
    if (card.slug) continue;
    const base = slugify(card.name) || card.id;
    let slug = base;
    for (let index = 2; used.has(slug); index += 1) slug = `${base}-${index}`;
    used.add(slug);
    card.slug = slug;
  }
}

const SMS_CONFIRM = "Hurmatli {ism}, {raqam} buyurtmangiz tasdiqlandi: {avtomobil}, {sana}. Savollar uchun: {telefon}. Umar Rent Car";
const SMS_REMINDER = "Hurmatli {ism}, {avtomobil} ijarasi {vaqt} da tugaydi. Uzaytirish uchun: {telefon}. Umar Rent Car";

/** Fields added after launch, filled in for stores created before them. */
function withDefaults(data) {
  data.charges ??= [];
  data.debts ??= [];
  data.promos ??= [];
  data.mail ??= { to: OWNER_EMAIL };
  data.resets ??= {};
  data.telegram ??= { chats: [], digestHour: 9, newOrders: true, digest: true, alerts: true, backups: false };
  data.sms ??= { from: "4546", onConfirm: true, reminder: true, confirmText: SMS_CONFIRM, reminderText: SMS_REMINDER };
  data.notified ??= {};
  data.meta ??= {};
  return data;
}

function loadStore() {
  if (existsSync(STORE_FILE)) {
    const data = JSON.parse(readFileSync(STORE_FILE, "utf8"));
    if (!data.models) {
      copyFileSync(STORE_FILE, join(DATA_DIR, "store-before-models.json"));
      splitModels(data);
      persist(data);
    }
    if (!data.siteCars) {
      copyFileSync(STORE_FILE, join(DATA_DIR, "store-before-site.json"));
      splitSite(data);
      persist(data);
    }
    withDefaults(data);
    addSlugs(data);
    return data;
  }
  const seeded = {
    ...createSeed(),
    users: [{
      id: "user-director", name: "Umar Admin", phone: "+998 98 142 24 44", role: "Direktor", status: "Faol",
      passwordHash: hashPassword(process.env.ADMIN_PASSWORD || "123456"), createdAt: new Date().toISOString(),
    }],
    sessions: {},
    audit: [],
    charges: [],
    debts: [],
    mail: { to: OWNER_EMAIL },
    resets: {},
    counters: { order: 2405 },
  };
  splitModels(seeded);
  splitSite(seeded);
  addSlugs(seeded);
  withDefaults(seeded);
  persist(seeded);
  return seeded;
}

function persist(data) {
  mkdirSync(DATA_DIR, { recursive: true });
  const temp = `${STORE_FILE}.tmp`;
  writeFileSync(temp, JSON.stringify(data));
  renameSync(temp, STORE_FILE);
}

let store;
const db = () => (store ??= loadStore());
const save = () => persist(db());

const clients = new Set();
function broadcast(collection, item) {
  const payload = `data: ${JSON.stringify({ collection, item })}\n\n`;
  for (const client of clients) {
    const user = db().users.find((item) => item.id === client.userId);
    if (user && accessOf(user).read.includes(collection)) client.res.write(payload);
  }
}

function broadcastRemoved(collection, id) {
  const payload = `data: ${JSON.stringify({ collection, removed: id })}\n\n`;
  for (const client of clients) {
    const user = db().users.find((item) => item.id === client.userId);
    if (user && accessOf(user).read.includes(collection)) client.res.write(payload);
  }
}

function audit(actor, action, collection, id, detail = "") {
  const log = db().audit;
  log.unshift({ id: randomUUID(), at: new Date().toISOString(), actor, action, collection, itemId: id, detail });
  log.length = Math.min(log.length, 2000);
}

const attempts = new Map();
function limit(key, max, windowMs) {
  const now = Date.now();
  const recent = (attempts.get(key) ?? []).filter((time) => now - time < windowMs);
  if (recent.length >= max) throw new HttpError(429, "RATE_LIMITED", "Juda ko‘p urinish. Birozdan keyin qayta urinib ko‘ring.");
  recent.push(now);
  attempts.set(key, recent);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, "TOO_LARGE", "Yuborilgan fayl juda katta.");
    chunks.push(chunk);
  }
  if (!size) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    throw new HttpError(400, "BAD_JSON", "So‘rov noto‘g‘ri yuborildi.");
  }
}

function sendJson(res, status, body, headers = {}) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers });
  res.end(JSON.stringify(body));
}

const cookieToken = (req) => (req.headers.cookie ?? "").split(/;\s*/).find((part) => part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);

function sessionUser(req) {
  const token = cookieToken(req);
  if (!token) return null;
  const key = hashToken(token);
  const session = db().sessions[key];
  if (!session || session.expiresAt < Date.now()) return null;
  const user = db().users.find((item) => item.id === session.userId);
  return user?.status === "Faol" ? user : null;
}

function requireUser(req) {
  const user = sessionUser(req);
  if (!user) throw new HttpError(401, "UNAUTHORIZED", "Tizimga qayta kiring.");
  return user;
}

const publicUser = ({ passwordHash: _hash, ...user }) => user;
const me = (user) => ({ ...publicUser(user), ...accessOf(user) });

function requireDirector(user) {
  if (user.role !== "Direktor") throw new HttpError(403, "FORBIDDEN", "Bu amal faqat Direktor uchun.");
}

const blocking = (booking) => booking.status === "Tasdiqlangan" || booking.status === "Ijarada";

function assertAvailable(booking) {
  if (!blocking(booking)) return;
  if (!booking.vehicleId) throw new HttpError(422, "NO_VEHICLE", "Avval aniq avtomobilni biriktiring.");
  if (!booking.startAt || !booking.endAt) return;
  if (new Date(booking.startAt) >= new Date(booking.endAt)) throw new HttpError(422, "BAD_DATES", "Qaytarish sanasi olish sanasidan keyin bo‘lishi kerak.");
  const car = db().cars.find((item) => item.id === booking.vehicleId);
  if (car?.state === "Servisda") throw new HttpError(409, "IN_SERVICE", `${booking.car} (${car.plate || "raqamsiz"}) hozir servisda.`);
  const conflict = db().bookings.find((other) =>
    other.id !== booking.id && other.vehicleId === booking.vehicleId && blocking(other) && other.startAt && other.endAt &&
    new Date(booking.startAt) < new Date(other.endAt) && new Date(other.startAt) < new Date(booking.endAt));
  if (conflict) throw new HttpError(409, "BOOKING_CONFLICT", `Bu sanalarda avtomobil band: ${conflict.id} (${conflict.customer}).`);
}

function bookingBalance(booking) {
  const rows = db().payments.filter((payment) => payment.bookingId === booking.id);
  const reversed = new Set(rows.flatMap((payment) => (payment.reversesId ? [payment.reversesId] : [])));
  const paid = rows.filter((payment) => !payment.reversesId && !reversed.has(payment.id)).reduce((sum, payment) => {
    if (payment.kind === "Ijara to‘lovi" || payment.kind === "Depozit ushlab qolish") return sum + payment.amount;
    return payment.kind === "Qaytim" ? sum - payment.amount : sum;
  }, 0);
  const charges = db().charges.filter((charge) => charge.bookingId === booking.id && !charge.voidReason).reduce((sum, charge) => sum + charge.amount, 0);
  return booking.amount + charges - paid;
}

/** Keeps one task per debt, so the deadline shows on the Tasks page and closes itself once paid. */
function syncDebtTask(bookingId, actor) {
  const debt = db().debts.find((item) => item.bookingId === bookingId);
  const booking = db().bookings.find((item) => item.id === bookingId);
  if (!debt?.dueAt || !booking?.customerId) return;
  const now = new Date().toISOString();
  const balance = bookingBalance(booking);
  const id = `task-${debt.id}`;
  const existing = db().activities.find((item) => item.id === id);
  const amount = String(Math.max(balance, 0)).replace(/\B(?=(\d{3})+$)/g, " ");
  const task = {
    id, customerId: booking.customerId, kind: "Vazifa", dueAt: debt.dueAt, author: existing?.author ?? actor.name, createdAt: existing?.createdAt ?? now, updatedAt: now,
    text: balance > 0 ? `${booking.customer}: ${amount} so‘m qarzni undirish (${booking.id})${debt.consequence ? `. Muddat o‘tsa: ${debt.consequence}` : ""}` : existing?.text ?? `${booking.customer}: qarz yopildi`,
    ...(balance <= 0 ? { doneAt: existing?.doneAt ?? now } : {}),
  };
  if (existing) db().activities[db().activities.indexOf(existing)] = task;
  else db().activities.unshift(task);
  broadcast("activities", task);
}

function prepare(collection, item, existing, actor) {
  const now = new Date().toISOString();
  if (collection === "charges") {
    if (!db().bookings.some((booking) => booking.id === item.bookingId)) throw new HttpError(422, "NO_BOOKING", "Buyurtma topilmadi.");
    if (existing) {
      if (existing.voidReason || !item.voidReason) throw new HttpError(409, "IMMUTABLE", "Jarima o‘zgartirilmaydi, faqat sabab bilan bekor qilinadi.");
      return { ...existing, voidReason: item.voidReason, voidedBy: actor.name, updatedAt: now };
    }
    if (!Number.isInteger(item.amount) || item.amount <= 0) throw new HttpError(422, "BAD_AMOUNT", "Summani to‘g‘ri kiriting.");
    if (String(item.reason ?? "").trim().length < 3) throw new HttpError(422, "BAD_REASON", "Sababini yozing.");
  }
  if (collection === "payments" && existing) throw new HttpError(409, "IMMUTABLE", "To‘lov yozuvi o‘zgartirilmaydi. Teskari yozuv yarating.");
  if (collection === "customers") {
    const phone = normalizePhone(item.phone);
    if (phone.length < 9) throw new HttpError(422, "BAD_PHONE", "Telefon raqamini to‘g‘ri kiriting.");
    const duplicate = db().customers.find((other) => other.id !== item.id && normalizePhone(other.phone) === phone);
    if (duplicate) throw new HttpError(409, "DUPLICATE_CUSTOMER", `Bu raqam ${duplicate.name} kartasida mavjud.`);
  }
  if (collection === "cars") {
    if (!db().models.some((model) => model.id === item.modelId)) throw new HttpError(422, "NO_MODEL", "Modelni tanlang.");
    const plate = String(item.plate ?? "").toUpperCase();
    if (plate && db().cars.some((other) => other.id !== item.id && other.plate?.toUpperCase() === plate)) throw new HttpError(409, "DUPLICATE_PLATE", "Bu davlat raqami avtoparkda mavjud.");
    for (const key of ["insuranceUntil", "inspectionUntil", "attorneyUntil", "tintUntil"]) {
      if (item[key] && !/^\d{4}-\d{2}-\d{2}$/.test(item[key])) throw new HttpError(422, "BAD_DATE", "Hujjat sanasini tekshiring.");
    }
    for (const key of ["odometer", "serviceDueKm"]) {
      if (item[key] !== undefined && item[key] !== null && (!Number.isInteger(item[key]) || item[key] < 0)) throw new HttpError(422, "BAD_KM", "Kilometrni to‘g‘ri kiriting.");
    }
    const unit = Object.fromEntries(["id", "modelId", "plate", "color", "year", "trim", "note", "state", "serviceReason", "archived", "image", "createdAt", "demo", "insuranceUntil", "inspectionUntil", "attorneyUntil", "tintUntil", "odometer", "serviceDueKm"].filter((key) => item[key] !== undefined && item[key] !== null && item[key] !== "").map((key) => [key, item[key]]));
    return { ...unit, plate, createdAt: existing?.createdAt ?? now, updatedAt: now };
  }
  if (collection === "siteCars") {
    if (String(item.name ?? "").trim().length < 2 || !(Number(item.price) > 0)) throw new HttpError(422, "BAD_SITE_CAR", "Nom va narxni kiriting.");
    item.slug = slugify(item.slug || item.name) || item.id;
    if (db().siteCars.some((other) => other.id !== item.id && other.slug === item.slug)) throw new HttpError(409, "DUPLICATE_SLUG", "Bu sayt manzili boshqa kartochkada bor. Manzilni o‘zgartiring.");
  }
  if (collection === "promos") {
    item.code = String(item.code ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9-]{3,20}$/.test(item.code)) throw new HttpError(422, "BAD_CODE", "Kod 3–20 ta lotin harf yoki raqamdan iborat bo‘lsin.");
    if (db().promos.some((other) => other.id !== item.id && other.code === item.code)) throw new HttpError(409, "DUPLICATE_CODE", "Bu kod mavjud.");
    if (item.kind !== "percent" && item.kind !== "amount") throw new HttpError(422, "BAD_KIND", "Chegirma turini tanlang.");
    if (!Number.isInteger(item.value) || item.value <= 0 || (item.kind === "percent" && item.value > 90)) throw new HttpError(422, "BAD_VALUE", "Chegirma: foiz 1–90, summa musbat bo‘lsin.");
    if (item.validUntil && !/^\d{4}-\d{2}-\d{2}$/.test(item.validUntil)) throw new HttpError(422, "BAD_DATE", "Amal qilish sanasini tekshiring.");
    if (item.maxUses !== undefined && item.maxUses !== null && (!Number.isInteger(item.maxUses) || item.maxUses < 1)) throw new HttpError(422, "BAD_USES", "Foydalanish sonini tekshiring.");
    item.used = existing?.used ?? 0;
  }
  if (collection === "models") {
    if (String(item.name ?? "").trim().length < 2 || !(Number(item.price) > 0)) throw new HttpError(422, "BAD_MODEL", "Model nomi va narxini kiriting.");
    const name = item.name.trim().toLocaleLowerCase("uz");
    if (db().models.some((other) => other.id !== item.id && other.name.toLocaleLowerCase("uz") === name)) throw new HttpError(409, "DUPLICATE_MODEL", "Bu model mavjud.");
  }
  if (collection === "bookings") {
    assertAvailable(item);
    const history = [...(existing?.history ?? [])];
    if (!existing) history.push({ at: now, actor: actor.name, text: "Buyurtma yaratildi" });
    else if (existing.status !== item.status) history.push({ at: now, actor: actor.name, text: `Holat: ${existing.status} → ${item.status}${item.cancelReason && item.status === "Bekor qilingan" ? ` (${item.cancelReason})` : ""}` });
    else if (existing.amount !== item.amount) history.push({ at: now, actor: actor.name, text: `Summa o‘zgardi: ${existing.amount} → ${item.amount}` });
    else if (existing.endAt !== item.endAt) history.push({ at: now, actor: actor.name, text: "Ijara muddati o‘zgartirildi" });
    item.history = history;
  }
  if (collection === "expenses" && existing && existing.status !== item.status && item.status !== "Loyiha") {
    if (existing.createdBy === actor.name && actor.role !== "Direktor") throw new HttpError(403, "SELF_APPROVAL", "O‘zingiz kiritgan xarajatni tasdiqlay olmaysiz.");
    item.decidedBy = actor.name;
    item.decidedAt = now;
  }
  if (collection === "leaves" && existing && existing.status !== "Kutilmoqda" && existing.status !== item.status) throw new HttpError(409, "ALREADY_DECIDED", "Bu so‘rov bo‘yicha qaror qabul qilingan.");
  if (collection === "leaves" && existing && existing.status !== item.status) {
    item.decidedBy = actor.name;
    item.decidedAt = now;
  }
  return { ...item, createdAt: existing?.createdAt ?? item.createdAt ?? now, updatedAt: now };
}

function upsert(collection, input, actor) {
  const list = db()[collection];
  const item = { ...input };
  const existing = item.id ? list.find((entry) => entry.id === item.id) : undefined;
  if (!item.id) item.id = collection === "bookings" ? `UR-${db().counters.order++}` : randomUUID();
  const saved = prepare(collection, item, existing, actor);
  if (existing) list[list.indexOf(existing)] = saved;
  else list.unshift(saved);
  audit(actor.name, existing ? "O‘zgartirdi" : "Yaratdi", collection, saved.id, saved.name ?? saved.customer ?? saved.supplier ?? saved.kind ?? saved.plate ?? "");
  if (collection === "payments" || collection === "charges" || collection === "debts") syncDebtTask(saved.bookingId, actor);
  if (collection === "employees" && saved.status === "Ishdan ketgan") {
    const account = db().users.find((entry) => normalizePhone(entry.phone) === normalizePhone(saved.phone));
    if (account && account.role !== "Direktor" && account.status === "Faol") {
      account.status = "Bloklangan";
      for (const [key, session] of Object.entries(db().sessions)) if (session.userId === account.id) delete db().sessions[key];
      audit(actor.name, "Blokladi", "users", account.id, account.name);
    }
  }
  if (collection === "bookings") {
    const car = db().cars.find((entry) => entry.id === saved.vehicleId);
    const km = Math.max(saved.handover?.odometer ?? 0, saved.returned?.odometer ?? 0);
    if (car && km > (car.odometer ?? 0)) {
      car.odometer = km;
      broadcast("cars", car);
    }
    if (saved.status === "Tasdiqlangan" && existing?.status !== "Tasdiqlangan") void smsForBooking("confirm", saved);
  }
  if (collection === "bookings" && blocking(saved) && saved.customerId) {
    const customer = db().customers.find((entry) => entry.id === saved.customerId);
    if (customer && customer.stage !== "Bron") {
      customer.stage = "Bron";
      broadcast("customers", customer);
    }
  }
  save();
  broadcast(collection, saved);
  return saved;
}

function deleteCar(id, actor) {
  const car = db().cars.find((item) => item.id === id);
  if (!car) throw new HttpError(404, "NOT_FOUND", "Avtomobil topilmadi.");
  const linked = db().bookings.some((booking) => booking.vehicleId === id) || db().expenses.some((expense) => expense.vehicleId === id);
  if (linked) throw new HttpError(409, "CAR_HAS_HISTORY", "Bu avtomobilda tarix bor. Uni faqat arxivga olish mumkin.");
  db().cars = db().cars.filter((item) => item.id !== id);
  audit(actor.name, "O‘chirdi", "cars", id, car.name);
  save();
  broadcastRemoved("cars", id);
}

function deleteModel(id, actor) {
  const model = db().models.find((item) => item.id === id);
  if (!model) throw new HttpError(404, "NOT_FOUND", "Model topilmadi.");
  if (db().cars.some((car) => car.modelId === id) || db().bookings.some((booking) => booking.modelId === id)) throw new HttpError(409, "MODEL_IN_USE", "Bu rusumda avtomobil yoki buyurtma bor.");
  db().models = db().models.filter((item) => item.id !== id);
  for (const card of db().siteCars) if (card.modelId === id) delete card.modelId;
  audit(actor.name, "O‘chirdi", "models", id, model.name);
  save();
  broadcastRemoved("models", id);
}

function deleteSiteCar(id, actor) {
  const card = db().siteCars.find((item) => item.id === id);
  if (!card) throw new HttpError(404, "NOT_FOUND", "Kartochka topilmadi.");
  db().siteCars = db().siteCars.filter((item) => item.id !== id);
  audit(actor.name, "O‘chirdi", "siteCars", id, card.name);
  save();
  broadcastRemoved("siteCars", id);
}

/** The website knows nothing about the internal fleet: no plates, no stock, no availability. */
const publicCars = () => db().siteCars.filter((card) => card.published)
  .sort((a, b) => (a.order ?? 999) - (b.order ?? 999))
  .map(({ modelId: _modelId, ...card }) => ({ ...card, image: publicImage(card) }));

const dataImage = (image) => String(image ?? "").match(/^data:(image\/(\w+));base64,(.+)$/s);

/** Uploaded photos are served as files, so pages stay light and photos can be indexed. */
function publicImage(card) {
  const match = dataImage(card.image);
  if (!match) return card.image;
  return `/media/site/${card.id}.${match[2] === "jpeg" ? "jpg" : match[2]}?v=${Date.parse(card.updatedAt ?? "") || 1}`;
}

function createPublicOrder(body, ip) {
  if (body.website) return { id: "UR-0000" };
  limit(`order:${ip}`, 10, 600_000);
  const name = String(body.name ?? "").trim();
  const phone = String(body.phone ?? "").trim();
  if (name.length < 2) throw new HttpError(422, "BAD_NAME", "Ismingizni kiriting.");
  if (normalizePhone(phone).length < 9) throw new HttpError(422, "BAD_PHONE", "Telefon raqamingizni tekshiring.");
  const start = new Date(body.startAt);
  const end = new Date(body.endAt);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start >= end) throw new HttpError(422, "BAD_DATES", "Olish va qaytarish sanalarini tekshiring.");
  const car = db().siteCars.find((item) => item.id === body.carId && item.published);
  const recent = db().bookings.find((booking) => normalizePhone(booking.phone) === normalizePhone(phone) && booking.car === car?.name &&
    booking.startAt === start.toISOString() && Date.now() - new Date(booking.createdAt).getTime() < 120_000);
  if (recent) return { id: recent.id };

  const actor = { name: "Sayt", role: "Direktor" };
  let customer = db().customers.find((item) => normalizePhone(item.phone) === normalizePhone(phone));
  if (!customer) customer = upsert("customers", { type: "Jismoniy", name, phone, source: "Sayt", stage: "Yangi" }, actor);
  const zone = ["Toshkent shahri", "Toshkent viloyati", "Boshqa viloyatlar"].includes(body.zone) ? body.zone : "Toshkent shahri";
  const days = Math.max(1, Math.ceil((end - start) / 86_400_000));
  const rate = car && !car.currency ? { "Toshkent shahri": car.price, "Toshkent viloyati": car.priceRegion, "Boshqa viloyatlar": car.priceOther }[zone] : undefined;
  const gross = rate ? rate * days : 0;
  const promoCode = String(body.promo ?? "").trim().toUpperCase();
  const promo = promoCode ? findPromo(promoCode) : null;
  const best = bestDiscount(gross, phone, promo);
  if (promo) {
    promo.used = (promo.used ?? 0) + 1;
    broadcast("promos", promo);
  }
  const booking = upsert("bookings", {
    customerId: customer.id, customer: name, phone, car: car?.name ?? "Avtomobil tanlanmagan", modelId: car?.modelId,
    startAt: start.toISOString(), endAt: end.toISOString(), zone, amount: gross - best.amount, deposit: car?.deposit ?? 0,
    ...(best.amount ? { grossAmount: gross, discount: best.amount, discountReason: best.reason } : {}),
    ...(promoCode ? { promoCode: promo ? promo.code : `${promoCode} (yaroqsiz)` } : {}),
    status: "Yangi", channel: "Sayt", note: String(body.note ?? "").slice(0, 500),
  }, actor);
  if (db().telegram.newOrders) {
    const flagged = customer.blacklisted ? customer : null;
    void telegramSafe(newOrderText(db(), booking, flagged));
  }
  return { id: booking.id };
}

const todayKey = () => tashkent().day;

/** A code customers can use right now, or null. */
function findPromo(code) {
  const promo = db().promos.find((item) => item.code === code);
  if (!promo || promo.active === false) return null;
  if (promo.validUntil && promo.validUntil < todayKey()) return null;
  if (promo.maxUses && (promo.used ?? 0) >= promo.maxUses) return null;
  return promo;
}

const promoLabel = (promo) => (promo.kind === "percent" ? `${promo.value}%` : sum(promo.value));
const roundDown = (amount) => Math.floor(amount / 1000) * 1000;

/** The larger of the promo code and the repeat-customer discount; they are never added together. */
function bestDiscount(gross, phone, promo) {
  const options = [{ amount: 0, reason: "" }];
  if (promo && gross > 0) options.push({ amount: Math.min(gross, promo.kind === "percent" ? roundDown((gross * promo.value) / 100) : promo.value), reason: `Promo-kod ${promo.code} (${promoLabel(promo)})` });
  const loyalty = db().settings.find((item) => item.id === "loyalty");
  if (loyalty?.enabled && gross > 0 && loyalty.percent > 0) {
    const done = db().bookings.filter((booking) => booking.status === "Yakunlangan" && normalizePhone(booking.phone) === normalizePhone(phone)).length;
    if (done >= (loyalty.afterRentals || 1)) options.push({ amount: roundDown((gross * loyalty.percent) / 100), reason: `Doimiy mijoz: ${done} ta ijara, ${loyalty.percent}%` });
  }
  return options.sort((a, b) => b.amount - a.amount)[0];
}

/** What the booking still owes and how much deposit is held, as the cabinet counts it. */
function ledgerOf(booking) {
  const rows = db().payments.filter((payment) => payment.bookingId === booking.id);
  const reversed = new Set(rows.flatMap((payment) => (payment.reversesId ? [payment.reversesId] : [])));
  const depositHeld = rows.filter((payment) => !payment.reversesId && !reversed.has(payment.id)).reduce((total, payment) =>
    total + (payment.kind === "Depozit qabul" ? payment.amount : payment.kind === "Depozit qaytim" || payment.kind === "Depozit ushlab qolish" ? -payment.amount : 0), 0);
  return { balance: Math.max(0, bookingBalance(booking)), depositHeld };
}

async function telegramSafe(text) {
  const config = db().telegram;
  if (!config.token || !config.chats?.length) return false;
  try {
    await telegramSend(config, text);
    config.lastSentAt = new Date().toISOString();
    delete config.lastError;
    save();
    return true;
  } catch (error) {
    config.lastError = `${new Date().toISOString()}: ${error.message}`;
    save();
    console.error("Telegram:", error.message);
    return false;
  }
}

const companyPhone = () => db().settings.find((item) => item.id === "company")?.phone || "+998 98 142 24 44";

async function smsForBooking(kind, booking) {
  const config = db().sms;
  const enabled = kind === "confirm" ? config.onConfirm : config.reminder;
  if (!enabled || (!process.env.SMS_CAPTURE && !(config.email && config.password)) || booking.demo) return;
  const key = `sms:${kind}:${booking.id}:${kind === "confirm" ? "" : booking.endAt}`;
  if (db().notified[key]) return;
  db().notified[key] = new Date().toISOString();
  const values = {
    ism: booking.customer.split(" ")[0], raqam: booking.id, avtomobil: booking.car, telefon: companyPhone(),
    sana: booking.startAt ? `${dayText(booking.startAt)} – ${dayText(booking.endAt)}` : "", vaqt: booking.endAt ? `${dayText(booking.endAt)} ${timeText(booking.endAt)}` : "",
  };
  try {
    await smsSend(config, booking.phone, fillTemplate(kind === "confirm" ? config.confirmText : config.reminderText, values));
    audit("Tizim", "SMS yubordi", "bookings", booking.id, kind === "confirm" ? "Tasdiq" : "Qaytarish eslatmasi");
    delete config.lastError;
  } catch (error) {
    config.lastError = `${new Date().toISOString()}: ${error.message}`;
    console.error("SMS:", error.message);
  }
  save();
}

/* ---------- Backups ---------- */

const BACKUP_DIR = join(DATA_DIR, "backups");
const KEEP_BACKUPS = 30;

/** Full copy for the server disk; the shared copy drops passwords and tokens. */
function snapshot(shareable) {
  const { sessions: _sessions, resets: _resets, ...rest } = db();
  if (!shareable) return JSON.stringify(rest);
  return JSON.stringify({
    ...rest,
    mail: { ...rest.mail, pass: undefined },
    telegram: { ...rest.telegram, token: undefined },
    sms: { ...rest.sms, password: undefined, token: undefined },
  });
}

function backupToday() {
  const day = todayKey();
  const file = join(BACKUP_DIR, `store-${day}.json`);
  if (existsSync(file)) return null;
  mkdirSync(BACKUP_DIR, { recursive: true });
  writeFileSync(file, snapshot(false));
  const files = readdirSync(BACKUP_DIR).filter((name) => /^store-\d{4}-\d{2}-\d{2}\.json$/.test(name)).sort();
  for (const old of files.slice(0, Math.max(0, files.length - KEEP_BACKUPS))) unlinkSync(join(BACKUP_DIR, old));
  db().meta.lastBackup = new Date().toISOString();
  save();
  return day;
}

const backupInfo = () => {
  const files = existsSync(BACKUP_DIR) ? readdirSync(BACKUP_DIR).filter((name) => name.endsWith(".json")).sort() : [];
  return { count: files.length, last: db().meta.lastBackup ?? null, keep: KEEP_BACKUPS };
};

/* ---------- Scheduler: digest, alerts, reminders, backups ---------- */

async function tick(now = Date.now()) {
  const day = backupToday();
  const telegram = db().telegram;
  const ready = Boolean(telegram.token && telegram.chats?.length);
  if (day && ready && telegram.backups) {
    try {
      await telegramDocument(telegram, `UmarRentCar-zaxira-${day}.json`, snapshot(true), `💾 Kunlik zaxira nusxa: ${day}`);
    } catch (error) {
      telegram.lastError = `${new Date().toISOString()}: ${error.message}`;
      save();
    }
  }
  const clock = tashkent(new Date(now));
  if (ready && telegram.digest && clock.hour >= (telegram.digestHour ?? 9) && db().meta.lastDigest !== clock.day) {
    db().meta.lastDigest = clock.day;
    save();
    await telegramSafe(digestText(db(), ledgerOf, now));
  }
  if (ready && telegram.alerts && clock.hour >= 8 && clock.hour < 22) {
    for (const alert of pendingAlerts(db(), ledgerOf, now)) {
      if (db().notified[alert.key]) continue;
      db().notified[alert.key] = new Date().toISOString();
      save();
      await telegramSafe(alert.text);
    }
  }
  if (clock.hour >= 9 && clock.hour < 21) {
    for (const booking of db().bookings) {
      if (booking.status !== "Ijarada" || !booking.endAt) continue;
      const left = new Date(booking.endAt).getTime() - now;
      if (left > 0 && left <= 20 * 3_600_000) await smsForBooking("reminder", booking);
    }
  }
}

clearInterval(globalThis.__urcScheduler);
clearTimeout(globalThis.__urcFirstTick);
globalThis.__urcScheduler = setInterval(() => tick().catch((error) => console.error("Scheduler:", error)), 60_000);
globalThis.__urcScheduler.unref?.();
globalThis.__urcFirstTick = setTimeout(() => tick().catch((error) => console.error("Scheduler:", error)), 3000);
globalThis.__urcFirstTick.unref?.();

/* ---------- Rental photos ---------- */

const PHOTO_DIR = join(DATA_DIR, "photos");

function savePhoto(body) {
  const match = String(body.data ?? "").match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) throw new HttpError(422, "BAD_IMAGE", "Rasm formati noto‘g‘ri.");
  const bytes = Buffer.from(match[2], "base64");
  if (bytes.length > 3 * 1024 * 1024) throw new HttpError(413, "TOO_LARGE", "Rasm juda katta.");
  const id = `${randomUUID()}.${match[1] === "jpeg" ? "jpg" : match[1]}`;
  mkdirSync(PHOTO_DIR, { recursive: true });
  writeFileSync(join(PHOTO_DIR, id), bytes);
  return { id };
}

function adminStore(user) {
  const data = Object.fromEntries(accessOf(user).read.map((collection) => [collection, db()[collection]]));
  if (user.role === "Direktor") {
    data.users = db().users.map(publicUser);
    data.audit = db().audit.slice(0, 300);
  }
  return data;
}

function handleEvents(req, res, user) {
  res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
  res.write("event: ping\ndata: 1\n\n");
  const client = { res, userId: user.id };
  clients.add(client);
  const heartbeat = setInterval(() => res.write("event: ping\ndata: 1\n\n"), 25_000);
  req.on("close", () => {
    clearInterval(heartbeat);
    clients.delete(client);
  });
}

const mailReady = () => Boolean(process.env.MAIL_CAPTURE || (db().mail.user && db().mail.pass));

async function sendMail(subject, text) {
  const { user, pass, to } = db().mail;
  if (process.env.MAIL_CAPTURE) {
    appendFileSync(process.env.MAIL_CAPTURE, `${JSON.stringify({ to, subject, text })}\n`);
    return;
  }
  const { default: nodemailer } = await import("nodemailer");
  const transport = nodemailer.createTransport({ service: "gmail", auth: { user, pass } });
  await transport.sendMail({ from: `Umar Rent Car <${user}>`, to, subject, text });
}

async function forgotPassword(body) {
  if (!mailReady()) throw new HttpError(503, "MAIL_NOT_SET", "Pochta hali sozlanmagan. Rahbar bilan bog‘laning.");
  const user = db().users.find((item) => normalizePhone(item.phone) === normalizePhone(body.phone));
  if (!user || user.status !== "Faol") return;
  const code = String(randomInt(100000, 1000000));
  db().resets[user.id] = { codeHash: hashPassword(code), expiresAt: Date.now() + RESET_MS, attempts: 0 };
  audit(user.name, "Parol tiklashni so‘radi", "users", user.id);
  save();
  try {
    await sendMail(`Parolni tiklash kodi: ${code}`, `${user.name} (${user.phone}) kabinet parolini tiklashni so‘radi.\n\nTasdiqlash kodi: ${code}\nKod 15 daqiqa amal qiladi.\n\nAgar bu so‘rovni kutmagan bo‘lsangiz, kodni hech kimga bermang.`);
  } catch (error) {
    console.error(error);
    delete db().resets[user.id];
    save();
    throw new HttpError(502, "MAIL_FAILED", "Xat yuborilmadi. Birozdan keyin qayta urinib ko‘ring.");
  }
}

function resetPassword(body) {
  const invalid = new HttpError(422, "BAD_CODE", "Kod noto‘g‘ri yoki muddati o‘tgan.");
  const user = db().users.find((item) => normalizePhone(item.phone) === normalizePhone(body.phone));
  const reset = user && db().resets[user.id];
  if (!reset || reset.expiresAt < Date.now() || user.status !== "Faol") throw invalid;
  if (String(body.password ?? "").length < 6) throw new HttpError(422, "WEAK_PASSWORD", "Yangi parol kamida 6 belgidan iborat bo‘lsin.");
  if (!verifyPassword(String(body.code ?? ""), reset.codeHash)) {
    reset.attempts += 1;
    if (reset.attempts >= 5) delete db().resets[user.id];
    save();
    throw invalid;
  }
  delete db().resets[user.id];
  user.passwordHash = hashPassword(body.password);
  for (const [key, session] of Object.entries(db().sessions)) if (session.userId === user.id) delete db().sessions[key];
  audit(user.name, "Parolni tikladi", "users", user.id);
  save();
}

function createUser(body, actor) {
  const phone = normalizePhone(body.phone);
  if (String(body.name ?? "").trim().length < 2 || phone.length < 9) throw new HttpError(422, "BAD_USER", "Ism va telefon raqamini kiriting.");
  if (!ROLE_SECTIONS[body.role]) throw new HttpError(422, "BAD_ROLE", "Rolni tanlang.");
  if (String(body.password ?? "").length < 6) throw new HttpError(422, "WEAK_PASSWORD", "Parol kamida 6 belgidan iborat bo‘lsin.");
  if (db().users.some((user) => normalizePhone(user.phone) === phone)) throw new HttpError(409, "DUPLICATE_USER", "Bu raqam bilan foydalanuvchi mavjud.");
  const user = { id: randomUUID(), name: body.name.trim(), phone: body.phone.trim(), role: body.role, status: "Faol", sections: cleanSections(body.sections ?? ROLE_SECTIONS[body.role]), passwordHash: hashPassword(body.password), createdAt: new Date().toISOString() };
  db().users.push(user);
  audit(actor.name, "Yaratdi", "users", user.id, user.name);
  save();
  return publicUser(user);
}

function updateUser(id, body, actor) {
  const user = db().users.find((item) => item.id === id);
  if (!user) throw new HttpError(404, "NOT_FOUND", "Foydalanuvchi topilmadi.");
  const directors = db().users.filter((item) => item.role === "Direktor" && item.status === "Faol");
  const losesDirector = user.role === "Direktor" && ((body.role && body.role !== "Direktor") || body.status === "Bloklangan");
  if (losesDirector && directors.length === 1) throw new HttpError(409, "LAST_DIRECTOR", "Oxirgi Direktor akkauntini o‘zgartirib bo‘lmaydi.");
  if (body.role && !ROLE_SECTIONS[body.role]) throw new HttpError(422, "BAD_ROLE", "Rolni tanlang.");
  if (body.password !== undefined && String(body.password).length < 6) throw new HttpError(422, "WEAK_PASSWORD", "Parol kamida 6 belgidan iborat bo‘lsin.");
  if (body.name) user.name = String(body.name).trim();
  if (body.role) user.role = body.role;
  if (body.sections) user.sections = cleanSections(body.sections);
  if (body.status) user.status = body.status === "Bloklangan" ? "Bloklangan" : "Faol";
  if (body.password) user.passwordHash = hashPassword(body.password);
  if (user.status === "Bloklangan" || body.password) {
    for (const [key, session] of Object.entries(db().sessions)) if (session.userId === id) delete db().sessions[key];
  }
  audit(actor.name, "O‘zgartirdi", "users", id, user.name);
  save();
  return publicUser(user);
}

function clearDemo(actor) {
  for (const collection of COLLECTIONS) db()[collection] = db()[collection].filter((item) => !item.demo);
  audit(actor.name, "Tozaladi", "demo", "-", "Demo ma’lumotlar o‘chirildi");
  save();
}

async function route(req, res, path) {
  const method = req.method;
  const forwarded = String(req.headers["x-forwarded-for"] ?? "").split(",")[0].trim();
  const ip = (process.env.TRUST_PROXY && (req.headers["cf-connecting-ip"] || forwarded)) || (req.socket.remoteAddress ?? "unknown");

  if (method === "GET" && path === "/api/public/cars") return sendJson(res, 200, { data: publicCars() });
  if (method === "GET" && path === "/api/public/company") return sendJson(res, 200, { data: db().settings.find((item) => item.id === "company") ?? null });
  if (method === "POST" && path === "/api/public/orders") return sendJson(res, 201, { data: createPublicOrder(await readBody(req), ip) });
  if (method === "POST" && path === "/api/public/promo") {
    limit(`promo:${ip}`, 20, 600_000);
    const promo = findPromo(String((await readBody(req)).code ?? "").trim().toUpperCase());
    if (!promo) throw new HttpError(404, "NO_PROMO", "Promo-kod topilmadi yoki muddati tugagan.");
    return sendJson(res, 200, { data: { code: promo.code, kind: promo.kind, value: promo.value } });
  }

  if (method === "POST" && path === "/api/login") {
    limit(`login:${ip}`, 8, 300_000);
    const { phone, password } = await readBody(req);
    const user = db().users.find((item) => normalizePhone(item.phone) === normalizePhone(phone));
    if (!user || !verifyPassword(String(password ?? ""), user.passwordHash)) throw new HttpError(401, "BAD_LOGIN", "Telefon raqami yoki parol noto‘g‘ri.");
    if (user.status !== "Faol") throw new HttpError(403, "BLOCKED", "Akkaunt bloklangan.");
    const token = randomBytes(32).toString("hex");
    db().sessions[hashToken(token)] = { userId: user.id, expiresAt: Date.now() + SESSION_MS };
    user.lastLoginAt = new Date().toISOString();
    audit(user.name, "Kirdi", "users", user.id);
    save();
    return sendJson(res, 200, { data: me(user) }, { "Set-Cookie": `${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${SESSION_MS / 1000}` });
  }
  if (method === "POST" && path === "/api/password/forgot") {
    limit(`forgot:${ip}`, 5, 900_000);
    await forgotPassword(await readBody(req));
    return sendJson(res, 200, { data: true });
  }
  if (method === "POST" && path === "/api/password/reset") {
    limit(`reset:${ip}`, 10, 900_000);
    resetPassword(await readBody(req));
    return sendJson(res, 200, { data: true });
  }
  if (method === "POST" && path === "/api/logout") {
    const token = cookieToken(req);
    if (token) delete db().sessions[hashToken(token)];
    save();
    return sendJson(res, 200, { data: true }, { "Set-Cookie": `${COOKIE}=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0` });
  }
  if (method === "GET" && path === "/api/me") {
    const user = sessionUser(req);
    return sendJson(res, 200, { data: user ? me(user) : null });
  }

  const user = requireUser(req);
  if (method === "GET" && path === "/api/admin/store") return sendJson(res, 200, { data: adminStore(user) });
  if (method === "GET" && path === "/api/admin/events") return handleEvents(req, res, user);
  if (method === "POST" && path === "/api/me/password") {
    const { current, next } = await readBody(req);
    if (!verifyPassword(String(current ?? ""), user.passwordHash)) throw new HttpError(422, "BAD_PASSWORD", "Joriy parol noto‘g‘ri.");
    if (String(next ?? "").length < 6) throw new HttpError(422, "WEAK_PASSWORD", "Yangi parol kamida 6 belgidan iborat bo‘lsin.");
    user.passwordHash = hashPassword(next);
    audit(user.name, "Parolni o‘zgartirdi", "users", user.id);
    save();
    return sendJson(res, 200, { data: true });
  }
  if (method === "POST" && path === "/api/admin/users") {
    requireDirector(user);
    return sendJson(res, 201, { data: createUser(await readBody(req), user) });
  }
  const userMatch = path.match(/^\/api\/admin\/users\/([\w-]+)$/);
  if (method === "PATCH" && userMatch) {
    requireDirector(user);
    return sendJson(res, 200, { data: updateUser(userMatch[1], await readBody(req), user) });
  }
  if (method === "GET" && path === "/api/admin/mail") {
    requireDirector(user);
    const { user: sender, pass, to } = db().mail;
    return sendJson(res, 200, { data: { user: sender ?? "", to, ready: Boolean(sender && pass) } });
  }
  if (method === "POST" && path === "/api/admin/mail") {
    requireDirector(user);
    const body = await readBody(req);
    const email = /^\S+@\S+\.\S+$/;
    if (!email.test(String(body.user ?? "")) || !email.test(String(body.to ?? ""))) throw new HttpError(422, "BAD_EMAIL", "Email manzillarini tekshiring.");
    db().mail = { user: body.user.trim(), to: body.to.trim(), pass: body.pass ? String(body.pass).replace(/\s/g, "") : db().mail.pass };
    audit(user.name, "O‘zgartirdi", "settings", "mail", "Pochta sozlamalari");
    save();
    return sendJson(res, 200, { data: true });
  }
  if (method === "POST" && path === "/api/admin/mail/test") {
    requireDirector(user);
    if (!mailReady()) throw new HttpError(422, "MAIL_NOT_SET", "Avval pochta sozlamalarini saqlang.");
    try {
      await sendMail("Umar Rent Car: sinov xati", "Pochta ishlayapti. Parol tiklash kodlari shu manzilga keladi.");
    } catch (error) {
      console.error(error);
      throw new HttpError(502, "MAIL_FAILED", "Xat yuborilmadi. Gmail va ilova parolini tekshiring.");
    }
    return sendJson(res, 200, { data: true });
  }
  if (method === "GET" && path === "/api/admin/backups") {
    requireDirector(user);
    return sendJson(res, 200, { data: backupInfo() });
  }
  if (method === "GET" && path === "/api/admin/backup") {
    requireDirector(user);
    audit(user.name, "Zaxira yuklab oldi", "settings", "backup");
    save();
    res.writeHead(200, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Content-Disposition": `attachment; filename="UmarRentCar-zaxira-${todayKey()}.json"` });
    return res.end(snapshot(true));
  }
  if (method === "GET" && path === "/api/admin/telegram") {
    requireDirector(user);
    const { token, ...config } = db().telegram;
    return sendJson(res, 200, { data: { ...config, hasToken: Boolean(token), ready: Boolean(token && config.chats?.length) } });
  }
  if (method === "POST" && path === "/api/admin/telegram") {
    requireDirector(user);
    const body = await readBody(req);
    const config = db().telegram;
    const token = String(body.token ?? "").trim();
    if (token) {
      if (!/^\d+:[\w-]{20,}$/.test(token)) throw new HttpError(422, "BAD_TOKEN", "Bot token noto‘g‘ri. BotFather bergan to‘liq tokenni kiriting.");
      try {
        config.bot = (await telegramCheck(token)).username;
      } catch (error) {
        throw new HttpError(422, "BAD_TOKEN", `Telegram tokenni qabul qilmadi: ${error.message}`);
      }
      config.token = token;
    }
    const chats = (Array.isArray(body.chats) ? body.chats : []).map((chat) => String(chat).trim()).filter((chat) => /^-?\d{4,20}$/.test(chat));
    Object.assign(config, {
      chats: [...new Set(chats)], digestHour: Math.min(23, Math.max(0, Number.parseInt(body.digestHour, 10) || 9)),
      newOrders: Boolean(body.newOrders), digest: Boolean(body.digest), alerts: Boolean(body.alerts), backups: Boolean(body.backups),
    });
    audit(user.name, "O‘zgartirdi", "settings", "telegram", "Telegram bot sozlamalari");
    save();
    return sendJson(res, 200, { data: true });
  }
  if (method === "POST" && path === "/api/admin/telegram/chats") {
    requireDirector(user);
    if (!db().telegram.token) throw new HttpError(422, "NO_TOKEN", "Avval bot tokenini saqlang.");
    try {
      return sendJson(res, 200, { data: await telegramChats(db().telegram.token) });
    } catch (error) {
      throw new HttpError(502, "TELEGRAM_FAILED", `Telegram bilan bog‘lanib bo‘lmadi: ${error.message}`);
    }
  }
  if (method === "POST" && (path === "/api/admin/telegram/test" || path === "/api/admin/telegram/digest")) {
    requireDirector(user);
    const config = db().telegram;
    if (!config.token || !config.chats?.length) throw new HttpError(422, "NOT_READY", "Avval bot tokeni va chat ID ni saqlang.");
    const text = path.endsWith("test") ? `✅ <b>Umar Rent Car</b>\nBot ulandi. Yangi buyurtmalar va kunlik xulosa shu yerga keladi.` : digestText(db(), ledgerOf);
    try {
      await telegramSend(config, text);
    } catch (error) {
      throw new HttpError(502, "TELEGRAM_FAILED", `Xabar yuborilmadi: ${error.message}`);
    }
    return sendJson(res, 200, { data: true });
  }
  if (method === "GET" && path === "/api/admin/sms") {
    requireDirector(user);
    const { password, token: _token, tokenAt: _at, ...config } = db().sms;
    return sendJson(res, 200, { data: { ...config, hasPassword: Boolean(password), ready: Boolean(config.email && password) } });
  }
  if (method === "POST" && path === "/api/admin/sms") {
    requireDirector(user);
    const body = await readBody(req);
    const config = db().sms;
    const email = String(body.email ?? "").trim();
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(422, "BAD_EMAIL", "Eskiz email manzilini tekshiring.");
    const texts = [String(body.confirmText ?? "").trim(), String(body.reminderText ?? "").trim()];
    if (texts.some((text) => text.length < 10 || text.length > 300)) throw new HttpError(422, "BAD_TEXT", "SMS matni 10–300 belgi bo‘lsin.");
    if (email !== config.email || body.password) { delete config.token; delete config.tokenAt; }
    Object.assign(config, {
      email, from: String(body.from ?? "4546").trim() || "4546", onConfirm: Boolean(body.onConfirm), reminder: Boolean(body.reminder),
      confirmText: texts[0], reminderText: texts[1], ...(body.password ? { password: String(body.password) } : {}),
    });
    audit(user.name, "O‘zgartirdi", "settings", "sms", "SMS sozlamalari");
    save();
    return sendJson(res, 200, { data: true });
  }
  if (method === "POST" && path === "/api/admin/sms/test") {
    requireDirector(user);
    const body = await readBody(req);
    try {
      await smsSend(db().sms, body.phone, String(body.text ?? "Umar Rent Car: SMS xizmati ishlayapti.").slice(0, 300));
    } catch (error) {
      throw new HttpError(502, "SMS_FAILED", `SMS yuborilmadi: ${error.message}`);
    } finally {
      save();
    }
    return sendJson(res, 200, { data: true });
  }
  if (method === "POST" && path === "/api/admin/photos") {
    if (!accessOf(user).write.includes("bookings")) throw new HttpError(403, "FORBIDDEN", "Bu amal uchun ruxsatingiz yo‘q.");
    return sendJson(res, 201, { data: savePhoto(await readBody(req)) });
  }
  const photoMatch = path.match(/^\/api\/admin\/photos\/([\w-]+\.(jpg|png|webp))$/);
  if (method === "GET" && photoMatch) {
    if (!accessOf(user).read.includes("bookings")) throw new HttpError(403, "FORBIDDEN", "Bu amal uchun ruxsatingiz yo‘q.");
    const file = join(PHOTO_DIR, photoMatch[1]);
    if (!existsSync(file)) throw new HttpError(404, "NOT_FOUND", "Rasm topilmadi.");
    res.writeHead(200, { "Content-Type": photoMatch[2] === "jpg" ? "image/jpeg" : `image/${photoMatch[2]}`, "Cache-Control": "private, max-age=31536000, immutable" });
    return res.end(readFileSync(file));
  }
  if (method === "POST" && path === "/api/admin/demo/clear") {
    requireDirector(user);
    clearDemo(user);
    return sendJson(res, 200, { data: true });
  }
  const siteMatch = path.match(/^\/api\/admin\/c\/siteCars\/([\w-]+)$/);
  if (method === "DELETE" && siteMatch) {
    if (!accessOf(user).write.includes("siteCars")) throw new HttpError(403, "FORBIDDEN", "Bu amal uchun ruxsatingiz yo‘q.");
    deleteSiteCar(siteMatch[1], user);
    return sendJson(res, 200, { data: true });
  }
  const modelMatch = path.match(/^\/api\/admin\/c\/models\/([\w-]+)$/);
  if (method === "DELETE" && modelMatch) {
    if (!accessOf(user).write.includes("models")) throw new HttpError(403, "FORBIDDEN", "Bu amal uchun ruxsatingiz yo‘q.");
    deleteModel(modelMatch[1], user);
    return sendJson(res, 200, { data: true });
  }
  const carMatch = path.match(/^\/api\/admin\/c\/cars\/([\w-]+)$/);
  if (method === "DELETE" && carMatch) {
    if (!accessOf(user).write.includes("cars")) throw new HttpError(403, "FORBIDDEN", "Bu amal uchun ruxsatingiz yo‘q.");
    deleteCar(carMatch[1], user);
    return sendJson(res, 200, { data: true });
  }
  const collectionMatch = path.match(/^\/api\/admin\/c\/(\w+)$/);
  if (method === "POST" && collectionMatch) {
    const collection = collectionMatch[1];
    if (!COLLECTIONS.includes(collection)) throw new HttpError(404, "NOT_FOUND", "Topilmadi.");
    if (!accessOf(user).write.includes(collection)) throw new HttpError(403, "FORBIDDEN", "Bu amal uchun ruxsatingiz yo‘q.");
    return sendJson(res, 200, { data: upsert(collection, await readBody(req), user) });
  }
  throw new HttpError(404, "NOT_FOUND", "Topilmadi.");
}

const companyDoc = () => db().settings.find((item) => item.id === "company");

export const readIndexHtml = () => readFileSync(join(process.cwd(), "index.html"), "utf8");

export function renderHtml(path, template) {
  return renderPage(path, template, { cars: publicCars(), company: companyDoc() });
}

/** Non-API public files: robots, sitemap and uploaded website photos. */
export async function handleSite(req, res) {
  const path = (req.url ?? "").split("?")[0];
  if (path === "/robots.txt") {
    res.writeHead(200, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" });
    res.end(robotsTxt());
    return true;
  }
  if (path === "/sitemap.xml") {
    res.writeHead(200, { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" });
    res.end(sitemapXml(publicCars()));
    return true;
  }
  const media = path.match(/^\/media\/site\/([\w-]+)\.\w+$/);
  if (media) {
    const card = db().siteCars.find((item) => item.id === media[1] && item.published);
    const match = dataImage(card?.image);
    if (!match) {
      res.writeHead(404).end();
      return true;
    }
    res.writeHead(200, { "Content-Type": match[1], "Cache-Control": "public, max-age=31536000, immutable" });
    res.end(Buffer.from(match[3], "base64"));
    return true;
  }
  return false;
}

export async function handleApi(req, res) {
  const path = (req.url ?? "").split("?")[0];
  if (!path.startsWith("/api/")) return false;
  try {
    await route(req, res, path);
  } catch (error) {
    const known = error instanceof HttpError;
    if (!known) console.error(error);
    sendJson(res, known ? error.status : 500, { data: null, error: { code: known ? error.code : "SERVER_ERROR", message: known ? error.message : "Serverda xatolik yuz berdi." } });
  }
  return true;
}
