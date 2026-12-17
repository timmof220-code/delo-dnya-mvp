import { ChecklistActions, ChecklistReport, Notifications, PilotMetrics } from './pageManager';
import { AIControl, CallPlan, MyPlan, Pulse, RosterCard, TodayChecklistTasks, WeekCharts } from './pagesOps';
import { useCallback, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { Category, ShiftEvent } from '../domain/types';
import { CATEGORY_LABEL, STATUS_LABEL, isManager } from '../domain/types';
import { api } from '../api';
import { fmtTime, useFill, useStore, userName } from '../app/store';
import { DEMO_NOTE } from '../mock/seed';
import { useView } from '../app/view';
import { Badge, Btn, Card, Empty, Field, Modal, Seg, Skeleton } from './common';
import { TaskDrawer, TaskForm, TaskRow, statusTone } from './tasks';
import { LiveSignals, Patterns, Src, MyTips } from './context';

const OPEN = ['assigned', 'in_progress', 'postponed', 'done', 'draft'];

/* ---------- Сегодня ---------- */
function Handover() {
  const { db, ui, actor, run } = useStore();
  if (!db || !actor) return null;
  const shift = db.shifts.find((s) => s.id === ui.viewShiftId)!;
  const prev = db.shifts.find((s) => s.status === 'closed' && s.id !== shift.id);
  if (!(shift.id === 's-1712' && prev?.closedSummary)) return null;
  const tasks = db.tasks.filter((t) => t.status !== 'deleted');
  const carried = tasks.filter((t) => prev.closedSummary!.carriedTaskIds.includes(t.id));
  const prevEvents = db.events.filter((e) => e.shiftId === prev.id && e.state === 'confirmed');
  const acked = shift.handoverAcks.includes(actor.id);
  const answers = db.reportAnswers[prev.id] ?? {};
  return (
    <Card title="Передано из прошлой смены" demo="handover" className="accent" extra={acked ? <Badge tone="green">Принято</Badge> : null}>
      <p className="muted">Смену {prev.label} закрыл(а) {userName(db, prev.closedSummary!.closedBy)} в {fmtTime(prev.closedSummary!.closedAt).slice(6)}.</p>
      {prevEvents.some((e) => e.category === 'kudos') && <><h4>Отметили команду</h4><ul className="plain">{prevEvents.filter((e) => e.category === 'kudos').map((e) => <li key={e.id}>★ {e.title}</li>)}</ul></>}
      {prevEvents.filter((e) => e.category !== 'kudos').length > 0 && <><h4>Что было</h4><ul className="plain">{prevEvents.filter((e) => e.category !== 'kudos').map((e) => <li key={e.id}><b>{e.title}</b> <span className="muted small">· {e.originLabel}</span></li>)}</ul></>}
      {answers.promises && answers.promises !== 'нет' && <><h4>Договорённости</h4><p>{answers.promises}</p></>}
      {carried.length > 0 && <><h4>Открытые задачи ({carried.length})</h4>{carried.map((t) => <TaskRow key={t.id} t={t} />)}</>}
      {db.stopList.length > 0 && <p className="small">Стоп-лист: {db.stopList.map((x) => x.item).join(', ')} <Src k="pos" /></p>}
      {!acked && actor.role !== 'owner' && <Btn kind="primary" data-hl="ack-shift" onClick={() => run(() => api.ackHandover(actor.id, shift.id), { success: 'Передача смены принята' })}>Принял смену</Btn>}
      {shift.handoverAcks.length > 0 && <p className="muted small">Приняли: {shift.handoverAcks.map((id) => userName(db, id)).join(', ')}</p>}
    </Card>
  );
}

function TonightGuests() {
  const { db, ui } = useStore();
  if (!db) return null;
  const shift = db.shifts.find((s) => s.id === ui.viewShiftId)!;
  const rows = [
    ...db.visits.filter((v) => v.shiftId === shift.id && v.status === 'open').map((v) => ({ key: v.id, table: v.tableId, when: 'сейчас', guestId: v.participants[0]?.guestId, persons: v.participants.length })),
    ...db.bookings.filter((b) => b.shiftId === shift.id && !db.visits.some((v) => v.bookingId === b.id)).map((b) => ({ key: b.id, table: b.tableId, when: `бронь ${b.time}`, guestId: b.guestId, persons: b.persons })),
  ];
  return (
    <Card title="Гости смены" demo="tonight" extra={<Src k="booking" />}>
      {rows.length ? <ul className="plain tonight">{rows.map((r) => { const g = db.guests.find((x) => x.id === r.guestId); return (
        <li key={r.key}><Link to={`/guests/${r.table}`} className="tn-link"><b>Стол {r.table}</b> · {r.when} · {g?.displayName ?? 'гость'} · {r.persons} чел. <span aria-hidden>›</span></Link>
          {g && g.status === 'known' && <span className="tn-tags">{g.regular && <span className="pill pill-green">постоянный</span>}{db.preferences.some((p) => p.guestId === g.id && p.kind === 'allergy') && <span className="pill pill-red">аллергия</span>}</span>}</li>); })}</ul>
        : <Empty title="Броней нет" />}
    </Card>
  );
}

function MyTasks() {
  const { db, actor } = useStore();
  if (!db || !actor) return null;
  const mine = db.tasks.filter((t) => t.assigneeId === actor.id && ['assigned', 'in_progress', 'returned', 'postponed'].includes(t.status));
  return (
    <Card title={`Мои задачи (${mine.length})`} extra={<Link to="/tasks">Все</Link>}>
      {mine.length ? mine.map((t) => <TaskRow key={t.id} t={t} />) : <Empty title="Задач нет" text="Назначенные вам задачи появятся здесь." />}
    </Card>
  );
}

export const ROLE_RU: Record<string, string> = { waiter: 'официант', host: 'хостес', bartender: 'бармен', shiftManager: 'менеджер смены', manager: 'управляющая', owner: 'собственник' };

export function TodayPage() {
  const { db, ui, actor } = useStore();
  if (!db || !actor) return <Skeleton lines={6} />;
  const shift = db.shifts.find((s) => s.id === ui.viewShiftId)!;
  const review = db.tasks.filter((t) => t.status === 'done');
  const head = (
    <>
      <h1>Сегодня · {shift.label}</h1>
      <p className="muted">{shift.status === 'closed' ? 'Смена закрыта' : shift.status === 'open' ? 'Смена идёт' : 'Смена запланирована'} · менеджер смены — {userName(db, shift.managerId)}</p>
    </>
  );
  if (actor.role === 'owner') return <div className="page">{head}<Pulse /><WeekCharts /><OwnerToday /><PilotMetrics /></div>;
  if (actor.role === 'manager') {
    const liveOpen = db.signals.some((x) => x.shiftId === shift.id && x.state === 'open');
    return (
      <div className="page">
        {head}
        {liveOpen && <LiveSignals />}
        <Pulse />
        <div className="grid2 align-top pair">
          <Patterns hero />
          <Notifications />
        </div>
        <div className="grid2 align-top pair">
          <Card title={`Нужно проверить · ${review.length}`} demo="review">{review.length ? review.map((t) => <TaskRow key={t.id} t={t} />) : <p className="muted">Нет задач на проверке.</p>}</Card>
          <AIControl />
        </div>
        {!liveOpen && <LiveSignals />}
        <ChecklistReport shiftId={shift.id} />
        <Card title="Ближайшие смены" extra={<Link to="/planning">Календарь ›</Link>}>
          <ul className="plain">{[...db.slots.filter((s) => s.role === 'waiter')].sort((x, y) => (x.userIds.length >= x.need ? 1 : 0) - (y.userIds.length >= y.need ? 1 : 0)).map((s) => <li key={s.id}><b>{s.label}</b> <span className={`small ${s.userIds.length < s.need ? 'warn-text' : 'muted'}`}>· записаны {s.userIds.length} из {s.need}</span>{s.requests.length ? <span className="muted small"> · заявок {s.requests.length}</span> : null}</li>)}</ul>
        </Card>
        <TonightGuests />
        <PilotMetrics />
        <WeekCharts />
      </div>
    );
  }

  if (actor.role === 'shiftManager') {
    return (
      <div className="page">
        {head}
        <LiveSignals />
        <Handover />
        <ChecklistActions />
        <RosterCard />
        <MyTasks />
        <Card title="Итог смены" extra={<Link to="/report">Открыть</Link>}><p className="muted">Собран из кассы, событий и чата — дополнить и подтвердить.</p></Card>
        <TonightGuests />
      </div>
    );
  }
  if (actor.role === 'host') return (
    <div className="page">
      {head}
      <CallPlan />
      <TonightGuests />
      <MyTasks />
    </div>
  );
  return (
    <div className="page">
      {head}
      <TodayChecklistTasks />
      <div className="grid2 align-top"><MyTips /><MyPlan /></div>
      <Handover />
      {db.stopList.length > 0 && <p className="stopline">Стоп-лист: {db.stopList.map((x) => `${x.item} → предложите ${x.replacement.toLowerCase()}`).join('; ')} <Src k="pos" /></p>}
      <TonightGuests />
      <MyTasks />
    </div>
  );
}

function OwnerToday() {
  const { db, ui } = useStore();
  if (!db) return null;
  const shift = db.shifts.find((s) => s.id === ui.viewShiftId)!;
  const verified = db.tasks.filter((t) => t.status === 'verified').length;
  const open = db.tasks.filter((t) => ['assigned', 'in_progress', 'returned', 'done'].includes(t.status)).length;
  const regulars = db.guests.filter((g) => g.regular);
  const lost = regulars.filter((g) => (g.lastVisit ?? '') < '2026-11-16');
  return (
    <>
      <div className="owner-grid">
        <Card title="Экономика"><p>Выручка за 7 дней: <b>{Math.round(db.days.reduce((n, d) => n + d.revenue, 0) / 1000)} тыс ₽</b> · {Math.round(db.days.reduce((n, d) => n + d.revenue, 0) / db.days.reduce((n, d) => n + d.plan, 0) * 100)}% плана.</p><p>Потери: бой посуды 9 бокалов, стоп-лист рислинга 2 раза за месяц.</p></Card>
        <Card title="Гостевой опыт"><p>Постоянных гостей: <b>{regulars.length}</b>, давно не были: <b>{lost.length}</b>.</p><p>Доля постоянных за неделю: <b>{Math.round(db.days.reduce((n, d) => n + d.regularShare, 0) / db.days.length)}%</b>.</p></Card>
        <Card title="Команда"><p>Смену приняли: {shift.handoverAcks.length ? shift.handoverAcks.map((id) => userName(db, id)).join(', ') : '—'}.</p><p>Благодарностей за смену: {db.events.filter((e) => e.category === 'kudos').length}.</p></Card>
        <Card title="Проблемы и решения"><p>Повторов на контроле: <b>{db.patterns.length}</b>. Решений проверено: <b>{verified}</b>, в работе: <b>{open}</b>.</p><Link to="/tasks">Все решения</Link></Card>
      </div>
      <p className="muted small">Собственник видит картину, но не меняет данные. Деньги — пример из кассы.</p>
    </>
  );
}

/* ---------- Моя смена ---------- */
export function ShiftPage({ section = 'checklist' }: { section?: 'checklist' | 'note' }) {
  const nav = useNavigate();
  const { db, ui, actor, run } = useStore();
  const [comment, setComment] = useState<Record<string, string>>({});
  const [openAction, setOpenAction] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [sp] = useSearchParams();
  const [kind, setKind] = useState<string>(sp.get('k') ?? 'open');
  useFill('checklist.kind', useCallback((v: string) => setKind(v), []));
  const [noteErr, setNoteErr] = useState('');
  const [evTitle, setEvTitle] = useState('');
  const [evCat, setEvCat] = useState<Category>('guest_service');
  const [evHigh, setEvHigh] = useState(false);
  const [evErr, setEvErr] = useState('');
  useFill('note', useCallback((v: string) => setNote(v), []));
  useFill('checklist.comment', useCallback((v: string) => {
    const item = db?.checklist.find((c) => c.shiftId === ui.viewShiftId && c.title === 'Посуда');
    if (item) { setOpenAction(item.id); setComment((c) => ({ ...c, [item.id]: v })); }
  }, [db, ui.viewShiftId]));
  if (!db || !actor) return <Skeleton lines={8} />;
  const shift = db.shifts.find((s) => s.id === ui.viewShiftId)!;
  const all = db.checklist.filter((c) => c.shiftId === shift.id);
  const kindItems = all.filter((c) => (c.kind ?? 'open') === kind);
  // Официант, хостес, бармен видят только свои пункты; пункты менеджера — свёрнутым списком для справки
  const floor = actor.role === 'waiter' || actor.role === 'host' || actor.role === 'bartender';
  const items = floor ? kindItems.filter((c) => !c.role || c.role === actor.role) : kindItems;
  const others = floor ? kindItems.filter((c) => c.role && c.role !== actor.role) : [];
  const answered = items.filter((c) => c.answer).length;
  const firstUnchecked = items.find((c) => !c.answer);
  const myEvents = db.events.filter((e) => e.shiftId === shift.id && e.authorId === actor.id && e.state !== 'dismissed');
  const closed = shift.status === 'closed';
  const ro = actor.role === 'owner' || closed;

  const answer = (id: string, a: 'ok' | 'action' | 'na') => {
    if (a === 'action') { setOpenAction(id); return; }
    run(() => api.answerChecklist(actor.id, id, a, ''), { event: 'checklist.answered' });
  };

  return (
    <div className="page">
      <h1>Смена · {shift.label}</h1>
      <div className="subtabs"><Seg label="Раздел смены" value={section} onChange={(v) => nav(v === 'note' ? '/shift/note' : '/shift')} options={[{ v: 'checklist', l: `Чек-лист · ${answered} из ${items.length}` }, { v: 'note', l: 'Заметка и события' }]} /></div>
      {closed && <Card className="accent"><p>Смена закрыта. Непроверенных пунктов: {shift.closedSummary?.unchecked}; перенесено задач: {shift.closedSummary?.carriedTaskIds.length}.</p></Card>}
      {section === 'checklist' && <>
      <Seg label="Какой чек-лист" value={kind} onChange={setKind} options={[...new Set(all.map((c) => c.kind ?? 'open'))].map((k) => ({ v: k, l: `${db.checklistNames?.[k] ?? k} · ${all.filter((c) => (c.kind ?? 'open') === k && c.answer).length}/${all.filter((c) => (c.kind ?? 'open') === k).length}` }))} />
      <Card title={<>Чек-лист: {(db.checklistNames?.[kind] ?? kind).toLowerCase()} <span className="counter">{answered} из {items.length}</span></>} demo={kind === 'open' ? 'checklist' : kind === 'close' ? 'checklist-close' : `checklist-${kind}`}
        extra={<span className="row wrap">{!ro && answered < items.length && <Btn kind="ghost" small data-hl="rest-ok" onClick={() => run(async () => { for (const c of items.filter((x) => !x.answer && x.id !== openAction && (isManager(actor.role) || !x.role || x.role === actor.role))) await api.answerChecklist(actor.id, c.id, 'ok', ''); }, { success: 'Остальные пункты — в порядке', event: 'checklist.answered' })}>{answered ? 'Остальные — в порядке' : 'Всё в порядке'}</Btn>}{firstUnchecked && answered > 0 ? <a href={`#${firstUnchecked.id}`} onClick={(e) => { e.preventDefault(); document.getElementById(firstUnchecked.id)?.scrollIntoView({ behavior: 'smooth' }); }}>{items.length - answered} не проверен — перейти</a> : null}</span>}>
        <ul className="checklist">
          {items.map((c) => (
            <li key={c.id} id={c.id} className={c.answer ? '' : 'pending'}>
              <div className="grow"><b>{c.title}</b> <span className="role-tag">{c.role ? ROLE_RU[c.role] : ''}</span>{c.answer === 'action' && <span className="muted"> — нужно действие: {c.comment}</span>}{!c.answer && <span className="muted small"> · не проверен</span>}{c.answer && c.answeredBy && <span className="muted small"> · {userName(db, c.answeredBy)}{c.answeredAt ? `, ${c.answeredAt.slice(11, 16)}` : ''}</span>}</div>
              {!ro && <Seg label={c.title} value={openAction === c.id ? 'action' : c.answer} onChange={(v) => answer(c.id, v)} options={[{ v: 'ok', l: 'В порядке' }, { v: 'action', l: 'Нужно действие' }, { v: 'na', l: 'Не применимо' }]} />}
              {openAction === c.id && !ro && (
                <div className="inline-form">
                  <input aria-label="Комментарий" value={comment[c.id] ?? ''} onChange={(e) => setComment({ ...comment, [c.id]: e.target.value })} placeholder="Что нужно сделать?" />
                  <Btn kind="primary" small onClick={async () => { const r = await run(() => api.answerChecklist(actor.id, c.id, 'action', comment[c.id] ?? ''), { event: 'checklist.answered' }); if (r.ok) setOpenAction(null); }}>Сохранить</Btn>
                  <Btn kind="ghost" small onClick={() => setOpenAction(null)}>Отмена</Btn>
                </div>
              )}
            </li>
          ))}
        </ul>
        {others.length > 0 && <details className="others"><summary>Пункты других ролей · {others.length}</summary><ul className="plain small">{others.map((c) => <li key={c.id}>{c.answer === 'ok' ? '✓' : c.answer === 'action' ? '!' : '○'} {c.title} <span className="muted">· {c.role ? ROLE_RU[c.role] : ''}</span></li>)}</ul></details>}
      </Card>

      {!ro && answered === items.length && <p className="muted">Чек-лист пройден. Дальше — <Link to="/shift/note">заметка и события смены</Link>.</p>}
      </>}
      {section === 'note' && !ro && (
        <div className="grid2 align-top">
          <Card title="Заметка за смену" demo="note">
            <div className="form">
              <Field label="Текст заметки или итог смены" error={noteErr} hint="Как сообщение в рабочий чат. ИИ делит текст на события и предлагает категорию, стол и гостя; в поток смены их пускает менеджер. В прототипе разбор имитирован на примере.">
                <textarea rows={5} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <div className="row wrap">
                <Btn onClick={() => setNote(DEMO_NOTE)}>Вставить пример</Btn>
                <Btn kind="primary" onClick={async () => {
                  const r = await run(() => api.parseNoteDemo(actor.id, shift.id, note), { success: 'Черновики событий созданы — менеджер подтвердит их', event: 'note.parsed' });
                  if (r.ok) { setNote(''); setNoteErr(''); } else if (r.error?.field) setNoteErr(r.error.message);
                }}>Разобрать ИИ на события</Btn>
                <span className="muted small">Диктовка — в развитии</span>
              </div>
            </div>
          </Card>
          <Card title="Или одно событие">
            <div className="form">
              <Field label="Что произошло" error={evErr}><input value={evTitle} onChange={(e) => setEvTitle(e.target.value)} placeholder="Кратко, например: разбили бокал" /></Field>
              <div className="grid2">
                <Field label="Категория"><select value={evCat} onChange={(e) => setEvCat(e.target.value as Category)}>{Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
                <label className="check mt"><input type="checkbox" checked={evHigh} onChange={(e) => setEvHigh(e.target.checked)} /> Срочно</label>
              </div>
              <Btn kind="primary" onClick={async () => {
                const r = await run(() => api.createEvent(actor.id, { shiftId: shift.id, title: evTitle, category: evCat, priority: evHigh ? 'high' : 'normal', origin: 'manual' }), { success: isManager(actor.role) ? 'Событие добавлено' : 'Черновик отправлен менеджеру', event: 'event.created' });
                if (r.ok) { setEvTitle(''); setEvErr(''); } else if (r.error?.field) setEvErr(r.error.message);
              }}>Зафиксировать</Btn>
            </div>
          </Card>
        </div>
      )}

      {section === 'note' && <Card title={`Мои события (${myEvents.length})`}>
        {myEvents.length ? <ul className="plain">{myEvents.map((e) => (
          <li key={e.id} className="ev-line"><span><b>{e.title}</b> <span className="muted">· {CATEGORY_LABEL[e.category]}</span></span>
            <span className="row">{e.state === 'draft' ? <Badge tone="amber">Ждёт подтверждения</Badge> : <Badge tone="green">Подтверждено</Badge>}
              {e.state === 'draft' && <button className="link" onClick={() => run(() => api.setEventState(actor.id, e.id, 'dismissed'), { success: 'Черновик удалён', undo: () => api.setEventState(actor.id, e.id, 'draft') })}>Удалить</button>}</span></li>
        ))}</ul> : <Empty title="Событий пока нет" text="Зафиксируйте событие или разберите заметку." />}
      </Card>}
    </div>
  );
}

/* ---------- События (менеджер) ---------- */
function EventCard({ e }: { e: ShiftEvent }) {
  const { db, actor, run } = useStore();
  const { mobile } = useView();
  const [edit, setEdit] = useState(false);
  const [title, setTitle] = useState(e.title);
  const [taskOpen, setTaskOpen] = useState(false);
  if (!db || !actor) return null;
  const linked = db.tasks.filter((t) => t.eventId === e.id && t.status !== 'deleted');
  const mgr = isManager(actor.role);
  return (
    <li className={`event ${e.state}`}>
      <div className="event-main">
        {edit ? (
          <div className="inline-form"><input value={title} onChange={(x) => setTitle(x.target.value)} aria-label="Название события" />
            <Btn kind="primary" small onClick={async () => { const r = await run(() => api.updateEvent(actor.id, e.id, { title })); if (r.ok) setEdit(false); }}>Сохранить</Btn></div>
        ) : <div className="row-title">{e.priority === 'high' && <Badge tone="red">Высокий</Badge>} {e.title}</div>}
        <div className="row-sub">{CATEGORY_LABEL[e.category]} · {e.originLabel}{e.tableId ? ` · стол ${e.tableId}` : ''}</div>
        {linked.map((t) => <Link key={t.id} to={`/tasks/${t.id}`} className="linked">Задача: {t.title} · {userName(db, t.assigneeId)} · <Badge tone={statusTone(t.status)}>{STATUS_LABEL[t.status]}</Badge></Link>)}
      </div>
      {mgr && (
        <div className="event-actions row wrap">
          {!mobile && <select aria-label="Категория" value={e.category} onChange={(x) => run(() => api.updateEvent(actor.id, e.id, { category: x.target.value as Category }))}>
            {Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>}
          <label className="check"><input type="checkbox" checked={e.priority === 'high'} onChange={(x) => run(() => api.updateEvent(actor.id, e.id, { priority: x.target.checked ? 'high' : 'normal' }), { event: 'event.updated' })} /> Высокий</label>
          {e.state === 'draft' && <>
            <Btn kind="ghost" small onClick={() => setEdit(!edit)}>Исправить</Btn>
            <Btn kind="ghost" small onClick={() => run(() => api.setEventState(actor.id, e.id, 'dismissed'), { success: 'Черновик удалён', undo: () => api.setEventState(actor.id, e.id, 'draft') })}>Удалить</Btn>
            <Btn kind="primary" small onClick={() => run(() => api.setEventState(actor.id, e.id, 'confirmed'), { success: 'Событие подтверждено', event: 'event.confirmed' })}>Подтвердить</Btn>
          </>}
          {e.state === 'confirmed' && <Btn kind="primary" small onClick={() => setTaskOpen(!taskOpen)}>{linked.length ? 'Ещё задача' : 'Создать задачу'}</Btn>}
        </div>
      )}
      {taskOpen && <div className="inset"><TaskForm eventId={e.id} defaults={{ title: e.title, category: e.category, priority: e.priority }} onDone={() => setTaskOpen(false)} /></div>}
    </li>
  );
}

export function EventsPage() {
  const { db, ui, actor, run } = useStore();
  const [closing, setClosing] = useState(false);
  const [q, setQ] = useState('');
  if (!db || !actor) return <Skeleton lines={8} />;
  const shift = db.shifts.find((s) => s.id === ui.viewShiftId)!;
  const evs = db.events.filter((e) => e.shiftId === shift.id);
  const drafts = evs.filter((e) => e.state === 'draft');
  const confirmed = evs.filter((e) => e.state === 'confirmed');
  const mgr = isManager(actor.role);
  const openTasks = db.tasks.filter((t) => t.shiftId === shift.id && OPEN.includes(t.status));
  const unchecked = db.checklist.filter((c) => c.shiftId === shift.id && !c.answer).length;
  return (
    <div className="page">
      <div className="page-head">
        <h1>События смены · {shift.label}</h1>
        {mgr && shift.status === 'open' && <span data-demo="close-shift"><Btn kind="primary" onClick={() => setClosing(true)}>Закрыть смену</Btn></span>}
      </div>
      <div className="search-row"><input aria-label="Поиск по событиям всех смен" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Поиск по событиям всех смен: бокалы, стол 7, рислинг…" /></div>
      {q.trim().length >= 2 && (
        <Card title="Найдено в истории">
          {(() => { const found = db.events.filter((e) => e.state !== 'dismissed' && e.title.toLowerCase().includes(q.trim().toLowerCase()));
            return found.length ? <ul className="events">{found.map((e) => <li key={e.id} className="event"><div className="row-title">{e.title}</div><div className="row-sub">{db.shifts.find((s) => s.id === e.shiftId)?.label} · {CATEGORY_LABEL[e.category]} · {e.originLabel}</div>
              {db.tasks.filter((t) => t.eventId === e.id).map((t) => <Link key={t.id} to={`/tasks/${t.id}`} className="linked">Задача: {t.title} · {STATUS_LABEL[t.status]}{t.result ? ` · результат: ${t.result}` : ''}</Link>)}</li>)}</ul>
              : <Empty title="Ничего не найдено" text="Ищем по названиям событий во всех сменах." />; })()}
        </Card>
      )}
      {!mgr && <p className="muted">Подтверждать события и создавать задачи может менеджер смены или управляющая. Свои черновики — в разделе «Смена».</p>}
      <div data-demo="events-list">
        {drafts.length > 0 && (
          <Card title={`Черновики — ждут подтверждения (${drafts.length})`} extra={mgr && drafts.length > 1 ? <Btn small onClick={() => run(async () => { for (const d of drafts) await api.setEventState(actor.id, d.id, 'confirmed'); }, { success: `Подтверждено: ${drafts.length}`, event: 'event.confirmed' })}>Подтвердить все</Btn> : null}>
          {drafts.length ? <ul className="events">{drafts.map((e) => <EventCard key={e.id} e={e} />)}</ul> : <Empty title="Черновиков нет" text="Черновики появляются из заметок и событий сотрудников. В общий поток они попадают только после подтверждения." />}
        </Card>
        )}
        <Card title={`Подтверждённые (${confirmed.length})`}>
          {confirmed.length ? <ul className="events">{confirmed.map((e) => <EventCard key={e.id} e={e} />)}</ul> : <Empty title="Подтверждённых событий нет" />}
        </Card>
      </div>
      {closing && (
        <Modal title="Закрыть смену?" onClose={() => setClosing(false)} footer={<>
          <Btn kind="primary" onClick={async () => { await run(async () => { for (const d of drafts) await api.setEventState(actor.id, d.id, 'confirmed'); await api.closeShift(actor.id, shift.id); }, { success: 'Смена закрыта, открытые задачи перенесены', event: 'shift.closed' }); setClosing(false); }}>{drafts.length ? 'Подтвердить черновики и закрыть' : 'Закрыть смену'}</Btn>
          <Btn kind="ghost" onClick={() => setClosing(false)}>Отмена</Btn></>}>
          <ul className="plain">
            {drafts.length > 0 && <li className="warn">Черновиков событий: {drafts.length}. Они будут подтверждены при закрытии — лишние сначала удалите.</li>}
            <li>Непроверенных пунктов чек-листа: {unchecked}</li>
            <li>Открытых задач: {openTasks.length} — они не закроются, а перейдут в следующую смену.</li>
          </ul>
        </Modal>
      )}
    </div>
  );
}

/* ---------- Задачи ---------- */
export function TasksPage() {
  const { db, actor } = useStore();
  const { id } = useParams();
  const nav = useNavigate();
  const mgr = actor ? isManager(actor.role) || actor.role === 'owner' : false;
  const [tab, setTab] = useState<'mine' | 'all' | 'review'>(mgr ? 'all' : 'mine');
  const [creating, setCreating] = useState(false);
  const list = useMemo(() => {
    if (!db || !actor) return [];
    const ts = db.tasks.filter((t) => t.status !== 'deleted');
    if (tab === 'mine') return ts.filter((t) => t.assigneeId === actor.id || t.createdBy === actor.id);
    if (tab === 'review') return ts.filter((t) => t.status === 'done');
    return ts;
  }, [db, actor, tab]);
  if (!db || !actor) return <Skeleton lines={8} />;
  const groups: [string, typeof list][] = [
    ['Активные', list.filter((t) => ['draft', 'assigned', 'in_progress', 'returned', 'postponed'].includes(t.status))],
    ['На проверке', list.filter((t) => t.status === 'done')],
    ['Завершённые', list.filter((t) => ['verified', 'rejected'].includes(t.status))],
  ];
  return (
    <div className={`page with-drawer${id ? ' drawer-open' : ''}`}>
      <div className="main-col">
        <div className="page-head">
          <h1>{actor.role === 'owner' ? 'Решения' : 'Задачи'}</h1>
          {actor.role === 'owner' && <span className="badge">Только просмотр</span>}
          {actor.role !== 'owner' && <Btn kind="primary" data-hl="new-task" onClick={() => setCreating(true)}>Новая задача</Btn>}
        </div>
        {mgr ? <Seg label="Фильтр" value={tab} onChange={(v) => { setTab(v); if (v === 'review') setCreating(false); }} options={[...(actor.role === 'owner' ? [] : [{ v: 'mine' as const, l: 'Мои' }]), { v: 'all' as const, l: 'Все' }, { v: 'review' as const, l: actor.role === 'owner' ? 'На проверке' : 'Требует проверки' }]} /> : <p className="muted small">Ваши задачи и задачи, которые вы поставили. Поставить задачу коллеге или менеджеру может любой сотрудник.</p>}
        <div data-demo="tasks-list">
          {list.length === 0 && <Empty title="Задач нет" text={tab === 'review' ? 'Здесь появятся задачи, которые сотрудник уже сделал. Новую отсюда не создаём.' : tab === 'mine' ? 'Назначенные вам задачи появятся здесь.' : 'Создайте задачу или задачу из события.'} action={tab !== 'review' && isManager(actor.role) ? <Btn kind="primary" onClick={() => setCreating(true)}>Создать задачу</Btn> : undefined} />}
          {groups.map(([g, ts]) => ts.length > 0 && <Card key={g} title={`${g} (${ts.length})`}>{ts.map((t) => <TaskRow key={t.id} t={t} />)}</Card>)}
        </div>
      </div>
      {id && <TaskDrawer taskId={id} onClose={() => nav('/tasks')} />}
      {creating && <Modal title="Новая задача" onClose={() => setCreating(false)}><TaskForm onDone={() => setCreating(false)} /></Modal>}
    </div>
  );
}
