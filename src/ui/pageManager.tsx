import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Db, NotificationKind } from '../domain/types';
import { api } from '../api';
import { useStore, userName } from '../app/store';
import { Btn, Card, Seg } from './common';
import { patternCount, Src } from './context';
import { TaskForm } from './tasks';
import { BarChart, ChartLegend } from './pagesOps';

const rub = (n: number) => `${Math.round(n).toLocaleString('ru-RU')} ₽`;
const KIND: Record<NotificationKind, string> = { summary: 'Сводка за день', event: 'В смене', shift: 'Смена', weekly: 'Итоги недели', task: 'Задача' };

/** Сводка за день: деньги из кассы, гости, зал, повторы, отзывы, передача смены. 15.12 — пример, 16.12 — из действий в прототипе. */
export function DaySummary({ shiftId }: { shiftId: 's-1512' | 's-1612' }) {
  const { db } = useStore();
  if (!db) return null;
  if (shiftId === 's-1512') {
    return (
      <div className="sumgrid" data-demo="day-summary">
        <div><span>Выручка</span><b>{rub(196300)}</b><em>93% плана</em></div>
        <div><span>Гостей</span><b>131</b><em>постоянных — 9, у всех записан итог визита</em></div>
        <div><span>Сигналы со столов</span><b>2</b><em>реакция в среднем 4 мин</em></div>
        <div><span>Повторы</span><b>Задержка горячего</b><em>2-й раз за неделю → нужно решение</em></div>
        <div><span>Чек-листы</span><b>«Посуда» — нужно действие</b><em>4-я смена за неделю</em></div>
        <div><span>Смена</span><b>передана 23:40</b><em>утренняя смена приняла</em></div>
        <p className="muted small sum-src"><Src k="pos" /> Данные за 15.12 — пример.</p>
      </div>
    );
  }
  const s = db.shifts.find((x) => x.id === shiftId)!;
  const pos = db.pos.find((p) => p.shiftId === shiftId);
  const visits = db.visits.filter((v) => v.shiftId === shiftId);
  const regular = visits.filter((v) => db.guests.find((g) => g.id === v.participants[0]?.guestId)?.regular);
  const withSummary = regular.filter((v) => v.participants.some((p) => p.summary));
  const sig = db.signals.filter((x) => x.shiftId === shiftId);
  const handled = sig.filter((x) => x.handledAt);
  const react = handled.length ? Math.round(handled.reduce((n, x) => n + (Date.parse(x.handledAt!) - Date.parse(x.raisedAt)) / 60000, 0) / handled.length) : null;
  const tips = (db.tips ?? []).filter((t) => t.shiftId === shiftId).reduce((n, t) => n + t.amount, 0);
  return (
    <div className="sumgrid" data-demo="day-summary">
      <div><span>Выручка</span><b>{pos ? rub(pos.revenue) : '—'}</b><em>{pos ? `${Math.round((pos.revenue / pos.plan) * 100)}% плана` : ''}</em></div>
      <div><span>Постоянные гости</span><b>{regular.length}</b><em>итог визита записан у {withSummary.length} из {regular.length}</em></div>
      <div><span>Сигналы со столов</span><b>{sig.length}</b><em>{react !== null ? `реакция менеджера ${react} мин` : 'сигналов не было'}</em></div>
      <div><span>Повторы</span><b>Задержка горячего · {patternCount(db, db.patterns[0])}</b><em>{db.tasks.some((t) => t.patternId === 'pt-delay') ? 'решение принято' : 'решения пока нет'}</em></div>
      <div><span>Чек-листы</span><b>нужно действие: {db.checklist.filter((c) => c.shiftId === shiftId && c.answer === 'action').length}</b><em>{db.checklist.filter((c) => c.shiftId === shiftId && c.answer === 'action').map((c) => c.title).join(', ') || 'всё в порядке'}</em></div>
      <div><span>Смена</span><b>{s.status === 'closed' ? `передана ${s.closedSummary?.closedAt.slice(11, 16)}` : 'ещё идёт'}</b><em>чаевые команды {rub(tips)}</em></div>
      <p className="muted small sum-src"><Src k="pos" /><Src k="staff" /> Касса — пример; остальное — из действий команды.</p>
    </div>
  );
}

const CHECK_WEEK: [string, number][] = [['Посуда', 4], ['Стоп-лист сверен с кухней', 2], ['Бар: заготовки, лёд, оборудование', 1], ['Брифинг: стартеры и хиты дня', 1], ['Зал: столы и сервировка', 0]];
export function WeeklySummary() {
  const { db } = useStore();
  if (!db) return null;
  const days = db.days; const rev = days.reduce((n, d) => n + d.revenue, 0); const plan = days.reduce((n, d) => n + d.plan, 0);
  const top = [...db.menu].filter((m) => m.soldWeek).sort((a, b) => (b.soldWeek ?? 0) * (b.price ?? 0) - (a.soldWeek ?? 0) * (a.price ?? 0)).slice(0, 5);
  return (
    <div className="weekly" data-demo="weekly">
      <div className="sumgrid">
        <div><span>Выручка за неделю</span><b>{rub(rev)}</b><em>{Math.round((rev / plan) * 100)}% плана · −{rub(plan - rev)}</em></div>
        <div><span>Гостей</span><b>{days.reduce((n, d) => n + d.guests, 0)}</b><em>постоянных {Math.round(days.reduce((n, d) => n + d.regularShare, 0) / days.length)}% · вернулись 31 из 40</em></div>
        <div><span>Выручка на гостя</span><b>{rub(rev / days.reduce((n, d) => n + d.guests, 0))}</b><em>+2% к прошлой неделе</em></div>
        <div><span>Повторы</span><b>3</b><em>с решением — 1, проверено — 1</em></div>
        <div><span>Сигналы со столов</span><b>12</b><em>реакция 4 мин · гостей ушло: 0</em></div>
        <div><span>Чаевые команды</span><b>{rub(38400)}</b><em>по QR и наличными</em></div>
      </div>
      <h4>Выручка по дням, линия — план</h4>
      <BarChart name="Выручка за неделю по дням, тыс ₽" data={days.map((d) => ({ label: `${d.date.slice(8, 10)}.${d.date.slice(5, 7)}`, value: Math.round(d.revenue / 1000), plan: Math.round(d.plan / 1000), exact: { value: d.revenue, plan: d.plan } }))} unit=" тыс ₽" />
      <p className="chart-legend" aria-hidden="true"><span><i className="lg-ok" />план выполнен</span><span><i className="lg-under" />ниже плана</span><span><i className="lg-plan" />план дня</span></p>
      <ChartLegend data={days.map((d) => ({ label: `${d.date.slice(8, 10)}.12`, value: `${Math.round(d.revenue / 1000)}` }))} />
      <div className="grid2 align-top">
        <div><h4>Топ-5 блюд по выручке</h4><ul className="bars">{top.map((m) => <li key={m.name}><span>{m.name}</span><i style={{ width: `${((m.soldWeek ?? 0) * (m.price ?? 0)) / ((top[0].soldWeek ?? 1) * (top[0].price ?? 1)) * 100}%` }} /><b>{Math.round(((m.soldWeek ?? 0) * (m.price ?? 0)) / 1000)} тыс</b></li>)}</ul></div>
        <div><h4>Чек-листы: «нужно действие» за 7 смен</h4><ul className="bars">{CHECK_WEEK.map(([t, n]) => <li key={t}><span>{t}</span><i style={{ width: `${(n / 7) * 100}%` }} /><b>{n} из 7</b></li>)}</ul></div>
      </div>
      <h4>Команда: план продаж месяца</h4>
      <ul className="bars">{db.plans.map((p) => <li key={p.userId}><span>{userName(db, p.userId)}</span><i style={{ width: `${Math.round((p.revenueDone / p.revenueTarget) * 100)}%` }} /><b>{Math.round((p.revenueDone / p.revenueTarget) * 100)}%</b></li>)}</ul>
      <h4>Решения недели</h4>
      <ul className="plain small"><li>✓ Проверено: «Обновить стоп-лист в меню на планшетах» — Оля</li><li>○ В работе: «Задержка горячего» — разбор с шефом, Миша</li><li>○ Нужно решение: «Бой бокалов» — 9 за неделю, «Посуда» в чек-листе 4 из 7 смен</li></ul>
      <p className="small"><b>✦ Вывод ИИ:</b> неделя ниже плана на {100 - Math.round((rev / plan) * 100)}% : сильнее всего недобрали в понедельник 14.12. Главное на следующую неделю — второй повар в пт–сб против задержек горячего и решение по посуде.</p>
      <p className="muted small">Деньги — из кассы (пример); остальное — из действий команды.</p>
    </div>
  );
}

/** Уведомления: сводка за день, события в смене, передача смены, итоги недели. Нажатие открывает содержимое здесь же. */
export function Notifications() {
  const { db, actor, run } = useStore();
  const navigate = useNavigate();
  const [open, setOpen] = useState<string | null>(null);
  if (!db || !actor) return null;
  const list = db.notifications.filter((n) => n.userId === actor.id).slice(0, 6);
  const toggle = (n: { id: string; read: boolean; link: string; kind?: string }) => {
    if (!n.read) run(() => api.readNotification(actor.id, n.id));
    if (n.link && n.link !== '/' && n.kind !== 'summary' && n.kind !== 'weekly') { navigate(n.link); return; }
    setOpen(open === n.id ? null : n.id);
  };
  return (
    <Card title={`Сводка${list.some((n) => !n.read) ? ` · ${list.filter((n) => !n.read).length} новых` : ''}`} demo="notifications">
      <ul className="notes">{list.map((n) => (
        <li key={n.id} className={n.read ? '' : 'unread'}>
          <button className="note-btn" data-hl={`note-${n.id}`} onClick={() => toggle(n)} aria-expanded={open === n.id}>
            <span className={`nk nk-${n.kind ?? 'task'}`}>{KIND[n.kind ?? 'task']}</span><span>{n.text}</span><span className="muted small">{n.at.slice(11, 16)}</span>
          </button>
          {open === n.id && n.kind === 'summary' && <DaySummary shiftId={n.id === 'n-sum' ? 's-1512' : 's-1612'} />}
          {open === n.id && n.kind === 'weekly' && <WeeklySummary />}
        </li>))}</ul>
    </Card>
  );
}

/** «Как проверяем»: метрики сервиса рядом с целью. Где данных пока нет — пример, это видно. */
export function PilotMetrics({ full }: { full?: boolean }) {
  const { db } = useStore();
  if (!db) return null;
  const regVisits = db.visits.filter((v) => db.guests.find((g) => g.id === v.participants[0]?.guestId)?.regular && v.status === 'closed');
  const withSum = regVisits.filter((v) => v.participants.some((p) => p.summary)).length;
  const handled = db.signals.filter((x) => x.handledAt);
  const react = handled.length ? Math.round(handled.reduce((n, x) => n + (Date.parse(x.handledAt!) - Date.parse(x.raisedAt)) / 60000, 0) / handled.length) : null;
  const verified = db.tasks.filter((t) => t.patternId && t.status === 'verified').length;
  const closed = db.shifts.filter((s) => s.status === 'closed').length;
  // База за 30 дней (история ресторана) + то, что команда сделала сейчас в прототипе
  const sumA = 41 + withSum, sumB = 46 + regVisits.length;
  const reactAvg = Math.round((12 * 4 + (react ?? 0) * handled.length) / (12 + handled.length));
  const rows: { m: string; now: string; goal: string; demo?: boolean }[] = [
    { m: 'Итог визита записан у постоянных гостей', now: `${Math.round((sumA / sumB) * 100)}% (${sumA} из ${sumB})`, goal: '≥ 80%' },
    { m: 'Реакция менеджера на сигнал со стола', now: `${reactAvg} мин (${12 + handled.length} сигналов)`, goal: '≤ 5 мин' },
    { m: 'Повторы с проверенным решением', now: `${1 + verified} из ${db.patterns.length + 1}`, goal: 'больше половины' },
    { m: 'Итог смены передан в день смены', now: `${29 + closed} из ${30 + closed}`, goal: '100%' },
    { m: 'Ошибки: гостя перепутали', now: '0', goal: '0' },
    { m: 'Постоянные гости вернулись за 30 дней', now: '31 из 40', goal: 'рост к первому месяцу', demo: true },
  ];
  return (
    <Card title="Метрики сервиса · за 30 дней" demo="metrics" extra={!full ? <Link to="/metrics">Подробнее</Link> : undefined}>
      <table className="metrics"><thead><tr><th>Что измеряем</th><th>Сейчас</th><th>Цель</th></tr></thead>
        <tbody>{rows.slice(0, full ? rows.length : 4).map((r) => <tr key={r.m}><td>{r.m}</td><td><b>{r.now}</b>{r.demo && <span className="muted small"> · пример</span>}</td><td className="muted">{r.goal}</td></tr>)}</tbody></table>
      <p className="muted small">Считаются по ходу смены, не в конце месяца. Часть цифр после интеграции придёт из «Мозг» — сейчас это пример. Пороги ресторан утверждает при подключении.</p>
    </Card>
  );
}

export function MetricsPage() {
  const [tab, setTab] = useState<'service' | 'week'>('service');
  return (
    <div className="page">
      <div className="page-head"><h1>Результаты</h1></div>
      <Seg label="Какой отчёт" value={tab} onChange={setTab} options={[{ v: 'service', l: 'Сервис · 30 дней' }, { v: 'week', l: 'Неделя: деньги и гости' }]} />
      {tab === 'service' ? <PilotMetrics full /> : <Card title="Итоги недели"><WeeklySummary /></Card>}
    </div>
  );
}

/** Вопрос ИИ по данным ресторана. В прототипе — готовые вопросы со сценарными ответами по данным прототипа. */
const QUESTIONS = [
  { id: 'delay', q: 'Почему по пятницам задерживается горячее?', kw: ['горяч', 'задерж', 'кухн', 'пятниц'] },
  { id: 'lost', q: 'Кто из постоянных гостей давно не был?', kw: ['давно', 'постоян', 'вернул', 'гост'] },
  { id: 'checks', q: 'Какие пункты чек-листа чаще всего «нужно действие»?', kw: ['чек', 'лист', 'провер'] },
  { id: 'margin', q: 'Какие блюда приносят больше всего маржи, а какие тянут вниз?', kw: ['марж', 'блюд', 'меню', 'прибыл', 'abc'] },
  { id: 'hours', q: 'В какие дни и часы выручка выше, а зал пустует?', kw: ['час', 'дни', 'загруз', 'пуст', 'выручк'] },
  { id: 'team', q: 'Кто из официантов отстаёт от личного плана и в чём?', kw: ['официант', 'план', 'продаж', 'команд', 'сотрудник'] },
  { id: 'staff', q: 'Хватит ли людей на пятницу и субботу?', kw: ['смен', 'людей', 'персонал', 'выход', 'график'] },
  { id: 'stop', q: 'Что чаще всего уходит в стоп-лист и сколько мы теряем?', kw: ['стоп', 'закончил', 'теря', 'закуп'] },
];
function Answer({ id, db }: { id: string; db: Db }) {
  const [task, setTask] = useState(false);
  if (id === 'delay') {
    const p = db.patterns.find((x) => x.id === 'pt-delay')!;
    const done = db.tasks.find((t) => t.patternId === 'pt-delay');
    return (
      <div className="ai-answer" data-demo="ai-answer">
        <p><b>Задержка горячего — 3 раза за 2 недели, все в пятницу и субботу с 19 до 22, при полной посадке.</b></p>
        <table className="metrics"><thead><tr><th>Когда</th><th>Что было</th><th>Откуда</th></tr></thead><tbody>
          <tr><td>05.12, сб</td><td>Постоянный гость ждал горячее 30 мин</td><td><Src k="staff" by="Миша" /></td></tr>
          <tr><td>11.12, пт</td><td>Итог смены: «горячее ждали дольше 25 минут, три стола»</td><td><Src k="staff" /></td></tr>
          <tr><td>12.12, сб</td><td>Сигнал со стола 3: долго ждут</td><td><Src k="staff" /></td></tr>
        </tbody></table>
        <p>Общее: в эти вечера на горячем один повар, заготовки гарниров к 19:00 не готовы. Деньги: средний чек на таких столах ниже на 12% <Src k="pos" />.</p>
        <p><b>Что предлагаю:</b> {p.suggestion}.</p>
        {done ? <p className="ok-line">✓ Задача поставлена: {done.title}</p>
          : task ? <TaskForm patternId="pt-delay" defaults={{ title: p.suggestion, category: 'guest_service', priority: 'high', assigneeId: 'u-misha', criterion: 'В пятницу вечером горячее выходит до 20 минут; сигналов «долго ждут» нет' }} onDone={() => setTask(false)} />
            : <Btn kind="primary" data-hl="ai-task" onClick={() => setTask(true)}>Поставить задачу менеджеру</Btn>}
      </div>
    );
  }
  if (id === 'lost') {
    const lost = db.guests.filter((g) => g.regular && (g.lastVisit ?? '') < '2026-11-16');
    return <div className="ai-answer"><p>Давно не были: {lost.map((g) => <Link key={g.id} to={`/base/${g.id}`}>{g.displayName} (последний визит {g.lastVisit?.slice(8, 10)}.{g.lastVisit?.slice(5, 7)}, обычно раз в {g.freqDays} дн.)</Link>)}.</p><p>Пригласить лично можно из профиля гостя — только с согласием на связь.</p></div>;
  }
  if (id === 'margin') return <div className="ai-answer"><p><b>Больше всего маржи:</b> стейк рибай (1 420 ₽ с порции, 52 в неделю), дегустационный сет, вино бокалами. <b>Тянут вниз:</b> вода и лимонад — мало продаж и низкая маржа; салат со свёклой — продаётся редко.</p><p>Рекомендация: чизкейк и салат — в «загадки»: продвигать через хит дня; воду — оставить как сервис. Подробно — в «Меню»: ABC и матрица.</p><Link to="/menu">Открыть меню и ABC ›</Link></div>;
  if (id === 'hours') return <div className="ai-answer"><p>Пятница и суббота — 214–238 тыс ₽, пик с 19 до 22. Понедельник 14.12 — 131 тыс ₽ (55% от субботы), зал пустует с 15 до 18.</p><p>Рекомендация: дневной сет по понедельникам для постоянных гостей, приглашение через базу гостей (только с согласием).</p></div>;
  if (id === 'team') return <div className="ai-answer"><p>Костя: десерты — 30% плана месяца при 57% у Оли; вино — 65%. Оля: вино бокалами — 46%.</p><p>Рекомендация: Косте — в пару с Олей на 2 смены, ИИ у стола подсказывает десерт гостям-сладкоежкам. Подробно — в «Команде».</p><Link to="/team">Открыть «Команду» ›</Link></div>;
  if (id === 'staff') return <div className="ai-answer"><p>Пт 19.12: прогноз 165 гостей, нужно 6 официантов — записаны 2. Сб 20.12: 172 гостя, записан 1, одна заявка ждёт подтверждения.</p><p>Рекомендация: открыть смены для выбора и подтвердить заявку Оли.</p><Link to="/planning">Открыть планирование ›</Link></div>;
  if (id === 'stop') return <div className="ai-answer"><p>Рислинг — 2 раза за месяц, оба раза в выходные; его заказывают постоянные гости. Потеря ≈ 14 бокалов × 440 ₽ маржи ≈ 6 тыс ₽ и недовольство постоянных.</p><p>Рекомендация: минимальный остаток 6 бутылок к пятнице; официантам — подсказка замены (грюнер).</p></div>;
  return <div className="ai-answer"><WeeklySummary /></div>;
}
export function AskCard({ page }: { page?: boolean }) {
  const { db } = useStore();
  const [q, setQ] = useState<string | null>(null);
  const [text, setText] = useState(''); const [miss, setMiss] = useState(false);
  if (!db) return null;
  return (
    <Card title="Спросить ИИ по данным ресторана" demo="ask">
      <p className="muted small">Смена, гости, касса и чек-листы — в одном месте. Ответ с источниками; из ответа — сразу задача.</p>
      {q ? (
        <div className="row wrap ai-picked"><button className="chip on" data-hl={`ask-${q}`} aria-pressed="true">{QUESTIONS.find((x) => x.id === q)?.q}</button><button className="link" onClick={() => setQ(null)}>Другой вопрос</button></div>
      ) : (
        <div className="chips">{(page ? QUESTIONS : QUESTIONS.slice(0, 4)).map((x) => <button key={x.id} className="chip" data-hl={`ask-${x.id}`} onClick={() => setQ(x.id)}>{x.q}</button>)}</div>
      )}
      {q && <div className="ai-q"><Answer id={q} db={db} /></div>}
      {!q && <><form className="ask-form" onSubmit={(e) => { e.preventDefault(); const t = text.toLowerCase(); const hit = QUESTIONS.map((x) => ({ x, n: x.kw.filter((k) => t.includes(k)).length })).sort((a, b) => b.n - a.n)[0]; if (hit && hit.n > 0) { setQ(hit.x.id); setMiss(false); } else setMiss(true); }}>
        <input aria-label="Свой вопрос" data-hl="ask-input" value={text} onChange={(e) => setText(e.target.value)} placeholder="Задайте вопрос своими словами: «почему упала выручка в воскресенье?»" />
        <Btn small kind="primary">Спросить</Btn>
      </form></>}
      {miss && <p className="muted small">В прототипе ИИ отвечает на вопросы по выручке, гостям, меню, команде, сменам и стоп-листу — попробуйте переформулировать или выберите пример.</p>}
      <p className="muted small">Прототип: ответы сценарные, на данных прототипа. В рабочей версии — языковая модель на сервере, только чтение данных.</p>
    </Card>
  );
}
export function AskPage() { return <div className="page"><h1>Спросить ИИ</h1><AskCard page /></div>; }

/** Менеджер смены: пункты чек-листа «нужно действие» → поручить сотруднику. */
export function ChecklistActions() {
  const { db, ui } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  if (!db) return null;
  const items = db.checklist.filter((c) => c.shiftId === ui.viewShiftId && c.answer === 'action');
  if (!items.length) return null;
  return (
    <section className="accent-block cl-accent" data-demo="checklist-actions" aria-label="Чек-лист: нужно действие">
      <span className="ab-k">☰ Чек-лист: нужно действие{items.length > 1 ? ` · ${items.length}` : ''}</span>
      <ul className="plain">{items.map((c) => {
        const task = db.tasks.find((t) => t.title.startsWith(`${c.title}:`) && t.shiftId === ui.viewShiftId);
        return (
          <li key={c.id}>
            <h2>{c.title}</h2><p>{c.comment}</p>
            {task ? <p className="ok-line small">✓ Поручено: {task.title}</p>
              : open === c.id ? <TaskForm defaults={{ title: `${c.title}: ${c.comment?.toLowerCase() ?? ''} — принести со склада`, category: 'stock', priority: 'high', assigneeId: 'u-olya', criterion: '24 бокала для белого на баре до 18:00' }} onDone={() => setOpen(null)} />
                : <Btn small kind="primary" data-hl={`assign-${c.id}`} onClick={() => setOpen(c.id)}>Поручить</Btn>}
          </li>);
      })}</ul>
    </section>
  );
}

export const ROLE_RU2: Record<string, string> = { waiter: 'официант', host: 'хостес', bartender: 'бармен', shiftManager: 'менеджер смены', manager: 'управляющая', owner: 'собственник' };

/** Кто что проверил по чек-листам смены: открытие и закрытие, ответственный, время, что требует действия. */
export function ChecklistReport({ shiftId }: { shiftId: string }) {
  const { db, actor, run } = useStore();
  if (!db) return null;
  const items = db.checklist.filter((c) => c.shiftId === shiftId);
  const block = (kind: 'open' | 'close', title: string) => {
    const xs = items.filter((c) => (c.kind ?? 'open') === kind);
    const done = xs.filter((c) => c.answer).length;
    return (
      <div className="cl-block">
        <b>{title} · {done} из {xs.length}</b>
        <ul className="plain small">{xs.map((c) => <li key={c.id} className={c.answer === 'action' ? 'issue' : ''}>
          {c.answer === 'ok' ? '✓' : c.answer === 'action' ? '!' : c.answer === 'na' ? '–' : '○'} {c.title}
          <span className="muted"> · {ROLE_RU2[c.role ?? ''] ?? ''}{c.answeredBy ? ` · проверил(а) ${userName(db, c.answeredBy)} ${c.answeredAt?.slice(11, 16) ?? ''}` : ' · не проверен'}</span>
          {c.answer === 'action' && <span> — {c.comment}</span>}</li>)}</ul>
      </div>
    );
  };
  const mine = actor && actor.role === 'shiftManager' ? items.filter((c) => !c.answer && c.role === 'shiftManager') : [];
  return (
    <Card title="Чек-листы смены: кто что проверил" demo="checklist-report"
      extra={mine.length ? <Btn small kind="primary" data-hl="my-close-ok" onClick={() => run(async () => { for (const c of mine) await api.answerChecklist(actor!.id, c.id, 'ok', ''); }, { success: 'Ваши пункты отмечены', event: 'checklist.answered' })}>Мои пункты — в порядке</Btn> : undefined}>
      <div className="grid2 align-top">{block('open', 'Открытие')}{block('close', 'Закрытие')}</div>
    </Card>);
}

/** Настройки зала (управляющая): подсказки официантам по меню и шаблоны чек-листов с ответственными. */
export function SetupPage() {
  const { db, actor, run } = useStore();
  const [kind, setKind] = useState<string>('open');
  const [title, setTitle] = useState(''); const [role, setRole] = useState('waiter'); const [err, setErr] = useState(''); const [newList, setNewList] = useState('');
  if (!db || !actor) return null;
  const ro = actor.role !== 'manager';
  const tag = (name: string, t: 'starter' | 'hit' | null) => run(() => api.setMenuItem(actor.id, name, { tag: t }), { success: t ? 'Подсказка залу обновлена' : 'Отметка снята', event: 'menu.tag' });
  const top = (name: string, v: boolean) => run(() => api.setMenuItem(actor.id, name, { top: v }), { event: 'menu.top' });
  return (
    <div className="page">
      <h1>Настройки зала</h1>
      <Card title="Подсказки официантам по меню" demo="menu-setup">
        <p className="muted small">Частые позиции официант добавляет в заказ одним касанием. Цветом — что вы просите предлагать: <span className="chip tag-starter">стартер</span> в начале визита, <span className="chip tag-hit">хит</span> — рекомендуем. ИИ у стола учитывает эти отметки.</p>
        <table className="metrics menu-tbl"><thead><tr><th>Позиция</th><th>Частая позиция у официанта</th><th>Что предлагать</th></tr></thead><tbody>
          {db.menu.map((m) => <tr key={m.name}><td>{m.name} <span className="muted small">· {m.group}</span>{db.stopList.some((s) => s.item === m.name) && <span className="stop-tag">в стопе</span>}</td>
            <td><button disabled={ro} className={`chip${m.top ? ' on' : ' off-tag'}`} aria-pressed={!!m.top} onClick={() => top(m.name, !m.top)}>{m.top ? 'В подсказках' : 'Добавить'}</button></td>
            <td className="row wrap">{(['starter', 'hit'] as const).map((t) => <button key={t} disabled={ro} data-hl={`tag-${t}-${m.name}`} className={`chip tag-${t}${m.tag === t ? ' on-tag' : ' off-tag'}`} onClick={() => tag(m.name, m.tag === t ? null : t)}>{t === 'starter' ? 'Стартер' : 'Хит'}</button>)}</td></tr>)}
        </tbody></table>
      </Card>
      <Card title="Чек-листы: что проверить и кто отвечает" demo="templates">
        <Seg label="Чек-лист" value={kind} onChange={setKind} options={Object.entries(db.checklistNames ?? { open: 'Открытие', close: 'Закрытие' }).map(([v, l]) => ({ v, l }))} />
        <ul className="plain">{db.checklistTemplates.filter((t) => t.kind === kind).map((t) => <li key={t.id}>{t.title} <span className="role-tag">{ROLE_RU2[t.role]}</span></li>)}</ul>
        {!ro && <div className="row wrap">
          <input aria-label="Новый пункт" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Что проверить" />
          <select aria-label="Кто отвечает" value={role} onChange={(e) => setRole(e.target.value)}>{['waiter', 'bartender', 'host', 'shiftManager'].map((r) => <option key={r} value={r}>{ROLE_RU2[r]}</option>)}</select>
          <Btn small kind="primary" onClick={async () => { const r = await run(() => api.addChecklistTemplate(actor.id, { kind, title, role: role as 'waiter' }), { success: 'Пункт добавлен в чек-лист' }); if (r.ok) { setTitle(''); setErr(''); } else setErr(r.error?.message ?? ''); }}>Добавить пункт</Btn>
          {err && <span className="field-msg">{err}</span>}</div>}
        <p className="muted small">Пункт появится в текущей и следующих сменах. Кто и когда проверил — в «Итоге смены» и у управляющей.</p>
        {!ro && <div className="row wrap new-list"><input aria-label="Новый чек-лист" value={newList} onChange={(e) => setNewList(e.target.value)} placeholder="Новый чек-лист, например «Бар: открытие»" />
          <Btn small onClick={async () => { const r = await run(() => api.addChecklist(actor.id, newList), { success: 'Чек-лист создан — добавьте в него пункты' }); if (r.ok) { setKind(r.value as string); setNewList(''); } }}>Создать чек-лист</Btn></div>}
      </Card>
    </div>
  );
}
