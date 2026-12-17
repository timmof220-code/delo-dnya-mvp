import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useLocation } from 'react-router-dom';
import { useStore, type Device } from '../app/store';
import { useDemo } from './DemoContext';
import { CHAPTERS, SCENARIOS, STEP_PAIN, stepRoute, type Voice } from './scenarios';
import { Btn } from '../ui/common';
import { AppScreen, DeviceFrame } from '../ui/Layout';

/** Подсветка: рамка вокруг области шага и пульсирующая подсветка ровно той кнопки, которую нажать сейчас. */
function resolve(sel: string): Element | null {
  for (const alt of sel.split('||')) { const el = document.querySelector(alt.trim()); if (el) return el; }
  return null;
}
// Какой пункт «Что сделать» сейчас подсвечен на экране — чтобы текст слева совпадал с подсветкой.
let nowIdx = -1;
const subs = new Set<() => void>();
const setNow = (i: number) => { if (i !== nowIdx) { nowIdx = i; subs.forEach((f) => f()); } };
const useNowIdx = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => nowIdx);

export function DemoHighlight() {
  const { ui, db } = useStore();
  const { step, state } = useDemo();
  const loc = useLocation();
  const last = useRef<Element | null>(null);
  const since = useRef(0);
  useEffect(() => {
    if (ui.mode !== 'demo' || !step || state.intro || !db) return;
    const tick = () => {
      // Подсвечиваем первое невыполненное действие. Пункт без отметки выполнения («прочитайте…»)
      // уступает подсветку следующему действию, как только его кнопка есть на экране.
      let el: Element | null = null;
      const hl = step.hl ?? [];
      const pending = (i: number) => { const c = step.checks?.[i]; return !(c && c(db)); };
      let idx = -1;
      for (let i = 0; i < hl.length && !el; i++) {
        const sel = hl[i];
        if (!sel || !pending(i)) continue;
        // Пункт без отметки («посмотрите…», промежуточная кнопка) уступает подсветку следующему действию, если оно уже на экране.
        // Перескакиваем только через такие же пункты без отметки: обязательный шаг с отметкой не пропускаем.
        let later = false;
        for (let j = i + 1; j < hl.length; j++) {
          const x = hl[j];
          if (!pending(j)) continue;
          if (x && resolve(x)) { later = true; break; }
          if (step.checks?.[j]) break;
        }
        if (!step.checks?.[i] && later) continue;
        el = resolve(sel);
        if (el) idx = i;
      }
      setNow(idx);
      if (!el) el = document.querySelector(`[data-demo="${step.target}"]`);
      const fresh = el !== last.current;
      if (fresh) { last.current?.classList.remove('demo-now'); if (el && (step.hl ?? []).length) (el as Element).classList.add('demo-now'); }
      // Прокручиваем один раз, когда цель появилась. Повторный догон дёргает страницу при смене вкладок.
      if (fresh) since.current = Date.now();
      // Цель доводим при появлении и ещё 1,5 с, пока экран перестраивается (появились записи выше); потом не трогаем прокрутку
      if (fresh || Date.now() - since.current < 1500) {
        if (el) {
          // Ближайший прокручиваемый родитель: экран телефона (.device-scroll) или рабочая область веб-кадра (.w-main)
          let box: Element | null = (el as Element).parentElement;
          while (box && !(box.scrollHeight > box.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
          if (box && !box.closest('.device')) box = null;
          const r = (el as Element).getBoundingClientRect();
          // Видимая часть: внутри экрана телефона, а на узком экране — между шапкой и панелью подсказки.
          const nrTop = document.querySelector('.narration')?.getBoundingClientRect().top ?? window.innerHeight;
          const topBar = document.querySelector('.shell > .top')?.getBoundingClientRect().bottom ?? 0;
          const br = box?.getBoundingClientRect();
          // Внутри экрана тоже есть закреплённые шапка и меню — целимся ниже них
          const inner = box ? Math.max(...[...box.querySelectorAll('.m-top, nav.side')].map((n) => n.getBoundingClientRect().bottom), br!.top) : 0;
          const tabTop = (el as Element).closest('.screen')?.querySelector('.tabbar')?.getBoundingClientRect().top;
          const b = br ? { top: inner, bottom: Math.min(br.bottom, tabTop ?? br.bottom) } : { top: Math.max(0, topBar), bottom: Math.min(window.innerHeight, nrTop) };
          if (r.top < b.top + 40 || r.bottom > b.bottom - 70) {
            // Прокручиваем только экран телефона/приложения, а не всю страницу — иначе верх телефона уезжает под шапку.
            if (box) (box as HTMLElement).scrollTop += r.top - b.top - (b.bottom - b.top) / 2 + r.height / 2;
            else window.scrollBy({ top: r.top - b.top - (b.bottom - b.top) / 2 + r.height / 2 });
          }
        }
        last.current = el;
      }
    };
    // Цель может появиться позже (раскрыли сводку, пришёл ответ ИИ, открылась форма) — проверяем постоянно,
    // но прокручиваем только к НОВОЙ цели и только если её не видно. К уже показанной цели не возвращаемся.
    const t0 = setTimeout(tick, 250);
    const iv = setInterval(tick, 400);
    // Панель пояснения свернули/развернули — вёрстка сдвинулась: доводим текущую цель ещё раз (один раз)
    const relayout = () => { last.current?.classList.remove('demo-now'); last.current = null; setTimeout(tick, 120); };
    window.addEventListener('demo-relayout', relayout);
    return () => { clearTimeout(t0); clearInterval(iv); window.removeEventListener('demo-relayout', relayout); last.current?.classList.remove('demo-now'); last.current = null; };
  }, [ui.mode, step, state.intro, loc.pathname, db]);
  if (ui.mode !== 'demo' || !step || state.intro) return null;
  return <style>{`[data-demo="${step.target}"]{outline:2px dashed rgba(0,109,114,.55);outline-offset:4px;border-radius:12px}`}</style>;
}

function Voices({ voices }: { voices: Voice[] }) {
  return (
    <ul className="voices">
      {voices.map((v) => <li key={v.who + v.said}><span className="voice-who">{v.who}</span><span>{v.said}</span></li>)}
    </ul>
  );
}

/** Стартовый экран: цель сервиса и ценность для каждой роли видны сразу, затем пути. */
const ROLES_VALUE: { who: string; dev: string; pain: string; gain: string; paths: number[] }[] = [
  { who: 'Официант', dev: 'телефон', pain: 'Про гостя знает только тот, кто его уже обслуживал. Менеджера приходится искать по залу.',
    gain: 'Главное о госте и одна подсказка у стола, заказ в одно касание, итог по гостям при расчёте, менеджер — одной кнопкой, свои чаевые.', paths: [] },
  { who: 'Менеджер смены', dev: 'телефон', pain: 'О проблеме за столом узнаёт поздно. Итог смены — длинное сообщение в чат.',
    gain: 'Сигнал со стола сразу с карточкой гостя. Поручения по чек-листу. Итог смены собран сам — осталось подтвердить и передать.', paths: [] },
  { who: 'Управляющая', dev: 'компьютер', pain: 'Часы на чек-листы, таблицы и разбор чатов. Повторы замечает поздно, поручения теряются.',
    gain: 'Сводка за день и итоги недели приходят сами. Вопрос ИИ по данным → задача → проверенный результат. Метрики сервиса и база гостей с отчётами.', paths: [] },
];
function DemoHome() {
  const demo = useDemo();
  const { setUi } = useStore();
  const day = SCENARIOS[0];
  return (
    <div className="demo-home">
      <div className="dh-head">
        <span className="dh-kicker">Демонстрация · ~{day.minutes} минут</span>
        <h1>Servessa</h1><p className="dh-tag">Искусство гостеприимства и технологии управления</p><p className="dh-promise">Счастливые гости. Слаженная команда. Прибыльный ресторан.</p>
        <p className="lead"><b>Цель:</b> гость возвращается, потому что его помнят. Всё, что ресторан знает о госте и о смене — из кассы, броней, базы гостей, рабочего чата и от команды, — в одном месте и превращается в подсказку официанту, действие менеджера и решение управляющей.</p>
      </div>
      <div className="dh-values">
        {ROLES_VALUE.map((r) => (
          <div key={r.who} className="dh-value">
            <b>{r.who}</b> <span className="muted small">· {r.dev}</span>
            <p className="small"><span className="dh-k">Боль</span>{r.pain}</p>
            <p className="small"><span className="dh-k">Как теперь</span>{r.gain}</p>
          </div>
        ))}
      </div>
      <div className="dh-start">
        <div>
          <h2>Один день ресторана</h2>
          <ol className="dh-chapters">{CHAPTERS.map((c) => <li key={c}><b>{c}</b> <span className="muted small">{day.steps.filter((s) => s.chapter === c).map((s) => s.title).join(' · ')}</span></li>)}</ol>
        </div>
        <div className="dh-go">
          <p className="small">Поля уже заполнены — нажимайте подсвеченную кнопку, слева написано, что происходит и зачем.</p>
          <Btn kind="primary" data-hl="demo-start" onClick={() => demo.start(day.id, true)}>Начать демонстрацию</Btn>
          <button className="link" onClick={() => setUi({ mode: 'app' })}>Или откройте приложение и попробуйте всё сами ›</button>
        </div>
      </div>
      <p className="muted small">Данные вымышлены; касса, бронь, отзывы и сервис чаевых — пример без интеграции. Интервью обезличены: роль и тип заведения, без имён.</p>
    </div>
  );
}

function DemoIntro() {
  const { scenario } = useDemo();
  const demo = useDemo();
  if (!scenario) return null;
  return (
    <div className="demo-card">
      <span className="dh-kicker">{scenario.title} · ~{scenario.minutes} мин</span>
      <h1>{scenario.subtitle}</h1>
      <div className="dc-grid">
        <section><h4>Ситуация</h4><p>{scenario.intro.situation}</p><h4>Как это решают сейчас</h4><p>{scenario.intro.today}</p></section>
        <section><h4>Что говорили в интервью</h4><Voices voices={scenario.intro.voices} /></section>
        <section>{scenario.intro.value && <><h4>Что это даёт</h4><ul className="dc-done">{scenario.intro.value.map((x) => <li key={x}>{x}</li>)}</ul></>}<h4>Что покажем</h4><ol className="dc-show">{scenario.intro.show.map((x) => <li key={x}>{x}</li>)}</ol><h4>Кто участвует</h4><p>{scenario.intro.roles}</p></section>
      </div>
      <div className="row wrap"><Btn kind="primary" onClick={demo.go}>Начать</Btn><Btn kind="ghost" onClick={demo.exit}>Все пути</Btn></div>
    </div>
  );
}

function DemoFinale() {
  const { scenario, start, exit } = useDemo();
  const { setUi } = useStore();
  if (!scenario) return null;
  return (
    <div className="demo-card">
      <span className="dh-kicker">{scenario.title} · пройден</span>
      <h1>Что изменилось за день</h1>
      <ul className="dc-done">{scenario.finale.changed.map((c) => <li key={c}>{c}</li>)}</ul>
      <p className="pilot">{scenario.finale.pilot}</p>
      <div className="row wrap">
        <Btn kind="primary" onClick={() => { setUi({ mode: 'app' }); exit(); }}>Открыть приложение и попробовать самой</Btn>
        <Btn onClick={() => start(scenario.id, true)}>Пройти ещё раз</Btn>
        <Btn kind="ghost" onClick={exit}>На главную</Btn>
      </div>
    </div>
  );
}

/** Пояснение под экраном: что сделать (по пунктам), почему, что говорили в интервью. */
function Narration({ narrow }: { narrow: boolean }) {
  const { db, ui } = useStore();
  const demo = useDemo();
  const loc = useLocation();
  const [open, setOpen] = useState(!narrow);
  const now = useNowIdx();
  const { scenario, step, state } = demo;
  if (!db || !scenario || !step) return null;
  const role = db.users.find((u) => u.id === step.userId);
  const prev = state.stepIndex > 0 ? scenario.steps[state.stepIndex - 1] : null;
  const roleChanged = !!prev && prev.userId !== step.userId;
  // Пункт без собственной проверки («посмотрите…», промежуточная кнопка) считается выполненным,
  // как только выполнен любой следующий пункт с проверкой или подсветка ушла дальше.
  const doneUpTo = step.todo.reduce((m, _, k) => (step.checks?.[k]?.(db) ? k : m), -1);
  const firstOpen = step.todo.findIndex((_, k) => k > doneUpTo && !(step.checks?.[k]?.(db)));
  const cur = now >= 0 ? now : Math.max(0, firstOpen);
  const base = stepRoute(step, db).split('/').slice(0, 2).join('/') || '/';
  const offTrack = ui.actorId !== step.userId || ui.viewShiftId !== step.shiftId || (base === '/' ? loc.pathname !== '/' : !loc.pathname.startsWith(base)) && !(step.also ?? []).some((a) => loc.pathname.startsWith(a));
  return (
    <section className={`narration${open ? '' : ' closed'}`} aria-label="Пояснение к шагу">
      <div className="nr-head">
        <span className="nr-path">{step.chapter}</span>
        <span className="nr-dots" aria-label={`Шаг ${state.stepIndex + 1} из ${scenario.steps.length}`}>
          {scenario.steps.map((s, i) => <i key={s.id} className={i < state.stepIndex ? 'done' : i === state.stepIndex ? 'cur' : ''} />)}
        </span>
        <span className="nr-bar" aria-hidden="true"><i style={{ width: `${((state.stepIndex + 1) / scenario.steps.length) * 100}%` }} /></span>
        <span className="nr-count">Шаг {state.stepIndex + 1} из {scenario.steps.length}</span>
        {narrow && <button className="link nr-toggle" onClick={() => { setOpen(!open); window.dispatchEvent(new Event('demo-relayout')); }}>{open ? 'Свернуть' : 'Шаг и смысл'}</button>}
      </div>
      {!open && (() => { const i = cur; return (
        <div className="nr-next">
          <p><span className={`nr-mini role-${role?.role}`}>{role?.roleLabel.split(',')[0]} {role?.name}</span> <b>{step.title}.</b> {step.todo[Math.max(0, i)]}</p>
          <div className="row wrap">
            {(step.manual || state.hold) && <Btn kind="primary" small onClick={demo.next}>Дальше</Btn>}
            <button className="link nr-back" onClick={state.stepIndex > 0 ? demo.back : demo.exit}>‹ Назад</button>
            {offTrack && <Btn small onClick={demo.applyStep}>Вернуться к шагу</Btn>}
          </div>
        </div>); })()}
      <div className="nr-body">
        <div className="nr-col nr-who">
          <h3>{step.title}</h3>
          <p className={`nr-role role-${role?.role}${roleChanged ? ' changed' : ''}`}><span className="nr-role-k">{roleChanged ? 'Теперь вы' : 'Вы'}</span><b>{role?.roleLabel.split(',')[0]}</b><span>{role?.name} · {(step.device ?? (role?.role === 'manager' || role?.role === 'owner' ? 'web' : 'mobile')) === 'mobile' ? 'телефон' : 'компьютер'}</span></p>
          <p className="nr-story">{step.story}</p>
        </div>
        <div className="nr-col nr-todo">
          <span className="nr-k">Что сделать</span>
          <ol>
            {step.todo.map((t, i) => { const c = step.checks?.[i]; const ok = c ? c(db) : (i < cur || i < doneUpTo); return <li key={t} className={ok ? 'ok' : i === cur ? 'now' : ''}>{t}</li>; })}
          </ol>
          <div className="row wrap">
            {(step.manual || state.hold) && <Btn kind="primary" small onClick={demo.next}>Дальше</Btn>}
            <button className="link nr-back" onClick={state.stepIndex > 0 ? demo.back : demo.exit}>‹ Назад</button>
            {offTrack && <Btn small onClick={demo.applyStep}>Вернуться к шагу</Btn>}
          </div>
        </div>
        <div className="nr-col nr-why">
          {STEP_PAIN[step.id] && <dl><dt>Боль</dt><dd>{STEP_PAIN[step.id].pain}</dd><dt>Как теперь</dt><dd>{STEP_PAIN[step.id].now}</dd></dl>}
          {step.result && <dl><dt>Что получится</dt><dd>{step.result}</dd></dl>}
        </div>
      </div>
      <div className="nr-foot row wrap">
        <button className="link" onClick={demo.restart}>Начать заново</button>
        <button className="link" onClick={demo.exit}>На главную</button>
      </div>
    </section>
  );
}

/** Режим «Демонстрация»: сцена с экраном сотрудника и пояснение снизу. */
export function DemoStage({ device, narrow }: { device: Device; narrow: boolean }) {
  const { db, actor } = useStore();
  const { scenario, step, state } = useDemo();
  let content;
  if (!scenario) content = <DemoHome />;
  else if (state.intro) content = <DemoIntro />;
  else if (state.finished) content = <DemoFinale />;
  else if (narrow) content = <AppScreen mobile />;
  else content = (
    <DeviceFrame device={device} caption={`${(actor?.roleLabel.split(',')[0] ?? '').replace(/^./, (c) => c.toUpperCase())} ${actor?.name ?? ''} · ${device === 'web' ? 'компьютер' : 'телефон'}`}>
      <AppScreen mobile={device === 'mobile'} />
    </DeviceFrame>
  );
  const playing = !!scenario && !state.intro && !state.finished && !!step && !!db;
  return (
    <div className={`demo-stage${playing ? ' playing' : ''}`}>
      <div className={`stage${playing ? '' : ' stage-card'}`}>{content}</div>
      {playing && <Narration narrow={narrow} />}
    </div>
  );
}
