import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Db, User } from '../domain/types';
import { api, ApiError } from '../api';

// Прикладной слой: состояние интерфейса, вызов операций API, обработка ошибок и уведомления для демонстрации.

export interface Toast { id: number; kind: 'ok' | 'error' | 'info'; text: string; action?: { label: string; run: () => void } }
export interface AppEvent { n: number; name: string; data?: Record<string, unknown> }
export interface RunResult { ok: boolean; error?: ApiError; value?: unknown }

export type Device = 'mobile' | 'web';
interface UiPrefs { actorId: string; viewShiftId: string; mode: 'app' | 'demo'; chosenRole: boolean; deviceByRole?: Record<string, Device> }
const UI_KEY = 'rta-mvp-ui';
const loadUi = (): UiPrefs => {
  try { const raw = localStorage.getItem(UI_KEY); if (raw) return JSON.parse(raw); } catch { /* нет хранилища */ }
  return { actorId: 'u-irina', viewShiftId: 's-1612', mode: 'demo', chosenRole: false };
};

interface Store {
  db: Db | null;
  actor: User | null;
  ui: UiPrefs;
  setUi: (p: Partial<UiPrefs>) => void;
  busy: boolean;
  saved: boolean;
  toasts: Toast[];
  pushToast: (t: Omit<Toast, 'id'>) => void;
  dismissToast: (id: number) => void;
  run: (fn: () => Promise<unknown>, opts?: { success?: string; event?: string; data?: Record<string, unknown>; refresh?: boolean; undo?: () => Promise<unknown> }) => Promise<RunResult>;
  refresh: () => Promise<void>;
  events: AppEvent[];
  emit: (name: string, data?: Record<string, unknown>) => void;
  fill: { key: string; value: string; n: number }[];
  fireFill: (items: { key: string; value: string }[]) => void;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => { const s = useContext(Ctx); if (!s) throw new Error('no store'); return s; };

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db | null>(null);
  const [ui, setUiState] = useState<UiPrefs>(loadUi);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(true);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [events, setEvents] = useState<AppEvent[]>([]);
  const [fill, setFill] = useState<{ key: string; value: string; n: number }[]>([]);
  const seq = useRef(1);

  const setUi = useCallback((p: Partial<UiPrefs>) => {
    setUiState((prev) => { const next = { ...prev, ...p }; try { localStorage.setItem(UI_KEY, JSON.stringify(next)); } catch { /* ok */ } return next; });
  }, []);
  const refresh = useCallback(async () => { setDb(await api.getSnapshot()); }, []);
  useEffect(() => { refresh(); }, [refresh]);

  const dismissToast = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const pushToast = useCallback((t: Omit<Toast, 'id'>) => {
    const id = seq.current++;
    setToasts((all) => [...all.slice(-1), { ...t, id }]);
    setTimeout(() => dismissToast(id), t.kind === 'error' ? 7000 : 2500);
  }, [dismissToast]);
  const emit = useCallback((name: string, data?: Record<string, unknown>) => setEvents((e) => [...e.slice(-30), { n: seq.current++, name, data }]), []);
  const fireFill = useCallback((items: { key: string; value: string }[]) => setFill(items.map((i) => ({ ...i, n: seq.current++ }))), []);

  const run: Store['run'] = useCallback(async (fn, opts = {}) => {
    setBusy(true); setSaved(false);
    try {
      const value = await fn();
      if (opts.refresh !== false) await refresh();
      setSaved(true);
      if (opts.success) pushToast({ kind: 'ok', text: opts.success, action: opts.undo ? { label: 'Отменить', run: () => { run(opts.undo!, { success: 'Отменено' }); } } : undefined });
      if (opts.event) emit(opts.event, opts.data);
      return { ok: true, value };
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError(500, 'UNKNOWN', 'Что-то пошло не так. Попробуйте ещё раз.');
      setSaved(true);
      if (err.status === 503) pushToast({ kind: 'error', text: err.message, action: { label: 'Повторить', run: () => { run(fn, opts); } } });
      else if (err.code === 'VERSION_CONFLICT') pushToast({ kind: 'error', text: err.message, action: { label: 'Обновить', run: () => { refresh(); } } });
      else if (err.status !== 422) pushToast({ kind: 'error', text: err.message });
      return { ok: false, error: err };
    } finally { setBusy(false); }
  }, [refresh, pushToast, emit]);

  const actor = useMemo(() => db?.users.find((u) => u.id === ui.actorId) ?? null, [db, ui.actorId]);
  const value: Store = { db, actor, ui, setUi, busy, saved, toasts, pushToast, dismissToast, run, refresh, events, emit, fill, fireFill };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// Подстановка примера из демонстрации в поле формы
export function useFill(key: string, set: (v: string) => void) {
  const { fill } = useStore();
  const last = useRef(0);
  useEffect(() => {
    const f = fill.find((x) => x.key === key && x.n > last.current);
    if (f) { last.current = f.n; set(f.value); }
  }, [fill, key, set]);
}

export const userName = (db: Db, id?: string) => db.users.find((u) => u.id === id)?.name ?? '—';
export const fmtTime = (iso?: string) => (iso ? `${iso.slice(8, 10)}.${iso.slice(5, 7)} ${iso.slice(11, 16)}` : '—');
