import { useEffect, useRef, type ReactNode, type ButtonHTMLAttributes } from 'react';
import { useStore } from '../app/store';

export const PRODUCT_NAME = 'Servessa';
export const PRODUCT_TAGLINE = 'Искусство гостеприимства и технологии управления';
export const PRODUCT_PROMISE = 'Счастливые гости. Слаженная команда. Прибыльный ресторан.'; // название продукта, меняется в одном месте

export function Btn({ kind = 'secondary', small, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: 'primary' | 'secondary' | 'ghost' | 'danger'; small?: boolean }) {
  const { busy } = useStore();
  return (
    <button {...rest} className={`btn btn-${kind}${small ? ' btn-sm' : ''} ${rest.className ?? ''}`} disabled={rest.disabled || (busy && kind !== 'ghost')}>
      {children}
    </button>
  );
}

export function Field({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <label className={`field${error ? ' field-error' : ''}`}>
      <span className="field-label">{label}</span>
      {children}
      {error ? <span className="field-msg" role="alert">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function Badge({ tone = 'neutral', children }: { tone?: 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'dark'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function Card({ title, extra, children, demo, className }: { title?: ReactNode; extra?: ReactNode; children: ReactNode; demo?: string; className?: string }) {
  return (
    <section className={`card ${className ?? ''}`} data-demo={demo}>
      {(title || extra) && <header className="card-head"><h3>{title}</h3>{extra}</header>}
      {children}
    </section>
  );
}

export function Empty({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return <div className="empty"><strong>{title}</strong>{text && <p>{text}</p>}{action}</div>;
}

export function Skeleton({ lines = 3 }: { lines?: number }) {
  return <div className="skeleton" aria-busy="true" aria-label="Загрузка">{Array.from({ length: lines }, (_, i) => <div key={i} className="sk-line" />)}</div>;
}

export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    // Фокус внутри диалога: при открытии — на «Отмена» (или первую кнопку), Tab не выходит наружу, Escape возвращает фокус на кнопку-источник
    const opener = document.activeElement as HTMLElement | null;
    const els = () => [...(box.current?.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])') ?? [])].filter((e) => !e.hasAttribute('disabled'));
    const first = els().find((e) => /отмена/i.test(e.textContent ?? '')) ?? els()[0];
    first?.focus();
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab') return;
      const list = els(); if (!list.length) return;
      const i = list.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); list[list.length - 1].focus(); }
      else if (!e.shiftKey && i === list.length - 1) { e.preventDefault(); list[0].focus(); }
    };
    window.addEventListener('keydown', h);
    return () => { window.removeEventListener('keydown', h); opener?.focus?.(); };
  }, []);
  return (
    <div className="modal-back" onClick={onClose}>
      <div className="modal" ref={box} role="dialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T | null; options: { v: T; l: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="seg" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button type="button" key={o.v} role="radio" aria-checked={value === o.v} className={value === o.v ? 'on' : ''} onClick={() => onChange(o.v)}>{o.l}</button>
      ))}
    </div>
  );
}

export function Toasts() {
  const { toasts, dismissToast } = useStore();
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          <span>{t.text}</span>
          {t.action && <button className="toast-act" onClick={() => { t.action!.run(); dismissToast(t.id); }}>{t.action.label}</button>}
          <button className="toast-x" aria-label="Закрыть" onClick={() => dismissToast(t.id)}>×</button>
        </div>
      ))}
    </div>
  );
}
