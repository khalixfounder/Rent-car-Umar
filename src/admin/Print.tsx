import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Printer, X } from "lucide-react";
import { depositDays, formatDateTime, money, photoUrl, rentalDays, zonePrice } from "../lib";
import type { Booking, ContractSettings, RentalCheck } from "../types";
import { useAdmin } from "./context";

export const defaultTerms = [
  "Ijaraga oluvchi avtomobildan faqat shaxsiy maqsadda va O‘zbekiston Respublikasi yo‘l harakati qoidalariga rioya qilgan holda foydalanadi.",
  "Avtomobilni uchinchi shaxslarga boshqarishga yoki ijaraga berish, taksi sifatida ishlatish va poygalarda qatnashish taqiqlanadi.",
  "Ijara davrida qayd etilgan jarimalar (YHXB, radar va boshqalar) ijaraga oluvchi tomonidan to‘lanadi.",
  "Avtomobil olingan holatda, toza va kelishilgan yoqilg‘i darajasi bilan qaytariladi. Kechikkan har bir kun uchun kunlik narx to‘liq undiriladi.",
  "Ijaraga oluvchi aybi bilan yetkazilgan zarar, shu jumladan sug‘urta qoplamagan qism, ijaraga oluvchi hisobidan qoplanadi.",
  "Depozit avtomobil qaytarilgandan keyin {depozit_kun} kun ichida jarima va zararlar chegirilgan holda qaytariladi.",
  "Spirtli ichimlik yoki giyohvand modda ta’sirida boshqarish taqiqlanadi. Bunday holatda shartnoma bir tomonlama bekor qilinadi.",
  "Nizolar muzokara yo‘li bilan, kelishilmasa O‘zbekiston Respublikasi qonunchiligiga muvofiq hal qilinadi.",
].join("\n");

export const contractDefaults = (): ContractSettings => ({
  id: "contract", legalName: "UMAR RENT A CAR MCHJ", inn: "", bank: "", account: "", mfo: "", director: "", city: "Toshkent", terms: defaultTerms,
});

const blank = (value?: string | number, width = "12em") => (value !== undefined && value !== "" ? <b>{value}</b> : <span className="p-blank" style={{ minWidth: width }} />);
const dateOnly = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("ru-RU") : "");

function PrintFrame({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const previous = document.title;
    document.title = title;
    const key = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => { document.title = previous; window.removeEventListener("keydown", key); };
  }, [title, onClose]);
  return createPortal(<div className="print-root" role="dialog" aria-modal="true" aria-label={title}>
    <div className="print-toolbar">
      <span>{title}</span>
      <div>
        <button className="a-btn a-btn-primary" onClick={() => window.print()}><Printer size={16} /> Chop etish / PDF</button>
        <button className="a-btn" onClick={onClose}><X size={16} /> Yopish</button>
      </div>
    </div>
    <article className="print-page">{children}</article>
  </div>, document.body);
}

const useParties = (booking: Booking) => {
  const { data, company } = useAdmin();
  const contract = (data.settings.find((item) => item.id === "contract") as ContractSettings | undefined) ?? contractDefaults();
  const customer = data.customers.find((item) => item.id === booking.customerId);
  const unit = data.cars.find((item) => item.id === booking.vehicleId);
  return { contract, customer, unit, company };
};

export function ContractPrint({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { contract, customer, unit, company } = useParties(booking);
  const days = booking.startAt && booking.endAt ? rentalDays(booking.startAt, booking.endAt) : 0;
  const rate = unit && booking.zone && !unit.currency ? zonePrice(unit, booking.zone) : undefined;
  const deposit = depositDays(company);
  const terms = (contract.terms || defaultTerms).split("\n").map((line) => line.trim()).filter(Boolean)
    .map((line) => line.replace(/\{depozit_kun\}/g, `${deposit.min}–${deposit.max}`));
  const signed = booking.handover?.at ?? booking.createdAt;

  return <PrintFrame title={`Shartnoma ${booking.id}`} onClose={onClose}>
    <header className="p-head">
      <div className="p-brand"><b>UR</b><span>UMAR RENT A CAR</span></div>
      <h1>Avtomobilni ijaraga berish shartnomasi № {booking.id}</h1>
      <div className="p-place"><span>{contract.city || "Toshkent"} sh.</span><span>{dateOnly(signed)}</span></div>
    </header>

    <p><b>{contract.legalName || "UMAR RENT A CAR MCHJ"}</b>{contract.inn ? ` (STIR ${contract.inn})` : ""}, keyingi o‘rinlarda «Ijaraga beruvchi», direktor {blank(contract.director)} nomidan, bir tomondan, va fuqaro <b>{booking.customer}</b>, keyingi o‘rinlarda «Ijaraga oluvchi», ikkinchi tomondan, quyidagilar haqida ushbu shartnomani tuzdilar.</p>

    <h2>1. Ijaraga oluvchi</h2>
    <table className="p-table"><tbody>
      <tr><th>F.I.Sh.</th><td>{booking.customer}</td><th>Telefon</th><td>{booking.phone}</td></tr>
      <tr><th>Pasport</th><td>{blank(customer?.passport)}</td><th>Kim, qachon bergan</th><td>{blank(customer?.passportIssued)}</td></tr>
      <tr><th>Tug‘ilgan sana</th><td>{blank(customer?.birthDate ? dateOnly(customer.birthDate) : undefined)}</td><th>Haydovchilik guvohnomasi</th><td>{blank(customer?.license)}</td></tr>
      <tr><th>Yashash manzili</th><td colSpan={3}>{blank(customer?.address, "24em")}</td></tr>
    </tbody></table>

    <h2>2. Avtomobil</h2>
    <table className="p-table"><tbody>
      <tr><th>Rusum</th><td>{booking.car}</td><th>Davlat raqami</th><td>{blank(unit?.plate)}</td></tr>
      <tr><th>Rangi</th><td>{blank(unit?.color)}</td><th>Ishlab chiqarilgan yil</th><td>{blank(unit?.year)}</td></tr>
      <tr><th>Komplektatsiya</th><td>{blank(unit?.trim)}</td><th>Odometr (topshirishda)</th><td>{blank(booking.handover?.odometer !== undefined ? `${booking.handover.odometer.toLocaleString("ru-RU")} km` : undefined)}</td></tr>
    </tbody></table>

    <h2>3. Muddat va to‘lov</h2>
    <table className="p-table"><tbody>
      <tr><th>Olish vaqti</th><td>{formatDateTime(booking.startAt)}</td><th>Qaytarish vaqti</th><td>{formatDateTime(booking.endAt)}</td></tr>
      <tr><th>Muddat</th><td>{days} kun</td><th>Hudud</th><td>{booking.zone ?? "—"}</td></tr>
      <tr><th>Kunlik narx</th><td>{rate ? money(rate) : blank()}</td><th>Ijara summasi</th><td>{money(booking.grossAmount ?? booking.amount)}</td></tr>
      {booking.discount ? <tr><th>Chegirma</th><td>{money(booking.discount)}</td><th>To‘lanadi</th><td><b>{money(booking.amount)}</b></td></tr> : null}
      <tr><th>Depozit</th><td>{money(booking.deposit ?? 0)}</td><th>Depozit qaytariladi</th><td>qaytarilgandan keyin {deposit.min}–{deposit.max} kunda</td></tr>
    </tbody></table>

    <h2>4. Shartlar</h2>
    <ol className="p-terms">{terms.map((line, index) => <li key={index}>{line}</li>)}</ol>

    <Signatures left={contract.legalName || "Ijaraga beruvchi"} leftName={contract.director} right="Ijaraga oluvchi" rightName={booking.customer} />
    <Requisites contract={contract} address={company?.address} phone={company?.phone} />
  </PrintFrame>;
}

function Signatures({ left, leftName, right, rightName }: { left: string; leftName?: string; right: string; rightName: string }) {
  return <div className="p-sign">
    <div><small>{left}</small><span className="p-line" /><small>{leftName || "F.I.Sh."} · imzo · M.O‘.</small></div>
    <div><small>{right}</small><span className="p-line" /><small>{rightName} · imzo</small></div>
  </div>;
}

function Requisites({ contract, address, phone }: { contract: ContractSettings; address?: string; phone?: string }) {
  const parts = [contract.legalName, contract.inn && `STIR: ${contract.inn}`, contract.bank && `Bank: ${contract.bank}`, contract.account && `H/r: ${contract.account}`, contract.mfo && `MFO: ${contract.mfo}`, address, phone].filter(Boolean);
  return <footer className="p-req">{parts.join(" · ")}</footer>;
}

function CheckBlock({ title, check, items }: { title: string; check?: RentalCheck; items: string[] }) {
  if (!check) return <section className="p-check"><h2>{title}</h2><p className="p-muted">Hali bajarilmagan.</p></section>;
  return <section className="p-check">
    <h2>{title}</h2>
    <table className="p-table"><tbody>
      <tr><th>Sana va vaqt</th><td>{formatDateTime(check.at)}</td><th>Odometr</th><td>{check.odometer !== undefined ? `${check.odometer.toLocaleString("ru-RU")} km` : blank()}</td></tr>
      <tr><th>Yoqilg‘i</th><td>{check.fuel ?? blank()}</td><th>Mas’ul xodim</th><td>{check.by ?? blank()}</td></tr>
      <tr><th>Shikast va izoh</th><td colSpan={3}>{check.note || "Qayd etilmagan"}</td></tr>
    </tbody></table>
    <ul className="p-checks">{items.map((item) => <li key={item}>☑ {item}</li>)}</ul>
    {check.photos?.length ? <div className="p-photos">{check.photos.map((id) => <img key={id} src={photoUrl(id)} alt="Avtomobil holati" />)}</div> : null}
  </section>;
}

export function ActPrint({ booking, onClose }: { booking: Booking; onClose: () => void }) {
  const { contract, unit } = useParties(booking);
  const driven = booking.handover?.odometer !== undefined && booking.returned?.odometer !== undefined ? booking.returned.odometer - booking.handover.odometer : undefined;
  return <PrintFrame title={`Dalolatnoma ${booking.id}`} onClose={onClose}>
    <header className="p-head">
      <div className="p-brand"><b>UR</b><span>UMAR RENT A CAR</span></div>
      <h1>Avtomobilni topshirish va qabul qilish dalolatnomasi</h1>
      <div className="p-place"><span>Shartnoma № {booking.id}</span><span>{contract.city || "Toshkent"} sh.</span></div>
    </header>
    <table className="p-table"><tbody>
      <tr><th>Ijaraga oluvchi</th><td>{booking.customer}, {booking.phone}</td></tr>
      <tr><th>Avtomobil</th><td>{[booking.car, unit?.plate, unit?.color, unit?.year].filter(Boolean).join(" · ")}</td></tr>
      {driven !== undefined && <tr><th>Ijara davomida yurgan</th><td>{driven.toLocaleString("ru-RU")} km</td></tr>}
    </tbody></table>
    <CheckBlock title="1. Topshirish" check={booking.handover} items={["Avtomobil toza va tayyor", "Hujjatlar va kalit topshirildi", "Shartnoma imzolandi"]} />
    <CheckBlock title="2. Qabul qilish (qaytarish)" check={booking.returned} items={["Kalit va hujjatlar qaytarildi", "Avtomobil ko‘zdan kechirildi", "Aksessuarlar joyida"]} />
    <p className="p-muted">Tomonlar avtomobil holati yuqoridagi tavsif va suratlarga mos ekanini tasdiqlaydi.</p>
    <Signatures left="Topshirdi / qabul qildi" leftName={contract.director} right="Ijaraga oluvchi" rightName={booking.customer} />
  </PrintFrame>;
}
