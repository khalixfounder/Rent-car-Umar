import { useState } from "react";
import { ArrowDown, ArrowUp, CarFront, EyeOff, Globe, ImagePlus, Pencil, Plus, Trash2 } from "lucide-react";
import { seoText } from "../i18n";
import { carPrice, money, readCarImage } from "../lib";
import type { SiteCar } from "../types";
import { useAdmin } from "./context";
import { PromosTab } from "./Promos";
import { Badge, Card, Empty, Field, FormFooter, Modal, MoneyInput, PageHeader, Segmented, Stat, useSubmit } from "./ui";

export const isCutout = (image?: string) => Boolean(image && (/^data:image\/(webp|png)/.test(image) || /\.png$/.test(image)));

export function SitePage() {
  const { data, can, save, notify, deleteSiteCar } = useAdmin();
  const [filter, setFilter] = useState<"all" | "on" | "off">("all");
  const [tab, setTab] = useState<"cards" | "promos">("cards");
  const [editing, setEditing] = useState<SiteCar | "new" | null>(null);
  const writable = can("siteCars");
  const sorted = [...data.siteCars].sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  const published = sorted.filter((car) => car.published);
  const rows = sorted.filter((car) => filter === "all" || (filter === "on") === Boolean(car.published));

  const run = async (action: () => Promise<unknown>, message: string) => {
    try {
      await action();
      notify(message);
    } catch (error) {
      notify(error instanceof Error ? error.message : "Saqlab bo‘lmadi.", "error");
    }
  };

  const move = (car: SiteCar, step: number) => {
    const index = sorted.findIndex((item) => item.id === car.id);
    const other = sorted[index + step];
    if (!other) return;
    void run(async () => {
      await save("siteCars", { ...car, order: index + step });
      await save("siteCars", { ...other, order: index });
    }, "Tartib o‘zgardi.");
  };

  const remove = (car: SiteCar) => {
    if (window.confirm(`${car.name} saytdan butunlay o‘chirilsinmi? Ichki avtoparkka tegmaydi.`)) void run(() => deleteSiteCar(car.id), "Sayt kartochkasi o‘chirildi.");
  };

  const tabs = <Segmented value={tab} onChange={setTab} options={[{ value: "cards", label: "Kartochkalar", count: sorted.length }, { value: "promos", label: "Promo-kod va chegirma", count: data.promos.length || undefined }]} />;
  if (tab === "promos") return <><PageHeader eyebrow="Veb-sayt" title="Sayt avtomobillari" text="Promo-kodlar va doimiy mijozlar uchun chegirma." />{tabs}<PromosTab /></>;

  return (
    <>
      <PageHeader eyebrow="Veb-sayt" title="Sayt avtomobillari" text="Mijozlar saytda ko‘radigan ro‘yxat. Ichki avtopark bilan aralashmaydi."
        actions={writable ? <button className="a-btn a-btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Saytga avtomobil qo‘shish</button> : undefined} />
      {tabs}
      <div className="a-stats">
        <Stat label="Saytda ko‘rinmoqda" value={published.length} tone="gold" icon={<Globe size={17} />} onClick={() => setFilter("on")} />
        <Stat label="Yashirilgan" value={sorted.length - published.length} icon={<EyeOff size={17} />} onClick={() => setFilter("off")} />
        <Stat label="Jami kartochkalar" value={sorted.length} onClick={() => setFilter("all")} />
      </div>
      <Card>
        <Segmented value={filter} onChange={setFilter} options={[{ value: "all", label: "Hammasi", count: sorted.length }, { value: "on", label: "Saytda", count: published.length }, { value: "off", label: "Yashirilgan", count: sorted.length - published.length }]} />
        {rows.length ? <div className="a-car-grid">{rows.map((car) => <article key={car.id} className={car.published ? "" : "a-site-hidden"}>
          <div className={`a-car-photo ${isCutout(car.image) ? "cutout" : ""}`}>{car.image ? <img src={car.image} alt={car.name} /> : <CarFront size={44} />}<Badge tone={car.published ? "green" : "gray"}>{car.published ? "Saytda" : "Yashirilgan"}</Badge></div>
          <div className="a-car-body">
            <small>{car.category}</small>
            <h3>{car.name}</h3>
            <div className="a-car-prices"><span><b>{carPrice(car, car.price)}</b> / kun</span><span>Depozit: {car.deposit === undefined ? "kelishiladi" : money(car.deposit)}</span></div>
            {writable && <>
              <div className="a-site-row"><span>Saytda ko‘rsatish</span><button className={`a-switch ${car.published ? "on" : ""}`} role="switch" aria-checked={Boolean(car.published)} aria-label={`${car.name} saytda`} onClick={() => void run(() => save("siteCars", { ...car, published: !car.published }), car.published ? `${car.name} saytdan yashirildi.` : `${car.name} saytga chiqarildi.`)}><i /></button></div>
              <div className="a-actions">
                <button className="a-btn" onClick={() => setEditing(car)}><Pencil size={15} /> Tahrirlash</button>
                <button className="a-icon" aria-label={`${car.name}ni yuqoriga`} onClick={() => move(car, -1)}><ArrowUp size={16} /></button>
                <button className="a-icon" aria-label={`${car.name}ni pastga`} onClick={() => move(car, 1)}><ArrowDown size={16} /></button>
                <button className="a-icon a-icon-danger" aria-label={`${car.name}ni o‘chirish`} onClick={() => remove(car)}><Trash2 size={16} /></button>
              </div>
            </>}
          </div>
        </article>)}</div> : <Empty icon={<Globe size={24} />} title="Bu yerda hali avtomobil yo‘q" text="Saytga chiqadigan avtomobilni qo‘shing." action={writable ? <button className="a-btn a-btn-primary" onClick={() => setEditing("new")}><Plus size={16} /> Saytga avtomobil qo‘shish</button> : undefined} />}
      </Card>
      {editing && <SiteCarForm car={editing === "new" ? undefined : editing} nextOrder={sorted.length} onClose={() => setEditing(null)} />}
    </>
  );
}

function SiteCarForm({ car, nextOrder, onClose }: { car?: SiteCar; nextOrder: number; onClose: () => void }) {
  const { data, save, notify } = useAdmin();
  const text = (value?: number) => (value === undefined ? "" : String(value));
  const [form, setForm] = useState({
    name: car?.name ?? "", category: car?.category ?? "Biznes", currency: car?.currency ?? "", price: text(car?.price), priceRegion: text(car?.priceRegion), priceOther: text(car?.priceOther),
    deposit: text(car?.deposit), year: text(car?.year), seats: text(car?.seats), transmission: car?.transmission ?? "", fuel: car?.fuel ?? "", description: car?.description ?? "", modelId: car?.modelId ?? "",
    slug: car?.slug ?? "", descriptionRu: car?.descriptionRu ?? "", seoTitle: car?.seoTitle ?? "", seoDescription: car?.seoDescription ?? "", seoTitleRu: car?.seoTitleRu ?? "", seoDescriptionRu: car?.seoDescriptionRu ?? "",
  });
  const [image, setImage] = useState(car?.image);
  const [published, setPublished] = useState(car ? Boolean(car.published) : true);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));
  const optional = (value: string) => (value === "" ? undefined : Number(value));

  const { submit, error, setError, busy } = useSubmit(async () => {
    const price = Number(form.price);
    if (form.name.trim().length < 2) { setError("Avtomobil nomini kiriting."); return; }
    if (!Number.isFinite(price) || price <= 0) { setError("Toshkent shahri narxini kiriting."); return; }
    if (form.deposit !== "" && Number(form.deposit) < 0) { setError("Depozitni tekshiring."); return; }
    if (published && !image) { setError("Saytga chiqarish uchun rasm yuklang."); return; }
    await save("siteCars", {
      ...(car ?? { order: nextOrder }), name: form.name.trim(), category: form.category, currency: form.currency === "USD" ? "USD" as const : undefined, price, priceRegion: optional(form.priceRegion), priceOther: optional(form.priceOther),
      deposit: optional(form.deposit), year: optional(form.year), seats: optional(form.seats), transmission: form.transmission || undefined, fuel: form.fuel || undefined, description: form.description.trim() || undefined,
      image, published, modelId: form.modelId || undefined, slug: form.slug.trim(), descriptionRu: form.descriptionRu.trim() || undefined,
      seoTitle: form.seoTitle.trim() || undefined, seoDescription: form.seoDescription.trim() || undefined, seoTitleRu: form.seoTitleRu.trim() || undefined, seoDescriptionRu: form.seoDescriptionRu.trim() || undefined,
    } as SiteCar);
    notify(published ? `${form.name.trim()} saytda ko‘rinmoqda.` : `${form.name.trim()} saqlandi, saytda yashirilgan.`);
    onClose();
  });

  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) { setError("Faqat rasm faylini tanlang."); return; }
    try {
      setImage(await readCarImage(file));
    } catch {
      setError("Rasmni o‘qib bo‘lmadi. Boshqa faylni tanlang.");
    }
  };

  return <Modal wide title={car ? "Sayt kartochkasini tahrirlash" : "Saytga avtomobil qo‘shish"} text="Bu ma’lumotlar faqat saytda ko‘rinadi. Fonsiz PNG rasm ham yuklash mumkin." onClose={onClose}>
    <form className="a-form a-form-grid" onSubmit={submit}>
      <div className="full a-image-field">
        <label className={`a-image-picker ${isCutout(image) ? "cutout" : ""}`}>{image ? <img src={image} alt="Avtomobil rasmi" /> : <span><ImagePlus size={24} /> Sayt rasmi</span>}<input type="file" accept="image/*" aria-label="Sayt rasmi" onChange={(event) => void pick(event)} /></label>
        {image && <button type="button" className="a-link" onClick={() => setImage(undefined)}>Rasmni olib tashlash</button>}
      </div>
      <Field label="Saytdagi nomi"><input autoFocus value={form.name} onChange={set("name")} placeholder="Chevrolet Malibu 2" /></Field>
      <Field label="Toifa"><select value={form.category} onChange={set("category")}><option>Ekonom</option><option>Biznes</option><option>Krossover</option><option>Premium</option></select></Field>
      <Field label="Narx valyutasi"><select value={form.currency} onChange={set("currency")}><option value="">So‘m</option><option value="USD">Dollar ($)</option></select></Field>
      <Field label="Toshkent shahri narxi"><MoneyInput value={form.price} onChange={set("price")} /></Field>
      <Field label="Toshkent viloyati narxi"><MoneyInput value={form.priceRegion} onChange={set("priceRegion")} placeholder="Ixtiyoriy" /></Field>
      <Field label="Boshqa viloyatlar narxi"><MoneyInput value={form.priceOther} onChange={set("priceOther")} placeholder="Ixtiyoriy" /></Field>
      <Field label="Depozit (so‘m)"><MoneyInput value={form.deposit} onChange={set("deposit")} placeholder="Kelishiladi" /></Field>
      <Field label="Yili"><input type="number" value={form.year} onChange={set("year")} placeholder="Ixtiyoriy" /></Field>
      <Field label="O‘rindiqlar soni"><input type="number" min="1" value={form.seats} onChange={set("seats")} /></Field>
      <Field label="Uzatma"><select value={form.transmission} onChange={set("transmission")}><option value="">Ko‘rsatilmagan</option><option>Avtomat</option><option>Mexanika</option></select></Field>
      <Field label="Yoqilg‘i"><select value={form.fuel} onChange={set("fuel")}><option value="">Ko‘rsatilmagan</option><option>Benzin</option><option>Gaz / metan</option><option>Gibrid</option><option>Elektr</option></select></Field>
      <Field label="Buyurtma qaysi rusumga tushsin" hint="Ixtiyoriy. Operator tasdiqlashda shu rusum mashinalarini ko‘radi."><select value={form.modelId} onChange={set("modelId")}><option value="">Bog‘lanmagan</option>{data.models.map((model) => <option key={model.id} value={model.id}>{model.name}</option>)}</select></Field>
      <Field label="Saytdagi matn (o‘zbekcha)" full><textarea rows={2} value={form.description} onChange={set("description")} /></Field>
      <Field label="Saytdagi matn (ruscha)" full><textarea rows={2} value={form.descriptionRu} onChange={set("descriptionRu")} /></Field>
      <details className="a-seo full">
        <summary>Google uchun sozlamalar (ixtiyoriy)</summary>
        <div className="a-form a-form-grid">
          <Field label="Sayt manzili" hint="Bo‘sh qolsa, nomdan avtomatik yasaladi" full><input value={form.slug} onChange={set("slug")} placeholder="chevrolet-malibu-2" /></Field>
          <Field label="SEO sarlavha (o‘zbekcha)" full><input maxLength={70} value={form.seoTitle} onChange={set("seoTitle")} placeholder={seoText.uz.car.title.replace("{name}", form.name || "Avtomobil")} /></Field>
          <Field label="SEO tavsif (o‘zbekcha)" full><textarea rows={2} maxLength={170} value={form.seoDescription} onChange={set("seoDescription")} /></Field>
          <Field label="SEO sarlavha (ruscha)" full><input maxLength={70} value={form.seoTitleRu} onChange={set("seoTitleRu")} placeholder={seoText.ru.car.title.replace("{name}", form.name || "Автомобиль")} /></Field>
          <Field label="SEO tavsif (ruscha)" full><textarea rows={2} maxLength={170} value={form.seoDescriptionRu} onChange={set("seoDescriptionRu")} /></Field>
          <div className="a-serp full"><small>{seoText.site.replace("https://", "")}/avtomobillar/{form.slug || form.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "..."}</small><b>{form.seoTitle || seoText.uz.car.title.replace("{name}", form.name || "Avtomobil")}</b><p>{form.seoDescription || seoText.uz.car.description.replace("{name}", form.name || "Avtomobil").replace("{price}", form.price || "...")}</p></div>
        </div>
      </details>
      <div className="a-modules full"><div><Globe size={18} /><span><b>Saytda ko‘rsatish</b><small>O‘chirilsa, kartochka saqlanadi, lekin saytda ko‘rinmaydi</small></span>
        <button type="button" className={`a-switch ${published ? "on" : ""}`} role="switch" aria-checked={published} aria-label="Saytda ko‘rsatish" onClick={() => setPublished(!published)}><i /></button></div></div>
      <div className="full"><FormFooter error={error} busy={busy} label={car ? "Saqlash" : "Saytga qo‘shish"} onCancel={onClose} /></div>
    </form>
  </Modal>;
}
