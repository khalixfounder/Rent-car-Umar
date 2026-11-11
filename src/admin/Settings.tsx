import { useEffect, useState } from "react";
import { Bot, Building2, DatabaseBackup, Download, FileSignature, History, KeyRound, LayoutGrid, Lock, LockOpen, MessageSquareText, Pencil, Send, Trash2, UserPlus, Users } from "lucide-react";
import { api, type SmsSettings, type TelegramSettings } from "../api";
import { moduleLabels } from "../data";
import { depositDays, formatDateTime, normalizePhone } from "../lib";
import type { AuditEntry, Company, ContractSettings, Employee, ModuleKey, User } from "../types";
import { useAdmin } from "./context";
import { Avatar, Badge, Card, DataTable, Empty, Field, PageHeader, SearchBox, Segmented, statusTone, useSubmit, type Column } from "./ui";
import { AccessForm, accessSummary } from "./Users";
import { contractDefaults, defaultTerms } from "./Print";

const moduleText: Record<ModuleKey, string> = {
  rentals: "Topshirish, qaytarish va bandlik jadvali",
  crm: "Mijozlar, voronka va vazifalar",
  finance: "To‘lovlar, qoldiqlar va depozitlar",
  expenses: "Xarajatlar va tasdiqlash",
  users: "Akkauntlar va rollar",
  hr: "Xodimlar va ta’tillar. Foydalanuvchilar moduliga bog‘liq",
  cms: "Tez orada",
  telegram: "Sozlash: Telegram va SMS bo‘limida",
};

const collectionLabels: Record<string, string> = { cars: "Avtomobil", bookings: "Buyurtma", customers: "Mijoz", activities: "Faoliyat", payments: "To‘lov", expenses: "Xarajat", employees: "Xodim", leaves: "Ta’til", settings: "Sozlama", users: "Foydalanuvchi", demo: "Demo" };

export function SettingsPage() {
  const { me } = useAdmin();
  const director = me.role === "Direktor";
  const [tab, setTab] = useState<"access" | "modules" | "company" | "notify" | "contract" | "security" | "audit">(director ? "access" : "security");
  const tabs = [
    ...(director ? [{ value: "access" as const, label: "Xodimlar kirishi" }, { value: "modules" as const, label: "Modullar" }, { value: "company" as const, label: "Kompaniya" },
      { value: "notify" as const, label: "Telegram va SMS" }, { value: "contract" as const, label: "Shartnoma" }] : []),
    { value: "security" as const, label: "Xavfsizlik" },
    ...(director ? [{ value: "audit" as const, label: "Audit jurnali" }] : []),
  ];
  return (
    <>
      <PageHeader eyebrow="Platforma" title="Sozlamalar" text={director ? "Xodimlar kirishi, kompaniya ma’lumotlari va xavfsizlik." : "Akkauntingiz xavfsizligi."} />
      <Segmented value={tab} onChange={setTab} options={tabs} />
      {tab === "access" && <AccessTab />}
      {tab === "modules" && <ModulesTab />}
      {tab === "company" && <CompanyTab />}
      {tab === "notify" && <><TelegramCard /><SmsCard /></>}
      {tab === "contract" && <ContractTab />}
      {tab === "security" && <SecurityTab />}
      {tab === "audit" && <AuditTab />}
    </>
  );
}

function AccessTab() {
  const { data, navigate, notify, reload, me, canSee } = useAdmin();
  const [form, setForm] = useState<{ user?: User; employee?: Employee } | null>(null);
  const staff = data.employees.filter((employee) => employee.status !== "Ishdan ketgan");
  const accountOf = (employee: Employee) => data.users.find((user) => normalizePhone(user.phone) === normalizePhone(employee.phone));

  const toggle = async (user: User) => {
    const status = user.status === "Faol" ? "Bloklangan" : "Faol";
    try {
      await api.updateUser(user.id, { status });
      await reload();
      notify(status === "Faol" ? "Kirish ochildi." : "Kirish yopildi.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  const columns: Column<Employee>[] = [
    { label: "Xodim", render: (row) => <div className="a-person"><Avatar name={row.name} /><div className="a-cell"><b>{row.name}</b><small>{row.position} · {row.phone}</small></div></div> },
    { label: "Kirish", render: (row) => { const user = accountOf(row); return user ? <Badge tone={statusTone[user.status]}>{user.status}</Badge> : <Badge tone="gray">Kirish yo‘q</Badge>; } },
    { label: "Ruxsatlar", render: (row) => { const user = accountOf(row); return <span className="a-wrap">{user ? accessSummary(user) : "—"}</span>; } },
    { label: "Amal", render: (row) => {
      const user = accountOf(row);
      if (!user) return <button className="a-btn a-btn-primary" onClick={() => setForm({ employee: row })}><UserPlus size={15} /> Kirish berish</button>;
      return <div className="a-actions">
        <button className="a-btn" onClick={() => setForm({ user })}><Pencil size={15} /> Ruxsatlar</button>
        {user.id !== me.id && <button className="a-icon" aria-label={user.status === "Faol" ? "Kirishni yopish" : "Kirishni ochish"} onClick={() => void toggle(user)}>{user.status === "Faol" ? <Lock size={15} /> : <LockOpen size={15} />}</button>}
      </div>;
    } },
  ];

  return <Card title="Xodimlar kirishi" subtitle="Faqat Super Admin ko‘radi. Har bir xodimga kerakli bo‘limlarni oching.">
    {staff.length ? <DataTable columns={columns} rows={staff} rowKey={(row) => row.id} />
      : <Empty icon={<Users size={24} />} title="Hali xodim yo‘q" text="Avval HR bo‘limida xodim qo‘shing, keyin shu yerdan kirish bering." action={canSee("hr") ? <button className="a-btn a-btn-primary" onClick={() => navigate("hr")}><UserPlus size={16} /> Xodim qo‘shish</button> : undefined} />}
    {form && <AccessForm user={form.user} employee={form.employee} onClose={() => setForm(null)} />}
  </Card>;
}

function ModulesTab() {
  const { modules, save, notify } = useAdmin();
  if (!modules) return null;
  const toggle = async (key: ModuleKey) => {
    const next = !modules[key];
    if (key === "users" && !next && modules.hr) { notify("Avval HR modulini o‘chiring.", "error"); return; }
    if (key === "hr" && next && !modules.users) { notify("Avval Foydalanuvchilar modulini yoqing.", "error"); return; }
    try {
      await save("settings", { ...modules, [key]: next });
      notify(`${moduleLabels[key]} moduli ${next ? "yoqildi" : "o‘chirildi"}.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };
  return <Card title="Modullar" subtitle="O‘chirilgan modul ma’lumotlari saqlanadi, faqat menyudan yashiriladi."><div className="a-modules">
    {(Object.keys(moduleLabels) as ModuleKey[]).map((key) => {
      const soon = key === "cms" || key === "telegram";
      return <div key={key}><LayoutGrid size={18} /><span><b>{moduleLabels[key]}</b><small>{moduleText[key]}</small></span>
        <button className={`a-switch ${modules[key] ? "on" : ""}`} role="switch" aria-checked={modules[key]} aria-label={moduleLabels[key]} disabled={soon} onClick={() => void toggle(key)}><i /></button></div>;
    })}
  </div></Card>;
}

function CompanyTab() {
  const { company, save, notify } = useAdmin();
  const [form, setForm] = useState<Company>(company ?? { id: "company", name: "", phone: "", phone2: "", telegram: "", address: "", workHours: "" });
  const set = (key: keyof Company) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const [days, setDays] = useState(() => { const value = depositDays(company); return { min: String(value.min), max: String(value.max) }; });
  const { submit, error, setError, busy } = useSubmit(async () => {
    const min = Number(days.min);
    const max = Number(days.max);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 0 || max < min) { setError("Depozit muddatini tekshiring: eng kechi eng ertasidan kam bo‘lmasin."); return; }
    await save("settings", { ...form, depositMinDays: min, depositMaxDays: max });
    notify("Kompaniya ma’lumotlari saqlandi. Saytda ham yangilandi.");
  });
  return <Card title="Kompaniya ma’lumotlari" subtitle="Saytning pastki qismida ko‘rinadi."><form className="a-form a-form-grid" onSubmit={submit}>
    <Field label="Kompaniya nomi" full><input value={form.name} onChange={set("name")} /></Field>
    <Field label="Asosiy telefon"><input value={form.phone} onChange={set("phone")} /></Field>
    <Field label="Qo‘shimcha telefon"><input value={form.phone2} onChange={set("phone2")} /></Field>
    <Field label="Telegram"><input value={form.telegram} onChange={set("telegram")} /></Field>
    <Field label="Ish vaqti"><input value={form.workHours} onChange={set("workHours")} placeholder="Masalan, har kuni 09:00–21:00" /></Field>
    <Field label="Manzil" full><input value={form.address} onChange={set("address")} /></Field>
    <Field label="Depozit qaytarish: eng erta (kun)" hint="Mashina qaytgandan keyin"><input type="number" min="0" value={days.min} onChange={(event) => setDays((current) => ({ ...current, min: event.target.value }))} /></Field>
    <Field label="Depozit qaytarish: eng kechi (kun)"><input type="number" min="0" value={days.max} onChange={(event) => setDays((current) => ({ ...current, max: event.target.value }))} /></Field>
    {error && <div className="a-error full">{error}</div>}
    <div className="a-form-actions full"><button className="a-btn a-btn-primary" disabled={busy}><Building2 size={16} /> Saqlash</button></div>
  </form></Card>;
}

function SecurityTab() {
  const { me, notify, reload } = useAdmin();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (next.length < 6) { setError("Yangi parol kamida 6 belgidan iborat bo‘lsin."); return; }
    await api.changePassword(current, next);
    setCurrent("");
    setNext("");
    notify("Parol o‘zgartirildi.");
  });
  const clear = async () => {
    if (!window.confirm("Barcha demo buyurtma, mijoz va to‘lovlar o‘chirilsinmi? Haqiqiy yozuvlarga tegilmaydi.")) return;
    try {
      await api.clearDemo();
      await reload();
      notify("Demo ma’lumotlar tozalandi.");
    } catch (failure) {
      notify(failure instanceof Error ? failure.message : "Tozalab bo‘lmadi.", "error");
    }
  };
  return <>
    <Card title="Parolni o‘zgartirish" subtitle={`${me.name} · ${me.phone}`}><form className="a-form a-form-narrow" onSubmit={submit}>
      <Field label="Joriy parol"><input type="password" autoComplete="current-password" value={current} onChange={(event) => setCurrent(event.target.value)} /></Field>
      <Field label="Yangi parol"><input type="password" autoComplete="new-password" value={next} onChange={(event) => setNext(event.target.value)} /></Field>
      {error && <div className="a-error">{error}</div>}
      <div className="a-form-actions"><button className="a-btn a-btn-primary" disabled={busy}><KeyRound size={16} /> Parolni yangilash</button></div>
    </form></Card>
    {me.role === "Direktor" && <BackupCard />}
    {me.role === "Direktor" && <MailCard />}
    {me.role === "Direktor" && <Card title="Demo ma’lumotlar" subtitle="Ishga tushirishdan oldin namunaviy yozuvlarni o‘chiring.">
      <button className="a-btn a-btn-danger" onClick={() => void clear()}><Trash2 size={16} /> Demo ma’lumotlarni tozalash</button>
    </Card>}
  </>;
}

function MailCard() {
  const { notify } = useAdmin();
  const [form, setForm] = useState({ user: "", to: "", pass: "" });
  const [ready, setReady] = useState(false);
  useEffect(() => {
    api.mailSettings().then((mail) => { setForm({ user: mail.user, to: mail.to, pass: "" }); setReady(mail.ready); }).catch(() => undefined);
  }, []);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const { submit, error, busy } = useSubmit(async () => {
    await api.saveMail({ user: form.user, to: form.to, pass: form.pass || undefined });
    setForm((current) => ({ ...current, pass: "" }));
    setReady(true);
    notify("Pochta sozlamalari saqlandi.");
  });
  const test = async () => {
    try {
      await api.testMail();
      notify(`Sinov xati yuborildi: ${form.to}`);
    } catch (failure) {
      notify(failure instanceof Error ? failure.message : "Xat yuborilmadi.", "error");
    }
  };
  return <Card title="Parol tiklash pochtasi" subtitle="Parolni unutganda tasdiqlash kodi shu pochtaga keladi." actions={<Badge tone={ready ? "green" : "gold"}>{ready ? "Sozlangan" : "Sozlanmagan"}</Badge>}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Kod keladigan pochta"><input type="email" value={form.to} onChange={set("to")} /></Field>
      <Field label="Yuboruvchi Gmail"><input type="email" value={form.user} onChange={set("user")} placeholder="sizning@gmail.com" /></Field>
      <Field label="Gmail ilova paroli" hint="Google hisobi → Xavfsizlik → 2 bosqichli tasdiqlash → Ilova parollari. Oddiy Gmail paroli ishlamaydi." full><input type="password" autoComplete="new-password" value={form.pass} onChange={set("pass")} placeholder={ready ? "Saqlangan, o‘zgartirish uchun yozing" : "16 ta belgi"} /></Field>
      {error && <div className="a-error full">{error}</div>}
      <div className="a-form-actions full">
        <button type="button" className="a-btn" onClick={() => void test()} disabled={!ready}>Sinov xati</button>
        <button className="a-btn a-btn-primary" disabled={busy}>Saqlash</button>
      </div>
    </form>
  </Card>;
}

function AuditTab() {
  const { data } = useAdmin();
  const [search, setSearch] = useState("");
  const rows = data.audit.filter((entry) => `${entry.actor} ${entry.action} ${entry.detail} ${entry.itemId}`.toLocaleLowerCase("uz").includes(search.trim().toLocaleLowerCase("uz")));
  const columns: Column<AuditEntry>[] = [
    { label: "Vaqt", render: (row) => formatDateTime(row.at) },
    { label: "Xodim", render: (row) => <b>{row.actor}</b> },
    { label: "Amal", render: (row) => <Badge tone="gray">{row.action}</Badge> },
    { label: "Bo‘lim", render: (row) => collectionLabels[row.collection] ?? row.collection },
    { label: "Yozuv", render: (row) => row.detail || row.itemId },
  ];
  return <Card title="Audit jurnali" subtitle="Oxirgi 300 ta amal. Kim, qachon, nimani o‘zgartirgan.">
    <div className="a-filters"><SearchBox value={search} onChange={setSearch} placeholder="Xodim, amal yoki yozuv" /></div>
    {rows.length ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} /> : <Empty icon={<History size={24} />} title="Yozuv topilmadi" />}
  </Card>;
}

function Toggle({ label, text, on, onChange }: { label: string; text: string; on: boolean; onChange: (on: boolean) => void }) {
  return <div className="a-toggle-row"><span><b>{label}</b><small>{text}</small></span>
    <button type="button" className={`a-switch ${on ? "on" : ""}`} role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}><i /></button></div>;
}

function TelegramCard() {
  const { notify } = useAdmin();
  const [config, setConfig] = useState<TelegramSettings | null>(null);
  const [token, setToken] = useState("");
  const [chats, setChats] = useState("");
  const [found, setFound] = useState<{ id: string; title: string }[] | null>(null);
  const load = () => api.telegram().then((value) => { setConfig(value); setChats(value.chats.join(", ")); }).catch(() => undefined);
  useEffect(() => { void load(); }, []);
  const { submit, error, busy } = useSubmit(async () => {
    if (!config) return;
    await api.saveTelegram({ ...config, token: token.trim() || undefined, chats: chats.split(/[\s,;]+/).filter(Boolean) });
    setToken("");
    await load();
    notify("Telegram sozlamalari saqlandi.");
  });
  const run = async (action: () => Promise<unknown>, done: string) => {
    try {
      await action();
      notify(done);
    } catch (failure) {
      notify(failure instanceof Error ? failure.message : "Bajarilmadi.", "error");
    }
  };
  if (!config) return <Card title="Telegram bot"><p className="a-muted">Yuklanmoqda...</p></Card>;
  const set = (key: keyof TelegramSettings) => (on: boolean) => setConfig({ ...config, [key]: on });
  return <Card title="Telegram bot" subtitle="Yangi buyurtma, ertalabki xulosa va ogohlantirishlar telefoningizga keladi."
    actions={<Badge tone={config.ready ? "green" : "gold"}>{config.ready ? `Ulangan${config.bot ? `: @${config.bot}` : ""}` : "Ulanmagan"}</Badge>}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <ol className="a-steps full">
        <li>Telegramda <b>@BotFather</b> ga <code>/newbot</code> yozing, bot nomini bering va tokenni nusxalang.</li>
        <li>Tokenni pastga qo‘yib <b>Saqlash</b>ni bosing.</li>
        <li>O‘z botingizga <code>/start</code> yozing (guruh bo‘lsa, botni guruhga qo‘shing), keyin <b>Chatni topish</b>ni bosing.</li>
      </ol>
      <Field label="Bot token" hint={config.hasToken ? "Saqlangan. O‘zgartirish uchun yangisini yozing." : "Masalan, 7712345678:AAH..."} full><input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} placeholder={config.hasToken ? "••••••••" : "Bot token"} /></Field>
      <Field label="Chat ID" hint="Bir nechta bo‘lsa vergul bilan. Shaxsiy chat yoki guruh." full>
        <div className="a-inline"><input value={chats} onChange={(event) => setChats(event.target.value)} placeholder="123456789" />
          <button type="button" className="a-btn" disabled={!config.hasToken} onClick={() => void run(async () => { const list = await api.telegramChats(); setFound(list); if (!list.length) throw new Error("Hali hech kim botga yozmagan. Botga /start yuboring va qayta bosing."); }, "Chatlar topildi.")}><Bot size={15} /> Chatni topish</button></div>
      </Field>
      {found && found.length > 0 && <div className="a-chip-list full">{found.map((chat) => <button type="button" key={chat.id} className="a-chip" onClick={() => setChats((current) => [...new Set([...current.split(/[\s,;]+/).filter(Boolean), chat.id])].join(", "))}>+ {chat.title} <small>{chat.id}</small></button>)}</div>}
      <div className="a-toggles full">
        <Toggle label="Yangi buyurtma" text="Saytdan buyurtma tushishi bilan xabar" on={config.newOrders} onChange={set("newOrders")} />
        <Toggle label="Ertalabki xulosa" text="Bugun kim oladi, kim qaytaradi, qarz, depozit, hujjatlar" on={config.digest} onChange={set("digest")} />
        <Toggle label="Ogohlantirishlar" text="Kechikkan ijara, qarz muddati, sug‘urta va texnik ko‘rik" on={config.alerts} onChange={set("alerts")} />
        <Toggle label="Kunlik zaxira nusxa" text="Har kuni baza fayli shu chatga yuboriladi (parollarsiz)" on={config.backups} onChange={set("backups")} />
      </div>
      <Field label="Xulosa soati (Toshkent)"><select value={config.digestHour} onChange={(event) => setConfig({ ...config, digestHour: Number(event.target.value) })}>{Array.from({ length: 16 }, (_, index) => index + 6).map((hour) => <option key={hour} value={hour}>{String(hour).padStart(2, "0")}:00</option>)}</select></Field>
      {config.lastError && <div className="a-warn full">Oxirgi xato: {config.lastError}</div>}
      {error && <div className="a-error full">{error}</div>}
      <div className="a-form-actions full">
        <button type="button" className="a-btn" disabled={!config.ready} onClick={() => void run(api.telegramTest, "Sinov xabari yuborildi.")}><Send size={15} /> Sinov xabari</button>
        <button type="button" className="a-btn" disabled={!config.ready} onClick={() => void run(api.telegramDigest, "Xulosa yuborildi.")}>Xulosani hozir yuborish</button>
        <button className="a-btn a-btn-primary" disabled={busy}>Saqlash</button>
      </div>
    </form>
  </Card>;
}

const smsKeys = "{ism}, {raqam}, {avtomobil}, {sana}, {vaqt}, {telefon}";

function SmsCard() {
  const { notify } = useAdmin();
  const [config, setConfig] = useState<SmsSettings | null>(null);
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const load = () => api.sms().then(setConfig).catch(() => undefined);
  useEffect(() => { void load(); }, []);
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (!config) return;
    if (config.confirmText.trim().length < 10 || config.reminderText.trim().length < 10) { setError("SMS matnlarini to‘ldiring."); return; }
    await api.saveSms({ ...config, password: password || undefined });
    setPassword("");
    await load();
    notify("SMS sozlamalari saqlandi.");
  });
  if (!config) return null;
  const set = (key: keyof SmsSettings) => (event: { target: { value: string } }) => setConfig({ ...config, [key]: event.target.value });
  const test = async () => {
    try {
      await api.smsTest(phone);
      notify(`Sinov SMS yuborildi: ${phone}`);
    } catch (failure) {
      notify(failure instanceof Error ? failure.message : "SMS yuborilmadi.", "error");
    }
  };
  return <Card title="Mijozga SMS (Eskiz.uz)" subtitle="Buyurtma tasdiqlanganda va qaytarishdan bir kun oldin mijozga SMS boradi."
    actions={<Badge tone={config.ready ? "green" : "gold"}>{config.ready ? "Ulangan" : "Ulanmagan"}</Badge>}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <p className="a-muted full">eskiz.uz saytida ro‘yxatdan o‘ting, balansni to‘ldiring va pastdagi SMS matnlarini Eskizga moderatsiyaga yuboring. Tasdiqlanmagan matn yuborilmaydi.</p>
      <Field label="Eskiz email"><input type="email" value={config.email ?? ""} onChange={set("email")} placeholder="siz@example.uz" /></Field>
      <Field label="Eskiz paroli"><input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder={config.hasPassword ? "Saqlangan" : "Parol"} /></Field>
      <Field label="Yuboruvchi nomi" hint="Eskiz bergan nom. Odatda 4546"><input value={config.from} onChange={set("from")} /></Field>
      <div className="a-toggles full">
        <Toggle label="Tasdiqlanganda" text="Buyurtma tasdiqlanishi bilan mijozga SMS" on={config.onConfirm} onChange={(on) => setConfig({ ...config, onConfirm: on })} />
        <Toggle label="Qaytarish eslatmasi" text="Ijara tugashidan taxminan 20 soat oldin" on={config.reminder} onChange={(on) => setConfig({ ...config, reminder: on })} />
      </div>
      <Field label="Tasdiq SMS matni" hint={`O‘rniga qo‘yiladi: ${smsKeys}`} full><textarea rows={2} value={config.confirmText} onChange={set("confirmText")} /></Field>
      <Field label="Eslatma SMS matni" hint={`${config.reminderText.length} belgi. 160 dan oshsa, 2 ta SMS hisoblanadi.`} full><textarea rows={2} value={config.reminderText} onChange={set("reminderText")} /></Field>
      {config.lastError && <div className="a-warn full">Oxirgi xato: {config.lastError}</div>}
      {error && <div className="a-error full">{error}</div>}
      <Field label="Sinov uchun raqam"><input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+998 90 123 45 67" /></Field>
      <div className="a-form-actions full">
        <button type="button" className="a-btn" disabled={!config.ready || phone.replace(/\D/g, "").length < 9} onClick={() => void test()}><MessageSquareText size={15} /> Sinov SMS</button>
        <button className="a-btn a-btn-primary" disabled={busy}>Saqlash</button>
      </div>
    </form>
  </Card>;
}

function ContractTab() {
  const { data, save, notify } = useAdmin();
  const stored = data.settings.find((item) => item.id === "contract") as ContractSettings | undefined;
  const [form, setForm] = useState<ContractSettings>(stored ?? contractDefaults());
  const set = (key: keyof ContractSettings) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const { submit, error, busy } = useSubmit(async () => {
    await save("settings", { ...form, terms: form.terms.trim() || defaultTerms });
    notify("Shartnoma sozlamalari saqlandi.");
  });
  return <Card title="Ijara shartnomasi" subtitle="Buyurtma oynasidagi «Ijara shartnomasi» tugmasi shu ma’lumotlar bilan PDF chiqaradi.">
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Yuridik nom"><input value={form.legalName} onChange={set("legalName")} /></Field>
      <Field label="STIR (INN)"><input value={form.inn} onChange={set("inn")} inputMode="numeric" /></Field>
      <Field label="Direktor F.I.Sh."><input value={form.director} onChange={set("director")} /></Field>
      <Field label="Shahar"><input value={form.city} onChange={set("city")} /></Field>
      <Field label="Bank"><input value={form.bank} onChange={set("bank")} /></Field>
      <Field label="Hisob raqam"><input value={form.account} onChange={set("account")} inputMode="numeric" /></Field>
      <Field label="MFO"><input value={form.mfo} onChange={set("mfo")} inputMode="numeric" /></Field>
      <Field label="Shartnoma shartlari" hint="Har bir qator alohida band. {depozit_kun} o‘rniga depozit qaytarish muddati qo‘yiladi." full><textarea rows={10} value={form.terms} onChange={set("terms")} /></Field>
      <div className="a-warn full">Bu namunaviy matn. Mijozlar bilan ishlatishdan oldin yuristga ko‘rsating.</div>
      {error && <div className="a-error full">{error}</div>}
      <div className="a-form-actions full">
        <button type="button" className="a-btn" onClick={() => setForm((current) => ({ ...current, terms: defaultTerms }))}>Namunaviy matnni qaytarish</button>
        <button className="a-btn a-btn-primary" disabled={busy}><FileSignature size={16} /> Saqlash</button>
      </div>
    </form>
  </Card>;
}

function BackupCard() {
  const [info, setInfo] = useState<{ count: number; last: string | null; keep: number } | null>(null);
  useEffect(() => { api.backups().then(setInfo).catch(() => undefined); }, []);
  return <Card title="Zaxira nusxa" subtitle="Server har kuni bazaning to‘liq nusxasini saqlaydi. Oxirgi 30 kunlik nusxa turadi."
    actions={<Badge tone={info?.count ? "green" : "gold"}>{info?.count ? `${info.count} ta nusxa` : "Hali yo‘q"}</Badge>}>
    <div className="a-form">
      <p className="a-muted">{info?.last ? `Oxirgi nusxa: ${formatDateTime(info.last)}.` : "Birinchi nusxa server ishga tushgach bir daqiqada olinadi."} Telegramga ham har kuni yuborish uchun «Telegram va SMS» bo‘limida yoqing.</p>
      <div className="a-form-actions"><a className="a-btn a-btn-primary" href="/api/admin/backup" download><Download size={16} /> Hozirgi bazani yuklab olish</a><DatabaseBackup size={18} className="a-muted" /></div>
      <small className="a-muted">Faylda parollar va tokenlar bo‘lmaydi. Uni xavfsiz joyda saqlang: unda mijozlar ma’lumoti bor.</small>
    </div>
  </Card>;
}
