import { useMemo, useState } from "react";
import { AlertTriangle, CalendarClock, Check, CheckCircle2, Clock3, FileSpreadsheet, ListChecks, Plus, RotateCcw } from "lucide-react";
import { dayKey, daysFromNow, formatDateTime, inRange, shortWeekdays, type DateRange } from "../lib";
import type { Activity } from "../types";
import { useAdmin } from "./context";
import { activeFilters, periodLabel, saveExcel } from "./excel";
import { tasksSheet } from "./reports";
import { Badge, Card, DataTable, DateRangeFilter, Empty, Field, FormFooter, Modal, PageHeader, SearchBox, Segmented, Stat, useSubmit, type Column, type Tone } from "./ui";

type TaskState = "done" | "active" | "today" | "late";

export const states: { key: TaskState; label: string; tone: Tone; className: string }[] = [
  { key: "done", label: "Bajarildi", tone: "green", className: "done" },
  { key: "active", label: "Jarayonda", tone: "blue", className: "active" },
  { key: "today", label: "Bugun tugaydi", tone: "gold", className: "today" },
  { key: "late", label: "Kechikkan", tone: "red", className: "late" },
];

export const taskState = (task: Activity, now: number): TaskState => {
  if (task.doneAt) return "done";
  if (!task.dueAt) return "active";
  if (new Date(task.dueAt).getTime() < now) return "late";
  return dayKey(task.dueAt) === dayKey(new Date(now)) ? "today" : "active";
};

const duration = (ms: number) => {
  const minutes = Math.floor(Math.abs(ms) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days) return `${days} kun ${hours} soat`;
  if (hours) return `${hours} soat ${minutes % 60} daqiqa`;
  return `${Math.max(1, minutes)} daqiqa`;
};

export const timeText = (task: Activity, now: number) => {
  if (task.doneAt) {
    if (!task.dueAt) return "Bajarilgan";
    const gap = new Date(task.doneAt).getTime() - new Date(task.dueAt).getTime();
    return gap <= 0 ? "Vaqtida bajarilgan" : `${duration(gap)} kechikib bajarilgan`;
  }
  if (!task.dueAt) return "Muddatsiz";
  const left = new Date(task.dueAt).getTime() - now;
  return left >= 0 ? `${duration(left)} qoldi` : `${duration(left)} kechikdi`;
};

const elapsed = (task: Activity, now: number) => {
  if (task.doneAt) return 100;
  if (!task.dueAt || !task.createdAt) return 0;
  const start = new Date(task.createdAt).getTime();
  const end = new Date(task.dueAt).getTime();
  if (end <= start) return 100;
  return Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100));
};

export function TasksPage() {
  const { data, can, save, notify, now, openCustomer, me } = useAdmin();
  const [status, setStatus] = useState<TaskState | "open" | "all">("open");
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<DateRange>({ from: "", to: "" });
  const [adding, setAdding] = useState(false);
  const writable = can("activities");

  const customerName = (id: string) => data.customers.find((customer) => customer.id === id)?.name ?? "Mijoz";
  const all = useMemo(() => data.activities.filter((activity) => activity.kind === "Vazifa"), [data.activities]);
  const text = search.trim().toLocaleLowerCase("uz");
  const matching = all.filter((task) => inRange(task.dueAt, range) && `${task.text} ${customerName(task.customerId)} ${task.author}`.toLocaleLowerCase("uz").includes(text));
  const count = (key: TaskState) => matching.filter((task) => taskState(task, now) === key).length;
  const open = matching.length - count("done");
  const rows = matching
    .filter((task) => status === "all" || (status === "open" ? !task.doneAt : taskState(task, now) === status))
    .sort((a, b) => Number(Boolean(a.doneAt)) - Number(Boolean(b.doneAt)) || (a.dueAt ?? "9").localeCompare(b.dueAt ?? "9"));

  const week = Array.from({ length: 7 }, (_, index) => daysFromNow(index));
  const perDay = week.map((day) => all.filter((task) => !task.doneAt && task.dueAt && dayKey(task.dueAt) === dayKey(day)).length);
  const peak = Math.max(...perDay, 1);

  const toggle = async (task: Activity) => {
    try {
      await save("activities", { ...task, doneAt: task.doneAt ? undefined : new Date().toISOString() });
      notify(task.doneAt ? "Vazifa qayta ochildi." : "Vazifa bajarildi.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  const exportRows = () => void saveExcel("vazifalar", [tasksSheet(rows, data, now, [
    periodLabel(range, "Muddat"),
    ...activeFilters([["Holat", status === "all" ? "" : status === "open" ? "Bajarilmagan" : states.find((item) => item.key === status)?.label ?? "", ""], ["Qidiruv", search.trim(), ""]]),
  ])], me.name, notify, `${rows.length} ta vazifa Excel faylga chiqarildi.`);

  const columns: Column<Activity>[] = [
    { label: "Vazifa", render: (row) => <div className="a-cell a-task-title"><b className={row.doneAt ? "struck" : ""}>{row.text}</b><small>{customerName(row.customerId)} · {row.author}</small></div> },
    { label: "Muddat", render: (row) => (row.dueAt ? formatDateTime(row.dueAt) : "Muddatsiz") },
    { label: "Qolgan vaqt", render: (row) => {
      const state = taskState(row, now);
      return <div className="a-time-left"><b className={state === "late" ? "a-text-red" : ""}>{timeText(row, now)}</b>
        {row.dueAt && !row.doneAt && <span role="img" aria-label={`Vaqtning ${Math.round(elapsed(row, now))} foizi o‘tgan`}><i className={state} style={{ width: `${elapsed(row, now)}%` }} /></span>}</div>;
    } },
    { label: "Holat", render: (row) => { const state = states.find((item) => item.key === taskState(row, now))!; return <Badge tone={state.tone}>{state.label}</Badge>; } },
    { label: "Amal", render: (row) => writable ? <button className={`a-btn ${row.doneAt ? "" : "a-btn-primary"}`} onClick={(event) => { event.stopPropagation(); void toggle(row); }}>{row.doneAt ? <><RotateCcw size={15} /> Qayta ochish</> : <><Check size={15} /> Bajarildi</>}</button> : null },
  ];

  return (
    <>
      <PageHeader eyebrow="Mijozlar bilan ishlash" title="Vazifalar" text="Har bir vazifaning holati va qancha vaqt qolgani."
        actions={<>
          <button className="a-btn" onClick={exportRows} disabled={!rows.length}><FileSpreadsheet size={16} /> Excel</button>
          {writable && <button className="a-btn a-btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Yangi vazifa</button>}
        </>} />
      <div className="a-stats">
        <Stat label="Jami vazifalar" value={matching.length} icon={<ListChecks size={17} />} onClick={() => setStatus("all")} />
        <Stat label="Bajarildi" value={count("done")} hint={matching.length ? `${Math.round((count("done") / matching.length) * 100)}% bajarilgan` : undefined} icon={<CheckCircle2 size={17} />} onClick={() => setStatus("done")} />
        <Stat label="Bajarilmagan" value={open} hint={`${count("today")} tasi bugun tugaydi`} tone={count("today") ? "gold" : undefined} icon={<Clock3 size={17} />} onClick={() => setStatus("open")} />
        <Stat label="Kechikkan" value={count("late")} tone={count("late") ? "red" : undefined} icon={<AlertTriangle size={17} />} onClick={() => setStatus("late")} />
      </div>
      <div className="a-grid-2">
        <Card title="Vazifalar holati" subtitle={matching.length ? `Jami ${matching.length} ta vazifa` : undefined}>
          {matching.length ? <>
            <div className="a-task-bar" role="img" aria-label={states.map((item) => `${item.label}: ${count(item.key)}`).join(", ")}>
              {states.filter((item) => count(item.key)).map((item) => <button key={item.key} className={item.className} style={{ flexGrow: count(item.key) }} title={`${item.label}: ${count(item.key)} ta`} aria-label={`${item.label}: ${count(item.key)} ta`} onClick={() => setStatus(item.key)} />)}
            </div>
            <div className="a-task-legend">{states.map((item) => <button key={item.key} onClick={() => setStatus(item.key)}>
              <i className={item.className} /><span>{item.label}</span><b>{count(item.key)}</b><small>{Math.round((count(item.key) / matching.length) * 100)}%</small>
            </button>)}</div>
          </> : <Empty icon={<ListChecks size={22} />} title="Vazifa yo‘q" />}
        </Card>
        <Card title="Keyingi 7 kun" subtitle="Har kuni nechta vazifa muddati tugaydi">
          {perDay.some(Boolean) ? <div className="a-bars a-bars-tasks">{perDay.map((value, index) => <div key={index} title={`${formatDateTime(week[index].toISOString()).split(",")[0]}: ${value} ta vazifa`} className={index === 0 ? "today" : ""}><span>{value || ""}</span><i style={{ height: `${value ? Math.max(6, (value / peak) * 100) : 2}%` }} /><small>{shortWeekdays[week[index].getDay()]}</small></div>)}</div>
            : <Empty icon={<CalendarClock size={22} />} title="Yaqin kunlarda muddat yo‘q" />}
        </Card>
      </div>
      <Card>
        <div className="a-filters"><DateRangeFilter value={range} onChange={setRange} /></div>
        <div className="a-filters"><SearchBox value={search} onChange={setSearch} placeholder="Vazifa, mijoz yoki muallif" /></div>
        <Segmented value={status} onChange={setStatus} options={[{ value: "open", label: "Bajarilmagan", count: open }, { value: "late", label: "Kechikkan", count: count("late") }, { value: "today", label: "Bugun", count: count("today") }, { value: "done", label: "Bajarildi", count: count("done") }, { value: "all", label: "Hammasi", count: matching.length }]} />
        {rows.length ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.id} onRow={(row) => openCustomer(row.customerId)} rowClass={(row) => (taskState(row, now) === "late" ? "a-row-late" : "")} />
          : <Empty icon={<ListChecks size={24} />} title="Vazifa topilmadi" text="Filtrni o‘zgartiring yoki yangi vazifa qo‘shing." action={writable ? <button className="a-btn a-btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Yangi vazifa</button> : undefined} />}
      </Card>
      {adding && <TaskForm onClose={() => setAdding(false)} />}
    </>
  );
}

const localTomorrow = () => `${dayKey(daysFromNow(1))}T10:00`;

function TaskForm({ onClose }: { onClose: () => void }) {
  const { data, me, save, notify } = useAdmin();
  const [customerId, setCustomerId] = useState(data.customers[0]?.id ?? "");
  const [text, setText] = useState("");
  const [due, setDue] = useState(localTomorrow);
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (!customerId) { setError("Mijozni tanlang."); return; }
    if (text.trim().length < 2) { setError("Vazifa matnini yozing."); return; }
    if (!due) { setError("Muddatni tanlang."); return; }
    await save("activities", { customerId, kind: "Vazifa", text: text.trim(), author: me.name, dueAt: new Date(due).toISOString() } as Activity);
    notify("Vazifa qo‘shildi.");
    onClose();
  });
  return <Modal title="Yangi vazifa" text="Vazifa mijoz kartasida ham ko‘rinadi." onClose={onClose}>
    <form className="a-form" onSubmit={submit}>
      <Field label="Mijoz"><select value={customerId} onChange={(event) => setCustomerId(event.target.value)}>{data.customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name} · {customer.phone}</option>)}</select></Field>
      <Field label="Nima qilish kerak"><textarea autoFocus rows={2} value={text} onChange={(event) => setText(event.target.value)} /></Field>
      <Field label="Muddat (sana va vaqt)"><input type="datetime-local" value={due} onChange={(event) => setDue(event.target.value)} /></Field>
      <FormFooter error={error} busy={busy} label="Qo‘shish" onCancel={onClose} />
    </form>
  </Modal>;
}
