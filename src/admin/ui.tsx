import { useEffect, useLayoutEffect, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from "react";
import { CalendarRange, Check, ChevronDown, Search, X } from "lucide-react";
import { ApiError } from "../api";
import { rangePresets, type DateRange } from "../lib";

export type Tone = "gold" | "green" | "blue" | "red" | "gray" | "dark";

export const Badge = ({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) =>
  <span className={`a-badge a-badge-${tone}`}><i />{children}</span>;

export const statusTone: Record<string, Tone> = {
  Yangi: "gold", Tasdiqlangan: "green", Ijarada: "blue", Yakunlangan: "gray", "Bekor qilingan": "red",
  Loyiha: "gold", "Rad etilgan": "red", Kutilmoqda: "gold", Faol: "green", "Ta’tilda": "blue", "Ishdan ketgan": "gray", Bloklangan: "red",
  "Bo‘sh": "green", Band: "gold", Servisda: "red", Arxivda: "gray",
};

export const Avatar = ({ name, src }: { name: string; src?: string }) =>
  <span className="a-avatar">{src ? <img src={src} alt="" /> : name.split(" ").map((word) => word[0]).slice(0, 2).join("").toUpperCase()}</span>;

export const PageHeader = ({ eyebrow, title, text, actions }: { eyebrow: string; title: string; text?: string; actions?: ReactNode }) => (
  <header className="a-page-head">
    <div><span className="a-eyebrow">{eyebrow}</span><h1>{title}</h1>{text && <p>{text}</p>}</div>
    {actions && <div className="a-page-actions">{actions}</div>}
  </header>
);

export const Stat = ({ label, value, hint, icon, tone, onClick }: { label: string; value: string | number; hint?: string; icon?: ReactNode; tone?: "gold" | "red"; onClick?: () => void }) => {
  const body = <><span className="a-stat-top"><span>{label}</span>{icon && <i>{icon}</i>}</span><b>{value}</b>{hint && <small>{hint}</small>}</>;
  const className = `a-stat ${tone ? `a-stat-${tone}` : ""}`;
  return onClick ? <button className={className} onClick={onClick}>{body}</button> : <div className={className}>{body}</div>;
};

export const Card = ({ title, subtitle, actions, children, className = "" }: { title?: string; subtitle?: string; actions?: ReactNode; children: ReactNode; className?: string }) => (
  <section className={`a-card ${className}`}>
    {(title || actions) && <div className="a-card-head"><div>{title && <h2>{title}</h2>}{subtitle && <p>{subtitle}</p>}</div>{actions}</div>}
    {children}
  </section>
);

export const Empty = ({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) =>
  <div className="a-empty">{icon && <span>{icon}</span>}<b>{title}</b>{text && <p>{text}</p>}{action}</div>;

export const SearchBox = ({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) => (
  <label className="a-search">
    <Search size={16} />
    <input aria-label={placeholder} value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    {value && <button type="button" aria-label="Tozalash" onClick={() => onChange("")}><X size={14} /></button>}
  </label>
);

export function Segmented<T extends string>({ options, value, onChange }: { options: { value: T; label: string; count?: number }[]; value: T; onChange: (value: T) => void }) {
  return <div className="a-segmented" role="tablist">{options.map((option) => (
    <button key={option.value} type="button" role="tab" aria-selected={option.value === value} className={option.value === value ? "active" : ""} onClick={() => onChange(option.value)}>
      {option.label}{option.count !== undefined && <span>{option.count}</span>}
    </button>
  ))}</div>;
}

type SelectOption = { value: string; label: string; count?: number };

export function Select({ label, value, onChange, options }: { label: string; value: string; onChange: (value: string) => void; options: (string | SelectOption)[] }) {
  const items: SelectOption[] = options.map((option) => (typeof option === "string" ? { value: option, label: option } : option));
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [alignRight, setAlignRight] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const searchable = items.length > 7;
  const text = query.trim().toLocaleLowerCase("uz");
  const visible = items.filter((item) => item.label.toLocaleLowerCase("uz").includes(text));
  const current = items.find((item) => item.value === value) ?? items[0];

  useEffect(() => {
    if (!open) return;
    const outside = (event: MouseEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  const toggle = () => {
    const box = root.current?.getBoundingClientRect();
    setAlignRight(Boolean(box && box.left + 300 > window.innerWidth));
    setQuery("");
    setActive(Math.max(0, items.findIndex((item) => item.value === value)));
    setOpen(!open);
  };

  const choose = (item?: SelectOption) => {
    if (!item) return;
    onChange(item.value);
    setOpen(false);
  };

  const keys = (event: React.KeyboardEvent) => {
    if (event.key === "Escape" && open) {
      event.stopPropagation();
      setOpen(false);
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      if (!open) { toggle(); return; }
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive((index) => (index + step + visible.length) % Math.max(visible.length, 1));
    } else if (event.key === "Enter" && open) {
      event.preventDefault();
      choose(visible[active]);
    }
  };

  return (
    <div className="a-select-box" ref={root} onKeyDown={keys}>
      <button type="button" className={`a-select ${open ? "open" : ""}`} aria-label={label} aria-haspopup="listbox" aria-expanded={open} onClick={toggle}>
        <span>{current?.label}</span><ChevronDown size={15} />
      </button>
      {open && <div className={`a-select-menu ${alignRight ? "right" : ""}`}>
        {searchable && <label className="a-select-search"><Search size={14} /><input autoFocus aria-label={`${label}: qidirish`} value={query} onChange={(event) => { setQuery(event.target.value); setActive(0); }} placeholder="Qidirish..." /></label>}
        <div role="listbox" aria-label={label}>
          {visible.map((item, index) => <button type="button" role="option" aria-selected={item.value === value} key={item.value} className={`${index === active ? "active" : ""} ${item.value === value ? "chosen" : ""}`} onMouseEnter={() => setActive(index)} onClick={() => choose(item)}>
            <span>{item.label}</span>{item.count !== undefined && <em>{item.count}</em>}{item.value === value && <Check size={15} />}
          </button>)}
          {!visible.length && <p>Topilmadi</p>}
        </div>
      </div>}
    </div>
  );
}

export function DateRangeFilter({ value, onChange }: { value: DateRange; onChange: (range: DateRange) => void }) {
  const activeLabel = rangePresets.find((preset) => {
    const range = preset.range();
    return range.from === value.from && range.to === value.to;
  })?.label;
  return (
    <div className="a-range">
      <div className="a-range-presets">{rangePresets.map((preset) => (
        <button key={preset.label} className={preset.label === activeLabel ? "active" : ""} onClick={() => onChange(preset.range())}>{preset.label}</button>
      ))}</div>
      <div className="a-range-inputs">
        <CalendarRange size={16} />
        <input type="date" aria-label="Boshlanish sanasi" value={value.from} max={value.to || undefined} onChange={(event) => onChange({ ...value, from: event.target.value })} />
        <span>–</span>
        <input type="date" aria-label="Tugash sanasi" value={value.to} min={value.from || undefined} onChange={(event) => onChange({ ...value, to: event.target.value })} />
      </div>
    </div>
  );
}

export type Column<T> = { label: string; render: (row: T) => ReactNode; align?: "right"; hideOnMobile?: boolean };

export function DataTable<T>({ columns, rows, rowKey, onRow, rowClass }: { columns: Column<T>[]; rows: T[]; rowKey: (row: T) => string; onRow?: (row: T) => void; rowClass?: (row: T) => string }) {
  return (
    <div className="a-table-wrap"><table className="a-table">
      <thead><tr>{columns.map((column) => <th key={column.label} className={column.align === "right" ? "right" : ""}>{column.label}</th>)}</tr></thead>
      <tbody>{rows.map((row) => (
        <tr key={rowKey(row)} className={`${onRow ? "clickable" : ""} ${rowClass?.(row) ?? ""}`} onClick={onRow ? () => onRow(row) : undefined}>
          {columns.map((column) => <td key={column.label} data-label={column.label} className={`${column.align === "right" ? "right" : ""} ${column.hideOnMobile ? "hide-mobile" : ""}`}>{column.render(row)}</td>)}
        </tr>
      ))}</tbody>
    </table></div>
  );
}

const useEscape = (onClose: () => void) => {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [onClose]);
};

export function Modal({ title, text, onClose, children, wide }: { title: string; text?: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEscape(onClose);
  return (
    <div className="a-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`a-modal ${wide ? "a-modal-wide" : ""}`} role="dialog" aria-modal="true" aria-label={title}>
        <header><div><h2>{title}</h2>{text && <p>{text}</p>}</div><button className="a-icon" aria-label="Yopish" onClick={onClose}><X size={18} /></button></header>
        {children}
      </section>
    </div>
  );
}

export function Drawer({ title, subtitle, onClose, children, actions }: { title: string; subtitle?: ReactNode; onClose: () => void; children: ReactNode; actions?: ReactNode }) {
  useEscape(onClose);
  return (
    <div className="a-overlay a-overlay-drawer" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <aside className="a-drawer" role="dialog" aria-modal="true" aria-label={title}>
        <header><div><h2>{title}</h2>{subtitle && <div className="a-drawer-sub">{subtitle}</div>}</div><button className="a-icon" aria-label="Yopish" onClick={onClose}><X size={18} /></button></header>
        <div className="a-drawer-body">{children}</div>
        {actions && <footer>{actions}</footer>}
      </aside>
    </div>
  );
}

export const Field = ({ label, hint, children, full }: { label: string; hint?: string; children: ReactNode; full?: boolean }) =>
  <label className={`a-field ${full ? "full" : ""}`}><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;

/** Number field that groups thousands while typing. The form still receives plain digits. */
export function MoneyInput({ value, onChange, ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & { value: string | number | undefined; onChange: (event: { target: { value: string } }) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const shown = String(value ?? "").replace(/\D/g, "").replace(/\B(?=(\d{3})+$)/g, " ");

  useLayoutEffect(() => {
    if (caret.current === null || !input.current) return;
    let position = 0;
    for (let seen = 0; position < shown.length && seen < caret.current; position += 1) {
      if (shown[position] !== " ") seen += 1;
    }
    input.current.setSelectionRange(position, position);
    caret.current = null;
  }, [shown]);

  return <input {...props} ref={input} type="text" inputMode="numeric" autoComplete="off" value={shown} onChange={(event) => {
    const text = event.target.value;
    caret.current = text.slice(0, event.target.selectionStart ?? text.length).replace(/\D/g, "").length;
    onChange({ target: { value: text.replace(/\D/g, "") } });
  }} />;
}

export const Row = ({ label, children }: { label: string; children: ReactNode }) => <div className="a-row"><span>{label}</span><b>{children}</b></div>;

export function useSubmit(action: () => Promise<void>) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async (event?: FormEvent) => {
    event?.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof ApiError || failure instanceof Error ? failure.message : "Saqlab bo‘lmadi.");
    } finally {
      setBusy(false);
    }
  };
  return { submit, error, setError, busy };
}

export const FormFooter = ({ error, busy, label, onCancel }: { error: string; busy: boolean; label: string; onCancel: () => void }) => (
  <>
    {error && <div className="a-error" role="alert">{error}</div>}
    <div className="a-form-actions">
      <button type="button" className="a-btn" onClick={onCancel}>Bekor qilish</button>
      <button type="submit" className="a-btn a-btn-primary" disabled={busy}>{busy ? "Saqlanmoqda..." : label}</button>
    </div>
  </>
);

export function ReasonModal({ title, text, label, confirm, onClose, onConfirm }: { title: string; text?: string; label: string; confirm: string; onClose: () => void; onConfirm: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState("");
  const { submit, error, setError, busy } = useSubmit(async () => {
    if (reason.trim().length < 3) {
      setError("Sababni yozing.");
      return;
    }
    await onConfirm(reason.trim());
  });
  return <Modal title={title} text={text} onClose={onClose}><form className="a-form" onSubmit={submit}>
    <Field label={label} full><textarea autoFocus rows={3} value={reason} onChange={(event) => setReason(event.target.value)} /></Field>
    <FormFooter error={error} busy={busy} label={confirm} onCancel={onClose} />
  </form></Modal>;
}
