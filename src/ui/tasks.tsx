import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Category, Task, TaskStatus } from '../domain/types';
import { CATEGORY_LABEL, STATUS_LABEL, isManager } from '../domain/types';
import { api } from '../api';
import type { TaskAction } from '../api/RestaurantApi';
import { fmtTime, useFill, useStore, userName } from '../app/store';
import { Badge, Btn, Field, Modal } from './common';

export const statusTone = (s: TaskStatus) =>
  (({ draft: 'neutral', assigned: 'blue', in_progress: 'amber', done: 'amber', verified: 'green', returned: 'red', postponed: 'neutral', rejected: 'neutral', deleted: 'neutral' }) as const)[s];

export const isOverdue = (t: Task, nowIso: string) => !!t.dueAt && t.dueAt < nowIso && ['assigned', 'in_progress', 'postponed'].includes(t.status);

export function useNowIso() {
  const { db, ui } = useStore();
  const s = db?.shifts.find((x) => x.id === ui.viewShiftId);
  return s?.id === 's-1612' ? '2026-12-16T21:30:00+05:00' : '2026-12-17T10:15:00+05:00';
}

export function TaskRow({ t }: { t: Task }) {
  const { db } = useStore(); const nav = useNavigate(); const now = useNowIso();
  if (!db) return null;
  const ev = db.events.find((e) => e.id === t.eventId);
  const fb = db.feedback.find((f) => f.id === t.feedbackId);
  return (
    <button className="row-item" onClick={() => nav(`/tasks/${t.id}`)}>
      <div className="grow">
        <div className="row-title">{t.priority === 'high' && <Badge tone="red">Высокий</Badge>} {t.title}</div>
        <div className="row-sub">{CATEGORY_LABEL[t.category]} · {userName(db, t.assigneeId)} · срок {fmtTime(t.dueAt)}{ev ? ` · из события «${ev.title}»` : ''}{fb ? ` · из отзыва (${fb.sourceLabel})` : ''}</div>
      </div>
      <div className="row-badges">{isOverdue(t, now) && <Badge tone="red">Просрочена</Badge>}<Badge tone={statusTone(t.status)}>{STATUS_LABEL[t.status]}</Badge></div>
    </button>
  );
}

// Ответственный по умолчанию по категории — меньше полей для заполнения; менеджер может сменить
const SUGGEST: Partial<Record<Category, string>> = {
  loss_incident: 'u-artem', stock: 'u-artem', equipment: 'u-artem', guest_service: 'u-misha', shift_team: 'u-misha', training: 'u-misha', documents_costs: 'u-irina', events: 'u-irina',
};

export function TaskForm({ eventId, feedbackId, patternId, guestId, defaults, onDone }: { eventId?: string; feedbackId?: string; patternId?: string; guestId?: string; defaults?: { title?: string; category?: Category; priority?: 'high' | 'normal'; assigneeId?: string; criterion?: string }; onDone: () => void }) {
  const { db, ui, run } = useStore();
  const shift = db?.shifts.find((s) => s.id === ui.viewShiftId);
  const [title, setTitle] = useState(defaults?.title ?? '');
  const [category, setCategory] = useState<Category>(defaults?.category ?? 'other');
  const suggested = defaults?.assigneeId ?? SUGGEST[defaults?.category ?? 'other'] ?? '';
  const [assigneeId, setAssignee] = useState(suggested);
  const [dueAt, setDue] = useState(`${shift?.date ?? '2026-12-16'}T23:00`);
  const [priority, setPriority] = useState<'high' | 'normal'>(defaults?.priority ?? 'normal');
  const [criterion, setCriterion] = useState(defaults?.criterion ?? '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  useFill('task.criterion', useCallback((v: string) => setCriterion(v), []));
  if (!db) return null;
  const team = db.users.filter((u) => u.role !== 'owner');

  const submit = async () => {
    const r = await run(() => api.createTask(ui.actorId, { title, category, assigneeId: assigneeId || undefined, dueAt: dueAt ? `${dueAt}:00+05:00` : undefined, priority, criterion, eventId, feedbackId, patternId, guestId, shiftId: ui.viewShiftId }),
      { success: 'Задача создана, исполнитель получил уведомление', event: 'task.created' });
    if (r.ok) onDone(); else if (r.error?.field) setErrors({ [r.error.field]: r.error.message });
  };
  return (
    <div className="form">
      <Field label="Задача" error={errors.title}><input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Что нужно сделать" /></Field>
      <div className="grid2">
        <Field label="Категория"><select value={category} onChange={(e) => setCategory(e.target.value as Category)}>{Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Ответственный" error={errors.assigneeId} hint={assigneeId && assigneeId === suggested ? 'Предложен автоматически' : undefined}>
          <select value={assigneeId} onChange={(e) => setAssignee(e.target.value)}><option value="">— выберите —</option>{team.map((u) => <option key={u.id} value={u.id}>{u.name}, {u.roleLabel}</option>)}</select>
        </Field>
        <Field label="Срок" error={errors.dueAt}><input type="datetime-local" value={dueAt} onChange={(e) => setDue(e.target.value)} /></Field>
        <Field label="Приоритет"><select value={priority} onChange={(e) => setPriority(e.target.value as 'high' | 'normal')}><option value="normal">Обычный</option><option value="high">Высокий</option></select></Field>
      </div>
      <Field label="Критерий результата" hint="Необязательно: как поймём, что задача решена"><input value={criterion} onChange={(e) => setCriterion(e.target.value)} placeholder="Например: причина выяснена, гость проинформирован" /></Field>
      <div className="row"><Btn kind="primary" data-hl="task-create" onClick={submit}>Создать задачу</Btn><Btn kind="ghost" onClick={onDone}>Отмена</Btn></div>
    </div>
  );
}

export function TaskDrawer({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const { db, ui, actor, run } = useStore();
  const now = useNowIso();
  const [mode, setMode] = useState<null | 'complete' | 'return' | 'postpone' | 'reject' | 'delete' | 'assign'>(null);
  const [text, setText] = useState('');
  const [attach, setAttach] = useState(false);
  const [date, setDate] = useState('2026-12-17T12:00');
  const [assignee, setAssignee] = useState('');
  const [err, setErr] = useState('');
  useFill('task.result', useCallback((v: string) => { setMode('complete'); setText(v); }, []));
  useFill('task.comment', useCallback((v: string) => { setMode('return'); setText(v); }, []));
  const t = db?.tasks.find((x) => x.id === taskId);
  if (!db || !actor) return null;
  if (!t || t.status === 'deleted') return <aside className="drawer"><p>Задача не найдена или удалена.</p><Btn onClick={onClose}>Закрыть</Btn></aside>;

  const mgr = isManager(actor.role); const mine = t.assigneeId === actor.id;
  const ev = db.events.find((e) => e.id === t.eventId);
  const act = async (action: TaskAction, payload: Record<string, string | undefined> = {}, success = 'Сохранено') => {
    setErr('');
    const r = await run(() => api.transitionTask(actor.id, t.id, action, t.version, payload), { success, event: `task.${action}` });
    if (r.ok) { setMode(null); setText(''); if (action === 'delete') onClose(); } else if (r.error?.status === 422) setErr(r.error.message);
  };
  const can = {
    take: mine && ['assigned', 'returned'].includes(t.status),
    complete: mine && ['assigned', 'in_progress', 'returned'].includes(t.status),
    verify: mgr && !mine && t.status === 'done',
    ret: mgr && !mine && t.status === 'done',
    postpone: (mgr || mine) && ['assigned', 'in_progress'].includes(t.status),
    resume: (mgr || mine) && t.status === 'postponed',
    reject: ((mgr && !mine) || t.createdBy === actor.id) && ['draft', 'assigned', 'in_progress', 'postponed', 'done'].includes(t.status),
    assign: mgr && ['assigned', 'postponed', 'draft'].includes(t.status),
    del: actor.role === 'manager',
  };
  const anyAction = Object.values(can).some(Boolean);

  return (
    <aside className="drawer" aria-label="Карточка задачи">
      <div className="drawer-head">
        <Badge tone={statusTone(t.status)}>{STATUS_LABEL[t.status]}</Badge>
        {isOverdue(t, now) && <Badge tone="red">Просрочена</Badge>}
        <button className="link" onClick={onClose}>Закрыть</button>
      </div>
      <h2>{t.title}</h2>
      <div className="actions" data-demo="task-actions">
        {mine && t.status === 'done' && !can.verify && <p className="muted">Выполнено — ждёт проверки: {userName(db, t.createdBy)}.</p>}
        {!anyAction && !(mine && t.status === 'done') && <p className="muted">Изменять задачу может исполнитель, менеджер смены или управляющая.</p>}
        <div className="row wrap">
          {can.take && <Btn onClick={() => act('take', {}, 'Задача в работе')}>Взять в работу</Btn>}
          {can.complete && <Btn kind="primary" data-hl="complete" onClick={() => setMode('complete')}>Выполнено</Btn>}
          {can.verify && <Btn kind="primary" data-hl="verify" onClick={() => act('verify', {}, 'Результат проверен — цикл замкнут')}>Проверено</Btn>}
          {can.ret && <Btn onClick={() => setMode('return')}>Вернуть на доработку</Btn>}
          {can.resume && <Btn onClick={() => act('resume', {}, 'Задача возобновлена')}>Возобновить</Btn>}
          {can.assign && <Btn kind="ghost" onClick={() => setMode('assign')}>Переназначить</Btn>}
          {can.postpone && <Btn kind="ghost" onClick={() => setMode('postpone')}>Отложить</Btn>}
          {can.reject && <Btn kind="ghost" onClick={() => setMode('reject')}>{mgr && t.createdBy !== actor.id ? 'Отклонить' : 'Отменить'}</Btn>}
          {can.del && <Btn kind="ghost" onClick={() => setMode('delete')}>Удалить</Btn>}
        </div>
        {(mode === 'complete' || mode === 'return' || mode === 'reject' || mode === 'postpone') && (
          <div className="form inset">
            <Field label={mode === 'complete' ? 'Результат' : mode === 'return' ? 'Что доработать' : mode === 'reject' ? 'Причина отклонения' : 'Причина'} error={err}>
              <textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} placeholder={mode === 'complete' ? 'Что сделано и чем закончилось' : ''} />
            </Field>
            {mode === 'complete' && <label className="check"><input type="checkbox" checked={attach} onChange={(e) => setAttach(e.target.checked)} /> Прикрепить файл «фото_счёта.jpg» (демо)</label>}
            {mode === 'postpone' && <Field label="Новый срок"><input type="datetime-local" value={date} onChange={(e) => setDate(e.target.value)} /></Field>}
            <div className="row">
              <Btn kind="primary" data-hl="save-task" onClick={() => {
                if (mode === 'complete' && ['assigned', 'returned'].includes(t.status)) { const at = t; run(async () => { await api.transitionTask(actor.id, at.id, 'take', at.version); await api.transitionTask(actor.id, at.id, 'complete', at.version + 1, { result: text, attachment: attach ? 'фото_счёта.jpg' : undefined }); }, { success: 'Отправлено на проверку', event: 'task.complete' }).then((r) => { if (r.ok) { setMode(null); setText(''); } else if (r.error?.status === 422) setErr(r.error.message); }); return; }
                if (mode === 'complete') act('complete', { result: text, attachment: attach ? 'фото_счёта.jpg' : undefined }, 'Отправлено на проверку');
                if (mode === 'return') act('return', { comment: text }, 'Возвращено исполнителю');
                if (mode === 'reject') act('reject', { comment: text }, 'Задача отклонена');
                if (mode === 'postpone') act('postpone', { comment: text, dueAt: `${date}:00+05:00` }, 'Задача отложена');
              }}>Сохранить</Btn>
              <Btn kind="ghost" onClick={() => { setMode(null); setErr(''); }}>Отмена</Btn>
            </div>
          </div>
        )}
        {mode === 'assign' && (
          <div className="form inset">
            <Field label="Новый ответственный" error={err}>
              <select value={assignee} onChange={(e) => setAssignee(e.target.value)}><option value="">— выберите —</option>{db.users.filter((u) => u.role !== 'owner').map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}</select>
            </Field>
            <div className="row"><Btn kind="primary" onClick={() => act('assign', { assigneeId: assignee }, 'Ответственный изменён')}>Сохранить</Btn><Btn kind="ghost" onClick={() => setMode(null)}>Отмена</Btn></div>
          </div>
        )}
      </div>
      <dl className="props">
        <dt>Категория</dt><dd>{CATEGORY_LABEL[t.category]}</dd>
        <dt>Ответственный</dt><dd>{userName(db, t.assigneeId)}</dd>
        <dt>Срок</dt><dd>{fmtTime(t.dueAt)}{t.postponeReason ? ` (отложена: ${t.postponeReason})` : ''}</dd>
        <dt>Критерий</dt><dd>{t.criterion || '—'}</dd>
        <dt>Источник</dt><dd>{ev ? `Событие «${ev.title}» · ${ev.originLabel}` : db.feedback.find((f) => f.id === t.feedbackId) ? `Отзыв гостя · ${db.feedback.find((f) => f.id === t.feedbackId)!.sourceLabel}` : `Создана: ${userName(db, t.createdBy)}`}</dd>
        {t.result && <><dt>Результат</dt><dd className="result">{t.result}{t.attachment && <span className="attach">📎 {t.attachment}</span>}</dd></>}
      </dl>


      {mode === 'delete' && (
        <Modal title="Удалить задачу?" onClose={() => setMode(null)} footer={<><Btn kind="danger" onClick={() => act('delete', {}, 'Задача удалена, запись осталась в журнале')}>Удалить</Btn><Btn kind="ghost" onClick={() => setMode(null)}>Отмена</Btn></>}>
          <p>Задача исчезнет из списков, но останется в журнале изменений. Событие-источник не удаляется.</p>
        </Modal>
      )}

      <h4>История</h4>
      <ol className="history">
        {[...t.history].reverse().map((h, i) => <li key={i}><span className="muted">{fmtTime(h.at)} · {userName(db, h.by)}</span><b>{h.action}</b>{h.comment && <span>{h.comment}</span>}</li>)}
      </ol>
      {api.mode === 'mock' && (
        <button className="link small" onClick={() => run(() => api.simulateConflict(t.id), { refresh: false, success: 'Задачу изменили с другого устройства. Попробуйте действие — увидите конфликт.' })}>
          Смоделировать параллельное изменение (409)
        </button>
      )}
      <p className="muted small">Версия {t.version} · {ui.viewShiftId === t.shiftId ? 'текущая смена' : 'из другой смены'}</p>
    </aside>
  );
}
