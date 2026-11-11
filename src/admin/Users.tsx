import { useState } from "react";
import { KeyRound, Lock, LockOpen, Pencil, ShieldCheck, UserPlus } from "lucide-react";
import { api } from "../api";
import { formatDateTime } from "../lib";
import type { AccessLevel, Role, SectionKey, Sections, User } from "../types";
import { useAdmin } from "./context";
import { Avatar, Badge, Card, DataTable, Empty, Field, FormFooter, Modal, PageHeader, SearchBox, Segmented, Stat, statusTone, useSubmit, type Column } from "./ui";

const noAccess: Sections = { orders: "none", fleet: "none", crm: "none", finance: "none", expenses: "none", hr: "none", site: "none" };

const presets: { role: Role; label: string; text: string; sections: Sections }[] = [
  { role: "Xodim", label: "Faqat tanlangan", text: "Pastdan har bir bo‘limni o‘zingiz belgilaysiz", sections: noAccess },
  { role: "Operator", label: "Operator", text: "Buyurtma va CRM. Moliya ko‘rinmaydi", sections: { ...noAccess, orders: "edit", fleet: "view", crm: "edit" } },
  { role: "Menejer", label: "Menejer", text: "Buyurtma, avtopark, CRM, xarajat kiritish", sections: { ...noAccess, orders: "edit", fleet: "edit", crm: "edit", finance: "view", expenses: "edit", site: "edit" } },
  { role: "Hisobchi", label: "Hisobchi", text: "To‘lovlar va xarajatlar", sections: { ...noAccess, orders: "view", fleet: "view", crm: "view", finance: "edit", expenses: "edit" } },
  { role: "HR", label: "HR", text: "Faqat xodimlar va ta’tillar", sections: { ...noAccess, hr: "edit" } },
];

const sectionLabels: { key: SectionKey; label: string }[] = [
  { key: "orders", label: "Buyurtmalar va ijaralar" },
  { key: "fleet", label: "Avtopark" },
  { key: "crm", label: "Mijozlar CRM" },
  { key: "finance", label: "Moliya" },
  { key: "expenses", label: "Xarajatlar" },
  { key: "hr", label: "HR va xodimlar" },
  { key: "site", label: "Sayt avtomobillari" },
];

const levelOptions: { value: AccessLevel; label: string }[] = [
  { value: "none", label: "Yo‘q" },
  { value: "view", label: "Ko‘rish" },
  { value: "edit", label: "Qo‘shish" },
];

export const accessSummary = (user: User) => {
  if (user.role === "Direktor") return "Super Admin: hamma ruxsat";
  const sections = user.sections ?? presets.find((item) => item.role === user.role)?.sections ?? noAccess;
  const open = sectionLabels.filter(({ key }) => sections[key] !== "none").map(({ key, label }) => `${label}${sections[key] === "view" ? " (ko‘rish)" : ""}`);
  return open.length ? open.join(", ") : "Hech qaysi bo‘lim ochilmagan";
};

export function UsersPage() {
  const { data, me, notify, reload } = useAdmin();
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [password, setPassword] = useState<User | null>(null);
  const rows = data.users.filter((user) => `${user.name} ${user.phone} ${user.role}`.toLocaleLowerCase("uz").includes(search.trim().toLocaleLowerCase("uz")));

  const toggle = async (user: User) => {
    const status = user.status === "Faol" ? "Bloklangan" : "Faol";
    if (status === "Bloklangan" && !window.confirm(`${user.name} bloklansinmi? Barcha sessiyalari yopiladi.`)) return;
    try {
      await api.updateUser(user.id, { status });
      await reload();
      notify(status === "Faol" ? "Akkaunt faollashtirildi." : "Akkaunt bloklandi.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  const columns: Column<User>[] = [
    { label: "Foydalanuvchi", render: (row) => <div className="a-person"><Avatar name={row.name} /><div className="a-cell"><b>{row.name}{row.id === me.id && " (siz)"}</b><small>{row.phone}</small></div></div> },
    { label: "Rol", render: (row) => <Badge tone={row.role === "Direktor" ? "dark" : "gray"}>{row.role === "Direktor" ? "Super Admin" : row.role}</Badge> },
    { label: "Ruxsatlar", render: (row) => <span className="a-wrap">{accessSummary(row)}</span> },
    { label: "Oxirgi kirish", hideOnMobile: true, render: (row) => (row.lastLoginAt ? formatDateTime(row.lastLoginAt) : "Hali kirmagan") },
    { label: "Holat", render: (row) => <Badge tone={statusTone[row.status]}>{row.status}</Badge> },
    { label: "Amallar", render: (row) => <div className="a-actions">
      <button className="a-icon" aria-label={`${row.name}ni tahrirlash`} onClick={() => setEditing(row)}><Pencil size={15} /></button>
      <button className="a-icon" aria-label={`${row.name} parolini yangilash`} title="Parolni yangilash" onClick={() => setPassword(row)}><KeyRound size={15} /></button>
      {row.id !== me.id && <button className="a-icon" aria-label={row.status === "Faol" ? "Bloklash" : "Faollashtirish"} onClick={() => void toggle(row)}>{row.status === "Faol" ? <Lock size={15} /> : <LockOpen size={15} />}</button>}
    </div> },
  ];

  return (
    <>
      <PageHeader eyebrow="Kirish va ruxsatlar" title="Foydalanuvchilar" text="Kim tizimga kirishi va nimani ko‘rishini boshqaring."
        actions={<button className="a-btn a-btn-primary" onClick={() => setEditing("new")}><UserPlus size={16} /> Foydalanuvchi qo‘shish</button>} />
      <div className="a-stats">
        <Stat label="Jami" value={data.users.length} icon={<ShieldCheck size={17} />} />
        <Stat label="Faol" value={data.users.filter((user) => user.status === "Faol").length} />
        <Stat label="Bloklangan" value={data.users.filter((user) => user.status === "Bloklangan").length} />
        <Stat label="Super Admin" value={data.users.filter((user) => user.role === "Direktor").length} />
      </div>
      <Card>
        <div className="a-filters"><SearchBox value={search} onChange={setSearch} placeholder="Ism, telefon yoki rol" /></div>
        {rows.length ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} /> : <Empty title="Foydalanuvchi topilmadi" />}
      </Card>
      {editing && <AccessForm user={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {password && <PasswordForm user={password} onClose={() => setPassword(null)} />}
    </>
  );
}

export function AccessForm({ user, employee, onClose }: { user?: User; employee?: { name: string; phone: string }; onClose: () => void }) {
  const { notify, reload, me } = useAdmin();
  const [name, setName] = useState(user?.name ?? employee?.name ?? "");
  const [phone, setPhone] = useState(user?.phone ?? employee?.phone ?? "");
  const [password, setPassword] = useState("");
  const isDirector = user?.role === "Direktor";
  const [role, setRole] = useState<Role>(user?.role ?? "Xodim");
  const [sections, setSections] = useState<Sections>(user?.sections ?? presets.find((item) => item.role === user?.role)?.sections ?? noAccess);
  const pick = (next: Role) => {
    setRole(next);
    setSections(presets.find((item) => item.role === next)?.sections ?? noAccess);
  };
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (!isDirector && !Object.values(sections).some((level) => level !== "none")) { setError("Kamida bitta bo‘limni oching."); return; }
    if (user) await api.updateUser(user.id, isDirector ? { name } : { name, role, sections });
    else await api.createUser({ name, phone, role, sections, password });
    await reload();
    notify(user ? "Ruxsatlar yangilandi. Xodim keyingi kirishda yangisini ko‘radi." : `${name} uchun kirish ochildi. Login: ${phone}`);
    onClose();
  });
  return <Modal wide title={user ? "Kirish va ruxsatlar" : "Kabinetga kirish berish"} text={user ? `${user.name} · ${user.phone}` : "Xodim shu telefon va parol bilan kiradi."} onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Ism familiya"><input autoFocus value={name} onChange={(event) => setName(event.target.value)} /></Field>
      <Field label="Telefon (login)"><input type="tel" value={phone} disabled={Boolean(user)} onChange={(event) => setPhone(event.target.value)} placeholder="+998 90 123 45 67" /></Field>
      {!user && <Field label="Boshlang‘ich parol" hint="Kamida 6 belgi. Xodimga aytib bering." full><input type="text" autoComplete="off" value={password} onChange={(event) => setPassword(event.target.value)} /></Field>}
      {isDirector ? <div className="a-note full">Super Admin hamma bo‘limga kiradi, cheklab bo‘lmaydi.</div> : <>
        <Field label="Tayyor shablon" hint={presets.find((item) => item.role === role)?.text} full><select value={role} onChange={(event) => pick(event.target.value as Role)} disabled={user?.id === me.id}>{presets.map((item) => <option key={item.role} value={item.role}>{item.label}</option>)}</select></Field>
        <div className="a-perms full">
          <span>Bo‘limlar bo‘yicha ruxsat</span>
          {sectionLabels.map(({ key, label }) => <div key={key}><b>{label}</b>
            <Segmented value={sections[key]} onChange={(level) => setSections((current) => ({ ...current, [key]: level }))} options={levelOptions} />
          </div>)}
        </div>
      </>}
      <div className="full"><FormFooter error={error} busy={busy} label={user ? "Saqlash" : "Kirish berish"} onCancel={onClose} /></div>
    </form>
  </Modal>;
}

function PasswordForm({ user, onClose }: { user: User; onClose: () => void }) {
  const { notify, me, logout } = useAdmin();
  const [password, setPassword] = useState("");
  const { submit, error, busy } = useSubmit(async () => {
    await api.updateUser(user.id, { password });
    notify("Parol yangilandi. Eski sessiyalar yopildi.");
    onClose();
    if (user.id === me.id) logout();
  });
  return <Modal title={`${user.name}: yangi parol`} onClose={onClose}>
    <form className="a-form" onSubmit={submit}>
      <Field label="Yangi parol" hint="Kamida 6 belgi"><input autoFocus type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} /></Field>
      <FormFooter error={error} busy={busy} label="Saqlash" onCancel={onClose} />
    </form>
  </Modal>;
}
