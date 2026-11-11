import { useMemo, useState } from "react";
import { AlertTriangle, CarFront, FileSpreadsheet, ImagePlus, LayoutGrid, List, Pencil, Plus, RotateCcw, Trash2, TrendingUp, Wrench } from "lucide-react";
import { blocksCar, carAlerts, carDocs, carPrice, carProfit, findConflict, formatRange, money, rangePresets, readCarImage, unitDetails, type DateRange } from "../lib";
import type { Booking, Car, Model } from "../types";
import { useAdmin } from "./context";
import { activeFilters, periodLabel, saveExcel } from "./excel";
import { fleetSheet, profitSheet } from "./reports";
import { Badge, Card, DataTable, DateRangeFilter, Empty, Field, FormFooter, Modal, MoneyInput, PageHeader, ReasonModal, SearchBox, Segmented, Select, Stat, statusTone, useSubmit, type Column } from "./ui";

const colors = ["Oq", "Qora", "Kumush", "Kulrang", "Ko‘k", "Qizil", "To‘q ko‘k", "Jigarrang"];

export const openBooking = (bookings: Booking[], car: Car) => {
  const current = bookings.filter((booking) => booking.vehicleId === car.id && blocksCar(booking));
  return current.find((booking) => booking.status === "Ijarada") ?? current.sort((a, b) => (a.startAt ?? "").localeCompare(b.startAt ?? ""))[0];
};

export const carStatus = (bookings: Booking[], car: Car) => {
  if (car.archived) return "Arxivda";
  const booking = openBooking(bookings, car);
  if (booking?.status === "Ijarada") return "Ijarada";
  if (car.state === "Servisda") return "Servisda";
  return booking ? "Band" : "Bo‘sh";
};

export function FleetPage() {
  const { data, can, assigning, me, now } = useAdmin();
  const [tab, setTab] = useState<"cars" | "models" | "profit">("cars");
  const seesMoney = me.read.includes("payments");
  const alerts = data.cars.filter((car) => !car.archived && carAlerts(car, now).length).length;
  return (
    <>
      <PageHeader eyebrow="Avtomobillar nazorati" title="Avtopark" text="Kompaniyaning haqiqiy mashinalari. Bu ro‘yxat saytga chiqmaydi." />
      {!assigning && <Segmented value={tab} onChange={setTab} options={[
        { value: "cars", label: "Avtomobillar", count: data.cars.filter((car) => !car.archived).length },
        { value: "models", label: "Rusumlar", count: data.models.length },
        ...(seesMoney ? [{ value: "profit" as const, label: "Foyda va bandlik" }] : []),
      ]} />}
      {!assigning && tab === "cars" && alerts > 0 && <div className="a-warn a-warn-row"><AlertTriangle size={17} /><span><b>{alerts} ta avtomobilda</b> hujjat muddati yoki texnik xizmat yaqinlashgan. Jadvaldagi sariq va qizil belgilarni ko‘ring.</span></div>}
      {assigning || tab === "cars" ? <CarsTab writable={can("cars")} /> : tab === "models" ? <ModelsTab writable={can("models")} /> : <ProfitTab />}
    </>
  );
}

function ProfitTab() {
  const { data, me, notify, now } = useAdmin();
  const [range, setRange] = useState<DateRange>(rangePresets[3].range());
  const rows = useMemo(() => carProfit(data, range, now), [data, range, now]);
  const income = rows.reduce((total, row) => total + row.income, 0);
  const costs = rows.reduce((total, row) => total + row.costs, 0);
  const active = rows.filter((row) => !row.car.archived);
  const load = active.length ? Math.round(active.reduce((total, row) => total + row.load, 0) / active.length) : 0;
  const best = rows[0];
  const columns: Column<(typeof rows)[number]>[] = [
    { label: "Avtomobil", render: ({ car }) => <div className="a-cell"><b>{car.name}</b><small>{[car.plate, car.color].filter(Boolean).join(" · ") || car.category}{car.archived ? " · arxivda" : ""}</small></div> },
    { label: "Ijaralar", align: "right", render: (row) => row.rentals },
    { label: "Bandlik", render: (row) => <div className="a-load" title={`${row.rentedDays} kun ijarada`}><i style={{ width: `${row.load}%` }} /><span>{row.load}%</span></div> },
    { label: "Tushum", align: "right", render: (row) => money(row.income) },
    { label: "Xarajat", align: "right", hideOnMobile: true, render: (row) => (row.costs ? money(row.costs) : "—") },
    { label: "Sof foyda", align: "right", render: (row) => <b className={row.profit < 0 ? "a-text-red" : row.profit > 0 ? "a-text-green" : ""}>{money(row.profit)}</b> },
  ];
  const exportRows = () => void saveExcel("avtomobillar-foydasi", [profitSheet(rows, [periodLabel(range)])], me.name, notify, `${rows.length} ta avtomobil hisoboti Excel faylga chiqarildi.`);
  return <>
    <Card className="a-card-slim"><div className="a-filters"><DateRangeFilter value={range} onChange={setRange} /><button className="a-btn" onClick={exportRows} disabled={!rows.length}><FileSpreadsheet size={16} /> Excel</button></div></Card>
    <div className="a-stats">
      <Stat label="Tushum" value={money(income)} tone="gold" icon={<TrendingUp size={17} />} hint="Shu avtomobillar buyurtmalaridan" />
      <Stat label="Xarajat" value={money(costs)} hint="Tasdiqlangan, avtomobilga bog‘langan" />
      <Stat label="Sof foyda" value={money(income - costs)} tone={income - costs < 0 ? "red" : undefined} />
      <Stat label="O‘rtacha bandlik" value={`${load}%`} hint={best && best.profit > 0 ? `Eng foydali: ${best.car.name}${best.car.plate ? ` (${best.car.plate})` : ""}` : "Davrdagi ijara kunlari"} />
    </div>
    <Card title="Har bir avtomobil" subtitle="Tushum to‘lov kelgan kunga, xarajat xarajat sanasiga qarab hisoblanadi. Umumiy xarajatlar (avtomobilsiz) bu yerga kirmaydi.">
      {rows.length ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.car.id} /> : <Empty icon={<CarFront size={24} />} title="Avtomobil yo‘q" />}
    </Card>
  </>;
}

/** Badges for documents and service that need attention. */
function AlertBadges({ car }: { car: Car }) {
  const { now } = useAdmin();
  const alerts = carAlerts(car, now);
  if (!alerts.length) return null;
  return <div className="a-badges">{alerts.map((alert) => <Badge key={alert.label} tone={alert.level === "late" ? "red" : "gold"}>{alert.label}</Badge>)}</div>;
}

function CarsTab({ writable }: { writable: boolean }) {
  const { data, save, notify, openOrder, assigning, stopAssign, me } = useAdmin();
  const target = assigning ? data.bookings.find((booking) => booking.id === assigning.bookingId) : undefined;
  const [view, setView] = useState<"grid" | "table">("table");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [model, setModel] = useState("all");
  const [color, setColor] = useState("Barcha ranglar");
  const [category, setCategory] = useState("Barcha toifalar");
  const [editing, setEditing] = useState<Car | "new" | null>(null);
  const [service, setService] = useState<Car | null>(null);
  const [removing, setRemoving] = useState<Car | null>(null);

  const withStatus = useMemo(() => data.cars.map((car) => ({ car, status: carStatus(data.bookings, car), booking: openBooking(data.bookings, car) })), [data.cars, data.bookings]);
  const current = withStatus.filter((row) => row.status !== "Arxivda");
  const count = (value: string) => withStatus.filter((row) => row.status === value).length;
  const text = search.trim().toLocaleLowerCase("uz");
  const rows = withStatus.filter((row) => {
    if (status === "all" ? row.status === "Arxivda" : row.status !== status) return false;
    if (model !== "all" && row.car.modelId !== model) return false;
    if (category !== "Barcha toifalar" && row.car.category !== category) return false;
    if (color !== "Barcha ranglar" && row.car.color !== color) return false;
    return `${row.car.name} ${row.car.plate} ${row.car.color ?? ""} ${row.car.year ?? ""} ${row.car.trim ?? ""}`.toLocaleLowerCase("uz").includes(text);
  });

  const raw = (car: Car) => data.units.find((unit) => unit.id === car.id) ?? car;
  const update = async (car: Car, patch: Partial<Car>, message: string) => {
    try {
      await save("cars", { ...raw(car), ...patch });
      notify(message);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  const give = async (car: Car) => {
    if (!target) return;
    try {
      await save("bookings", { ...target, modelId: car.modelId, vehicleId: car.id, car: car.name, requestedCar: target.requestedCar ?? target.car, status: assigning?.confirm ? "Tasdiqlangan" : target.status });
      notify(`${car.name} biriktirildi.${car.name !== target.car ? " Narxni tekshiring." : ""}`);
      stopAssign();
    } catch (error) {
      notify(error instanceof Error ? error.message : "Biriktirib bo‘lmadi.", "error");
    }
  };

  const pick = ({ car }: (typeof rows)[number]) => {
    const taken = target?.startAt && target.endAt ? findConflict(data.bookings, car.id, target.startAt, target.endAt, target.id) : undefined;
    const off = car.archived || car.state === "Servisda" || Boolean(taken);
    return <button className="a-btn a-btn-primary a-give" disabled={off} onClick={() => void give(car)}>{taken ? `Band: ${taken.id}` : car.state === "Servisda" ? "Servisda" : "Shu mashinani berish"}</button>;
  };

  const actions = (row: (typeof rows)[number]) => target ? pick(row) : !writable ? null : row.car.archived
    ? <>
      <button className="a-btn" onClick={() => void update(row.car, { archived: false }, "Avtomobil qaytarildi.")}><RotateCcw size={15} /> Qaytarish</button>
      <button className="a-icon a-icon-danger" aria-label={`${row.car.name}ni o‘chirish`} title="O‘chirish" onClick={() => setRemoving(row.car)}><Trash2 size={16} /></button>
    </>
    : <>
      <button className="a-btn" onClick={() => setEditing(row.car)}><Pencil size={15} /> Tahrirlash</button>
      {row.car.state === "Servisda"
        ? <button className="a-btn" onClick={() => void update(row.car, { state: "Bo‘sh", serviceReason: undefined }, "Avtomobil servisdan chiqdi.")}><Wrench size={15} /> Servisdan chiqarish</button>
        : <button className="a-btn" onClick={() => setService(row.car)} disabled={row.status === "Ijarada"}><Wrench size={15} /> Servis</button>}
      <button className="a-icon a-icon-danger" aria-label={`${row.car.name}ni o‘chirish`} title="O‘chirish" onClick={() => setRemoving(row.car)}><Trash2 size={16} /></button>
    </>;

  const exportRows = () => void saveExcel("avtopark", [fleetSheet(rows.map((row) => row.car), data, activeFilters([
    ["Holat", status === "all" ? "Avtoparkdagi barcha" : status, ""], ["Rusum", data.models.find((item) => item.id === model)?.name ?? "", ""],
    ["Toifa", category, "Barcha toifalar"], ["Rang", color, "Barcha ranglar"], ["Qidiruv", search.trim(), ""],
  ]))], me.name, notify, `${rows.length} ta avtomobil Excel faylga chiqarildi.`);

  const columns: Column<(typeof rows)[number]>[] = [
    { label: "Avtomobil", render: ({ car }) => <div className="a-person"><span className="a-thumb">{car.image ? <img src={car.image} alt="" /> : <CarFront size={18} />}</span><div className="a-cell"><b>{car.name}</b><small>{car.category}</small></div></div> },
    { label: "Rang", render: ({ car }) => car.color || "—" },
    { label: "Davlat raqami", render: ({ car }) => <b>{car.plate || "Kiritilmagan"}</b> },
    { label: "Yil", render: ({ car }) => car.year ?? "—" },
    { label: "Komplektatsiya", hideOnMobile: true, render: ({ car }) => car.trim || "—" },
    { label: "Hujjat va xizmat", render: ({ car }) => <AlertBadges car={car} /> },
    { label: "Holat", render: (row) => <div className="a-cell"><Badge tone={row.status === "Ijarada" ? "blue" : statusTone[row.status]}>{row.status}</Badge>{row.booking && <button className="a-link a-link-small" onClick={() => openOrder(row.booking!.id)}>{row.booking.customer}</button>}</div> },
    { label: "Amallar", render: (row) => <div className="a-actions">{actions(row)}</div> },
  ];

  return (
    <>
      {target && <div className="a-assign-bar">
        <div><b>{target.id} uchun avtomobil tanlang</b><span>{target.customer} · {formatRange(target.startAt, target.endAt)} · So‘ralgan: {target.requestedCar ?? target.car}</span></div>
        <button className="a-btn" onClick={stopAssign}>Bekor qilish</button>
      </div>}
      <div className="a-stats">
        <Stat label="Avtoparkda" value={current.length} icon={<CarFront size={17} />} onClick={() => setStatus("all")} />
        <Stat label="Bo‘sh" value={count("Bo‘sh")} onClick={() => setStatus("Bo‘sh")} />
        <Stat label="Ijarada" value={count("Ijarada")} tone="gold" onClick={() => setStatus("Ijarada")} />
        <Stat label="Servisda" value={count("Servisda")} tone={count("Servisda") ? "red" : undefined} onClick={() => setStatus("Servisda")} />
      </div>
      <Card>
        <div className="a-toolbar">
          <SearchBox value={search} onChange={setSearch} placeholder="Rusum, raqam, rang, yil yoki komplektatsiya" />
          <div className="a-toolbar-actions">
            <div className="a-view-toggle">
              <button className={view === "table" ? "active" : ""} aria-label="Jadval" onClick={() => setView("table")}><List size={16} /></button>
              <button className={view === "grid" ? "active" : ""} aria-label="Kartochkalar" onClick={() => setView("grid")}><LayoutGrid size={16} /></button>
            </div>
            <button className="a-btn" onClick={exportRows} disabled={!rows.length}><FileSpreadsheet size={16} /> Excel</button>
            {writable && !target && <button className="a-btn a-btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Avtomobil qo‘shish</button>}
          </div>
        </div>
        <div className="a-filters">
          <Select label="Rusum" value={model} onChange={setModel} options={[{ value: "all", label: "Barcha rusumlar", count: current.length }, ...data.models.map((item) => ({ value: item.id, label: item.name, count: current.filter((row) => row.car.modelId === item.id).length }))]} />
          <Select label="Rang" value={color} onChange={setColor} options={["Barcha ranglar", ...new Set(data.cars.flatMap((car) => (car.color ? [car.color] : [])))]} />
          <Select label="Toifa" value={category} onChange={setCategory} options={["Barcha toifalar", ...new Set(data.models.map((item) => item.category))]} />
        </div>
        <Segmented value={status} onChange={setStatus} options={[{ value: "all", label: "Hammasi", count: current.length }, ...["Bo‘sh", "Band", "Ijarada", "Servisda", "Arxivda"].map((value) => ({ value, label: value, count: count(value) }))]} />
        {!rows.length ? <Empty icon={<CarFront size={24} />} title="Avtomobil topilmadi" text="Filtrlarni o‘zgartirib ko‘ring." />
          : view === "table" ? <DataTable columns={columns} rows={rows} rowKey={(row) => row.car.id} />
            : <div className="a-car-grid">{rows.map((row) => <article key={row.car.id}>
              <div className="a-car-photo">{row.car.image ? <img src={row.car.image} alt={row.car.name} /> : <CarFront size={44} />}<Badge tone={row.status === "Ijarada" ? "blue" : statusTone[row.status]}>{row.status}</Badge></div>
              <div className="a-car-body">
                <small>{row.car.category}</small>
                <h3>{row.car.name}</h3>
                <div className="a-car-prices"><span>{unitDetails(row.car)}</span></div>
                {row.car.state === "Servisda" && row.car.serviceReason && <p className="a-muted">Servis: {row.car.serviceReason}</p>}
                <AlertBadges car={row.car} />
                {row.booking && <button className="a-link" onClick={() => openOrder(row.booking!.id)}>{row.booking.customer} · {formatRange(row.booking.startAt, row.booking.endAt)}</button>}
                <div className="a-actions">{actions(row)}</div>
              </div>
            </article>)}</div>}
      </Card>
      {editing && <UnitForm car={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} onDelete={(car) => { setEditing(null); setRemoving(car); }} />}
      {removing && <DeleteCarModal car={removing} onClose={() => setRemoving(null)} />}
      {service && <ReasonModal title={`${service.name}: servisga`} text="Servis davrida avtomobil bandlikdan chiqariladi." label="Servis sababi" confirm="Servisga yuborish" onClose={() => setService(null)}
        onConfirm={async (reason) => { await save("cars", { ...raw(service), state: "Servisda", serviceReason: reason }); notify("Avtomobil servisga o‘tkazildi."); setService(null); }} />}
    </>
  );
}

function ModelsTab({ writable }: { writable: boolean }) {
  const { data, notify, deleteModel } = useAdmin();
  const [editing, setEditing] = useState<Model | "new" | null>(null);
  const [adding, setAdding] = useState<Model | null>(null);
  const unitsOf = (model: Model) => data.cars.filter((car) => car.modelId === model.id && !car.archived);

  const remove = async (model: Model) => {
    if (!window.confirm(`${model.name} rusumi o‘chirilsinmi?`)) return;
    try {
      await deleteModel(model.id);
      notify("Rusum o‘chirildi.");
    } catch (error) {
      notify(error instanceof Error ? error.message : "O‘chirib bo‘lmadi.", "error");
    }
  };

  const columns: Column<Model>[] = [
    { label: "Rusum", render: (row) => <div className="a-cell"><b>{row.name}</b><small>{row.category}</small></div> },
    { label: "Shahar narxi", align: "right", render: (row) => <b>{carPrice(row, row.price)}</b> },
    { label: "Depozit", align: "right", render: (row) => (row.deposit === undefined ? "Kiritilmagan" : money(row.deposit)) },
    { label: "Avtomobillar", align: "right", render: (row) => `${unitsOf(row).length} ta` },
    { label: "Amallar", render: (row) => writable ? <div className="a-actions">
      <button className="a-btn" onClick={() => setEditing(row)}><Pencil size={15} /> Tahrirlash</button>
      <button className="a-btn" onClick={() => setAdding(row)}><Plus size={15} /> Avtomobil</button>
      {!unitsOf(row).length && <button className="a-icon a-icon-danger" aria-label={`${row.name} rusumini o‘chirish`} onClick={() => void remove(row)}><Trash2 size={16} /></button>}
    </div> : null },
  ];

  return (
    <Card title="Rusumlar" subtitle="Ichki narx va depozit shu yerda. Bir rusumda istalgancha avtomobil bo‘lishi mumkin."
      actions={writable ? <button className="a-btn a-btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Yangi rusum</button> : undefined}>
      {data.models.length ? <DataTable columns={columns} rows={data.models} rowKey={(row) => row.id} /> : <Empty icon={<CarFront size={24} />} title="Hali rusum yo‘q" />}
      {editing && <ModelForm model={editing === "new" ? undefined : editing} onClose={() => setEditing(null)} />}
      {adding && <UnitForm modelId={adding.id} onClose={() => setAdding(null)} />}
    </Card>
  );
}

function PhotoField({ image, onChange, onError, label }: { image?: string; onChange: (image?: string) => void; onError: (message: string) => void; label: string }) {
  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) { onError("Faqat rasm faylini tanlang."); return; }
    try {
      onChange(await readCarImage(file));
    } catch {
      onError("Rasmni o‘qib bo‘lmadi. Boshqa faylni tanlang.");
    }
  };
  return <div className="full a-image-field">
    <label className="a-image-picker">{image ? <img src={image} alt="Avtomobil rasmi" /> : <span><ImagePlus size={24} /> {label}</span>}<input type="file" accept="image/*" aria-label={label} onChange={(event) => void pick(event)} /></label>
    {image && <button type="button" className="a-link" onClick={() => onChange(undefined)}>Rasmni olib tashlash</button>}
  </div>;
}

function UnitForm({ car, modelId, onClose, onDelete }: { car?: Car; modelId?: string; onClose: () => void; onDelete?: (car: Car) => void }) {
  const { data, save, notify } = useAdmin();
  const unit = car ? data.units.find((item) => item.id === car.id) : undefined;
  const models = data.models.filter((model) => !model.archived);
  const startName = models.find((item) => item.id === (unit?.modelId ?? modelId))?.name ?? "";
  const [form, setForm] = useState({ name: startName, category: "Biznes", currency: "", price: "", priceRegion: "", priceOther: "", deposit: "", color: unit?.color ?? "", plate: unit?.plate ?? "", year: unit?.year ? String(unit.year) : "", trim: unit?.trim ?? "", note: unit?.note ?? "",
    insuranceUntil: unit?.insuranceUntil ?? "", inspectionUntil: unit?.inspectionUntil ?? "", attorneyUntil: unit?.attorneyUntil ?? "", tintUntil: unit?.tintUntil ?? "",
    odometer: unit?.odometer === undefined ? "" : String(unit.odometer), serviceDueKm: unit?.serviceDueKm === undefined ? "" : String(unit.serviceDueKm) });
  const [image, setImage] = useState(unit?.image);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  const typed = form.name.trim().toLocaleLowerCase("uz");
  const known = data.models.find((item) => item.name.toLocaleLowerCase("uz") === typed);
  const isNew = typed.length >= 2 && !known;
  const optional = (value: string) => (value === "" ? undefined : Number(value));

  const { submit, error, setError, busy } = useSubmit(async () => {
    if (typed.length < 2) { setError("Avtomobil nomini yozing."); return; }
    if (form.plate.trim().length < 4) { setError("Davlat raqamini kiriting."); return; }
    const year = form.year ? Number(form.year) : undefined;
    if (year !== undefined && (year < 1990 || year > new Date().getFullYear() + 1)) { setError("Ishlab chiqarilgan yilni tekshiring."); return; }
    if (isNew && !(Number(form.price) > 0)) { setError("Yangi avtomobil uchun Toshkent shahri narxini kiriting."); return; }
    const model = known ?? await save("models", {
      name: form.name.trim(), category: form.category, currency: form.currency === "USD" ? "USD" as const : undefined, price: Number(form.price),
      priceRegion: optional(form.priceRegion), priceOther: optional(form.priceOther), deposit: optional(form.deposit),
    } as Model);
    await save("cars", {
      ...(unit ?? { state: "Bo‘sh" as const }), modelId: model.id, color: form.color.trim() || undefined, plate: form.plate.trim().toUpperCase(), year,
      trim: form.trim.trim() || undefined, note: form.note.trim() || undefined, image,
      insuranceUntil: form.insuranceUntil || undefined, inspectionUntil: form.inspectionUntil || undefined, attorneyUntil: form.attorneyUntil || undefined, tintUntil: form.tintUntil || undefined,
      odometer: form.odometer === "" ? undefined : Number(form.odometer), serviceDueKm: form.serviceDueKm === "" ? undefined : Number(form.serviceDueKm),
    } as Car);
    notify(car ? "Avtomobil yangilandi." : isNew ? `${form.name.trim()} yangi rusum sifatida qo‘shildi. Saytga chiqmaydi.` : "Avtomobil avtoparkga qo‘shildi. Saytga chiqmaydi.");
    onClose();
  });

  return <Modal wide title={car ? "Avtomobilni tahrirlash" : "Avtomobil qo‘shish"} text="Bu ichki yozuv, saytda ko‘rinmaydi." onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Avtomobil nomi" hint={known ? `Narx va depozit ${known.name} rusumidan olinadi.` : isNew ? "Yangi rusum: pastdagi narxlarni kiriting." : "Yozing yoki ro‘yxatdan tanlang."} full>
        <input autoFocus list="car-models" value={form.name} onChange={set("name")} placeholder="Masalan, Hyundai Sonata" />
        <datalist id="car-models">{models.map((item) => <option key={item.id} value={item.name} />)}</datalist>
      </Field>
      {isNew && <>
        <Field label="Toifa"><select value={form.category} onChange={set("category")}><option>Ekonom</option><option>Biznes</option><option>Krossover</option><option>Premium</option></select></Field>
        <Field label="Narx valyutasi"><select value={form.currency} onChange={set("currency")}><option value="">So‘m</option><option value="USD">Dollar ($)</option></select></Field>
        <Field label="Toshkent shahri narxi"><MoneyInput value={form.price} onChange={set("price")} /></Field>
        <Field label="Toshkent viloyati narxi"><MoneyInput value={form.priceRegion} onChange={set("priceRegion")} placeholder="Ixtiyoriy" /></Field>
        <Field label="Boshqa viloyatlar narxi"><MoneyInput value={form.priceOther} onChange={set("priceOther")} placeholder="Ixtiyoriy" /></Field>
        <Field label="Depozit (so‘m)"><MoneyInput value={form.deposit} onChange={set("deposit")} placeholder="Ixtiyoriy" /></Field>
      </>}
      <Field label="Rangi"><input list="car-colors" value={form.color} onChange={set("color")} placeholder="Oq" /><datalist id="car-colors">{colors.map((item) => <option key={item} value={item} />)}</datalist></Field>
      <Field label="Davlat raqami"><input value={form.plate} onChange={set("plate")} placeholder="01 A 123 AA" /></Field>
      <Field label="Ishlab chiqarilgan yil"><input type="number" value={form.year} onChange={set("year")} placeholder="2024" /></Field>
      <Field label="Komplektatsiya"><input value={form.trim} onChange={set("trim")} placeholder="Masalan, Primer, 3-pozitsiya" /></Field>
      <div className="a-form-section full"><b>Hujjatlar va texnik xizmat</b><small>Muddat tugashiga 14 kun qolganda kabinetda va Telegramda ogohlantirish chiqadi.</small></div>
      {carDocs.map((doc) => <Field key={doc.key} label={`${doc.label} tugash sanasi`}><input type="date" value={form[doc.key]} onChange={set(doc.key)} /></Field>)}
      <Field label="Hozirgi probeg (km)" hint="Topshirish va qaytarishda o‘zi yangilanadi"><MoneyInput value={form.odometer} onChange={set("odometer")} placeholder="Masalan, 45 000" /></Field>
      <Field label="Keyingi moy almashtirish (km)" hint="500 km qolganda ogohlantiradi"><MoneyInput value={form.serviceDueKm} onChange={set("serviceDueKm")} placeholder="Masalan, 50 000" /></Field>
      <Field label="Ichki izoh" full><textarea rows={2} value={form.note} onChange={set("note")} /></Field>
      <PhotoField image={image} onChange={setImage} onError={setError} label="O‘z rasmi (ixtiyoriy)" />
      <div className="full">
        <FormFooter error={error} busy={busy} label={car ? "Saqlash" : "Avtoparkga qo‘shish"} onCancel={onClose} />
        {car && onDelete && <button type="button" className="a-delete-link" onClick={() => onDelete(car)}><Trash2 size={15} /> Avtomobilni o‘chirish</button>}
      </div>
    </form>
  </Modal>;
}

function ModelForm({ model, onClose }: { model?: Model; onClose: () => void }) {
  const { save, notify } = useAdmin();
  const text = (value?: number) => (value === undefined ? "" : String(value));
  const [form, setForm] = useState({ name: model?.name ?? "", category: model?.category ?? "Biznes", currency: model?.currency ?? "", price: text(model?.price), priceRegion: text(model?.priceRegion), priceOther: text(model?.priceOther), deposit: text(model?.deposit) });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const optional = (value: string) => (value === "" ? undefined : Number(value));

  const { submit, error, setError, busy } = useSubmit(async () => {
    const price = Number(form.price);
    if (form.name.trim().length < 2) { setError("Rusum nomini kiriting."); return; }
    if (!Number.isFinite(price) || price <= 0) { setError("Toshkent shahri narxini kiriting."); return; }
    if (form.deposit !== "" && Number(form.deposit) < 0) { setError("Depozitni tekshiring."); return; }
    await save("models", { ...(model ?? {}), name: form.name.trim(), category: form.category, currency: form.currency === "USD" ? "USD" as const : undefined, price, priceRegion: optional(form.priceRegion), priceOther: optional(form.priceOther), deposit: optional(form.deposit) } as Model);
    notify(model ? "Rusum yangilandi." : "Yangi rusum qo‘shildi. Saytga chiqmaydi.");
    onClose();
  });

  return <Modal title={model ? "Rusumni tahrirlash" : "Yangi rusum"} text="Ichki narx. Saytdagi narx Sayt avtomobillari bo‘limida alohida." onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <Field label="Rusum nomi" full><input autoFocus value={form.name} onChange={set("name")} placeholder="Chevrolet Malibu 2" /></Field>
      <Field label="Toifa"><select value={form.category} onChange={set("category")}><option>Ekonom</option><option>Biznes</option><option>Krossover</option><option>Premium</option></select></Field>
      <Field label="Narx valyutasi"><select value={form.currency} onChange={set("currency")}><option value="">So‘m</option><option value="USD">Dollar ($)</option></select></Field>
      <Field label="Toshkent shahri narxi"><MoneyInput value={form.price} onChange={set("price")} /></Field>
      <Field label="Toshkent viloyati narxi"><MoneyInput value={form.priceRegion} onChange={set("priceRegion")} placeholder="Ixtiyoriy" /></Field>
      <Field label="Boshqa viloyatlar narxi"><MoneyInput value={form.priceOther} onChange={set("priceOther")} placeholder="Ixtiyoriy" /></Field>
      <Field label="Depozit (so‘m)"><MoneyInput value={form.deposit} onChange={set("deposit")} /></Field>
      <div className="full"><FormFooter error={error} busy={busy} label={model ? "Saqlash" : "Rusumni qo‘shish"} onCancel={onClose} /></div>
    </form>
  </Modal>;
}

function DeleteCarModal({ car, onClose }: { car: Car; onClose: () => void }) {
  const { data, save, deleteCar, notify } = useAdmin();
  const open = openBooking(data.bookings, car);
  const orders = data.bookings.filter((booking) => booking.vehicleId === car.id).length;
  const expenses = data.expenses.filter((expense) => expense.vehicleId === car.id).length;
  const hasHistory = orders + expenses > 0;
  const { submit, error, busy } = useSubmit(async () => {
    if (hasHistory) {
      await save("cars", { ...(data.units.find((unit) => unit.id === car.id) ?? car), archived: true });
      notify(`${car.name} arxivga o‘tkazildi.`);
    } else {
      await deleteCar(car.id);
      notify(`${car.name} o‘chirildi.`);
    }
    onClose();
  });

  if (open) {
    return <Modal title="O‘chirib bo‘lmaydi" text={unitDetails(car)} onClose={onClose}>
      <div className="a-form">
        <div className="a-warn">Bu avtomobilda faol {open.status === "Ijarada" ? "ijara" : "bron"} bor: {open.id} ({open.customer}). Avval uni yoping yoki bekor qiling.</div>
        <div className="a-form-actions"><button className="a-btn" onClick={onClose}>Yopish</button></div>
      </div>
    </Modal>;
  }

  if (hasHistory && car.archived) {
    return <Modal title="O‘chirib bo‘lmaydi" text={unitDetails(car)} onClose={onClose}>
      <div className="a-form">
        <div className="a-warn">Bu avtomobil {orders} ta buyurtma va {expenses} ta xarajatga bog‘langan, shuning uchun arxivda saqlanadi.</div>
        <div className="a-form-actions"><button className="a-btn" onClick={onClose}>Yopish</button></div>
      </div>
    </Modal>;
  }

  return <Modal title={hasHistory ? "Avtomobilni olib tashlash" : "Avtomobilni o‘chirish"} text={`${car.name} · ${unitDetails(car)}`} onClose={onClose}>
    <form className="a-form" onSubmit={submit}>
      <div className="a-warn">{hasHistory
        ? `Bu avtomobilda ${orders} ta buyurtma va ${expenses} ta xarajat tarixi bor. U avtopark ro‘yxatidan olib tashlanadi, tarix esa Arxivda saqlanadi.`
        : "Avtomobil butunlay o‘chiriladi. Bu amalni qaytarib bo‘lmaydi."}</div>
      {error && <div className="a-error" role="alert">{error}</div>}
      <div className="a-form-actions">
        <button type="button" className="a-btn" onClick={onClose}>Bekor qilish</button>
        <button type="submit" className="a-btn a-btn-danger-solid" disabled={busy}><Trash2 size={15} /> {busy ? "Bajarilmoqda..." : hasHistory ? "Olib tashlash" : "O‘chirish"}</button>
      </div>
    </form>
  </Modal>;
}
