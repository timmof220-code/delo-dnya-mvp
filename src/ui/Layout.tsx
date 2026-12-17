import { Component, useEffect, useRef, useState, type ReactNode } from 'react';
import { api } from '../api';
import { logger } from '../lib/logger';
import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { useStore, type Device } from '../app/store';
import { defaultDevice, useNarrow, ViewCtx } from '../app/view';
import { DemoHighlight, DemoStage } from '../demo/DemoPanel';
import { useDemo } from '../demo/DemoContext';
import { Btn, Modal, PRODUCT_NAME, Skeleton, Toasts } from './common';
import { EventsPage, ShiftPage, TasksPage, TodayPage } from './pagesWork';
import { GuestBasePage, GuestProfilePage, GuestsPage } from './pagesGuests';
import { AskPage, MetricsPage, SetupPage } from './pageManager';
import { MarketPage, MenuPage, PlanningPage, RosterPage, SchedulePage, TeamPage } from './pagesOps';
import { ReportPage } from './pageReport';
import { MorePage, SettingsPage } from './pagesInfo';
import { MobileContext, mobileNav, webNav } from './nav';
import { JournalPage } from './pagesJournal';

function Mark() {
  // Знак Servessa — клош (из дизайна A)
  return (<svg className="mark-cloche" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M1 18H23M3 15A9 9 0 0 1 21 15ZM12 6V3M10 3H14M5 21H19" /></svg>);
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<TodayPage />} />
      <Route path="/shift" element={<ShiftPage section="checklist" />} />
      <Route path="/shift/note" element={<ShiftPage section="note" />} />
      <Route path="/events" element={<EventsPage />} />
      <Route path="/report" element={<ReportPage />} />
      <Route path="/base" element={<GuestBasePage />} />
      <Route path="/base/:id" element={<GuestProfilePage />} />
      <Route path="/ask" element={<AskPage />} />
      <Route path="/metrics" element={<MetricsPage />} />
      <Route path="/setup" element={<SetupPage />} />
      <Route path="/schedule" element={<SchedulePage />} />
      <Route path="/roster" element={<RosterPage />} />
      <Route path="/planning" element={<PlanningPage />} />
      <Route path="/team" element={<TeamPage />} />
      <Route path="/menu" element={<MenuPage />} />
      <Route path="/market" element={<MarketPage />} />
      <Route path="/tasks" element={<TasksPage />} />
      <Route path="/tasks/:id" element={<TasksPage />} />
      <Route path="/guests" element={<GuestsPage />} />
      <Route path="/guests/:table" element={<GuestsPage />} />
      <Route path="/feedback" element={<Navigate to="/" replace />} />
      <Route path="/journal" element={<JournalPage />} />
      <Route path="/about" element={<Navigate to="/" replace />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/more" element={<MorePage />} />
      <Route path="*" element={<TodayPage />} />
    </Routes>
  );
}

/** Само приложение: на телефоне — шапка и вкладки внизу, в вебе — вкладки сверху. */
/** Если экран упал — не белый лист, а понятный выход: вернуться к шагу или к исходным данным. */
class ScreenGuard extends Component<{ children: ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() { return { err: true }; }
  componentDidCatch(e: unknown) { logger.log('error', 'screen.crash', { code: e instanceof Error ? e.name : 'Error' }); }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <div className="err-screen">
        <h2>Экран не открылся</h2>
        <p className="muted">Скорее всего, в браузере остались данные старой версии прототипа.</p>
        <Btn kind="primary" onClick={async () => { await api.reset(); try { localStorage.removeItem('rta-mvp-demo'); } catch { /* ok */ } location.hash = '#/'; location.reload(); }}>Начать с исходных данных</Btn>
      </div>
    );
  }
}

export function AppScreen({ mobile }: { mobile: boolean }) {
  const { db, actor } = useStore();
  const navigate = useNavigate();
  const loc = useLocation();
  if (!db || !actor) return <Skeleton lines={6} />;
  const unread = db.notifications.filter((n) => n.userId === actor.id && !n.read).length;
  const openSummary = () => { navigate('/'); requestAnimationFrame(() => document.querySelector('[data-demo="notifications"]')?.scrollIntoView({ block: 'start' })); };
  if (mobile) {
    return (
      <MobileContext.Provider value={true}>
      <div className="screen m">
        <header className="m-top">
          <span className="m-brand"><Mark /><b>{PRODUCT_NAME}</b></span>
          <span className="m-who">{actor.name} · {actor.roleLabel.split(',')[0]}{unread > 0 && <button type="button" className="badge badge-red" onClick={openSummary}>{unread} в сводке</button>}</span>
        </header>
        <main className="m-main"><ScreenGuard><AppRoutes /></ScreenGuard></main>
        <nav className="tabbar" aria-label="Разделы">
          {mobileNav(actor.role).map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>{label}</NavLink>)}
        </nav>
        <Toasts />
      </div>
      </MobileContext.Provider>
    );
  }
  return (
    <div className="screen w">
      <nav className="side" aria-label="Разделы">
        {webNav(actor.role).map(([to, label]) => to.startsWith('#') ? <span key={to} className="nav-group" aria-hidden="true">{label}</span>
          : <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => (isActive || (to === '/more' && !webNav(actor.role).some(([w]) => !w.startsWith('#') && w !== '/more' && (w === '/' ? loc.pathname === '/' : loc.pathname.startsWith(w))) && loc.pathname !== '/') ? 'on' : '')}>{label}</NavLink>)}
        {unread > 0 && <button type="button" className="badge badge-red" onClick={openSummary}>{unread} в сводке</button>}
        {db.settings.failWrites && <span className="badge badge-red">Сбой сети включён</span>}
      </nav>
      <main className="w-main">
        <ScreenGuard><AppRoutes /></ScreenGuard>
        <footer className="foot muted small">Servessa MVP v1.2 · демонстрационные данные · ресторан и люди вымышлены</footer>
      </main>
      <Toasts />
    </div>
  );
}

/** Телефон в натуральную величину (390×844), уменьшенный под высоту экрана — вёрстка ровно как на телефоне. */
function PhoneFit({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [k, setK] = useState(1);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setK(Math.min(1, Math.max(0.5, (el.clientHeight - 8) / 864))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return <div ref={ref} className="phone-fit"><div className="phone-box" style={{ transform: `scale(${k})` }}>{children}</div></div>;
}

/** Рамка устройства: телефон или окно браузера. Всё «плавающее» (окна, уведомления, вкладки) остаётся внутри рамки. */
export function DeviceFrame({ device, caption, children }: { device: Device; caption?: string; children: ReactNode }) {
  if (device === 'mobile') return <PhoneFit><div className="device" aria-label={caption}><div className="device-scroll">{children}</div></div></PhoneFit>;
  return (
    <div className="frame frame-web">
      <div className="frame-bar"><span className="frame-role">{caption ?? 'svoy-gost.app'}</span></div>
      <div className="device"><div className="device-scroll">{children}</div></div>
    </div>
  );
}

export function Layout() {
  const { db, ui, setUi, actor, saved } = useStore();
  const demo = useDemo();
  const narrow = useNarrow();
  if (!db || !actor) return <div className="boot"><Skeleton lines={6} /></div>;

  const inDemo = ui.mode === 'demo';
  const appDevice: Device = ui.deviceByRole?.[actor.role] ?? defaultDevice(actor.role);
  const stepDevice: Device | null = inDemo && demo.step && !demo.state.intro ? (demo.step.device ?? defaultDevice(actor.role)) : null;
  const device: Device = inDemo ? (stepDevice ?? 'web') : appDevice;
  const mobile = narrow || device === 'mobile';
  const framed = !narrow && device === 'mobile';
  const setDevice = (d: Device) => setUi({ deviceByRole: { ...(ui.deviceByRole ?? {}), [actor.role]: d } });

  return (
    <ViewCtx.Provider value={{ mobile, framed }}>
      <div className={`shell${inDemo ? ' is-demo' : ' is-app'}${narrow ? ' narrow' : ''}`}>
        <DemoHighlight />
        <header className="top">
          <div className="brand"><Mark /><b>{PRODUCT_NAME}</b><span className="small dim brand-sub">искусство гостеприимства и технологии управления</span></div>
          {!inDemo ? (
            <div className="ctx">
              <span className="rest">{db.restaurant.name}</span>
              <select aria-label="Смена" value={ui.viewShiftId} onChange={(e) => setUi({ viewShiftId: e.target.value })}>
                {db.shifts.map((s) => <option key={s.id} value={s.id}>{s.label}{s.status === 'closed' ? ' (закрыта)' : s.status === 'planned' ? ' (запланирована)' : ''}</option>)}
              </select>
              <select aria-label="Роль" value={ui.actorId} onChange={(e) => setUi({ actorId: e.target.value, chosenRole: true })}>
                {db.users.map((u) => <option key={u.id} value={u.id}>{u.name} — {u.roleLabel}</option>)}
              </select>
              {!narrow && (
                <div className="modes small-modes" role="radiogroup" aria-label="Устройство">
                  <button role="radio" aria-checked={device === 'mobile'} className={device === 'mobile' ? 'on' : ''} onClick={() => setDevice('mobile')}>Телефон</button>
                  <button role="radio" aria-checked={device === 'web'} className={device === 'web' ? 'on' : ''} onClick={() => setDevice('web')}>Веб</button>
                </div>
              )}
            </div>
          ) : (
            <div className="ctx">{demo.scenario && <span className="demo-crumb">{demo.scenario.title}</span>}</div>
          )}
          <div className="modes" role="radiogroup" aria-label="Режим">
            <button role="radio" aria-checked={inDemo} className={inDemo ? 'on' : ''} onClick={() => setUi({ mode: 'demo' })}>Демонстрация</button>
            <button role="radio" aria-checked={!inDemo} className={!inDemo ? 'on' : ''} onClick={() => setUi({ mode: 'app' })}>Приложение</button>
          </div>
          <span className={`saved${saved ? '' : ' pending'}`}>{saved ? 'Сохранено' : 'Сохраняю…'}</span>
        </header>

        {inDemo ? <DemoStage device={device} narrow={narrow} /> : framed ? (
          <div className="stage app-stage">
            <DeviceFrame device="mobile" caption={`Так видит приложение ${actor.name}, ${actor.roleLabel}. Управляющая обычно работает в вебе — переключатель вверху.`}>
              <AppScreen mobile />
            </DeviceFrame>
          </div>
        ) : <AppScreen mobile={mobile} />}

        {!inDemo && !ui.chosenRole && (
          <Modal title="Кто вы в этой смене?" onClose={() => setUi({ chosenRole: true })}>
            <p className="muted">Официант, хостес, бармен и менеджер смены работают с телефона, управляющая и собственник — в вебе. Вид подстроится под роль.</p>
            <div className="role-grid">
              {db.users.map((u) => <Btn key={u.id} onClick={() => setUi({ actorId: u.id, chosenRole: true })}>{u.name}<span className="muted small"> · {u.roleLabel}</span></Btn>)}
            </div>
          </Modal>
        )}
      </div>
    </ViewCtx.Provider>
  );
}
