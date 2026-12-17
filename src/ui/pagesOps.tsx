import { useCallback, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import type { Db, MenuItem } from '../domain/types';
import { api } from '../api';
import { useFill, useStore, userName } from '../app/store';
import { Btn, Card, Empty, Seg } from './common';
import { advice, Src } from './context';
import { TaskForm } from './tasks';

const rub = (n: number) => `${Math.round(n).toLocaleString('ru-RU')} ₽`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const ROLE: Record<string, string> = { waiter: 'официант', host: 'хостес', bartender: 'бармен', shiftManager: 'менеджер смены', manager: 'управляющая', owner: 'собственник' };
const DOW = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
const dd = (d: string) => `${DOW[new Date(d + 'T12:00:00').getDay()]} ${d.slice(8, 10)}.${d.slice(5, 7)}`;

/* ---------------- Графики ---------------- */
export function BarChart({ data, unit = '', name = 'График', line = false }: { data: { label: string; value: number; plan?: number; hl?: boolean; exact?: { value: number; plan?: number } }[]; height?: number; unit?: string; name?: string; line?: boolean }) {
  // HTML-график: не растягивается. День выбирается касанием, наведением или с клавиатуры — детали под графиком.
  const [sel, setSel] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => Math.max(d.value, d.plan ?? 0)), 1) * 1.12;
  const min = line ? 0 : 0;
  const y = (v: number) => ((v - min) / (max - min)) * 100;
  const R = (n: number) => `${Math.round(n).toLocaleString('ru-RU')} ₽`;
  const info = (d: typeof data[number]) => {
    if (d.exact) { const e = d.exact; if (e.plan === undefined) return `${d.label}: ${R(e.value)}`; const diff = e.value - e.plan; return `${d.label}: факт ${R(e.value)}, план ${R(e.plan)}, ${diff === 0 ? 'по плану' : `${diff > 0 ? '+' : '−'}${R(Math.abs(diff))}`}`; }
    return `${d.label}: ${d.value}${unit}${d.plan ? `, план ${d.plan}${unit}` : ''}`;
  };
  const desc = data.map(info).join('; ');
  return (
    <figure className={`hchart${line ? ' line' : ''}`}>
      <div className="hc-plot" role="group" aria-label={`${name}. ${desc}`}>
        {line && <svg className="hc-line" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline vectorEffect="non-scaling-stroke" points={data.map((d, i) => `${((i + 0.5) / data.length) * 100},${100 - y(d.value)}`).join(' ')} /></svg>}
        {data.map((d, i) => (
          <button type="button" key={d.label} className={`hc-col${sel === i ? ' sel' : ''}`} aria-pressed={sel === i} aria-label={info(d)} onClick={() => setSel(sel === i ? null : i)} onMouseEnter={() => setSel(i)} onFocus={() => setSel(i)}>
            {line
              ? <><i className="hc-dot" style={{ bottom: `${y(d.value)}%` }} /><b className="hc-val" style={{ bottom: `calc(${y(d.value)}% + 8px)` }}>{d.value}{unit.trim() === '%' ? '%' : ''}</b></>
              : <>
                  <b className="hc-val" style={{ bottom: `calc(${y(Math.max(d.value, d.plan ?? 0))}% + 5px)` }}>{d.value}</b>
                  <i className={`hc-bar${d.plan && d.value < d.plan ? ' under' : ''}`} style={{ height: `${y(d.value)}%` }} />
                  {d.plan ? <i className="hc-plan" style={{ bottom: `${y(d.plan)}%` }} /> : null}
                </>}
          </button>
        ))}
      </div>
      <div className="hc-x" aria-hidden="true">{data.map((d) => <span key={d.label}>{d.label}</span>)}</div>
      <figcaption className="hc-detail" aria-live="polite">{sel !== null ? info(data[sel]) : 'Выберите день — покажем факт, план и разницу'}</figcaption>
    </figure>
  );
}
/** Подписи теперь внутри графика — компонент оставлен для совместимости. */
export function ChartLegend(_: { data: { label: string; value: string }[] }) {
  return null;
}

/** Выручка и гости за 7 дней: план/факт, доля постоянных. Касса — пример. */
export function WeekCharts() {
  const { db } = useStore();
  const [table, setTable] = useState(false);
  if (!db) return null;
  const days = db.days;
  const rev = days.reduce((n, d) => n + d.revenue, 0); const plan = days.reduce((n, d) => n + d.plan, 0);
  const guests = days.reduce((n, d) => n + d.guests, 0);
  const period = `${dd(days[0].date)} — ${dd(days[days.length - 1].date)}`;
  return (
    <Card title="Выручка и гости за 7 дней" demo="week-charts" extra={<Src k="pos" />}>
      <p className="muted small">{period}</p>
      <div className="kpis">
        <div><b>{rub(rev)}</b><span>выручка · {pct(rev, plan)}% плана ({rev - plan >= 0 ? '+' : '−'}{rub(Math.abs(rev - plan))})</span></div>
        <div><b>{guests}</b><span>гостей</span></div>
        <div><b>{Math.round(days.reduce((n, d) => n + d.regularShare, 0) / days.length)}%</b><span>среднее дневных долей постоянных</span></div>
        <div><b>{rub(rev / guests)}</b><span>выручка на гостя</span></div>
      </div>
      <h4>Выручка по дням, тыс ₽</h4>
      <BarChart name="Выручка за 7 дней, тыс ₽" data={days.map((d) => ({ label: dd(d.date), value: Math.round(d.revenue / 1000), plan: Math.round(d.plan / 1000), exact: { value: d.revenue, plan: d.plan } }))} unit=" тыс ₽" />
      <p className="chart-legend" aria-hidden="true"><span><i className="lg-ok" />план выполнен</span><span><i className="lg-under" />ниже плана</span><span><i className="lg-plan" />план дня</span></p>
      <h4>Доля постоянных гостей, %</h4>
      <BarChart line name="Доля постоянных гостей за 7 дней, %" data={days.map((d) => ({ label: dd(d.date), value: d.regularShare }))} unit="%" />
      <button type="button" className="link" aria-expanded={table} onClick={() => setTable(!table)}>{table ? 'Скрыть таблицу' : 'Показать таблицу'}</button>
      {table && <div className="table-wrap"><table className="metrics num-table"><thead><tr><th>День</th><th>Выручка</th><th>План</th><th>Разница</th><th>Гостей</th><th>Постоянных</th></tr></thead><tbody>
        {days.map((d) => <tr key={d.date}><td>{dd(d.date)}</td><td>{rub(d.revenue)}</td><td>{rub(d.plan)}</td><td>{d.revenue === d.plan ? 'по плану' : `${d.revenue > d.plan ? '+' : '−'}${rub(Math.abs(d.revenue - d.plan))}`}</td><td>{d.guests}</td><td>{d.regularShare}%</td></tr>)}
        <tr className="total"><td>Итого</td><td>{rub(rev)}</td><td>{rub(plan)}</td><td>{rev - plan >= 0 ? '+' : '−'}{rub(Math.abs(rev - plan))}</td><td>{guests}</td><td>—</td></tr>
      </tbody></table></div>}
    </Card>
  );
}

/* ---------------- Пульс смены (по мотивам Restory AI) ---------------- */
export function Pulse() {
  const { db, ui } = useStore();
  if (!db) return null;
  const shift = db.shifts.find((s) => s.id === ui.viewShiftId)!;
  const pos = db.pos.find((p) => p.shiftId === shift.id);
  const bookings = db.bookings.filter((b) => b.shiftId === shift.id);
  const roster = db.roster.filter((r) => r.shiftId === shift.id);
  const openSig = db.signals.filter((s) => s.shiftId === shift.id && s.state === 'open');
  const actions = db.checklist.filter((c) => c.shiftId === shift.id && c.answer === 'action');
  const mins = db.plans.map((p) => pct(p.revenueDone, p.revenueTarget));
  return (
    <section className="pulse" data-demo="pulse">
      <div className="pulse-main">
        <span className="pulse-k"><i className="live" /> Пульс смены · {shift.label}</span>
        <b className="pulse-big">{pos ? pct(pos.revenue, pos.plan) : 0}%</b>
        <span>плана выручки · {pos ? `${rub(pos.revenue)} из ${rub(pos.plan)}` : '—'}</span>
        <span className="muted small">Гостей {pos?.guests ?? 0} · средний чек {pos ? rub(pos.avgCheck) : '—'} · план продаж команды за месяц {Math.round(mins.reduce((a, b) => a + b, 0) / (mins.length || 1))}%</span>
      </div>
      <div className="pulse-side">
        <div><span>Брони</span><b>{bookings.length}</b><em>{bookings.reduce((n, b) => n + b.persons, 0)} гостей · постоянных {bookings.filter((b) => db.guests.find((g) => g.id === b.guestId)?.regular).length}</em></div>
        <div><span>На смене</span><b>{roster.filter((r) => r.status !== 'absent' && r.status !== 'planned').length} из {roster.length}</b><em>{roster.map((r) => `${userName(db, r.userId)}${r.status === 'late' ? ' (опоздал)' : r.status === 'absent' ? ' (нет)' : r.status === 'planned' ? ' (ждём)' : ''}`).join(', ')}</em></div>
        <div className={openSig.length || actions.length || db.stopList.length ? 'warn-cell' : ''}><span>Требует внимания</span><b>{openSig.length + actions.length + db.stopList.length}</b><em>{[openSig.length ? `сигналов со столов: ${openSig.length}` : '', actions.length ? `чек-лист: ${actions.map((a) => a.title).join(', ')}` : '', db.stopList.length ? `в стопе: ${db.stopList.map((s) => s.item).join(', ')}` : ''].filter(Boolean).join(' · ') || 'всё по плану'}</em></div>
      </div>
      <p className="muted small pulse-src"><Src k="pos" /> Деньги и чеки — из кассы, остальное — из действий команды.</p>
    </section>
  );
}

/* ---------------- ИИ-контроль: ошибки и отклонения с рекомендациями ---------------- */
export function aiFindings(db: Db) {
  const out: { level: 'high' | 'mid'; text: string; rec: string; task: string; who: string }[] = [];
  db.stopList.forEach((s) => { if (db.menu.find((m) => m.name === s.item)?.top) out.push({ level: 'high', text: `«${s.item}» в стоп-листе, но стоит в частых позициях официантов`, rec: `Убрать из частых и подсказывать замену — ${s.replacement.toLowerCase()}`, task: `Стоп-лист: убрать «${s.item}» из подсказок, предлагать замену`, who: 'u-misha' }); });
  const kostya = db.plans.find((p) => p.userId === 'u-kostya')?.items.find((i) => i.name === 'Десерт дня');
  if (kostya && pct(kostya.done, kostya.target) < 50) out.push({ level: 'mid', text: `Костя: десерты — ${pct(kostya.done, kostya.target)}% плана месяца при среднем по команде 45%`, rec: 'Разобрать на брифинге, как предлагать десерт дня; поставить в пару с Олей на 2 смены', task: 'Костя: практика продажи десерта дня, 2 смены в паре с Олей', who: 'u-misha' });
  out.push({ level: 'mid', text: 'Скидки по кассе 15.12 — 7,8% выручки при норме 5%; почти все — на одном терминале', rec: 'Проверить, кто и почему давал скидки; при необходимости — ограничить права на скидку', task: 'Проверить скидки 15.12 на терминале у бара', who: 'u-misha' });
  const unsum = db.visits.filter((v) => v.status === 'closed' && db.guests.find((g) => g.id === v.participants[0]?.guestId)?.regular && !v.participants.some((p) => p.summary));
  unsum.forEach((v) => out.push({ level: 'mid', text: `Стол ${v.tableId}: у постоянного гостя не записан итог визита`, rec: 'Напомнить официанту — итог можно дописать до конца смены', task: `Дописать итог визита, стол ${v.tableId}`, who: 'u-olya' }));
  const late = db.roster.filter((r) => r.status === 'late');
  late.forEach((r) => out.push({ level: 'mid', text: `${userName(db, r.userId)} опоздал на смену (${r.at?.slice(11, 16)})`, rec: 'Обсудить без штрафа: причина и как не повторить', task: `Разговор с ${userName(db, r.userId)} об опоздании`, who: 'u-misha' }));
  return out;
}
export function AIControl() {
  const { db, actor } = useStore();
  const [open, setOpen] = useState<number | null>(null);
  if (!db || !actor) return null;
  const f = aiFindings(db);
  return (
    <Card title={`✦ ИИ-контроль · ${f.length}`} demo="ai-control" extra={<span className="muted small">ошибки и отклонения за сутки</span>}>
      <ul className="ai-recs">{f.map((x, i) => (
        <li key={x.text} className={x.level === 'high' ? 'high' : ''}><span><b>{x.text}.</b> <span className="muted">Рекомендация: {x.rec}.</span></span>
          {actor.role !== 'owner' && (open === i ? null : <Btn small onClick={() => setOpen(i)}>Поставить задачу</Btn>)}
          {open === i && <div className="inset" style={{ flexBasis: '100%' }}><TaskForm defaults={{ title: x.task, category: 'other', priority: x.level === 'high' ? 'high' : 'normal', assigneeId: x.who, criterion: 'Причина найдена, повтор не наблюдается неделю' }} onDone={() => setOpen(null)} /></div>}</li>))}</ul>
      <p className="muted small">ИИ сравнивает кассу, стоп-лист, чек-листы, итоги визитов и выход на смену. В прототипе — правила на данных прототипа.</p>
    </Card>
  );
}

/* ---------------- Выбор смен (официант, бармен, хостес) ---------------- */
export function SchedulePage() {
  const { db, actor, run } = useStore();
  if (!db || !actor) return null;
  const mine = db.slots.filter((s) => s.userIds.includes(actor.id));
  const free = db.slots.filter((s) => s.role === actor.role && !s.userIds.includes(actor.id) && s.userIds.length < s.need);
  return (
    <div className="page">
      <h1>Мои смены</h1>
      <Card title={`Записаны · ${mine.length}`}>{mine.length ? <ul className="plain">{mine.map((s) => <li key={s.id}><b>{s.label}</b> <span className="muted small">· {ROLE[s.role]}</span></li>)}</ul> : <Empty title="Смен пока нет" text="Выберите свободные смены ниже." />}</Card>
      <Card title="Свободные смены" demo="free-slots">
        {free.length ? <ul className="plain">{free.map((s) => (
          <li key={s.id} className="slot-row"><span><b>{s.label}</b> <span className="muted small">нужно ещё {s.need - s.userIds.length} · записаны {s.userIds.map((u) => userName(db, u)).join(', ') || 'никто'}</span></span>
            {s.requests.includes(actor.id) ? <span className="pill">ждёт подтверждения</span> : <Btn small kind="primary" data-hl={`take-${s.id}`} onClick={() => run(() => api.requestSlot(actor.id, s.id), { success: 'Заявка отправлена менеджеру смены' })}>Запросить смену</Btn>}</li>))}</ul>
          : <Empty title="Свободных смен нет" text="Когда управляющая откроет смену под загрузку, она появится здесь." />}
      </Card>
      <p className="muted small">Менеджер подтверждает заявку; ответ придёт уведомлением.</p>
    </div>
  );
}

/* ---------------- Вывод на смену (менеджер смены) ---------------- */
export function RosterCard() {
  const { db, ui, actor, run } = useStore();
  const loc = useLocation();
  if (!db || !actor) return null;
  const r = db.roster.filter((x) => x.shiftId === ui.viewShiftId);
  const can = actor.role === 'shiftManager' || actor.role === 'manager';
  const reqs = db.slots.reduce((n, s) => n + s.requests.length, 0);
  const onPage = loc.pathname.startsWith('/roster');
  return (
    <Card title={reqs && !onPage ? `Вывод на смену · заявок ${reqs}` : 'Вывод на смену'} demo="roster" extra={onPage ? undefined : <Link to="/roster">Открыть ›</Link>}>
      <ul className="plain">{r.map((x) => (
        <li key={x.userId} className="slot-row"><span><b>{userName(db, x.userId)}</b> <span className="muted small">· {ROLE[db.users.find((u) => u.id === x.userId)?.role ?? '']} · {x.status === 'arrived' ? `вышел ${x.at?.slice(11, 16)}` : x.status === 'late' ? `опоздал, ${x.at?.slice(11, 16)}` : x.status === 'absent' ? 'не вышел' : 'ждём'}</span></span>
          {can && x.status === 'planned' && <span className="row"><Btn small kind="primary" onClick={() => run(() => api.setRoster(actor.id, x.shiftId, x.userId, 'arrived'))}>Вышел</Btn><Btn small onClick={() => run(() => api.setRoster(actor.id, x.shiftId, x.userId, 'late'))}>Опоздал</Btn><Btn small kind="ghost" onClick={() => run(() => api.setRoster(actor.id, x.shiftId, x.userId, 'absent'))}>Не вышел</Btn></span>}</li>))}</ul>
    </Card>
  );
}
export function SlotRequests() {
  const { db, actor, run } = useStore();
  const [rej, setRej] = useState<string | null>(null);
  const [why, setWhy] = useState('');
  if (!db || !actor) return null;
  const req = db.slots.flatMap((s) => s.requests.map((u) => ({ s, u })));
  const declined = db.slots.reduce((n, s) => n + (s.declines?.length ?? 0), 0);
  return (
    <Card title={`Заявки на смены · ${req.length}`} demo="slot-requests" extra={declined ? <span className="muted small">отклонено {declined}</span> : undefined}>
      {req.length ? <ul className="plain">{req.map(({ s, u }) => { const key = s.id + u; return (
        <li key={key} className="slot-row"><span><b>{userName(db, u)}</b> хочет <b>{s.label}</b> <span className="muted small">· записаны {s.userIds.length} из {s.need}</span></span>
          {rej === key ? <span className="inline-form"><input aria-label="Почему отклоняете" placeholder="Почему отклоняете" value={why} onChange={(e) => setWhy(e.target.value)} /><Btn small kind="primary" disabled={!why.trim()} onClick={() => { run(() => api.approveSlot(actor.id, s.id, u, false, why.trim()), { success: 'Заявка отклонена, комментарий сохранён' }); setRej(null); setWhy(''); }}>Отклонить</Btn><Btn small kind="ghost" onClick={() => setRej(null)}>Отмена</Btn></span>
            : <span className="row"><Btn small kind="primary" data-hl={`approve-${s.id}-${u}`} onClick={() => run(() => api.approveSlot(actor.id, s.id, u, true), { success: 'Смена подтверждена' })}>Подтвердить</Btn><Btn small kind="ghost" onClick={() => { setRej(key); setWhy(''); }}>Отклонить</Btn></span>}</li>); })}</ul>
        : <p className="muted small">Новых заявок нет.{declined ? ` Отклонено с комментарием: ${declined}.` : ''}</p>}
      {declined > 0 && <ul className="plain">{db.slots.flatMap((s) => (s.declines ?? []).map((d) => <li key={s.id + d.userId + d.comment} className="small"><b>{userName(db, d.userId)}</b> · {s.label}: {d.comment}</li>))}</ul>}
    </Card>
  );
}
export function RosterPage() {
  const { db } = useStore();
  if (!db) return null;
  return (
    <div className="page"><h1>Вывод на смену</h1><RosterCard /><SlotRequests />
      <Card title="Стоп-лист перед сменой"><ul className="plain">{db.stopList.map((s) => <li key={s.item}><b>{s.item}</b> — в стопе с {s.since}; официантам подсказывается замена: {s.replacement.toLowerCase()}</li>)}</ul><p className="muted small">Сверку с кухней менеджер отмечает в чек-листе открытия.</p></Card>
    </div>
  );
}

/* ---------------- Планирование загрузки (управляющая) ---------------- */
export function PlanningPage() {
  const { db, actor, run } = useStore();
  if (!db || !actor) return null;
  const slots = db.slots.filter((s) => s.role === 'waiter');
  const forecast: Record<string, { guests: number; book: number }> = { '2026-12-18': { guests: 118, book: 9 }, '2026-12-19': { guests: 165, book: 21 }, '2026-12-20': { guests: 172, book: 24 }, '2026-12-21': { guests: 96, book: 6 } };
  return (
    <div className="page">
      <h1>Календарь загрузки</h1>
      <p className="muted">Смену открывает управляющая по загрузке, состав подтверждает менеджер смены. Прогноз гостей = те же дни недели за 4 недели и брони. Норма: один официант на 30 гостей вечером. Подсказка про погоду — в разработке: она влияет на нагрузку зала и на закупку.</p>
      <Card title="Ближайшие смены · официанты" demo="planning">
        <table className="metrics"><thead><tr><th>Смена</th><th>Прогноз гостей</th><th>Брони</th><th>Нужно</th><th>Записаны</th><th>Подсказка</th></tr></thead><tbody>
          {slots.map((s) => { const f = forecast[s.date]; const need = Math.ceil((f?.guests ?? 60) / 30); const ok = s.userIds.length >= need; return (
            <tr key={s.id}><td><b>{s.label}</b></td><td>{f?.guests ?? '—'}</td><td>{f?.book ?? 0}</td><td>{need}</td><td>{s.userIds.map((u) => userName(db, u)).join(', ') || '—'} ({s.userIds.length}/{s.need})</td>
              <td>{ok ? <span className="ok-line small">✓ по норме</span> : <span><span className="warn-text small">Не хватает {need - s.userIds.length}.</span>{s.need < need ? <Btn small data-hl={`open-slot-${s.id}`} onClick={() => run(() => api.setSlotNeed(actor.id, s.id, need), { success: 'Смена открыта: официанты получили уведомление' })}>Открыть для выбора</Btn> : <span className="muted small"> Открыта, ждём заявки</span>}</span>}</td></tr>); })}
        </tbody></table>
      </Card>
      <Card title="План мероприятий · в разработке">
        <p className="muted">Здесь будет календарь банкетов и событий. За неделю до даты сервис напомнит: хватает ли людей на смене, посуды и остатков, и какие заказы поставщикам уже можно отправить. Например, «мало бокалов для белого» станет задачей минимум за 3 дня до события, а не в вечер, когда смена уже собрана. Сейчас это описание, не рабочий модуль.</p>
      </Card>
    </div>
  );
}

/* ---------------- Команда: оценка и рекомендации (развитие, без штрафов) ---------------- */
export function TeamPage() {
  const { db, actor } = useStore();
  const [task, setTask] = useState<string | null>(null);
  if (!db || !actor) return null;
  const people = db.plans.map((p) => {
    const u = db.users.find((x) => x.id === p.userId)!;
    const tips = (db.tips ?? []).filter((t) => t.userId === u.id).reduce((n, t) => n + t.amount, 0);
    const weak = [...p.items].sort((a, b) => pct(a.done, a.target) - pct(b.done, b.target))[0];
    const rec = pct(weak.done, weak.target) < 50 ? `«${weak.name}» — ${pct(weak.done, weak.target)}% плана: предлагать в паре с хитом дня, разобрать на брифинге` : 'Идёт по плану — отметить на брифинге';
    return { u, p, tips, rec };
  });
  return (
    <div className="page">
      <h1>Команда</h1>
      <p className="muted">Метрики для развития, а не для штрафов: видят управляющая и сам сотрудник. Сигнал со стола — про гостя и на оценку не влияет.</p>
      <div className="team">{people.map(({ u, p, tips, rec }) => (
        <Card key={u.id} title={`${u.name} · ${u.roleLabel.split(',')[0]}`}>
          <div className="kpis"><div><b>{pct(p.revenueDone, p.revenueTarget)}%</b><span>плана выручки · {p.month}</span></div><div><b>{rub(tips)}</b><span>чаевые за смену</span></div><div><b>{u.id === 'u-olya' ? '96%' : u.id === 'u-kostya' ? '78%' : '—'}</b><span>итоги визитов записаны</span></div></div>
          <ul className="bars">{p.items.map((i) => <li key={i.name}><span>{i.name}</span><i style={{ width: `${Math.min(100, pct(i.done, i.target))}%` }} className={pct(i.done, i.target) < 50 ? 'low' : ''} /><b>{i.done}/{i.target}</b></li>)}</ul>
          <p className="small"><b>✦ Рекомендация:</b> {rec}</p>
          {task === u.id ? <TaskForm defaults={{ title: `${u.name}: ${rec.split(':')[0]}`, category: 'training', priority: 'normal', assigneeId: 'u-misha', criterion: 'Через 2 недели показатель вырос' }} onDone={() => setTask(null)} /> : db.tasks.some((t) => t.title.startsWith(`${u.name}:`) && t.status !== 'deleted') ? <p className="ok-line small">✓ Поручено менеджеру</p> : <Btn small onClick={() => setTask(u.id)}>Поручить менеджеру</Btn>}
        </Card>))}</div>
    </div>
  );
}

/* ---------------- Меню: ABC и инженерия меню ---------------- */
export function menuClass(db: Db, m: MenuItem) {
  const items = db.menu.filter((x) => x.price && x.cost && x.soldWeek);
  // Классика инженерии меню: популярность — от 70% средней доли продаж; маржа — от медианной маржи позиции
  const avgSold = items.reduce((n, x) => n + (x.soldWeek ?? 0), 0) / items.length;
  const margins = items.map((x) => (x.price ?? 0) - (x.cost ?? 0)).sort((a, b) => a - b);
  const medMargin = margins[Math.floor(margins.length / 2)];
  const pop = (m.soldWeek ?? 0) >= avgSold * 0.7; const prof = (m.price ?? 0) - (m.cost ?? 0) >= medMargin;
  return pop && prof ? 'Звезда' : pop ? 'Рабочая лошадка' : prof ? 'Загадка' : 'Мало спроса';
}
export function abc(db: Db) {
  const rows = db.menu.filter((m) => m.price).map((m) => ({ m, rev: (m.price ?? 0) * (m.soldWeek ?? 0) })).sort((a, b) => b.rev - a.rev);
  const total = rows.reduce((n, r) => n + r.rev, 0); let acc = 0;
  return rows.map((r) => { acc += r.rev; const share = acc / total; return { ...r, cls: share <= 0.8 ? 'A' : share <= 0.95 ? 'B' : 'C' }; });
}
const REC: Record<string, string> = { 'Звезда': 'держать качество и место в меню', 'Рабочая лошадка': 'поднять маржу: порция или цена', 'Загадка': 'продвигать: хит дня, подсказка официантам', 'Мало спроса': 'мало продаж и низкая маржа — пересмотреть' };
export function MenuPage() {
  const { db } = useStore();
  const [sort, setSort] = useState<'rev' | 'margin'>('rev');
  if (!db) return null;
  const rows = abc(db).sort((a, b) => (sort === 'rev' ? b.rev - a.rev : ((b.m.price ?? 0) - (b.m.cost ?? 0)) - ((a.m.price ?? 0) - (a.m.cost ?? 0))));
  const exportCsv = () => {
    const head = 'Позиция;Группа;Цена;Себестоимость;Фудкост %;Маржа;Продаж/нед;Выручка/нед;ABC;Матрица;Ккал;Б;Ж;У;Аллергены;Описание;Пара';
    const lines = rows.map(({ m, rev, cls }) => [m.name, m.group, m.price, m.cost, pct(m.cost ?? 0, m.price ?? 1), (m.price ?? 0) - (m.cost ?? 0), m.soldWeek, rev, cls, menuClass(db, m), m.kcal, m.p, m.f, m.c, m.allergens ?? '', m.desc ?? '', m.pair ?? ''].join(';'));
    const blob = new Blob(['\ufeff' + [head, ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'menu-abc.csv'; a.click();
  };
  return (
    <div className="page">
      <div className="page-head"><h1>Меню и продажи</h1><Btn small data-hl="menu-export" onClick={exportCsv}>Экспорт меню (CSV)</Btn></div>
      <details className="matrix-help"><summary>Как читать матрицу и ABC</summary>
      <p className="muted">ABC — доля в выручке (A — 80%, B — следующие 15%, C — остальное). Матрица — популярность × маржа. <Src k="pos" /></p>
      <div className="matrix-key" aria-label="Как читать матрицу">
        <span><b>Звезда</b> продаётся и даёт маржу</span>
        <span><b>Лошадка</b> продаётся, маржа ниже</span>
        <span><b>Загадка</b> маржа есть, продаж мало</span>
        <span><b>Мало спроса</b> и маржа, и продажи низкие</span>
      </div>
      </details>
      <Seg label="Сортировка" value={sort} onChange={setSort} options={[{ v: 'rev', l: 'По выручке' }, { v: 'margin', l: 'По марже' }]} />
      <div className="table-wrap"><table className="metrics menu-abc" data-demo="menu-abc"><thead><tr><th>Позиция</th><th>Цена</th><th>Фудкост</th><th>Маржа</th><th>Продаж/нед</th><th>ABC</th><th>Матрица</th><th>КБЖУ</th><th>Пара</th></tr></thead><tbody>
        {rows.map(({ m, cls }) => { const k = menuClass(db, m); return (
          <tr key={m.name}><td><b>{m.name}</b>{m.tag && <span className={`chip tag-${m.tag} mini`}>{m.tag === 'hit' ? 'хит' : 'стартер'}</span>}{db.stopList.some((s) => s.item === m.name) && <span className="stop-tag">в стопе</span>}<div className="muted small">{m.desc}{m.allergens ? ` · аллергены: ${m.allergens}` : ''}</div></td>
            <td>{rub(m.price ?? 0)}</td><td>{pct(m.cost ?? 0, m.price ?? 1)}%</td><td>{rub((m.price ?? 0) - (m.cost ?? 0))}</td><td>{m.soldWeek}</td><td><span className={`abc abc-${cls}`}>{cls}</span></td>
            <td><span className={`mclass mc-${k.length}`}>{k}</span><div className="muted small">{REC[k]}</div></td><td className="small">{m.kcal} ккал · {m.p}/{m.f}/{m.c}</td><td className="small">{m.pair ?? '—'}</td></tr>); })}
      </tbody></table></div>
      <p className="muted small">Себестоимость и продажи — из кассы и техкарт (пример). Отметки «хит» и «стартер» для официантов — в «Настройках зала».</p>
    </div>
  );
}

/* ---------------- Маркетплейс услуг (развитие, заблокирован) ---------------- */
export function MarketPage() {
  const items = [
    ['Временный персонал', 'Официант заболел, в пятницу не хватает двух человек', 'Проверенные официанты и бармены на смену с рейтингом и стандартами ресторана'],
    ['Ремонт оборудования', 'Кофемашина шумит, мастер — «на следующей неделе»', 'Сервисные компании с выездом в день заявки; заявка — из чек-листа или итога смены'],
    ['Клининг и санитарная обработка', 'Генеральная уборка и дезинсекция по графику', 'Подрядчики по ХАССП с отметкой в санитарном чек-листе'],
    ['Обучение команды', 'Официанты плохо продают вино и десерты', 'Тренеры по сервису и сомелье; курс подбирается по метрикам команды'],
    ['Фото и описание меню', 'Новое меню без фото и КБЖУ', 'Фотографы и технологи; описания и КБЖУ сразу в меню Servessa'],
  ];
  return (
    <div className="page">
      <div className="page-head"><h1>Маркетплейс услуг</h1><span className="pill">🔒 в разработке</span></div>
      <p className="muted">В разработке. Все заказы услуг — в одном окне: персонал, ремонт, клининг, обучение, фото меню. Заявка собирается из чек-листа, итога смены или плана загрузки, исполнитель и результат видны там же. Сейчас раздел только показывает, какие заказы здесь появятся.</p>
      <div className="market">{items.map(([t, pain, sol]) => <div key={t} className="market-card locked"><b>{t}</b><p className="small"><span className="dh-k">Проблема</span>{pain}</p><p className="small"><span className="dh-k">Как решит</span>{sol}</p><span className="muted small">🔒 скоро</span></div>)}</div>
    </div>
  );
}

/* ---------------- Хостес: план звонков ---------------- */
export function CallPlan() {
  const { db, actor, run } = useStore();
  const [note, setNote] = useState<Record<string, string>>({});
  useFill('call.note.cl-1', useCallback((v: string) => setNote((n) => ({ ...n, 'cl-1': v })), []));
  if (!db || !actor) return null;
  const R: Record<string, string> = { confirm: 'Подтвердить бронь', invite: 'Пригласить — давно не был', birthday: 'Поздравить и пригласить на день рождения' };
  return (
    <Card title={`План звонков · ${db.calls.filter((c) => c.status === 'todo').length}`} demo="calls" extra={<span className="pill">🔒 речевая аналитика — в разработке</span>}>
      <ul className="plain">{db.calls.map((c) => { const g = db.guests.find((x) => x.id === c.guestId); const b = db.bookings.find((x) => x.id === c.bookingId); return (
        <li key={c.id} className="call-row"><div><b>{g?.displayName}</b> <span className="muted small">{g?.phone}</span><div className="small">{R[c.reason]}{b ? ` · стол ${b.tableId}, ${b.time}, ${b.persons} чел.${b.occasion ? `, ${b.occasion}` : ''}` : ''}{!g?.contactConsent && c.reason !== 'confirm' ? ' · нет согласия на связь — не звоним' : ''}</div>
          {(g?.note || db.preferences.some((p) => p.guestId === g?.id && (p.kind === 'seating' || /не звон|напиш|окн/i.test(p.text)))) && <p className="small call-note">{[g?.note, ...db.preferences.filter((p) => p.guestId === g?.id && (p.kind === 'seating' || /не звон|напиш|окн/i.test(p.text))).map((p) => p.text)].filter(Boolean).join(' · ')}</p>}
          {c.status === 'todo' ? <div className="call-form">
            <input aria-label="Итог звонка" placeholder="Итог: что договорились, пожелания гостя" value={note[c.id] ?? ''} onChange={(e) => setNote({ ...note, [c.id]: e.target.value })} />
            <div className="row wrap"><span className="small muted">Быстро в итог:</span>{['Гость впервые — предложили карту', 'Уже был у нас — карта и рекомендация'].map((t) => <button key={t} type="button" className="chip" onClick={() => setNote({ ...note, [c.id]: [note[c.id], t].filter(Boolean).join('. ') })}>{t.split(' — ')[0]}</button>)}</div>
            <div className="row wrap"><Btn small kind="primary" data-hl={`call-done-${c.id}`} onClick={() => run(() => api.setCall(actor.id, c.id, 'done', note[c.id] ?? ''), { success: 'Записано в историю гостя' })}>Дозвонилась</Btn>
            <Btn small kind="secondary" onClick={() => run(() => api.setCall(actor.id, c.id, 'noanswer', note[c.id] ?? ''), { success: 'Отметили: не дозвонились' })}>Не дозвонилась</Btn></div></div>
            : <p className="small ok-line">{c.status === 'done' ? `✓ Дозвонилась${c.note ? ` · ${c.note}` : ''}` : `Не дозвонилась${c.note ? ` · ${c.note}` : ''} — повторить позже`}</p>}</div></li>); })}</ul>
      <p className="muted small">В разработке: запись и разбор звонков — ИИ сам отметит итог, пожелания гостя и перенесёт их в карточку.</p>
    </Card>
  );
}

/* ---------------- Официант: личный план и задачи дня ---------------- */
export function MyPlan() {
  const { db, actor } = useStore();
  if (!db || !actor) return null;
  const p = db.plans.find((x) => x.userId === actor.id);
  if (!p) return null;
  return (
    <Card title={`Мой план · ${p.month}`} demo="my-plan">
      <div className="kpis"><div><b>{pct(p.revenueDone, p.revenueTarget)}%</b><span>выручки: {rub(p.revenueDone)} из {rub(p.revenueTarget)}</span></div></div>
      <ul className="bars">{p.items.map((i) => <li key={i.name}><span>{i.name}</span><i style={{ width: `${Math.min(100, pct(i.done, i.target))}%` }} className={pct(i.done, i.target) < 50 ? 'low' : ''} /><b>{i.done}/{i.target}</b></li>)}</ul>
      <p className="small">✦ Сегодня проще всего добрать <b>{[...p.items].sort((a, b) => pct(a.done, a.target) - pct(b.done, b.target))[0].name.toLowerCase()}</b>: ИИ у стола подскажет, кому предложить.</p>
    </Card>
  );
}
export function TodayChecklistTasks() {
  const { db, ui, actor } = useStore();
  if (!db || !actor) return null;
  const mine = db.checklist.filter((c) => c.shiftId === ui.viewShiftId && c.role === actor.role);
  const openItems = mine.filter((c) => c.kind === 'open'); const openDone = openItems.every((c) => c.answer);
  const row = (kind: string, title: string, when: string) => { const xs = mine.filter((c) => c.kind === kind); if (!xs.length) return null; const done = xs.filter((c) => c.answer).length; return (
    <li key={kind} className="slot-row"><span>{done === xs.length ? '✓' : '○'} <b>{title}</b> <span className="muted small">· {when} · ваших пунктов {done}/{xs.length}</span></span>{done < xs.length && (kind !== 'close' || openDone) && <Link to={`/shift?k=${kind}`} className="btn btn-primary btn-small" data-hl={`do-${kind}`}>Пройти</Link>}{kind === 'close' && !openDone && done < xs.length && <span className="muted small">откроется после чек-листа открытия</span>}</li>); };
  return <Card title="Задачи смены" demo="day-tasks"><ul className="plain">{row('open', 'Чек-лист открытия', 'до 17:00')}{row('close', 'Чек-лист закрытия', 'в конце дня')}{row('sanitary', 'Санитария', 'до 18:00')}</ul></Card>;
}

/** Подсказки по гостям смены для хостес и официанта — коротко. */
export function GuestsTonightShort() {
  const { db, ui } = useStore();
  if (!db) return null;
  const bs = db.bookings.filter((b) => b.shiftId === ui.viewShiftId);
  return <ul className="plain small">{bs.map((b) => { const g = db.guests.find((x) => x.id === b.guestId)!; return <li key={b.id}>{b.time} · стол {b.tableId} · {g.displayName} {g.regular ? '· постоянный' : ''} {advice(db, g)[0] ? `· ${advice(db, g)[0].slice(0, 60)}…` : ''}</li>; })}</ul>;
}
