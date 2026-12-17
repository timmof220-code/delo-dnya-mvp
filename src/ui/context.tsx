import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { Guest, Pattern, Preference, Signal, SourceKind } from '../domain/types';
import { SIGNAL_LABEL, SOURCE_LABEL } from '../domain/types';
import { api } from '../api';
import { fmtTime, useFill, useStore, userName } from '../app/store';
import { Btn, Card } from './common';
import { TaskForm } from './tasks';

/** Метка «откуда мы это знаем». Внешние источники в прототипе — пример без интеграции. */
export function Src({ k, by }: { k: SourceKind; by?: string }) {
  const demo = k !== 'staff';
  return <span className={`src src-${k}`} title={demo ? 'Демонстрационные данные: интеграция не подключена' : undefined}>{SOURCE_LABEL[k]}{by ? ` · ${by}` : ''}{demo ? ' · пример' : ''}</span>;
}

const rub = (n: number) => `${n.toLocaleString('ru-RU')} ₽`;

/** Подсказка официанту по правилам: из предпочтений, стоп-листа и аллергии. Не ИИ и не догадка о человеке. */
export function advice(db: NonNullable<ReturnType<typeof useStore>['db']>, g: Guest): string[] {
  const prefs = db.preferences.filter((p) => p.guestId === g.id);
  const out: string[] = [];
  const stop = db.stopList.find((s) => prefs.some((p) => p.text.toLowerCase().includes(s.item.split(',')[0].toLowerCase())) || g.usual?.some((u) => u === s.item));
  if (stop) out.push(`${stop.item.split(',')[0]} сегодня нет (стоп-лист с ${stop.since}). Предложите заранее: ${stop.replacement.toLowerCase()}.`);
  const al = prefs.find((p) => p.kind === 'allergy');
  if (al) out.push(`Аллергия: ${al.text.replace(/^Аллергия:\s*/, '')}. Предупредите кухню и примите заказ без этих блюд.`);
  if (prefs.some((p) => p.text === 'Без алкоголя')) out.push('Не предлагайте вино — начните с морса или безалкогольного коктейля.');
  return out;
}

/** Рекомендация о госте. То, что записала команда, официант может поправить со слов гостя; данные из внешних систем — только там. */
export function Fact({ p }: { p: Preference }) {
  const { actor, run } = useStore();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(p.text);
  const [err, setErr] = useState('');
  useFill(`pref.edit.${p.id}`, setText);
  const editable = !!actor && actor.role !== 'owner' && (!p.origin || p.origin === 'staff');
  const save = async (t: string | null) => {
    const r = await run(() => api.updatePreference(actor!.id, p.id, t), { success: t === null ? 'Рекомендация снята' : 'Рекомендация обновлена', event: 'pref.edit' });
    if (r.ok) { setOpen(false); setErr(''); } else if (r.error) setErr(r.error.message);
  };
  return (
    <li className={open ? 'fact-edit' : ''}>
      {!open ? <>
        <span>{p.text}</span>
        <span className="fact-meta"><Src k={p.origin ?? 'staff'} by={p.authorName} />{editable && <button className="link small" data-hl={`edit-${p.id}`} onClick={() => setOpen(true)}>Изменить</button>}</span>
      </> : <div className="form inset">
        <label className="small">Со слов гостя: что изменилось?<input value={text} onChange={(e) => setText(e.target.value)} /></label>
        {err && <p className="err small">{err}</p>}
        <div className="row wrap">
          <Btn small kind="primary" data-hl="pref-save" onClick={() => save(text)}>Сохранить</Btn>
          <Btn small kind="ghost" onClick={() => save(null)}>Больше не актуально</Btn>
          <button className="link small" onClick={() => { setText(p.text); setOpen(false); }}>Отмена</button>
        </div>
        <p className="muted small">Старая версия останется в истории гостя.</p>
      </div>}
    </li>
  );
}

/** Карточка гостя. Свёрнуто — только то, что нужно в эту минуту: кто, телефон, аллергия, одна подсказка.
 *  Развёрнуто — что помним (с источником и правкой), что обычно берёт; вся аналитика — в профиле гостя в базе. */
export function GuestCard({ guest, compact, open: startOpen }: { guest: Guest; compact?: boolean; open?: boolean }) {
  const { db, actor } = useStore();
  const [more, setMore] = useState(!!startOpen && !compact);
  if (!db) return null;
  if (guest.status === 'temporary') return <p className="muted small">Гость без карточки — подсказок нет.</p>;
  const prefs = db.preferences.filter((p) => p.guestId === guest.id);
  const allergy = prefs.filter((p) => p.kind === 'allergy');
  const rest = prefs.filter((p) => p.kind !== 'allergy');
  const tips = advice(db, guest);
  return (
    <div className="gcard" data-guest={guest.displayName}>
      <div className="gc-head">
        <b>{guest.displayName}</b>{guest.phone && <span className="muted small">{guest.phone}</span>}
        {guest.regular && <span className="pill pill-green">постоянный · {guest.visitsCount} виз.</span>}
        {allergy.map((p) => <span key={p.id} className="pill pill-red">⚠ {p.text.replace('Аллергия: ', '')}</span>)}
      </div>
      {tips.length > 0 && <p className="advice-line">{tips[0]}</p>}
      {rest.length > 0 && <p className="usual small"><span className="muted">Помним:</span> {[...rest].reverse().slice(0, 3).map((p) => p.text.toLowerCase()).join(' · ')}</p>}
      <button type="button" className="link small" data-hl={`more-${guest.displayName}`} onClick={() => setMore(!more)} aria-expanded={more}>{more ? 'Свернуть' : 'Подробнее'}</button>
      {more && (
        <div className="gc-more">
          {tips.slice(1).map((t) => <p key={t} className="advice-line">{t}</p>)}
          <ul className="facts">
            {allergy.map((p) => <Fact key={p.id} p={p} />)}
            {rest.map((p) => <Fact key={p.id} p={p} />)}
            {guest.usual?.length ? <li><span>Обычно заказывает: {guest.usual.join(', ')}</span><span className="fact-meta"><Src k="pos" /></span></li> : null}
          </ul>
          {actor && actor.role !== 'host' && <Link className="link small" data-hl={`profile-${guest.displayName}`} to={`/base/${guest.id}`}>История визитов и аналитика гостя ›</Link>}
          {!guest.contactConsent && <p className="muted small">Согласия на связь нет — не приглашаем и не пишем гостю.</p>}
        </div>
      )}
    </div>
  );
}

/** Показатели смены из кассы. В прототипе — пример. */
export function PosStrip({ shiftId }: { shiftId: string }) {
  const { db } = useStore();
  const p = db?.pos.find((x) => x.shiftId === shiftId);
  if (!db || !p) return null;
  const pct = Math.round((p.revenue / p.plan) * 100);
  return (
    <div className="pos2">
      <div><span>Выручка смены</span><b>{rub(p.revenue)}</b><em>{pct}% плана {rub(p.plan)}</em></div>
      <div><span>Гостей</span><b>{p.guests}</b><em>средний чек {rub(p.avgCheck)}</em></div>
      <p className="muted small pos-note"><Src k="pos" /> Деньги — из кассы; Servessa кассу не заменяет.</p>
    </div>
  );
}

/** Сколько раз повторилось: база за период + сегодняшние подтверждённые случаи. */
export function patternCount(db: NonNullable<ReturnType<typeof useStore>['db']>, p: Pattern) {
  if (p.id === 'pt-delay') return p.base + db.signals.filter((s) => s.kind === 'wait' && s.state === 'handled').length;
  if (p.id === 'pt-glass') return p.base + (db.events.some((e) => e.id === 'e-chat1' && e.state === 'confirmed') ? 3 : 0);
  return p.base;
}

const HERO_ART = <svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" className="art" viewBox="0 0 280 210" fill="none" stroke="#F4DFAE" strokeWidth="1.25">{[70, 74, 78, 82, 86, 90, 94, 98, 102].map((r) => <circle key={r} cx="149" cy="111" r={r} opacity=".36" />)}<path d="M92 129Q94 77 149 76Q204 77 206 129ZM81 135H217L209 142H89ZM149 76V67M143 67Q149 62 155 67ZM101 116Q109 91 135 86M192 43Q192 60 177 60Q192 60 192 76Q192 60 207 60Q192 60 192 43ZM78 119Q78 139 62 139Q78 139 78 157Q78 139 94 139Q78 139 78 119Z" strokeWidth="2" /></svg>;

/** Повторы: на главной управляющей — один приоритетный повтор акцентным блоком, остальные по раскрытию. */
export function Patterns({ hero = false }: { hero?: boolean }) {
  const { db, actor } = useStore();
  const [open, setOpen] = useState<string | null>(null);
  if (!db || !actor) return null;
  const canAct = actor.role === 'manager';
  const st = (s: string) => ({ assigned: 'назначено', in_progress: 'в работе', done: 'ждёт проверки', verified: 'проверено' } as Record<string, string>)[s] ?? s;
  const body = (p: typeof db.patterns[number], dark: boolean) => {
    const task = db.tasks.find((t) => t.patternId === p.id && t.status !== 'deleted');
    return (<>
      {task ? <Link to={`/tasks/${task.id}`} className="linked">Решение: {task.title} · {userName(db, task.assigneeId)} · {st(task.status)}</Link>
        : canAct && (open === p.id
          ? <div className="inset"><TaskForm patternId={p.id} defaults={{ title: p.suggestion, category: p.category, priority: 'normal', assigneeId: p.assigneeId }} onDone={() => setOpen(null)} /></div>
          : <div className="row wrap"><Btn kind="primary" small={!dark} data-hl={`decide-${p.id}`} onClick={() => setOpen(p.id)}>Принять решение</Btn>{dark && <Link className="link" to="/ask">Спросить ИИ</Link>}</div>)}
    </>);
  };
  const row = (p: typeof db.patterns[number]) => (
    <li key={p.id} data-demo={`pattern-${p.id}`}>
      <div className="pt-main">
        <div className="grow"><b>{p.title}</b> <span className="pt-times">{patternCount(db, p)} {p.id === 'pt-glass' ? 'бокалов' : 'раза'} {p.period.replace(/^(бокалов|раза) /, '')}</span><div className="muted small">{p.detail}</div>
          <div className="srcs">{p.sources.map((s) => <Src key={s} k={s} />)}</div></div>
      </div>
      <p className="pt-sugg">Предложение: {p.suggestion}</p>
      {body(p, false)}
    </li>
  );
  if (hero && db.patterns.length) {
    const first = db.patterns.find((p) => !db.tasks.some((t) => t.patternId === p.id && t.status !== 'deleted')) ?? db.patterns[0];
    const rest = db.patterns.filter((p) => p.id !== first.id);
    return (
      <section className="accent-block" data-demo="patterns" aria-label="Повтор, который требует решения">
        {HERO_ART}
        <span className="ab-k">✦ Повторяется в зале</span>
        <h2>{first.title}: {patternCount(db, first)} {first.id === 'pt-glass' ? 'бокалов' : 'раза'} {first.period.replace(/^(бокалов|раза) /, '')}</h2>
        <p>{first.detail}</p>
        <p className="small ab-src">Предложение: {first.suggestion}</p>
        <div data-demo={`pattern-${first.id}`}>{body(first, true)}</div>
        {rest.length > 0 && <details className="ab-more"><summary>Ещё повторы · {rest.length}</summary><ul className="patterns">{rest.map(row)}</ul></details>}
      </section>
    );
  }
  return (
    <Card title="Повторы — нужна системная мера" demo="patterns" extra={<span className="muted small">Разовые случаи решает менеджер смены в зале</span>}>
      <ul className="patterns">{db.patterns.map(row)}</ul>
    </Card>
  );
}

const ACTIONS = ['Извинились, ускорили кухню', 'Комплимент: десерт', 'Комплимент: напиток', 'Пересадили гостей'];

/** Сигналы из зала для менеджера смены: подойти сейчас и отметить, что сделали. */
export function LiveSignals() {
  const { db, actor, run } = useStore();
  const [custom, setCustom] = useState<Record<string, string>>({});
  if (!db || !actor) return null;
  const shiftSignals = db.signals;
  const open = shiftSignals.filter((s) => s.state === 'open');
  const handled = shiftSignals.filter((s) => s.state === 'handled');
  const canAct = actor.role === 'shiftManager' || actor.role === 'manager';
  const card = (s: Signal) => {
    const g = db.guests.find((x) => x.id === s.guestId);
    return (
      <li key={s.id} className="signal">
        <div className="row between wrap"><b>Стол {s.tableId} · {SIGNAL_LABEL[s.kind]}</b><span className="muted small">{userName(db, s.raisedBy)} · {fmtTime(s.raisedAt).slice(6)}</span></div>
        {s.note && <p className="small">«{s.note}»</p>}
        {g && <GuestCard guest={g} compact />}
        {canAct && <>
          <span className="muted small">Подойдите к столу и отметьте, что сделали:</span>
          <div className="chips">{ACTIONS.map((a) => <button key={a} className="chip" data-hl={`act-${a}`} onClick={() => run(() => api.handleSignal(actor.id, s.id, a), { success: 'Отмечено. Это сохранится в истории гостя и в итоге смены', event: 'signal.handled' })}>{a}</button>)}</div>
          <div className="inline-form"><input aria-label="Другое действие" placeholder="Другое" value={custom[s.id] ?? ''} onChange={(e) => setCustom({ ...custom, [s.id]: e.target.value })} />
            <Btn small onClick={() => run(() => api.handleSignal(actor.id, s.id, custom[s.id] ?? ''), { success: 'Отмечено', event: 'signal.handled' })}>Отметить</Btn></div>
        </>}
      </li>
    );
  };
  if (!open.length && !handled.length) return <section className="card live-line" data-demo="live"><span aria-hidden="true">✓</span> <b>Зал</b><span className="muted">Нет сигналов из зала</span></section>;
  return (
    <Card title={`В зале сейчас${open.length ? ` · ${open.length}` : ''}`} demo="live" className={open.length ? 'live-on' : ''}>
      {open.length ? <ul className="plain signals">{open.map(card)}</ul> : <p className="muted">Нет сигналов из зала.</p>}
      {handled.length > 0 && <><h4>Отработано за смену</h4><ul className="plain">{handled.map((s) => <li key={s.id}><b>Стол {s.tableId}</b> · {SIGNAL_LABEL[s.kind].toLowerCase()} → {s.action} <span className="muted small">· {userName(db, s.handledBy)}</span></li>)}</ul></>}
    </Card>
  );
}

/** Чаевые официанта за смену: из сервиса чаевых (пример интеграции) и наличные вручную. */
export function MyTips() {
  const { db, actor, ui, run } = useStore();
  const [amount, setAmount] = useState('');
  const [table, setTable] = useState('');
  const [err, setErr] = useState('');
  useFill('tip.amount', setAmount);
  useFill('tip.table', setTable);
  if (!db || !actor) return null;
  const mine = (db.tips ?? []).filter((t) => t.userId === actor.id && t.shiftId === ui.viewShiftId);
  const total = mine.reduce((s, t) => s + t.amount, 0);
  return (
    <section className="card tips" data-demo="tips">
      <div className="card-head"><h2>Чаевые за смену</h2><b className="tips-total">{rub(total)}</b></div>
      {mine.length > 0 && (() => { const last = mine[mine.length - 1]; return <p className="tips-last">Последние: <b>{last.tableId ? `Стол ${last.tableId}` : 'без стола'} · {rub(last.amount)}</b>{last.source === 'staff' ? ' · наличные' : ''}</p>; })()}
      <p className="muted small">По QR на чеке чаевые приходят сами <Src k="tips" /> · наличные — добавьте вручную.</p>
      {mine.length > 1 && <details className="tips-more"><summary>По столам · {mine.length}</summary>
        <ul className="tips-list">{[...mine].reverse().map((t) => <li key={t.id}><span>{t.tableId ? `Стол ${t.tableId}` : 'Без стола'}</span><b>{rub(t.amount)}</b>{t.source === 'staff' && <span className="muted small">наличные</span>}</li>)}</ul>
      </details>}
      {!mine.length && <p className="muted small">Пока нет.</p>}
      <details className="tips-more"><summary>Добавить наличные</summary>
        <div className="tips-add">
          <input aria-label="Сумма наличными, ₽" inputMode="numeric" placeholder="Сумма, ₽" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ''))} />
          <input aria-label="Стол" inputMode="numeric" placeholder="Стол" value={table} onChange={(e) => setTable(e.target.value.replace(/[^0-9]/g, ''))} />
          <Btn small data-hl="tip-add" onClick={async () => { const r = await run(() => api.addTip(actor.id, ui.viewShiftId, table ? Number(table) : undefined, Number(amount)), { success: 'Чаевые добавлены', event: 'tip.add' }); if (r.ok) { setAmount(''); setTable(''); setErr(''); } else if (r.error) setErr(r.error.message); }}>Добавить</Btn>
        </div>
        {err && <p className="err small">{err}</p>}
      </details>
    </section>
  );
}
