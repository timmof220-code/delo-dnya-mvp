import { useCallback, useState } from 'react';
import type { Category, Feedback } from '../domain/types';
import { CATEGORY_LABEL, STATUS_LABEL, isManager } from '../domain/types';
import { api } from '../api';
import { fmtTime, useFill, useStore, userName } from '../app/store';
import { Badge, Btn, Card, Empty, Field, Seg, Skeleton } from './common';
import { TaskForm, statusTone } from './tasks';

// Отзывы — источник сигнала, как заметка смены: подтверждённый разбор → корректирующая задача → проверенный результат.
// Рассылок и ответов гостю здесь нет: продукт — база знаний и система действий, отправка остаётся у партнёров.

const scaleText = (f: Feedback) => (f.scale === 'stars5' ? `${'★'.repeat(f.rating)}${'☆'.repeat(5 - f.rating)} ${f.rating} из 5` : `NPS ${f.rating} из 10`);

function FeedbackCard({ f }: { f: Feedback }) {
  const { db, actor, run } = useStore();
  const [cat, setCat] = useState<Category>(f.category ?? 'guest_service');
  const [tone, setTone] = useState<'positive' | 'mixed' | 'negative'>(f.tone ?? 'mixed');
  const [taskOpen, setTaskOpen] = useState(false);
  const [visitId, setVisitId] = useState('');
  if (!db || !actor) return null;
  const mgr = isManager(actor.role);
  const tasks = db.tasks.filter((t) => t.feedbackId === f.id && t.status !== 'deleted');
  const verified = tasks.some((t) => t.status === 'verified');
  const visits = db.visits.filter((v) => v.participants.some((p) => p.guestId));
  return (
    <li className="event" data-demo={f.id === 'fb-1' ? 'feedback-demo' : undefined}>
      <div className="row between wrap">
        <span className="row wrap"><b className={f.scale === 'stars5' ? 'stars' : 'nps'}>{scaleText(f)}</b>
          {f.origin === 'demo_import' ? <Badge tone="amber">Демонстрационный импорт — не реальная интеграция</Badge> : <Badge>Записано вручную</Badge>}</span>
        <span className="muted small">{f.sourceLabel} · {fmtTime(f.occurredAt)}</span>
      </div>
      {f.text && <p className="quote">«{f.text}»</p>}
      <div className="row wrap small">
        {f.association === 'anonymous' ? <Badge>Анонимно — в карточку гостя не попадает</Badge> : <Badge tone="green">Связан с визитом</Badge>}
        {verified && <Badge tone="green">Действие проверено</Badge>}
      </div>
      {mgr && !f.interpretationConfirmed && (
        <div className="inset form">
          <span className="muted small">Предложенный разбор (пример) — проверьте и исправьте при необходимости</span>
          <div className="grid2">
            <Field label="Тема"><select value={cat} onChange={(e) => setCat(e.target.value as Category)}>{Object.entries(CATEGORY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
            <Field label="Тон"><Seg label="Тон" value={tone} onChange={setTone} options={[{ v: 'positive', l: 'Хороший' }, { v: 'mixed', l: 'Смешанный' }, { v: 'negative', l: 'Плохой' }]} /></Field>
          </div>
          <div className="row"><Btn kind="primary" small data-hl="fb-confirm" onClick={() => run(() => api.confirmFeedback(actor.id, f.id, { category: cat, tone }), { success: 'Разбор подтверждён', event: 'feedback.confirmed' })}>Подтвердить разбор</Btn></div>
        </div>
      )}
      {f.interpretationConfirmed && <p className="small muted">Разбор: {CATEGORY_LABEL[f.category ?? 'other']} · тон {{ positive: 'хороший', mixed: 'смешанный', negative: 'плохой' }[f.tone ?? 'mixed']}</p>}
      {tasks.map((t) => <p key={t.id} className="small">Задача: {t.title} · {userName(db, t.assigneeId)} · <Badge tone={statusTone(t.status)}>{STATUS_LABEL[t.status]}</Badge></p>)}
      {mgr && (
        <div className="row wrap mt">
          {f.interpretationConfirmed && <Btn kind="primary" small data-hl="fb-task" onClick={() => setTaskOpen(!taskOpen)}>{tasks.length ? 'Ещё задача' : 'Создать корректирующую задачу'}</Btn>}
          {f.association === 'anonymous' ? (
            <span className="row wrap link-visit"><select aria-label="Визит" value={visitId} onChange={(e) => setVisitId(e.target.value)} className="auto">
              <option value="">Связать с визитом…</option>{visits.map((v) => <option key={v.id} value={v.id}>Стол {v.tableId} · {v.participants[0].label} · {db.shifts.find((s) => s.id === v.shiftId)?.label}</option>)}</select>
              {visitId && <Btn small onClick={() => run(() => api.setFeedbackAssociation(actor.id, f.id, visitId), { success: 'Отзыв связан с визитом' })}>Подтвердить связь</Btn>}</span>
          ) : <button className="link small" onClick={() => run(() => api.setFeedbackAssociation(actor.id, f.id, null), { success: 'Связь снята, отзыв анонимный' })}>Снять связь</button>}
        </div>
      )}
      {taskOpen && <div className="inset"><TaskForm feedbackId={f.id} defaults={{ title: 'Разобрать сбои горячего цеха в пиковые часы', category: f.category ?? 'guest_service', priority: 'normal' }} onDone={() => setTaskOpen(false)} /></div>}
    </li>
  );
}

export function FeedbackPage() {
  const { db, actor, run } = useStore();
  const [scale, setScale] = useState<'stars5' | 'nps10'>('nps10');
  const [rating, setRating] = useState('');
  const [text, setText] = useState('');
  const [source, setSource] = useState('Устно гостю');
  const [err, setErr] = useState('');
  useFill('feedback.rating', useCallback((v: string) => { setScale('nps10'); setRating(v); }, []));
  useFill('feedback.text', useCallback((v: string) => setText(v), []));
  if (!db || !actor) return <Skeleton lines={6} />;
  const mgr = isManager(actor.role);
  return (
    <div className="page">
      <h1>Отзывы гостей</h1>
      <p className="muted">Отзыв — ещё один сигнал для действия. Звёзды 1–5 и NPS 0–10 не смешиваются. Анонимный отзыв не привязывается к гостю без явного подтверждения. Рассылок и ответов гостям здесь нет.</p>
      <Card title={`Входящие (${db.feedback.length})`} demo="feedback-list">
        {db.feedback.length ? <ul className="events">{db.feedback.map((f) => <FeedbackCard key={f.id} f={f} />)}</ul> : <Empty title="Отзывов пока нет" />}
      </Card>
      {mgr && (
        <Card title="Записать отзыв вручную" demo="feedback-form">
          <div className="form">
            <div className="grid2">
              <Field label="Шкала"><Seg label="Шкала" value={scale} onChange={(v) => { setScale(v); setRating(''); }} options={[{ v: 'nps10', l: 'NPS 0–10' }, { v: 'stars5', l: 'Звёзды 1–5' }]} /></Field>
              <Field label={scale === 'nps10' ? 'Оценка 0–10' : 'Звёзды 1–5'} error={err}><input type="number" min={scale === 'nps10' ? 0 : 1} max={scale === 'nps10' ? 10 : 5} value={rating} onChange={(e) => setRating(e.target.value)} /></Field>
            </div>
            <Field label="Что сказал гость" hint="Необязательно"><input value={text} onChange={(e) => setText(e.target.value)} /></Field>
            <Field label="Источник"><input value={source} onChange={(e) => setSource(e.target.value)} /></Field>
            <Btn data-hl="fb-save" kind="primary" onClick={async () => {
              const r = await run(() => api.createFeedback(actor.id, { scale, rating: rating === '' ? NaN : Number(rating), text, sourceLabel: source }), { success: 'Отзыв записан', event: 'feedback.created' });
              if (r.ok) { setRating(''); setText(''); setErr(''); } else if (r.error?.field) setErr(r.error.message);
            }}>Записать</Btn>
          </div>
        </Card>
      )}
    </div>
  );
}
