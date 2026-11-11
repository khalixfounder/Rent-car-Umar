import type { ReactNode } from "react";
import { ArrowRight, CarFront, ShieldCheck } from "lucide-react";
import { carFacts, categoryLabel, dictionary, moneyIn, priceIn, zoneLabel } from "./i18n";
import { zonePrice, zones } from "./lib";
import { Link } from "./Link";
import { pathFor, type Lang } from "./routes";
import type { PublicCar } from "./types";

export const carImageClass = (image: string) => `car-photo ${/^data:image\/(webp|png)|\.(png|webp)(\?|$)/.test(image) ? "car-photo-cutout" : ""}`;

export function CarPage({ lang, slug, cars, loaded, onBook, notFound }: { lang: Lang; slug: string; cars: PublicCar[]; loaded: boolean; onBook: (carId?: string) => void; notFound: ReactNode }) {
  const t = dictionary[lang];
  const car = cars.find((item) => item.slug === slug);
  if (!car) return loaded ? <>{notFound}</> : <main className="car-page" aria-busy="true" />;
  const about = lang === "ru" ? car.descriptionRu : car.description;
  const similar = cars.filter((item) => item.id !== car.id && item.category === car.category).slice(0, 3);
  return (
    <main className="car-page">
      <nav className="car-crumbs" aria-label={t.nav.fleet}><Link to={`${pathFor(lang, "home")}#avtopark`}>{t.nav.fleet}</Link><span>/</span><span>{car.name}</span></nav>
      <div className="car-page-grid">
        <div className="public-car-image car-page-photo">{car.image ? <img className={`car-photo ${/\.(png|webp)(\?|$)/.test(car.image) ? "car-photo-cutout" : ""}`} src={car.image} alt={t.alt(car.name)} /> : <CarFront className="car-visual-icon" size={140} strokeWidth={0.75} />}</div>
        <div className="car-page-info">
          <div className="eyebrow"><span className="eyebrow-line" />{categoryLabel(lang, car.category).toLocaleUpperCase(lang)}</div>
          <h1>{t.carH1(car.name)}</h1>
          {carFacts(lang, car) && <p className="car-facts">{carFacts(lang, car)}</p>}
          {about && <p>{about}</p>}
          <h2>{t.pricesTitle}</h2>
          <dl className="car-zones">{zones.map((zone) => <div key={zone}><dt>{zoneLabel(lang, zone)}</dt><dd>{priceIn(lang, car, zonePrice(car, zone))}</dd></div>)}</dl>
          <p className="car-page-deposit"><ShieldCheck size={16} /> {car.deposit === undefined ? t.depositAgreed : `${t.deposit}: ${moneyIn(lang, car.deposit)}`}</p>
          <button className="button button-dark" onClick={() => onBook(car.id)}>{t.modal.send} <ArrowRight size={16} /></button>
          <p className="car-page-note">{t.priceNote}</p>
        </div>
      </div>
      {similar.length > 0 && <section className="car-similar"><h2>{t.similar}</h2><div>{similar.map((item) => <Link key={item.id} to={pathFor(lang, "car", item.slug)}>{item.image && <img src={item.image} alt={t.alt(item.name)} loading="lazy" />}<b>{item.name}</b><span>{priceIn(lang, item, item.price)} {t.perDay}</span></Link>)}</div></section>}
    </main>
  );
}
