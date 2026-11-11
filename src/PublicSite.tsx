import { useEffect, useState, type ReactNode } from "react";
import { ArrowRight, CalendarDays, CarFront, ChevronDown, Clock3, Headphones, MapPin, Menu, Phone, Send, ShieldCheck, Sparkles, X } from "lucide-react";
import { api } from "./api";
import { CarPage, carImageClass } from "./CarPage";
import { contact } from "./data";
import { carFacts, categoryLabel, dictionary, faqFor, moneyIn, priceIn, seoText, zoneLabel } from "./i18n";
import { dayKey, dayToIso, depositDays, rentalDays, zonePrice, zones } from "./lib";
import { Link } from "./Link";
import { pathFor, type Lang, type PublicRoute } from "./routes";
import type { Company, PublicCar, Zone } from "./types";

const heroPhoto = "/Images/malibu-2-primer.png";
type Copy = typeof dictionary.uz;

const setMeta = (selector: string, create: () => HTMLElement, attribute: string, value: string) => {
  let element = document.head.querySelector(selector);
  if (!element) {
    element = create();
    document.head.appendChild(element);
  }
  element.setAttribute(attribute, value);
};

const applyHead = (route: PublicRoute, cars: PublicCar[]) => {
  const text = seoText[route.lang];
  const car = cars.find((item) => item.slug === route.slug);
  let description: string = text.notFound.title;
  if (route.page === "car" && car) {
    const price = priceIn(route.lang, car, car.price);
    description = (route.lang === "ru" ? car.seoDescriptionRu : car.seoDescription) || text.car.description.replace("{name}", car.name).replace("{price}", price);
  } else if (route.page === "home" || route.page === "terms" || route.page === "contact") {
    description = text[route.page].description;
  }
  document.title = seoText.brand;
  document.documentElement.lang = route.lang;
  setMeta('meta[name="description"]', () => Object.assign(document.createElement("meta"), { name: "description" }), "content", description);
  if (route.page !== "notfound" && (route.page !== "car" || car)) {
    setMeta('link[rel="canonical"]', () => Object.assign(document.createElement("link"), { rel: "canonical" }), "href", `${seoText.site}${pathFor(route.lang, route.page, route.slug)}`);
  }
};

export function PublicSite({ route, onAdmin }: { route: PublicRoute; onAdmin: () => void }) {
  const { lang } = route;
  const t = dictionary[lang];
  const [mobileNav, setMobileNav] = useState(false);
  const [cars, setCars] = useState<PublicCar[]>([]);
  const [company, setCompany] = useState<Company | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [booking, setBooking] = useState<{ carId: string } | null>(null);
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const onBook = (carId = "") => setBooking({ carId });

  useEffect(() => {
    api.publicCars().then(setCars).catch(() => setLoadError(true)).finally(() => setLoaded(true));
    api.publicCompany().then(setCompany).catch(() => setCompany(null));
  }, []);

  useEffect(() => { applyHead(route, cars); }, [route, cars]);

  useEffect(() => {
    const anchor = window.location.hash.slice(1);
    if (loaded && anchor && !anchor.startsWith("/")) document.getElementById(anchor)?.scrollIntoView();
  }, [loaded]);

  const home = pathFor(lang, "home");
  const other: Lang = lang === "uz" ? "ru" : "uz";
  const switchTo = route.page === "notfound" ? pathFor(other, "home") : pathFor(other, route.page, route.slug);
  const close = () => setMobileNav(false);
  const phone = company?.phone ?? contact.phoneLabel;
  const phone2 = company?.phone2 ?? contact.secondPhoneLabel;
  const telegram = company?.telegram ?? contact.telegram;
  const address = company?.address ?? contact.address;
  const days = depositDays(company ?? undefined);
  const faq = faqFor(lang, days.min, days.max);

  return (
    <div className="public-site">
      <header className="public-header">
        <Link className="public-logo" to={home} aria-label={t.homeLabel}><img src="/Images/Umar%20Rent%20Car%20-%20Logo.svg" alt="Umar Rent Car" /></Link>
        <button className="public-menu-toggle icon-button" aria-label={t.openMenu} onClick={() => setMobileNav(!mobileNav)}><Menu size={21} /></button>
        <nav className={`public-nav ${mobileNav ? "public-nav-open" : ""}`}>
          <Link to={`${home}#avtopark`} onClick={close}>{t.nav.fleet}</Link>
          <Link to={`${home}#afzalliklar`} onClick={close}>{t.nav.benefits}</Link>
          <Link to={pathFor(lang, "terms")} onClick={close}>{t.nav.terms}</Link>
          <Link to={pathFor(lang, "contact")} onClick={close}>{t.nav.contact}</Link>
        </nav>
        <div className="public-header-actions">
          <Link className="lang-switch" to={switchTo} hrefLang={other} aria-label={other === "ru" ? "Русский" : "O‘zbekcha"}>{other.toUpperCase()}</Link>
          <button className="button button-dark" onClick={() => onBook()}>{t.chooseCar} <ArrowRight size={16} /></button>
        </div>
      </header>

      {route.page === "home" && <Home lang={lang} cars={cars} loadError={loadError} start={start} end={end} setStart={setStart} setEnd={setEnd} onBook={onBook} faq={faq} />}
      {route.page === "car" && <CarPage lang={lang} slug={route.slug ?? ""} cars={cars} loaded={loaded} onBook={onBook} notFound={<NotFound lang={lang} />} />}
      {route.page === "terms" && <main><PageHead eyebrow={t.termsEyebrow} title={seoText[lang].terms.h1} text={seoText[lang].terms.description} /><Terms t={t} /><Faq lang={lang} items={faq} /></main>}
      {route.page === "contact" && <main>
        <PageHead eyebrow="UMAR RENT CAR" title={seoText[lang].contact.h1} text={seoText[lang].contact.description} />
        <section className="contact-grid">
          <article><Phone size={20} /><span>{t.phone}</span><a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>{phone2 && <a href={`tel:${phone2.replace(/[^\d+]/g, "")}`}>{phone2}</a>}</article>
          <article><Send size={20} /><span>Telegram</span><a href={contact.telegramUrl} target="_blank" rel="noreferrer">{telegram}</a></article>
          <article><MapPin size={20} /><span>{t.address}</span><b>{address}</b><a href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(address)}`} target="_blank" rel="noreferrer">{t.openMap}</a></article>
          {company?.workHours && <article><Clock3 size={20} /><span>{t.hours}</span><b>{company.workHours}</b></article>}
        </section>
        <section className="page-cta"><button className="button button-dark" onClick={() => onBook()}>{t.leaveRequest} <ArrowRight size={16} /></button></section>
      </main>}
      {route.page === "notfound" && <NotFound lang={lang} />}

      <footer className="public-footer" id="aloqa">
        <img src="/Images/Umar%20Rent%20Car%20-%20Logo.svg" alt="Umar Rent Car" />
        <span>{t.heroTag}</span>
        <div><a href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a>{phone2 && <a href={`tel:${phone2.replace(/[^\d+]/g, "")}`}>{phone2}</a>}<a href={contact.telegramUrl} target="_blank" rel="noreferrer"><Send size={13} /> {telegram}</a><button onClick={() => onBook()}>{t.leaveRequest}</button><button onClick={onAdmin}>{t.cabinet}</button></div>
        <small>{address}{company?.workHours ? ` · ${company.workHours}` : ""} <br />© 2026 Umar Rent Car. {t.rights}</small>
      </footer>
      {booking && <BookingModal lang={lang} cars={cars} initialCar={booking.carId} initialStart={start} initialEnd={end} onClose={() => setBooking(null)} />}
    </div>
  );
}

function PageHead({ eyebrow, title, text }: { eyebrow: string; title: string; text?: string }) {
  return <section className="page-head"><div className="eyebrow"><span className="eyebrow-line" />{eyebrow}</div><h1>{title}</h1>{text && <p>{text}</p>}</section>;
}

function NotFound({ lang }: { lang: Lang }) {
  const t = dictionary[lang];
  return <main><PageHead eyebrow="404" title={seoText[lang].notFound.h1} text={t.notFoundText} /><section className="page-cta"><Link className="button button-dark" to={pathFor(lang, "home")}>{t.backHome} <ArrowRight size={16} /></Link></section></main>;
}

function Home({ lang, cars, loadError, start, end, setStart, setEnd, onBook, faq }: { lang: Lang; cars: PublicCar[]; loadError: boolean; start: string; end: string; setStart: (value: string) => void; setEnd: (value: string) => void; onBook: (carId?: string) => void; faq: { q: string; a: string }[] }) {
  const t = dictionary[lang];
  const [category, setCategory] = useState("all");
  const categories = [...new Set(cars.map((car) => car.category))];
  const visibleCars = cars.filter((car) => category === "all" || car.category === category);
  const onFleet = () => document.getElementById("avtopark")?.scrollIntoView({ behavior: "smooth" });
  return (
    <main>
      <section className="hero">
        <div className="hero-orbit hero-orbit-one" />
        <div className="hero-orbit hero-orbit-two" />
        <div className="hero-copy">
          <div className="eyebrow-light"><span className="eyebrow-line" />{t.heroEyebrow}</div>
          <h1>{seoText[lang].home.h1}<span>.</span></h1>
          <p className="hero-slogan">{t.slogan}</p>
          <p>{t.heroText}</p>
          <div className="hero-actions">
            <button className="button button-yellow" onClick={onFleet}>{t.seeFleet} <ArrowRight size={17} /></button>
            <span className="hero-assurance"><ShieldCheck size={17} /> {t.noHidden}</span>
          </div>
        </div>
        <div className="hero-visual">
          <div className="hero-visual-glow" />
          <div className="hero-vertical-label">UMAR RENT CAR · TOSHKENT · 2026</div>
          <HeroCar alt={t.alt("Chevrolet Malibu 2")} />
          <div className="hero-car-label"><span>CHEVROLET MALIBU 2 · PRIMER</span><b>{t.heroTag}</b></div>
          <div className="hero-decoration">UR</div>
        </div>
      </section>

      <section className="booking-strip">
        <div className="booking-strip-intro"><span className="strip-icon"><CalendarDays size={18} /></span><span><b>{t.planTitle}</b><small>{t.planText}</small></span></div>
        <label className="booking-strip-field"><CalendarDays size={17} /><span><small>{t.pickup}</small><input type="date" aria-label={t.pickup} min={dayKey(new Date())} value={start} onChange={(event) => setStart(event.target.value)} /></span></label>
        <label className="booking-strip-field"><Clock3 size={17} /><span><small>{t.dropoff}</small><input type="date" aria-label={t.dropoff} min={start || dayKey(new Date())} value={end} onChange={(event) => setEnd(event.target.value)} /></span></label>
        <button className="button button-yellow strip-submit" onClick={() => onBook()}>{t.findCar} <ArrowRight size={16} /></button>
      </section>

      <section className="section fleet-section" id="avtopark">
        <div className="section-heading">
          <div><div className="eyebrow"><span className="eyebrow-line" />{t.fleetEyebrow}</div><h2>{t.fleetTitle}</h2></div>
          <div className="section-heading-side"><p>{t.fleetText}</p><Link className="text-button" to={pathFor(lang, "terms")}>{t.seeTerms} <ArrowRight size={15} /></Link></div>
        </div>
        <div className="fleet-filters" aria-label={t.nav.fleet}>
          {["all", ...categories].map((item) => <button key={item} className={category === item ? "fleet-filter-active" : ""} aria-pressed={category === item} onClick={() => setCategory(item)}>{item === "all" ? t.all : categoryLabel(lang, item)}</button>)}
          <span>{t.cars(visibleCars.length)}</span>
        </div>
        {loadError && <p className="price-disclaimer">{t.loadError}</p>}
        <div className="public-car-grid">
          {visibleCars.map((car, index) => <CarCard key={car.id} lang={lang} car={car} index={index} onBook={onBook} />)}
        </div>
        <p className="price-disclaimer" id="narxlar">{t.priceNote}</p>
      </section>

      <section className="benefits-section" id="afzalliklar">
        <div className="benefits-heading"><div className="eyebrow-light"><span className="eyebrow-line" />{t.benefitsEyebrow}</div><h2>{t.benefitsTitle}</h2></div>
        <div className="benefit-grid">
          {t.benefits.map(([title, text], index) => <Benefit key={title} icon={[<ShieldCheck size={21} />, <Sparkles size={21} />, <Headphones size={21} />][index]} title={title} text={text} number={`0${index + 1}`} />)}
        </div>
      </section>

      <section className="how-section" id="jarayon">
        <div className="section-heading"><div><div className="eyebrow"><span className="eyebrow-line" />{t.stepsEyebrow}</div><h2>{t.stepsTitle}</h2></div><p>{t.stepsText}</p></div>
        <div className="steps-grid">{t.steps.map(([title, text], index) => <Step key={title} number={`0${index + 1}`} title={title} text={text} />)}</div>
        <button className="button button-dark" onClick={() => onBook()}>{t.startOrder} <ArrowRight size={16} /></button>
      </section>

      <Terms t={t} />
      <Faq lang={lang} items={faq} />
    </main>
  );
}

function CarCard({ lang, car, index, onBook }: { lang: Lang; car: PublicCar; index: number; onBook: (carId?: string) => void }) {
  const t = dictionary[lang];
  const link = pathFor(lang, "car", car.slug);
  return (
    <article className="public-car-card">
      <Link to={link} className={`public-car-image car-tone-${index % 3}`} aria-label={car.name}>{car.image ? <img className={carImageClass(car.image)} src={car.image} alt={t.alt(car.name)} loading="lazy" /> : <CarFront className="car-visual-icon" size={140} strokeWidth={0.75} />}</Link>
      <div className="public-car-info"><div><span className="car-category">{categoryLabel(lang, car.category).toLocaleUpperCase(lang)} · {t.daily}</span><h3><Link to={link}>{car.name}</Link></h3>{carFacts(lang, car) && <small className="car-facts">{carFacts(lang, car)}</small>}</div></div>
      <dl className="car-zones">{zones.map((zone) => <div key={zone}><dt>{zoneLabel(lang, zone)}</dt><dd>{priceIn(lang, car, zonePrice(car, zone))}</dd></div>)}</dl>
      <div className="car-specs"><span><ShieldCheck size={15} /> {car.deposit === undefined ? t.depositAgreed : `${t.deposit}: ${moneyIn(lang, car.deposit)}`}</span><button aria-label={t.requestFor(car.name)} onClick={() => onBook(car.id)}>{t.request} <ArrowRight size={16} /></button></div>
    </article>
  );
}

function Terms({ t }: { t: Copy }) {
  return (
    <section className="rental-terms" id="shartlar">
      <div>
        <div className="eyebrow"><span className="eyebrow-line" />{t.termsEyebrow}</div>
        <h2>{t.termsTitle}</h2>
        <p>{t.termsText}</p>
      </div>
      <div className="terms-list">{t.terms.map(([title, text], index) => <article key={title}><span>0{index + 1}</span><div><b>{title}</b><p>{text}</p></div></article>)}</div>
    </section>
  );
}

function Faq({ lang, items }: { lang: Lang; items: { q: string; a: string }[] }) {
  return (
    <section className="faq-section" id="savollar">
      <h2>{seoText[lang].faqHeading}</h2>
      {items.map((item) => <details key={item.q}><summary><h3>{item.q}</h3><ChevronDown size={18} /></summary><p>{item.a}</p></details>)}
    </section>
  );
}

function HeroCar({ alt }: { alt: string }) {
  const [photoReady, setPhotoReady] = useState(false);
  useEffect(() => {
    const photo = new Image();
    photo.onload = () => setPhotoReady(true);
    photo.src = heroPhoto;
  }, []);
  if (photoReady) return <div className="hero-car-scene"><span className="hero-streak" /><span className="hero-streak" /><span className="hero-streak" /><img className="hero-car-photo" src={heroPhoto} alt={alt} /><span className="hero-road" /></div>;
  return <CarArt className="hero-car-art" />;
}

function CarArt({ className = "" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 760 340" role="img" aria-label="Primer qora Chevrolet Malibu 2 avtomobili illustratsiyasi">
      <defs>
        <linearGradient id="malibu-body" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#9b9b98" /><stop offset=".17" stopColor="#323332" /><stop offset=".4" stopColor="#090a0b" /><stop offset=".63" stopColor="#414241" /><stop offset=".82" stopColor="#101112" /><stop offset="1" stopColor="#676764" /></linearGradient>
        <linearGradient id="malibu-window" x1="0" x2="1" y1="0" y2="1"><stop stopColor="#252b32" /><stop offset=".55" stopColor="#101316" /><stop offset="1" stopColor="#08090a" /></linearGradient>
        <linearGradient id="ground" x1="0" x2="1"><stop stopColor="#ffd60a" stopOpacity="0" /><stop offset=".5" stopColor="#ffd60a" stopOpacity=".75" /><stop offset="1" stopColor="#ffd60a" stopOpacity="0" /></linearGradient>
        <filter id="shadow" x="-20%" y="-80%" width="140%" height="260%"><feGaussianBlur stdDeviation="11" /></filter>
        <linearGradient id="malibu-shine" x1="0" x2="1"><stop stopColor="#fff" stopOpacity="0" /><stop offset=".5" stopColor="#fff" stopOpacity=".24" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></linearGradient>
      </defs>
      <g className="hero-speed-lines" stroke="#ffd60a" strokeLinecap="round"><path d="M640 120h96" strokeWidth="3" /><path d="M690 165h62" strokeWidth="2" /><path d="M668 75h52" strokeWidth="2" /></g>
      <ellipse cx="384" cy="277" rx="300" ry="23" fill="#000" opacity=".8" filter="url(#shadow)" />
      <g className="hero-car-body">
      <path d="M92 230 126 197q16-14 40-20l77-19 56-60q20-22 49-24l139-5q39-1 67 22l77 64 54 18q24 8 34 31l13 35q4 13-9 19l-26 8H137l-37-12q-13-5-8-18z" fill="url(#malibu-body)" stroke="#777875" strokeWidth="2" />
      <path d="m272 157 45-49q14-15 35-17l75-4v77zM440 86l43-1q27 0 46 16l62 54H440z" fill="url(#malibu-window)" stroke="#505252" strokeWidth="3" />
      <path d="M93 223q48-12 104-14h421q57 0 112 22" fill="none" stroke="#f6f5f0" strokeOpacity=".38" strokeWidth="3" />
      <path d="m121 208 81-22M586 190l66 18" fill="none" stroke="#080909" strokeWidth="4" />
      <path d="M114 234q12-9 36-9h19l-7 19h-41q-15 0-7-10M674 229h31q15 0 18 10l-3 8h-45z" fill="#ffd60a" />
      <path d="M352 171v49M439 171v49M553 171v41" stroke="#151617" strokeWidth="2" />
      <path d="M200 225h397" stroke="#080909" strokeWidth="2" />
      <path d="M162 187h429" stroke="url(#malibu-shine)" strokeWidth="5" opacity=".7" />
      <circle cx="221" cy="238" r="52" fill="#080909" stroke="#878783" strokeWidth="5" /><circle cx="221" cy="238" r="30" fill="#161819" stroke="#5d5e5a" strokeWidth="3" />
      <g transform="translate(221 238)"><g className="hero-wheel-spokes"><path d="M0-24v48M-24 0h48M-17-17l34 34M17-17l-34 34" stroke="#a7a7a1" strokeWidth="3" /></g></g><circle cx="221" cy="238" r="10" fill="#c6c5bf" />
      <circle cx="606" cy="238" r="52" fill="#080909" stroke="#878783" strokeWidth="5" /><circle cx="606" cy="238" r="30" fill="#161819" stroke="#5d5e5a" strokeWidth="3" />
      <g transform="translate(606 238)"><g className="hero-wheel-spokes"><path d="M0-24v48M-24 0h48M-17-17l34 34M17-17l-34 34" stroke="#a7a7a1" strokeWidth="3" /></g></g><circle cx="606" cy="238" r="10" fill="#c6c5bf" />
      </g>
      <path d="M57 299h650" stroke="url(#ground)" strokeWidth="2" />
      <path className="hero-road-dashes" d="M0 322h760" stroke="#ffd60a" strokeOpacity=".55" strokeWidth="4" strokeDasharray="48 32" />
    </svg>
  );
}

function Benefit({ icon, title, text, number }: { icon: ReactNode; title: string; text: string; number: string }) {
  return <article className="benefit-card"><div className="benefit-top"><span>{icon}</span><small>{number}</small></div><h3>{title}</h3><p>{text}</p></article>;
}

function Step({ number, title, text }: { number: string; title: string; text: string }) {
  return <article className="step-card"><span>{number}</span><div><h3>{title}</h3><p>{text}</p></div></article>;
}

function BookingModal({ lang, cars, initialCar, initialStart, initialEnd, onClose }: { lang: Lang; cars: PublicCar[]; initialCar: string; initialStart: string; initialEnd: string; onClose: () => void }) {
  const t = dictionary[lang];
  const m = t.modal;
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [carId, setCarId] = useState(initialCar);
  const [start, setStart] = useState(initialStart);
  const [end, setEnd] = useState(initialEnd);
  const [zone, setZone] = useState<Zone>("Toshkent shahri");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [orderId, setOrderId] = useState("");
  const [promoOpen, setPromoOpen] = useState(false);
  const [code, setCode] = useState("");
  const [promo, setPromo] = useState<{ code: string; kind: "percent" | "amount"; value: number } | null>(null);
  const [promoError, setPromoError] = useState("");
  const car = cars.find((item) => item.id === carId);
  const rate = car ? zonePrice(car, zone) : undefined;
  const days = start && end && start < end ? rentalDays(dayToIso(start), dayToIso(end)) : 0;
  const gross = car && rate !== undefined && !car.currency && days > 0 ? rate * days : 0;
  const discount = promo && gross ? Math.min(gross, promo.kind === "percent" ? Math.floor((gross * promo.value) / 100 / 1000) * 1000 : promo.value) : 0;
  const promoLabel = promo ? (promo.kind === "percent" ? `${promo.value}%` : moneyIn(lang, promo.value)) : "";

  const applyPromo = async () => {
    setPromoError("");
    setPromo(null);
    if (code.trim().length < 3) { setPromoError(m.promoBad); return; }
    try {
      setPromo(await api.checkPromo(code.trim()));
    } catch {
      setPromoError(m.promoBad);
    }
  };

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) { setError(m.errName); return; }
    if (phone.replace(/\D/g, "").length < 9) { setError(m.errPhone); return; }
    if (!carId) { setError(m.errCar); return; }
    if (!start || !end || start >= end) { setError(m.errDates); return; }
    setBusy(true);
    setError("");
    try {
      const order = await api.publicOrder({ name: name.trim(), phone: phone.trim(), carId, startAt: dayToIso(start), endAt: dayToIso(end), zone, website, promo: promo?.code });
      setOrderId(order.id);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : m.errSend);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="booking-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
        <div className="modal-heading">
          <div>
            <div className="eyebrow"><span className="eyebrow-line" />{orderId ? m.doneEyebrow : m.eyebrow}</div>
            <h2 id="modal-title">{orderId ? m.doneTitle : m.title}</h2>
            <p>{orderId ? m.doneText : m.text}</p>
          </div>
          <button className="icon-button modal-close" onClick={onClose} aria-label={m.close}><X size={19} /></button>
        </div>
        {orderId ? <div className="order-receipt"><span>{m.number}</span><b>{orderId}</b><button className="button button-dark modal-submit" onClick={onClose}>{m.close}</button></div> : <form onSubmit={(event) => void submit(event)}>
          <label>{m.name}<input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder={m.namePlaceholder} /></label>
          <label>{m.phone}<input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+998 90 123 45 67" type="tel" /></label>
          <label>{m.car}<select value={carId} onChange={(event) => setCarId(event.target.value)}><option value="">{m.pickCar}</option>{cars.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
          <div className="form-grid">
            <label>{m.start}<input type="date" min={dayKey(new Date())} value={start} onChange={(event) => setStart(event.target.value)} /></label>
            <label>{m.end}<input type="date" min={start || dayKey(new Date())} value={end} onChange={(event) => setEnd(event.target.value)} /></label>
          </div>
          <label>{m.zone}<select value={zone} onChange={(event) => setZone(event.target.value as Zone)}>{zones.map((item) => <option key={item} value={item}>{zoneLabel(lang, item)}</option>)}</select></label>
          <input className="visually-hidden" tabIndex={-1} autoComplete="off" aria-hidden="true" value={website} onChange={(event) => setWebsite(event.target.value)} />
          {car && <p className="selected-car-price"><span>{m.dayPrice}</span><b>{priceIn(lang, car, rate)}{rate !== undefined ? ` ${t.perDay}` : ""}</b></p>}
          {car && rate !== undefined && !car.currency && days > 0 && <p className="selected-car-price"><span>{m.forDays(days)}</span><b>{moneyIn(lang, rate * days)}</b></p>}
          {discount > 0 && <p className="selected-car-price promo-line"><span>{m.discount} ({promo?.code})</span><b>−{moneyIn(lang, discount)}</b></p>}
          {discount > 0 && <p className="selected-car-price"><span>{m.total}</span><b>{moneyIn(lang, gross - discount)}</b></p>}
          {!promoOpen && !promo ? <button type="button" className="promo-toggle" onClick={() => setPromoOpen(true)}>{m.promoAsk}</button>
            : <div className="promo-field">
              <label>{m.promo}<span><input value={code} onChange={(event) => { setCode(event.target.value.toUpperCase()); setPromo(null); setPromoError(""); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void applyPromo(); } }} autoCapitalize="characters" placeholder="YANGI10" />
                <button type="button" className="button button-light" onClick={() => void applyPromo()}>{m.promoApply}</button></span></label>
              {promo && <small className="promo-ok">{m.promoOk(promoLabel)}{!gross ? `. ${m.promoLater}` : ""}</small>}
              {promoError && <small className="promo-bad">{promoError}</small>}
            </div>}
          {car?.deposit !== undefined && <p className="selected-car-price"><span>{t.deposit}</span><b>{moneyIn(lang, car.deposit)}</b></p>}
          {error && <div className="form-error" role="alert">{error}</div>}
          <p className="form-privacy"><ShieldCheck size={15} /> {m.privacy}</p>
          <button className="button button-dark modal-submit" type="submit" disabled={busy}>{busy ? m.sending : m.send} <ArrowRight size={16} /></button>
        </form>}
      </section>
    </div>
  );
}

