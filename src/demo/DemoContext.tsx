import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../app/store';
import { api } from '../api';
import { SCENARIOS, stepRoute, type DemoScenario, type DemoStep } from './scenarios';

// Состояние демонстрации хранится отдельно от бизнес-данных.
interface DemoState { v?: number; scenarioId: string | null; stepIndex: number; finished: boolean; collapsed: boolean; completed: string[]; intro?: boolean; hold?: boolean }
const KEY = 'rta-mvp-demo';
const V = 12; // версия демонстрации: состояние старых версий не подхватываем — начинаем со стартового экрана
const EMPTY: DemoState = { v: V, scenarioId: null, stepIndex: 0, finished: false, collapsed: false, completed: [] };
const init = (): DemoState => {
  try {
    const r = localStorage.getItem(KEY);
    if (r) {
      const s = JSON.parse(r) as DemoState;
      const sc = SCENARIOS.find((x) => x.id === s.scenarioId);
      if (s.v === V && (!s.scenarioId || (sc && s.stepIndex >= 0 && s.stepIndex < sc.steps.length))) return s;
    }
  } catch { /* ok */ }
  return EMPTY;
};

interface DemoApi {
  state: DemoState;
  scenario: DemoScenario | null;
  step: DemoStep | null;
  start: (id: string, fresh: boolean) => Promise<void>;
  back: () => void;
  applyStep: () => void;
  restart: () => void;
  exit: () => void;
  setCollapsed: (c: boolean) => void;
  go: () => void;
  next: () => void;
}
const Ctx = createContext<DemoApi | null>(null);
export const useDemo = () => { const c = useContext(Ctx); if (!c) throw new Error('no demo'); return c; };

export function DemoProvider({ children }: { children: ReactNode }) {
  const { db, setUi, refresh, run, fireFill } = useStore();
  const navigate = useNavigate();
  const [state, setStateRaw] = useState<DemoState>(init);
  const setState = useCallback((fn: (s: DemoState) => DemoState) => {
    setStateRaw((prev) => { const n = fn(prev); try { localStorage.setItem(KEY, JSON.stringify(n)); } catch { /* ok */ } return n; });
  }, []);

  const scenario = SCENARIOS.find((s) => s.id === state.scenarioId) ?? null;
  const step = scenario && !state.finished ? scenario.steps[state.stepIndex] ?? null : null;

  // На каждом шаге поля уже заполнены: зритель нажимает только подсвеченную кнопку.
  const goTo = useCallback((st: DemoStep) => {
    setUi({ actorId: st.userId, viewShiftId: st.shiftId, chosenRole: true });
    if (db) navigate(stepRoute(st, db));
    fireFill(st.example ?? []);
  }, [setUi, navigate, db, fireFill]);

  const start = useCallback(async (id: string, fresh: boolean) => {
    if (fresh) await run(() => api.reset());
    await api.ensureDemoPrerequisites(id);
    await refresh();
    const sc = SCENARIOS.find((s) => s.id === id)!;
    setState(() => ({ ...EMPTY, scenarioId: id, intro: false }));
    setUi({ mode: 'demo', actorId: sc.steps[0].userId, viewShiftId: sc.steps[0].shiftId, chosenRole: true });
    navigate(sc.steps[0].route as string);
    fireFill(sc.steps[0].example ?? []);
  }, [run, refresh, setState, setUi, navigate, fireFill]);

  // Шаг засчитывается по факту сохранения, но экран сам не перескакивает: зритель смотрит и нажимает «Дальше».
  useEffect(() => {
    if (!db || !scenario || state.finished || state.intro || state.hold) return;
    const st = scenario.steps[state.stepIndex];
    if (!st || st.manual || !st.done(db)) return;
    setState((s) => ({ ...s, hold: true, completed: s.completed.includes(st.id) ? s.completed : [...s.completed, st.id] }));
  }, [db, state.stepIndex, state.hold, state.finished, state.intro]); // eslint-disable-line react-hooks/exhaustive-deps

  const back = () => { if (!scenario) return; const i = Math.max(0, state.stepIndex - 1); setState((s) => ({ ...s, stepIndex: i, finished: false, hold: false })); goTo(scenario.steps[i]); };
  const applyStep = () => { if (step) goTo(step); };
  const restart = () => { if (scenario) start(scenario.id, true); };
  const exit = () => setState(() => EMPTY);
  const setCollapsed = (c: boolean) => setState((s) => ({ ...s, collapsed: c }));
  const next = () => {
    if (!scenario) return;
    const i = state.stepIndex + 1;
    if (i >= scenario.steps.length) setState((s) => ({ ...s, finished: true, hold: false }));
    else { setState((s) => ({ ...s, stepIndex: i, hold: false })); goTo(scenario.steps[i]); }
  };
  const go = () => { setState((s) => ({ ...s, intro: false })); if (scenario) goTo(scenario.steps[0]); };

  return <Ctx.Provider value={{ state, scenario, step, start, back, applyStep, restart, exit, setCollapsed, go, next }}>{children}</Ctx.Provider>;
}
