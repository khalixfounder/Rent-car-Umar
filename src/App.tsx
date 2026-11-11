import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowRight, LockKeyhole } from "lucide-react";
import { AdminShell } from "./admin/Shell";
import { AdminProvider } from "./admin/context";
import { api } from "./api";
import { contact, pageLabels } from "./data";
import { PublicSite } from "./PublicSite";
import { matchRoute } from "./routes";
import type { Me, PageKey } from "./types";
import "./admin.css";

const parseRoute = () => {
  const match = window.location.hash.match(/^#\/kabinet(?:\/(\w+))?/);
  if (!match) return null;
  return (match[1] && match[1] in pageLabels ? match[1] : "overview") as PageKey;
};

function App() {
  const [page, setPage] = useState<PageKey | null>(parseRoute);
  const [path, setPath] = useState(window.location.pathname);
  const route = useMemo(() => matchRoute(path), [path]);

  useEffect(() => {
    const listener = () => {
      setPage(parseRoute());
      setPath(window.location.pathname);
    };
    window.addEventListener("hashchange", listener);
    window.addEventListener("popstate", listener);
    return () => {
      window.removeEventListener("hashchange", listener);
      window.removeEventListener("popstate", listener);
    };
  }, []);

  if (!page) return <PublicSite route={route} onAdmin={() => { window.location.hash = "#/kabinet"; window.scrollTo(0, 0); }} />;
  return <Cabinet page={page} />;
}

function Cabinet({ page }: { page: PageKey }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined);

  useEffect(() => {
    document.title = "Umar Rent Car";
    api.me().then(setMe).catch(() => setMe(null));
  }, []);

  const navigate = useCallback((target: PageKey) => {
    window.location.hash = `#/kabinet/${target}`;
    document.querySelector(".a-main")?.scrollTo(0, 0);
    window.scrollTo(0, 0);
  }, []);

  const logout = useCallback(() => {
    void api.logout().catch(() => undefined);
    setMe(null);
  }, []);

  if (me === undefined) return <div className="a-boot" aria-label="Yuklanmoqda"><i /></div>;
  if (!me) return <LoginPage onLogin={setMe} />;
  return <AdminProvider me={me} page={page} navigate={navigate} onLogout={logout}><AdminShell /></AdminProvider>;
}

function LoginPage({ onLogin }: { onLogin: (me: Me) => void }) {
  const [step, setStep] = useState<"login" | "forgot" | "code">("login");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (event: React.FormEvent<HTMLFormElement>, action: () => Promise<void>) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Amalni bajarib bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };

  const show = (next: typeof step) => {
    setStep(next);
    setError("");
    setPassword("");
  };

  const phoneField = <label className="a-field"><span>Telefon raqami</span><input autoFocus type="tel" autoComplete="username" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+998 90 123 45 67" required /></label>;

  return (
    <main className="a-login">
      <section className="a-login-art">
        <img className="a-login-logo" src="/Images/Umar%20Rent%20Car%20-%20Logo.svg" alt="Umar Rent Car" />
        <div><h2>Butun biznesingiz bir joyda.</h2><p>Buyurtmalar, avtopark, mijozlar va moliya real vaqtda.</p></div>
        <img className="a-login-car" src="/Images/malibu-2-primer.png" alt="" />
      </section>
      <section className="a-login-form">
        {step === "login" && <form onSubmit={(event) => void run(event, async () => onLogin(await api.login(phone, password)))}>
          <span className="a-eyebrow">Kompaniya kabineti</span>
          <h1>Tizimga kirish</h1>
          {notice && <div className="a-note" role="status">{notice}</div>}
          {phoneField}
          <label className="a-field"><span>Parol</span><input type="password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {error && <div className="a-error" role="alert">{error}</div>}
          <button className="a-btn a-btn-primary a-btn-lg" type="submit" disabled={busy}><LockKeyhole size={16} /> {busy ? "Kirilmoqda..." : "Kirish"}</button>
          <button type="button" className="a-link" onClick={() => { setNotice(""); show("forgot"); }}>Parolni unutdingizmi?</button>
          <div className="a-login-help">
            <span>Yordam kerakmi?</span>
            <a href={`tel:${contact.phone}`}>{contact.phoneLabel}</a>
            <a href={contact.telegramUrl} target="_blank" rel="noreferrer">Telegram: {contact.telegram}</a>
          </div>
          <a className="a-link" href="#">Saytga qaytish <ArrowRight size={14} /></a>
        </form>}
        {step === "forgot" && <form onSubmit={(event) => void run(event, async () => { await api.forgotPassword(phone); show("code"); })}>
          <span className="a-eyebrow">Parolni tiklash</span>
          <h1>Parolni unutdingizmi?</h1>
          <p className="a-muted">Telefon raqamingizni kiriting. Tasdiqlash kodi kompaniya rahbarining pochtasiga yuboriladi.</p>
          {phoneField}
          {error && <div className="a-error" role="alert">{error}</div>}
          <button className="a-btn a-btn-primary a-btn-lg" type="submit" disabled={busy}>{busy ? "Yuborilmoqda..." : "Kod yuborish"}</button>
          <button type="button" className="a-link" onClick={() => show("login")}>Kirishga qaytish</button>
        </form>}
        {step === "code" && <form onSubmit={(event) => void run(event, async () => { await api.resetPassword(phone, code, password); setNotice("Parol yangilandi. Yangi parol bilan kiring."); setCode(""); show("login"); })}>
          <span className="a-eyebrow">Parolni tiklash</span>
          <h1>Kodni kiriting</h1>
          <p className="a-muted">Raqam tizimda bo‘lsa, rahbar pochtasiga 6 xonali kod yuborildi. Kod 15 daqiqa amal qiladi.</p>
          <label className="a-field"><span>Tasdiqlash kodi</span><input autoFocus inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(event) => setCode(event.target.value)} required /></label>
          <label className="a-field"><span>Yangi parol</span><input type="password" autoComplete="new-password" minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} required /></label>
          {error && <div className="a-error" role="alert">{error}</div>}
          <button className="a-btn a-btn-primary a-btn-lg" type="submit" disabled={busy}>{busy ? "Saqlanmoqda..." : "Parolni yangilash"}</button>
          <button type="button" className="a-link" onClick={() => show("forgot")}>Kodni qayta yuborish</button>
        </form>}
      </section>
    </main>
  );
}

export default App;
