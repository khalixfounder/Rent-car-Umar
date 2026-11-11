import { useMemo, useState } from "react";
import { CalendarOff, Check, FileSpreadsheet, Pencil, Phone, UserMinus, UserPlus, Users, X } from "lucide-react";
import { dayKey, dayToIso, daysFromNow, formatDate, formatShortDate } from "../lib";
import type { Employee, Leave } from "../types";
import { useAdmin } from "./context";
import { activeFilters, saveExcel } from "./excel";
import { employeesSheet, leavesSheet } from "./reports";
import { Avatar, Badge, Card, DataTable, Empty, Field, FormFooter, Modal, PageHeader, ReasonModal, SearchBox, Segmented, Select, Stat, statusTone, useSubmit, type Column } from "./ui";

const departments = ["Boshqaruv", "Savdo", "Ijara", "Avtopark", "Moliya", "Ofis"];

export function HrPage() {
  const { data, can, save, notify, me } = useAdmin();
  const [tab, setTab] = useState<"staff" | "leaves">("staff");
  const [search, setSearch] = useState("");
  const [department, setDepartment] = useState("Barcha bo‘limlar");
  const [status, setStatus] = useState<Employee["status"] | "all">("all");
  const [editing, setEditing] = useState<Employee | "new" | null>(null);
  const [leaving, setLeaving] = useState<Employee | null>(null);
  const [addLeave, setAddLeave] = useState(false);
  const writable = can("employees");

  const employeeName = (id: string) => data.employees.find((employee) => employee.id === id)?.name ?? "Xodim";
  const today = dayKey(new Date());
  const onLeave = useMemo(() => new Set(data.leaves.filter((leave) => leave.status === "Tasdiqlangan" && leave.from <= today && leave.to >= today).map((leave) => leave.employeeId)), [data.leaves, today]);
  const statusOf = (employee: Employee): Employee["status"] => (employee.status === "Faol" && onLeave.has(employee.id) ? "Ta’tilda" : employee.status);

  const matching = data.employees.filter((employee) => (department === "Barcha bo‘limlar" || employee.department === department) &&
    `${employee.name} ${employee.position} ${employee.phone}`.toLocaleLowerCase("uz").includes(search.trim().toLocaleLowerCase("uz")));
  const rows = status === "all" ? matching.filter((employee) => employee.status !== "Ishdan ketgan") : matching.filter((employee) => statusOf(employee) === status);
  const count = (value: Employee["status"]) => matching.filter((employee) => statusOf(employee) === value).length;
  const pending = data.leaves.filter((leave) => leave.status === "Kutilmoqda");
  const leaves = [...data.leaves].sort((a, b) => b.from.localeCompare(a.from));

  const decide = async (leave: Leave, next: Leave["status"]) => {
    try {
      await save("leaves", { ...leave, status: next });
      notify(next === "Tasdiqlangan" ? "So‘rov tasdiqlandi." : "So‘rov rad etildi.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  const columns: Column<Employee>[] = [
    { label: "Xodim", render: (row) => <div className="a-person"><Avatar name={row.name} /><div className="a-cell"><b>{row.name}</b><small>{row.position}</small></div></div> },
    { label: "Bo‘lim", render: (row) => row.department },
    { label: "Telefon", render: (row) => <a className="a-tel" href={`tel:${row.phone.replace(/[^\d+]/g, "")}`} onClick={(event) => event.stopPropagation()}><Phone size={13} /> {row.phone}</a> },
    { label: "Ishga kirgan", hideOnMobile: true, render: (row) => formatDate(row.hiredAt) },
    { label: "Holat", render: (row) => <Badge tone={statusTone[statusOf(row)]}>{statusOf(row)}</Badge> },
    { label: "Amallar", render: (row) => writable ? <div className="a-actions">
      <button className="a-icon" aria-label={`${row.name}ni tahrirlash`} onClick={() => setEditing(row)}><Pencil size={15} /></button>
      {row.status !== "Ishdan ketgan" && <button className="a-icon" aria-label={`${row.name}ni ishdan bo‘shatish`} title="Ishdan bo‘shatish" onClick={() => setLeaving(row)}><UserMinus size={15} /></button>}
    </div> : null },
  ];
  const leaveColumns: Column<Leave>[] = [
    { label: "Xodim", render: (row) => <b>{employeeName(row.employeeId)}</b> },
    { label: "Turi", render: (row) => row.type },
    { label: "Sana", render: (row) => `${formatShortDate(row.from)} – ${formatShortDate(row.to)}` },
    { label: "Sabab", hideOnMobile: true, render: (row) => row.reason || "—" },
    { label: "Holat", render: (row) => <div className="a-cell"><Badge tone={statusTone[row.status]}>{row.status}</Badge>{row.decidedBy && <small>{row.decidedBy}</small>}</div> },
    { label: "Amal", render: (row) => row.status === "Kutilmoqda" && can("leaves") ? <div className="a-actions">
      <button className="a-btn" onClick={() => void decide(row, "Tasdiqlangan")}><Check size={15} /> Tasdiqlash</button>
      <button className="a-icon" aria-label="Rad etish" onClick={() => void decide(row, "Rad etilgan")}><X size={16} /></button>
    </div> : null },
  ];

  const exportRows = () => void (tab === "leaves"
    ? saveExcel("tatillar", [leavesSheet(leaves, data)], me.name, notify, `${leaves.length} ta ta’til so‘rovi Excel faylga chiqarildi.`)
    : saveExcel("xodimlar", [employeesSheet(rows, data, today, activeFilters([
      ["Bo‘lim", department, "Barcha bo‘limlar"], ["Holat", status === "all" ? "Ishlayotganlar" : status, ""], ["Qidiruv", search.trim(), ""],
    ]))], me.name, notify, `${rows.length} ta xodim Excel faylga chiqarildi.`));

  return (
    <>
      <PageHeader eyebrow="Jamoa" title="HR va xodimlar" text="Xodimlar kartasi, bo‘limlar va ta’til so‘rovlari."
        actions={<>
          <button className="a-btn" onClick={exportRows} disabled={tab === "leaves" ? !leaves.length : !rows.length}><FileSpreadsheet size={16} /> Excel</button>
          {can("leaves") && <button className="a-btn" onClick={() => setAddLeave(true)} disabled={!data.employees.length}><CalendarOff size={16} /> Ta’til so‘rovi</button>}
          {writable && <button className="a-btn a-btn-primary" onClick={() => setEditing("new")}><UserPlus size={16} /> Xodim qo‘shish</button>}
        </>} />
      <div className="a-stats">
        <Stat label="Faol xodimlar" value={count("Faol")} icon={<Users size={17} />} onClick={() => { setTab("staff"); setStatus("Faol"); }} />
        <Stat label="Ta’tilda" value={count("Ta’tilda")} onClick={() => { setTab("staff"); setStatus("Ta’tilda"); }} />
        <Stat label="Kutilayotgan so‘rovlar" value={pending.length} tone={pending.length ? "gold" : undefined} onClick={() => setTab("leaves")} />
        <Stat label="Bo‘limlar" value={new Set(data.employees.filter((employee) => employee.status !== "Ishdan ketgan").map((employee) => employee.department)).size} />
      </div>
      <Card>
        <Segmented value={tab} onChange={setTab} options={[{ value: "staff", label: "Xodimlar", count: rows.length }, { value: "leaves", label: "Ta’til so‘rovlari", count: pending.length }]} />
        {tab === "staff" ? <>
          <div className="a-filters">
            <SearchBox value={search} onChange={setSearch} placeholder="Ism, lavozim yoki telefon" />
            <Select label="Bo‘lim" value={department} onChange={setDepartment} options={["Barcha bo‘limlar", ...departments]} />
            <Select label="Holat" value={status} onChange={(value) => setStatus(value as typeof status)} options={[{ value: "all", label: "Ishlayotganlar" }, { value: "Faol", label: "Faol" }, { value: "Ta’tilda", label: "Ta’tilda" }, { value: "Ishdan ketgan", label: "Ishdan ketgan" }]} />
          </div>
          {rows.length ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} /> : <Empty icon={<Users size={24} />} title={data.employees.length ? "Xodim topilmadi" : "Hali xodim qo‘shilmagan"} text="Birinchi xodimingizni qo‘shing." action={writable ? <button className="a-btn a-btn-primary" onClick={() => setEditing("new")}><UserPlus size={16} /> Xodim qo‘shish</button> : undefined} />}
        </> : leaves.length ? <DataTable columns={leaveColumns} rows={leaves} rowKey={(row) => row.id} /> : <Empty icon={<CalendarOff size={24} />} title="Ta’til so‘rovi yo‘q" />}
      </Card>
      {editing && <EmployeeForm employee={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {addLeave && <LeaveForm onClose={() => setAddLeave(false)} />}
      {leaving && <ReasonModal title={`${leaving.name}: ishdan bo‘shatish`} text="Xodim kartasi va tarixi saqlanadi. Tizim akkauntini Foydalanuvchilar bo‘limida bloklang." label="Sabab" confirm="Tasdiqlash" onClose={() => setLeaving(null)}
        onConfirm={async (reason) => { await save("employees", { ...leaving, status: "Ishdan ketgan", leftAt: new Date().toISOString(), note: [leaving.note, `Ketish sababi: ${reason}`].filter(Boolean).join("\n") }); notify("Xodim holati yangilandi."); setLeaving(null); }} />}
    </>
  );
}

function EmployeeForm({ employee, onClose }: { employee?: Employee; onClose: () => void }) {
  const { save, notify, me } = useAdmin();
  const [form, setForm] = useState({
    name: employee?.name ?? "", phone: employee?.phone ?? "", email: employee?.email ?? "", position: employee?.position ?? "", department: employee?.department ?? "Savdo",
    hiredAt: employee ? dayKey(employee.hiredAt) : dayKey(new Date()), manager: employee?.manager ?? "", emergency: employee?.emergency ?? "", note: employee?.note ?? "",
  });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (form.name.trim().length < 2) { setError("Xodim ismini kiriting."); return; }
    if (form.phone.replace(/\D/g, "").length < 9) { setError("Telefon raqamini to‘liq kiriting."); return; }
    if (form.position.trim().length < 2) { setError("Lavozimni kiriting."); return; }
    await save("employees", {
      ...(employee ?? { status: "Faol" as const }), name: form.name.trim(), phone: form.phone.trim(), email: form.email.trim() || undefined, position: form.position.trim(), department: form.department,
      hiredAt: dayToIso(form.hiredAt), manager: form.manager.trim() || undefined, emergency: form.emergency.trim() || undefined, note: form.note.trim() || undefined,
    } as Employee);
    notify(employee ? "Xodim ma’lumotlari yangilandi." : me.role === "Direktor" ? `${form.name.trim()} qo‘shildi. Kirish berish: Sozlamalar → Xodimlar kirishi.` : `${form.name.trim()} jamoaga qo‘shildi.`);
    onClose();
  });
  return <Modal wide title={employee ? "Xodimni tahrirlash" : "Yangi xodim"} text="Faqat ish uchun kerakli ma’lumotlarni kiriting." onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Ism familiya"><input autoFocus value={form.name} onChange={set("name")} /></Field>
      <Field label="Telefon"><input type="tel" value={form.phone} onChange={set("phone")} placeholder="+998 90 123 45 67" /></Field>
      <Field label="Lavozim"><input value={form.position} onChange={set("position")} placeholder="Ijara menejeri" /></Field>
      <Field label="Bo‘lim"><select value={form.department} onChange={set("department")}>{departments.map((item) => <option key={item}>{item}</option>)}</select></Field>
      <Field label="Ishga kirgan sana"><input type="date" value={form.hiredAt} onChange={set("hiredAt")} /></Field>
      <Field label="Email (ixtiyoriy)"><input type="email" value={form.email} onChange={set("email")} /></Field>
      <Field label="Bevosita rahbar (ixtiyoriy)"><input value={form.manager} onChange={set("manager")} /></Field>
      <Field label="Favqulodda aloqa (ixtiyoriy)"><input value={form.emergency} onChange={set("emergency")} /></Field>
      <Field label="Izoh" full><textarea rows={2} value={form.note} onChange={set("note")} /></Field>
      <div className="full"><FormFooter error={error} busy={busy} label={employee ? "Saqlash" : "Xodimni qo‘shish"} onCancel={onClose} /></div>
    </form>
  </Modal>;
}

function LeaveForm({ onClose }: { onClose: () => void }) {
  const { data, save, notify } = useAdmin();
  const staff = data.employees.filter((employee) => employee.status !== "Ishdan ketgan");
  const [employeeId, setEmployeeId] = useState(staff[0]?.id ?? "");
  const [type, setType] = useState<Leave["type"]>("Ta’til");
  const [from, setFrom] = useState(dayKey(daysFromNow(1)));
  const [to, setTo] = useState(dayKey(daysFromNow(7)));
  const [reason, setReason] = useState("");
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (!employeeId) { setError("Xodimni tanlang."); return; }
    if (!from || !to || from > to) { setError("Sanalarni tekshiring."); return; }
    await save("leaves", { employeeId, type, from, to, reason: reason.trim() || undefined, status: "Kutilmoqda" } as Leave);
    notify("Ta’til so‘rovi yaratildi.");
    onClose();
  });
  return <Modal title="Ta’til so‘rovi" onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Xodim" full><select value={employeeId} onChange={(event) => setEmployeeId(event.target.value)}>{staff.map((employee) => <option key={employee.id} value={employee.id}>{employee.name}</option>)}</select></Field>
      <Field label="Turi" full><select value={type} onChange={(event) => setType(event.target.value as Leave["type"])}><option>Ta’til</option><option>Kasallik</option><option>Shaxsiy sabab</option></select></Field>
      <Field label="Boshlanish"><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></Field>
      <Field label="Tugash"><input type="date" value={to} min={from} onChange={(event) => setTo(event.target.value)} /></Field>
      <Field label="Izoh" full><textarea rows={2} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
      <div className="full"><FormFooter error={error} busy={busy} label="Yaratish" onCancel={onClose} /></div>
    </form>
  </Modal>;
}
