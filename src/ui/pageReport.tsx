import { useCallback, useState } from 'react';
import { api } from '../api';
import { useFill, useStore, userName } from '../app/store';
import { CATEGORY_LABEL, SIGNAL_LABEL } from '../domain/types';
import { Btn, Card, Empty, Seg, Skeleton } from './common';
import { PosStrip, Src } from './context';
import { ChecklistReport } from './pageManager';
import { SHIFT_VOICE } from '../mock/seed';

const QUESTIONS: [string, string][] = [
  ['complaints', 'Были ли жалобы гостей, которых нет выше?'],
  ['equipment', 'Были ли проблемы с оборудованием?'],
  ['promises', 'Остались ли договорённости на завтра?'],
  ['wishes', 'Есть ли новые пожелания постоянных гостей?'],
];

/** Итог смены: собран из кассы, чек-листа, рабочего чата и сигналов зала. Менеджер дополняет только то, чего система не знает. */
export function ReportPage() {
  const { db, ui, actor, run } = useStore();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [text, setText] = useState<Record<string, string>>({});
  const [kudos, setKudos] = useState('');
  const [voice, setVoice] = useState('');
  useFill('report.promises', useCallback((v: string) => { setOpen((o) => ({ ...o, promises: true })); setText((t) => ({ ...t, promises: v })); }, []));
  useFill('report.kudos', useCallback((v: string) => setKudos(v), []));
  if (!db || !actor) return <Skeleton lines={8} />;
  const shift = db.shifts.find((s) => s.id === ui.viewShiftId)!;
  const ro = !(actor.role === 'manager' || actor.role === 'shiftManager') || shift.status !== 'open';
  const items = db.checklist.filter((c) => c.shiftId === shift.id);
  const evs = db.events.filter((e) => e.shiftId === shift.id && e.state !== 'dismissed');
  const chatDrafts = evs.filter((e) => e.state === 'draft');
  const confirmed = evs.filter((e) => e.state === 'confirmed' && e.category !== 'kudos');
  const kudosEv = evs.filter((e) => e.category === 'kudos');
  const answers = db.reportAnswers[shift.id] ?? {};
  const answered = QUESTIONS.filter(([k]) => answers[k]).length;
  const openTasks = db.tasks.filter((t) => ['assigned', 'in_progress', 'returned', 'postponed', 'done'].includes(t.status));
  const signals = db.signals.filter((s) => s.shiftId === shift.id);


  return (
    <div className="page">
      <h1>Итог смены · {shift.label}</h1>
      {shift.status === 'closed' ? <Card className="accent"><p>Смена передана {userName(db, shift.closedSummary?.closedBy)} в {shift.closedSummary?.closedAt.slice(11, 16)}. Ниже — что было и кто что проверил.</p></Card>
        : <p className="muted">Собрано автоматически из кассы, чек-листов, рабочего чата и зала. Добавьте своими словами или голосом то, чего система не знает.</p>}
      <PosStrip shiftId={shift.id} />
      {!ro && <Card title="Итог дня текстом или голосом" demo="report-voice">
        <textarea aria-label="Итог дня" rows={3} value={voice} onChange={(e) => setVoice(e.target.value)} placeholder="Как прошла смена: кого отметить, что сломалось, о чём договорились…" />
        <div className="row wrap">
          <Btn small data-hl="voice-dictate" onClick={() => { setVoice(''); let i = 0; const t = setInterval(() => { i += 6; setVoice(SHIFT_VOICE.slice(0, i)); if (i >= SHIFT_VOICE.length) clearInterval(t); }, 25); }}>🎤 Надиктовать</Btn>
          <Btn small kind="primary" data-hl="voice-parse" disabled={!voice.trim()} onClick={async () => { const r = await run(() => api.parseShiftVoice(actor.id, shift.id, voice.trim()), { success: 'ИИ разобрал итог на записи — проверьте ниже', event: 'voice.parsed' }); if (r.ok) setVoice(''); }}>Разобрать</Btn>
        </div>
        <p className="muted small">Прототип: голос и разбор — имитация; В рабочей версии — распознавание речи и языковая модель на сервере. В итог идёт только то, что подтвердил менеджер.</p>
      </Card>}
      <Card title="Что было за смену" demo="report-facts">
        <ul className="plain facts-list">
          <li><span>{[...new Set(items.map((c) => c.kind ?? 'open'))].map((k) => { const xs = items.filter((c) => (c.kind ?? 'open') === k); const name = k === 'open' ? 'Открытие' : k === 'close' ? 'Закрытие' : (db.checklistNames?.[k] ?? k); return `${name}: ${xs.filter((c) => c.answer).length} из ${xs.length}`; }).join(' · ')}{items.some((c) => c.answer === 'action') ? ` · нужно действие: ${items.filter((c) => c.answer === 'action').map((c) => `${c.title} (${c.comment})`).join(', ')}` : ''}</span><Src k="staff" by="чек-лист" /></li>
          {db.stopList.map((x) => <li key={x.item}><span>Стоп-лист: {x.item} с {x.since}</span><Src k="pos" /></li>)}
          {signals.map((s) => <li key={s.id}><span>Стол {s.tableId}: {SIGNAL_LABEL[s.kind].toLowerCase()}{s.action ? ` → ${s.action}` : ' — ещё не отработан'}</span><Src k="staff" by={userName(db, s.handledBy ?? s.raisedBy)} /></li>)}
          {confirmed.filter((e) => e.origin !== 'signal' && e.origin !== 'pos').map((e) => <li key={e.id}><span>{e.title}</span><span className="muted small">{CATEGORY_LABEL[e.category]} · {e.originLabel}</span></li>)}
        </ul>
      </Card>
      <ChecklistReport shiftId={shift.id} />
      <Card title={`Проверьте перед итогом${chatDrafts.length ? ` (${chatDrafts.length})` : ''}`} demo="report-chat" extra={!ro && chatDrafts.length > 1 ? <Btn small kind="primary" data-hl="report-all-ok" onClick={() => run(async () => { for (const e of chatDrafts) await api.setEventState(actor.id, e.id, 'confirmed'); }, { success: 'Всё добавлено в итог смены', event: 'event.confirmed' })}>Всё верно</Btn> : <span className="srcs"><Src k="chat" /><Src k="staff" /></span>}>
        {chatDrafts.length ? <ul className="plain">{chatDrafts.map((e) => (
          <li key={e.id} className="ev-line"><span><b>{e.title}</b> <span className="muted small">· {CATEGORY_LABEL[e.category]} · {e.originLabel}</span></span>
            {!ro && <span className="row"><Btn kind="ghost" small onClick={() => run(() => api.setEventState(actor.id, e.id, 'dismissed'), { success: 'Убрано из итога' })}>Не то</Btn>
              <Btn kind="primary" small data-hl="report-ok" onClick={() => run(() => api.setEventState(actor.id, e.id, 'confirmed'), { success: 'Добавлено в итог смены', event: 'event.confirmed' })}>Верно</Btn></span>}</li>
        ))}</ul> : <Empty title="Всё проверено" text="Сюда попадают события из рабочего чата (их разбирает ИИ) и отметки команды. В итог идёт только то, что подтвердил менеджер." />}
      </Card>
      {shift.status !== 'closed' && <>
      <Card title={`Что ещё уточнить · ${answered} из ${QUESTIONS.length}`} demo="report-questions">
        <p className="muted small">Система не ставит «всё хорошо» сама: если она чего-то не знает, она спрашивает.</p>
        {!ro && answered < QUESTIONS.length && <Btn small kind="ghost" data-hl="rest-no" onClick={() => run(async () => { for (const [k] of QUESTIONS) if (!answers[k] && !open[k]) await api.saveReportAnswer(actor.id, shift.id, k, 'нет'); })}>Остальные — нет</Btn>}
        <ul className="plain">
          {QUESTIONS.map(([k, q]) => (
            <li key={k} className="q-row" data-q={k}>
              <span className="grow">{q}{answers[k] && answers[k] !== 'нет' ? <b className="ok-line"> — {answers[k]}</b> : null}</span>
              {!ro && <Seg label={q} value={answers[k] ? (answers[k] === 'нет' ? 'no' : 'yes') : open[k] ? 'yes' : null}
                onChange={(v) => { if (v === 'no') run(() => api.saveReportAnswer(actor.id, shift.id, k, 'нет')); else setOpen({ ...open, [k]: true }); }}
                options={[{ v: 'no', l: 'Нет' }, { v: 'yes', l: 'Да' }]} />}
              {open[k] && !ro && (!answers[k] || answers[k] === 'нет') && (
                <div className="inline-form"><input aria-label={`Ответ: ${q}`} value={text[k] ?? ''} onChange={(e) => setText({ ...text, [k]: e.target.value })} placeholder="Коротко, что именно" />
                  <Btn small kind="primary" data-hl={`q-save-${k}`} onClick={async () => { const r = await run(() => api.saveReportAnswer(actor.id, shift.id, k, (text[k] ?? '').trim() || 'да')); if (r.ok) setOpen({ ...open, [k]: false }); }}>Сохранить</Btn></div>
              )}
            </li>
          ))}
        </ul>
      </Card>
      <Card title="Отметить команду" demo="report-kudos">
        {kudosEv.length > 0 && <ul className="plain">{kudosEv.map((e) => <li key={e.id}>★ {e.title}</li>)}</ul>}
        {!ro && <div className="inline-form"><input aria-label="Кого и за что отметить" value={kudos} onChange={(e) => setKudos(e.target.value)} placeholder="Например: Оля — спокойно отработала стол 7" />
          <Btn small data-hl="kudos-btn" onClick={async () => { const r = await run(() => api.createEvent(actor.id, { shiftId: shift.id, title: kudos, category: 'kudos', priority: 'normal', origin: 'manual' }), { success: 'Благодарность попадёт в передачу смены' }); if (r.ok) setKudos(''); }}>Отметить</Btn></div>}
        <p className="muted small">Сейчас похвала и разборы пишутся сообщением в общий чат. Здесь похвала остаётся в передаче смены.</p>
      </Card>
      <Card title="Передать смену" demo="close-shift">
        <p>Открытых задач: {openTasks.length} — они не закроются, а перейдут в следующую смену.</p>
        {answered < QUESTIONS.length && <p className="warn">Ответьте на {QUESTIONS.length - answered} вопрос(а) в «Что ещё уточнить».</p>}
        {chatDrafts.length > 0 && <p className="warn">Проверьте сообщения из чата: {chatDrafts.length}.</p>}
        {!ro && <Btn kind="primary" data-hl="close-shift-btn" disabled={answered < QUESTIONS.length || chatDrafts.length > 0} onClick={() => run(() => api.closeShift(actor.id, shift.id), { success: 'Смена передана: утренняя смена увидит итог', event: 'shift.closed' })}>Подтвердить и передать смену</Btn>}
      </Card>
      </>}
    </div>
  );
}
