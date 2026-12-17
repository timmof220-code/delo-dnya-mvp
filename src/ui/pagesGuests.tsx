import { useCallback, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useView } from '../app/view';
import type { Guest, Participant, Visit, VisitSummary } from '../domain/types';
import { TaskForm } from './tasks';
import { api } from '../api';
import { fmtTime, useFill, useStore } from '../app/store';
const fmtDate = (at: string) => fmtTime(at);
import { Badge, Btn, Card, Empty, Field, Seg, Skeleton } from './common';
import { Fact, GuestCard, Src } from './context';
import { SIGNAL_LABEL } from '../domain/types';

const sumOrder = (db: { menu: { name: string; price?: number }[] }, order: { name: string; qty: number }[]) => order.reduce((n, o) => n + (db.menu.find((m) => m.name === o.name)?.price ?? 0) * o.qty, 0);
const CHECKOUT_VOICE = (names: string[]) => { const [a, b] = names.map((n) => n.split(' ')[0]); return `${a ?? 'Гость'} любит десерт дня, сегодня снова взяла его на двоих.${b ? ` ${b} предпочитает сухое белое. ${b}: у двери было холодно — в следующий раз посадить подальше от входа.` : ''}`; };

function OpenVisitForm({ tableId, bookingId, defaultGuestId, persons, companions: names }: { tableId: number; bookingId?: string; defaultGuestId?: string; persons?: number; companions?: string[] }) {
  const { db, ui, actor, run } = useStore();
  const booked = db?.guests.find((g) => g.id === defaultGuestId);
  const [search, setSearch] = useState(!booked);
  const [q, setQ] = useState('');
  const [guestId, setGuestId] = useState<string | undefined>(booked?.id);
  const count = Math.max(0, (persons ?? 1) - 1);
  const [comp, setComp] = useState<string[]>(() => Array.from({ length: count }, (_, i) => names?.[i] ?? ''));
  const [bind, setBind] = useState<(string | undefined)[]>([]);
  useFill('guest.search', useCallback((v: string) => { setSearch(true); setQ(v); }, []));
  if (!db || !actor) return null;
  const norm = q.trim().toLowerCase();
  const digits = norm.replace(/\D/g, '');
  const matches = norm.length >= 2 ? db.guests.filter((g) => g.status === 'known' && (g.displayName.toLowerCase().includes(norm) || (digits.length >= 2 && (g.phone ?? '').replace(/\D/g, '').endsWith(digits)))) : [];
  const open = () => run(() => api.openVisit(actor.id, { shiftId: ui.viewShiftId, tableId, bookingId, guestId: guestId!, companions: comp.length, companionNames: comp, companionGuestIds: bind }), { success: `Стол ${tableId}: визит открыт`, event: 'visit.opened' });
  const main = db.guests.find((g) => g.id === guestId);
  const suggest = (name: string) => { const n = name.trim().toLowerCase(); if (n.length < 2) return undefined; const rel = main?.relations?.find((r) => r.guestId && r.name.toLowerCase().startsWith(n)); const g = rel ? db.guests.find((x) => x.id === rel.guestId) : db.guests.find((x) => x.status === 'known' && x.displayName.toLowerCase() === n); return g && g.id !== guestId ? { g, rel } : undefined; };
  return (
    <div className="form" data-demo="open-visit">
      {booked && !search ? (
        <p className="match-ok">✓ Гость найден по телефону из брони ({booked.phone?.slice(-5)}) — это {booked.displayName}, не однофамилица.</p>
      ) : (
        <>
          <Field label="Найти гостя" hint="Имя или последние цифры телефона. Одинаковые имена не объединяем — выберите нужного.">
            <input value={q} onChange={(e) => { setQ(e.target.value); setGuestId(undefined); }} placeholder="Например: 4107 или Марина" />
          </Field>
          {matches.length > 1 && <p className="warn">Найдено {matches.length}: уточните по телефону.</p>}
          {matches.length > 0 && <ul className="pick">{matches.map((g) => (
            <li key={g.id}><label className={`pick-item${guestId === g.id ? ' on' : ''}`}>
              <input type="radio" name={`g-${tableId}`} checked={guestId === g.id} onChange={() => setGuestId(g.id)} />
              <span><b>{g.displayName}</b> <span className="muted small">{g.phone} · {g.visitsCount ?? 0} виз.</span></span>
            </label></li>))}</ul>}
          <button className="link small" onClick={async () => { const r = await run(() => api.createTemporaryGuest(actor.id, q.trim() ? `${q.trim()} (без карточки)` : `Гость стола ${tableId}`), { success: 'Записали без карточки' }); if (r.ok) setGuestId(r.value as string); }}>Гость не хочет называться — без карточки</button>
        </>
      )}
      {comp.length > 0 && <div className="comp"><span className="field-label">Вместе с гостем</span>{comp.map((c, i) => { const s = suggest(c); return (
        <div key={i} className="comp-row"><input aria-label={`Гость ${i + 2}`} value={c} placeholder={`Гость ${i + 2}, имя по желанию`} onChange={(e) => { setComp(comp.map((x, k) => (k === i ? e.target.value : x))); setBind(bind.map((x, k) => (k === i ? undefined : x))); }} />
          {s && (bind[i] === s.g.id ? <span className="small ok-line">✓ Карточка {s.g.displayName} {s.g.phone?.slice(-5)} привязана</span>
            : <button type="button" className="link small" data-hl={`bind-${i}`} onClick={() => { const b = [...bind]; b[i] = s.g.id; setBind(b); }}>Это {s.g.displayName} {s.g.phone?.slice(-5)}{s.rel ? ` (${s.rel.kind})` : ''}? Привязать карточку</button>)}</div>); })}</div>}
      <div className="row wrap"><Btn kind="primary" disabled={!guestId} data-hl="open-visit-btn" onClick={open}>Гости пришли — открыть стол</Btn>
        {booked && !search && <button className="link small" onClick={() => { setSearch(true); setGuestId(undefined); }}>Пришёл другой гость</button>}</div>
    </div>
  );
}

/** Позиции меню: частые (их выбирает менеджер) — одним нажатием; остальные — поиском. Стоп-лист не даёт выбрать. */
function MenuPicker({ visit, p }: { visit: Visit; p: Participant }) {
  const { db, actor, run } = useStore();
  const [q, setQ] = useState('');
  const [err, setErr] = useState('');
  if (!db || !actor) return null;
  const stop = (n: string) => db.stopList.find((x) => x.item === n);
  const add = async (name: string) => { const r = await run(() => api.addOrderItem(actor.id, visit.id, p.id, { name, qty: 1, wish: '' }), { event: 'order.added' }); if (r.ok) { setQ(''); setErr(''); } else if (r.error?.field) setErr(r.error.message); };
  const found = q.trim().length >= 2 ? db.menu.filter((m) => m.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 5) : [];
  return (
    <div className="picker">
      <div className="chips" aria-label="Частые позиции — список ведёт управляющая">{db.menu.filter((m) => m.top).map((m) => <button key={m.name} type="button" className={`chip${m.tag ? ` tag-${m.tag}` : ''}`} title={`${m.desc ?? ''}${m.kcal ? ` · ${m.kcal} ккал` : ''}${m.allergens ? ` · аллергены: ${m.allergens}` : ''}`} data-hl={`add-${p.label}-${m.name}`} onClick={() => add(m.name)}>+ {m.name}{m.price ? <span className="chip-price"> {m.price} ₽</span> : null}</button>)}</div>
      <input aria-label={`Найти в меню для ${p.label}`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Найти в меню" />
      {found.length > 0 && <ul className="found">{found.map((m) => { const st = stop(m.name); return (
        <li key={m.name}><button type="button" disabled={!!st} onClick={() => add(m.name)}><span><b>{m.name}</b>{m.price ? ` · ${m.price} ₽` : ''}{st ? <span className="stop-tag">в стопе · замена: {st.replacement}</span> : null}<span className="muted small found-desc">{m.desc}{m.kcal ? ` · ${m.kcal} ккал, Б/Ж/У ${m.p}/${m.f}/${m.c}` : ''}{m.allergens ? ` · аллергены: ${m.allergens}` : ''}{m.pair ? ` · пара: ${m.pair}` : ''}</span></span></button></li>); })}</ul>}
      {err && <p className="field-msg">{err}</p>}
    </div>
  );
}

function ParticipantCard({ visit, p, index }: { visit: Visit; p: Participant; index: number }) {
  const { db, actor } = useStore();
  const [expanded, setExpanded] = useState(false);
  void index;
  if (!db || !actor) return null;
  const guest = db.guests.find((g) => g.id === p.guestId);
  const known = guest?.status === 'known';
  const canWrite = actor.role !== 'owner';
  const open = visit.status === 'open';
  const allergy = known ? db.preferences.filter((x) => x.guestId === guest!.id && x.kind === 'allergy') : [];
  return (
    <div className={`participant${expanded ? ' open' : ''}`} data-p={p.label}>
      <button type="button" className="p-head" onClick={() => setExpanded(!expanded)} aria-expanded={expanded}>
        <span className="p-line"><b>{p.label}</b>{known && guest?.phone && <span className="muted small">{guest.phone}</span>}
          {known && guest?.regular && <span className="pill pill-green">постоянный</span>}
          {allergy.map((x) => <span key={x.id} className="pill pill-red">⚠ {x.text.replace('Аллергия: ', '')}</span>)}
          {!known && <span className="muted small">без карточки</span>}</span>
        {p.order.length > 0 && <span className="muted small p-order">Заказ: {p.order.map((o) => o.name).join(', ')} · <b>{sumOrder(db, p.order)} ₽</b></span>}
        <span aria-hidden className="chev">{expanded ? '▾' : '▸'}</span>
      </button>
      {expanded && <>
        {guest && known && <GuestCard guest={guest} compact />}
        {p.order.length > 0 && <ul className="order">{p.order.map((o) => { const m = db.menu.find((x) => x.name === o.name); return <li key={o.id}><span>{o.name} ×{o.qty}{m?.kcal ? <span className="muted small"> · {m.kcal} ккал{m.pair ? ` · к нему: ${m.pair}` : ''}</span> : null}</span><b>{(m?.price ?? 0) * o.qty} ₽</b></li>; })}</ul>}
        {open && canWrite && <MenuPicker visit={visit} p={p} />}
      </>}
    </div>
  );
}

/** Расчёт: итог по всем гостям стола одним экраном и закрытие стола одним действием. */
function Checkout({ visit, onCancel }: { visit: Visit; onCancel: () => void }) {
  const { db, actor, run } = useStore();
  const [rows, setRows] = useState(() => visit.participants.map((p) => ({ id: p.id, liked: (p.summary?.liked ?? 'yes') as VisitSummary['liked'], note: '', remember: '' })));
  const [err, setErr] = useState('');
  const setRow = useCallback((i: number, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x))), []);
  useFill('checkout.0', useCallback((v: string) => setRow(0, { remember: v }), [setRow]));
  useFill('checkout.1', useCallback((v: string) => setRow(1, { remember: v }), [setRow]));
  const [voice, setVoice] = useState(''); const [parsed, setParsed] = useState(false);
  if (!db || !actor) return null;
  const dictate = () => { let i = 0; const t = CHECKOUT_VOICE(visit.participants.map((p) => p.label)); const tick = () => { i += 6; setVoice(t.slice(0, i)); if (i < t.length) setTimeout(tick, 16); }; tick(); };
  const distribute = () => {
    const sentences = voice.split(/(?<=[.!?])\s+/).filter(Boolean);
    setRows((r) => r.map((row, k) => {
      const p = visit.participants[k]; const stem = p.label.split(' ')[0].toLowerCase().slice(0, 4);
      const mine = sentences.filter((s) => s.toLowerCase().includes(stem));
      const bad = mine.filter((s) => /не понрав|холодн|долго|пересол|замечан|жалов/i.test(s));
      const good = mine.filter((s) => !bad.includes(s)).map((s) => s.replace(new RegExp(`^${stem}[а-яё]*[:,]?\\s*`, 'i'), '').replace(/\.$/, ''));
      return mine.length ? { ...row, liked: bad.length ? 'partly' : row.liked, note: bad.join(' ') || row.note, remember: good.join('; ') || row.remember } : row;
    }));
    setParsed(true);
  };
  const total = visit.participants.reduce((n, p) => n + sumOrder(db, p.order), 0);
  const save = async () => {
    const r = await run(async () => {
      for (const [i, p] of visit.participants.entries()) {
        const row = rows[i]; const g = db.guests.find((x) => x.id === p.guestId); const known = g?.status === 'known';
        await api.saveParticipantSummary(actor.id, visit.id, p.id, { drinks: 'unknown', liked: row.liked, note: row.note.trim() }, known ? { permanentText: row.remember } : { visitNote: row.remember });
      }
      await api.closeVisit(actor.id, visit.id);
    }, { success: 'Итог сохранён, стол свободен', event: 'visit.checkout' });
    if (!r.ok && r.error) setErr(r.error.message);
  };
  return (
    <div className="checkout" data-demo="checkout">
      <h3>Расчёт · стол {visit.tableId}</h3>
      <p className="co-total">Сумма стола: <b>{total.toLocaleString('ru-RU')} ₽</b> <span className="muted small">· {visit.participants.map((p) => `${p.label} ${sumOrder(db, p.order)} ₽`).join(' · ')} · оплата — на кассе</span></p>
      <div className="co-voice" data-demo="checkout-voice">
        <span className="field-label">Коротко о гостях — текстом или голосом, ИИ разнесёт по полям</span>
        <textarea aria-label="Комментарий о гостях" rows={3} value={voice} onChange={(e) => { setVoice(e.target.value); setParsed(false); }} placeholder="Например: «Марине понравилась утка, хочет столик у окна. Алине было холодно у двери»" />
        <div className="row wrap"><Btn small data-hl="co-dictate" onClick={dictate}>🎤 Надиктовать</Btn><Btn small kind="primary" data-hl="co-distribute" disabled={!voice.trim()} onClick={distribute}>✦ Разнести по гостям</Btn>{parsed && <span className="small ok-line">✓ Разнесено — проверьте поля ниже</span>}</div>
      </div>
      <p className="muted small">Пустые поля можно пропустить.</p>
      {visit.participants.map((p, i) => {
        const g = db.guests.find((x) => x.id === p.guestId); const known = g?.status === 'known'; const row = rows[i];
        return (
          <div key={p.id} className="co-row" data-co={p.label}>
            <div className="co-head"><b>{p.label}</b><span className="muted small">{known ? 'в карточку гостя' : 'гостя нет в базе'}</span></div>
            <Seg label={`Понравилось — ${p.label}`} value={row.liked} onChange={(v) => setRow(i, { liked: v })} options={[{ v: 'yes', l: 'Понравилось' }, { v: 'partly', l: 'Замечание' }, { v: 'no', l: 'Нет' }]} />
            {row.liked !== 'yes' && <input aria-label={`Что не так — ${p.label}`} value={row.note} onChange={(e) => setRow(i, { note: e.target.value })} placeholder="Что именно — чтобы исправить" />}
            <input aria-label={`Запомнить — ${p.label}`} value={row.remember} onChange={(e) => setRow(i, { remember: e.target.value })}
              placeholder={known ? 'Что запомнить на следующий раз (со слов гостя)' : 'Заметка об этом визите'} />
          </div>
        );
      })}
      {err && <p className="field-msg">{err}</p>}
      <div className="row wrap"><Btn kind="primary" data-hl="checkout-save" onClick={save}>Сохранить и закрыть стол</Btn><Btn kind="ghost" onClick={onCancel}>Назад к заказу</Btn></div>
    </div>
  );
}

function SignalRow({ visit }: { visit: Visit }) {
  const { db, actor, run } = useStore();
  if (!db || !actor || actor.role === 'owner' || actor.role === 'manager' || actor.role === 'shiftManager') return null;
  const open = db.signals.find((x) => x.tableId === visit.tableId && x.shiftId === visit.shiftId && x.state === 'open');
  const done = db.signals.filter((x) => x.tableId === visit.tableId && x.shiftId === visit.shiftId && x.state === 'handled');
  return (
    <div className="signal-row" data-demo="signal">
      {open ? <p className="sig-sent">Менеджер получил сигнал «{SIGNAL_LABEL[open.kind]}» и подойдёт к столу.</p> : (
        <div className="signal-row" role="group" aria-label="Позвать менеджера"><span className="small signal-k">Позвать менеджера</span>{(['wait', 'unhappy'] as const).map((k) => <Btn key={k} small data-hl={`signal-${k}`} onClick={() => run(() => api.raiseSignal(actor.id, { shiftId: visit.shiftId, tableId: visit.tableId, kind: k, note: '' }), { success: 'Менеджер получил сигнал', event: 'signal.raised' })}>{SIGNAL_LABEL[k]}</Btn>)}</div>
      )}
      {done.map((x) => <p key={x.id} className="small ok-line">✓ Менеджер: {x.action}</p>)}
    </div>
  );
}

/** Добавить гостя к столу: найти в базе по имени или телефону, завести карточку или без карточки. */
function AddGuest({ visit }: { visit: Visit }) {
  const { db, actor, run } = useStore();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState(''); const [phone, setPhone] = useState(''); const [consent, setConsent] = useState(true); const [err, setErr] = useState('');
  if (!db || !actor) return null;
  const norm = q.trim().toLowerCase(); const digits = norm.replace(/\D/g, '');
  const found = norm.length >= 2 ? db.guests.filter((g) => g.status === 'known' && !visit.participants.some((p) => p.guestId === g.id) && (g.displayName.toLowerCase().includes(norm) || (digits.length >= 2 && (g.phone ?? '').replace(/\D/g, '').endsWith(digits)))) : [];
  const done = () => { setOpen(false); setQ(''); setCreating(false); setName(''); setPhone(''); setErr(''); };
  if (!open) return <button className="link small" data-hl="add-guest" onClick={() => setOpen(true)}>+ Гость за столом</button>;
  return (
    <div className="inset add-guest">
      <input aria-label="Найти гостя в базе" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Имя или последние цифры телефона" />
      {found.length > 0 && <ul className="pick">{found.map((g) => <li key={g.id}><button className="pick-item" onClick={async () => { const r = await run(() => api.addParticipant(actor.id, visit.id, '', g.id), { success: `${g.displayName} за столом` }); if (r.ok) done(); }}><b>{g.displayName}</b> <span className="muted small">{g.phone} · {g.visitsCount} виз.</span></button></li>)}</ul>}
      {!creating ? <div className="row wrap">
        <Btn small onClick={() => setCreating(true)}>Новая карточка</Btn>
        <Btn small kind="ghost" onClick={async () => { const r = await run(() => api.addParticipant(actor.id, visit.id, q.trim() || `Гость ${visit.participants.length + 1}`), { success: 'Гость добавлен' }); if (r.ok) done(); }}>Без карточки</Btn>
        <button className="link small" onClick={done}>Отмена</button></div>
        : <div className="form">
          <input aria-label="Имя" value={name} onChange={(e) => setName(e.target.value)} placeholder="Имя" />
          <input aria-label="Телефон" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Телефон — по нему узнаем в следующий раз" inputMode="tel" />
          <label className="check small"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> Гость согласен, чтобы ресторан его помнил и мог написать</label>
          {err && <p className="field-msg">{err}</p>}
          <div className="row wrap"><Btn small kind="primary" onClick={async () => { const r = await run(() => api.createGuest(actor.id, { name, phone, consent }), { event: 'guest.created' }); if (!r.ok) { setErr(r.error?.message ?? ''); return; } const r2 = await run(() => api.addParticipant(actor.id, visit.id, '', r.value as string), { success: 'Карточка создана, гость за столом' }); if (r2.ok) done(); }}>Создать и добавить</Btn>
            <button className="link small" onClick={() => setCreating(false)}>Назад</button></div>
        </div>}
    </div>
  );
}

/** ИИ у стола: рекомендации по гостям стола с действием в одно касание — в заказ или поручение менеджеру. */
function TableAI({ visit }: { visit: Visit }) {
  const { db, actor, run } = useStore();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState<'offer' | 'stop' | 'talk' | 'pair' | null>(null);
  const [asked, setAsked] = useState(false);
  if (!db || !actor) return null;
  const add = (pid: string, name: string) => run(() => api.addOrderItem(actor.id, visit.id, pid, { name, qty: 1, wish: '' }), { success: `В заказ: ${name}`, event: 'order.added' });
  const booking = db.bookings.find((b) => b.id === visit.bookingId);
  const recs = visit.participants.flatMap((p) => {
    const g = db.guests.find((x) => x.id === p.guestId && x.status === 'known');
    if (!g) return [];
    const prefs = db.preferences.filter((x) => x.guestId === g.id);
    const out: { pid: string; who: string; item: string; why: string }[] = [];
    const sober = prefs.some((x) => /без алкоголя/i.test(x.text));
    const morse = prefs.find((x) => /морс/i.test(x.text));
    if (morse) out.push({ pid: p.id, who: p.label, item: 'Морс облепиховый', why: `${morse.text.toLowerCase()} (${morse.authorName})` });
    const hit = [...db.menu].reverse().find((m) => m.tag === 'hit' && !p.order.some((o) => o.name === m.name) && !(g.usual ?? []).includes(m.name) && !/орех/i.test(`${m.name} ${m.allergens ?? ''}`) && !(sober && m.group === 'Вино'));
    if (hit) out.push({ pid: p.id, who: p.label, item: hit.name, why: 'хит дня, без орехов' });
    (g.usual ?? []).filter((u) => { const item = db.menu.find((m) => m.name === u); return !!item && !db.stopList.some((s) => s.item === u) && !(sober && item.group === 'Вино'); }).slice(0, 1).forEach((u) => out.push({ pid: p.id, who: p.label, item: u, why: 'обычно берёт' }));
    return out;
  });
  return (
    <div className="table-ai" data-demo="table-ai">
      <button className="ai-toggle" data-hl="table-ai" onClick={() => setOpen(!open)} aria-expanded={open}>✦ Спросить ИИ про стол {open ? '▾' : '▸'}</button>
      {open && <div className="ai-body">
        <div className="chips">
          <button className={`chip${q === 'offer' ? ' on' : ''}`} data-hl="ai-offer" onClick={() => setQ('offer')}>Что предложить гостям?</button>
          <button className={`chip${q === 'stop' ? ' on' : ''}`} onClick={() => setQ('stop')}>Что в стопе и чем заменить?</button>
          <button className={`chip${q === 'pair' ? ' on' : ''}`} data-hl="ai-pair" onClick={() => setQ('pair')}>Что к блюдам из вина?</button>
          <button className={`chip${q === 'talk' ? ' on' : ''}`} onClick={() => setQ('talk')}>С чего начать разговор?</button>
        </div>
        {q === 'offer' && <ul className="ai-recs">{recs.length ? recs.map((r) => (
          <li key={r.pid + r.item}><span><b>{r.who}:</b> {r.item} <span className="muted small">— {r.why}</span></span>
            <Btn small data-hl={`ai-add-${r.who}-${r.item}`} onClick={() => add(r.pid, r.item)}>+ в заказ</Btn></li>)) : <li className="muted">Гостей из базы за столом нет — предложите хиты дня.</li>}</ul>}
        {q === 'pair' && <ul className="ai-recs">{visit.participants.flatMap((p) => p.order.map((o) => ({ p, m: db.menu.find((x) => x.name === o.name) }))).filter((x) => x.m?.pair && x.m.group !== 'Вино' && !db.preferences.some((pr) => pr.guestId === x.p.guestId && /без алкоголя/i.test(pr.text))).map(({ p, m }) => { const wine = db.menu.find((x) => m!.pair!.startsWith(x.name) && !db.stopList.some((s) => s.item === x.name)); const stopped = db.stopList.find((s) => m!.pair!.startsWith(s.item)); return (
          <li key={p.id + m!.name}><span><b>{p.label}:</b> к «{m!.name}» — {stopped ? `${stopped.item} в стопе, предложите ${stopped.replacement.toLowerCase()}` : m!.pair}</span>{wine && <Btn small onClick={() => add(p.id, wine.name)}>+ в заказ</Btn>}</li>); })}
          {!visit.participants.some((p) => p.order.some((o) => db.menu.find((x) => x.name === o.name)?.pair)) && <li className="muted">Добавьте блюда в заказ — подскажу пару из винной карты.</li>}</ul>}
        {q === 'stop' && <ul className="ai-recs">{db.stopList.map((s) => <li key={s.item}><span><b>{s.item}</b> в стопе с {s.since} → предложите {s.replacement.toLowerCase()}</span></li>)}</ul>}
        {q === 'talk' && <ul className="ai-recs">
          {booking?.occasion && <li><span>Поздравьте: у гостей {booking.occasion}.</span>
            {asked ? <span className="ok-line small">✓ менеджер получил задачу</span> : <Btn small onClick={async () => { const r = await run(() => api.createTask(actor.id, { title: `Стол ${visit.tableId}: ${booking.occasion} — комплимент от ресторана`, category: 'guest_service', assigneeId: 'u-misha', dueAt: '2026-12-16T21:00:00+05:00', priority: 'normal', criterion: 'Комплимент вынесен до десерта', shiftId: visit.shiftId }), { success: 'Менеджер получил задачу' }); if (r.ok) setAsked(true); }}>Попросить менеджера о комплименте</Btn>}</li>}
          {visit.participants.map((p) => db.guests.find((g) => g.id === p.guestId && g.regular)).filter(Boolean).map((g) => <li key={g!.id}><span>«Рады снова видеть, {g!.displayName}!» — гость был {g!.visitsCount} раз.</span></li>)}
        </ul>}
        <p className="muted small">Прототип: рекомендации по правилам из данных гостя и меню; в рабочей версии — языковая модель на сервере.</p>
      </div>}
    </div>
  );
}

function VisitPanel({ visit }: { visit: Visit }) {
  const { db, actor } = useStore();
  const [checkout, setCheckout] = useState(false);
  if (!actor || !db) return null;
  const tip = (db.tips ?? []).find((t) => t.shiftId === visit.shiftId && t.tableId === visit.tableId && t.source === 'tips');
  if (visit.status === 'open' && checkout && actor.role !== 'owner') return <Checkout visit={visit} onCancel={() => setCheckout(false)} />;
  return (
    <div data-demo="visit-panel">
      <div className="row between wrap">
        <h3>Стол {visit.tableId} · {visit.status === 'open' ? 'гости за столом' : 'стол закрыт'}</h3>
      </div>
      {visit.status === 'open' && <SignalRow visit={visit} />}
      <div className="participants">{visit.participants.map((p, i) => <ParticipantCard key={p.id} visit={visit} p={p} index={i} />)}</div>
      {visit.status === 'open' && actor.role !== 'owner' && <>
        <AddGuest visit={visit} />
        {(actor.role === 'waiter' || actor.role === 'bartender') && <TableAI visit={visit} />}
        <div className="mt"><Btn kind="primary" data-hl="checkout-btn" onClick={() => setCheckout(true)}>Расчёт</Btn></div>
      </>}
      {visit.status === 'closed' && <div className="done-panel" data-demo="visit-done">
        <p>✓ Итог по гостям сохранён — в следующий раз команда увидит его в карточке.</p>
        {tip && <p>Чаевые со стола: <b>{tip.amount.toLocaleString('ru-RU')} ₽</b> <Src k="tips" /> — уже в «Чаевые за смену» на главной.</p>}
      </div>}
    </div>
  );
}

export function GuestsPage() {
  const { db, ui, actor, run } = useStore();
  const { mobile } = useView();
  const params = useParams();
  const navigate = useNavigate();
  const table = params.table ? Number(params.table) : null;
  const setTable = (n: number) => navigate(`/guests/${n}`);
  if (!db || !actor) return <Skeleton lines={8} />;
  const shift = db.shifts.find((s) => s.id === ui.viewShiftId)!;
  const visits = db.visits.filter((v) => v.shiftId === shift.id);
  const bookings = db.bookings.filter((b) => b.shiftId === shift.id);
  const sel = table ?? null;
  const visit = sel ? visits.filter((v) => v.tableId === sel).sort((a, b) => (a.status === 'open' ? -1 : 1) - (b.status === 'open' ? -1 : 1))[0] : undefined;
  const booking = sel ? bookings.find((b) => b.tableId === sel) : undefined;
  const bookedGuest = booking ? db.guests.find((g) => g.id === booking.guestId) : undefined;
  const acked = bookedGuest && db.hintAcks.some((h) => h.guestId === bookedGuest.id && h.userId === actor.id && h.shiftId === shift.id);
  const ro = actor.role === 'owner';

  return (
    <div className="page">
      {mobile && sel ? <Link className="back" to="/guests">‹ Все столы</Link> : <h1>{actor.role === 'manager' || actor.role === 'owner' ? 'Гости и столы' : 'Столы'} · {shift.label}</h1>}
      {mobile && !sel && <p className="muted small">Нажмите на стол: бронь, гости за столом, подсказки и заказ.</p>}
      <div className="tables-layout">
        {!(mobile && sel) && <div className="tables">
          {db.restaurant.tables.map((n) => {
            const v = visits.find((x) => x.tableId === n && x.status === 'open');
            const bk = bookings.find((x) => x.tableId === n);
            const g = bk ? db.guests.find((x) => x.id === bk.guestId) : undefined;
            const alert = db.events.some((e) => e.tableId === n && e.shiftId === shift.id && e.state !== 'dismissed' && !db.tasks.some((t) => t.eventId === e.id && t.status === 'verified'));
            const mins = v ? Math.max(0, Math.round((Date.parse(shift.id === 's-1612' ? '2026-12-16T21:30:00+05:00' : '2026-12-17T10:15:00+05:00') - Date.parse(v.createdAt)) / 60000)) : 0;
            return (
              <button key={n} data-demo={`table-${n}`} className={`table${v ? ' busy' : bk ? ' booked' : ''}${sel === n ? ' sel' : ''}`} onClick={() => setTable(n)}>
                <b>Стол {n}{alert && <span className="dot-alert" title="Есть открытое событие">!</span>}</b>
                <span>{v ? `Визит · ${v.participants.length} чел. · ${mins} мин` : bk ? `Бронь ${bk.time} · ${g?.displayName}` : 'Свободен'}</span>
              </button>
            );
          })}
        </div>}
        <div className="table-panel">
          {!sel && !mobile && <Empty title="Выберите стол" text="Брони, визиты и подсказки по гостям открываются здесь." />}
          {sel && visit && <VisitPanel visit={visit} />}
          {sel && !visit && (
            <Card title={`Стол ${sel}${booking ? ` · бронь ${booking.time} · ${booking.persons} чел.${booking.occasion ? ` · ${booking.occasion}` : ''}` : ' · свободен'}`}>
              {booking && bookedGuest && actor.role !== 'host' && (
                <div data-demo="guest-hint">
                  <GuestCard guest={bookedGuest} compact />
                  {!ro && (acked ? <Badge tone="green">Подсказка учтена</Badge> : <Btn small data-hl="ack-hint" onClick={() => run(() => api.ackGuestHint(actor.id, bookedGuest.id, shift.id), { success: 'Отмечено: подсказка учтена', event: 'hint.ack' })}>Учту при обслуживании</Btn>)}
                </div>
              )}
              {!ro && <OpenVisitForm key={sel} tableId={sel} bookingId={booking?.id} defaultGuestId={booking?.guestId} persons={booking?.persons ?? 1} companions={booking?.companions} />}
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

const LOST_BEFORE = '2026-11-16';
const isLost = (g: Guest) => !!g.regular && (g.lastVisit ?? '') < LOST_BEFORE;
const issuesOf = (g: Guest) => (g.history ?? []).filter((h) => h.issue);
const ddmm = (d?: string) => (d ? `${d.slice(8, 10)}.${d.slice(5, 7)}` : '—');

/** База гостей — отчёт: кто постоянный, кто давно не был, у кого были проблемы. Клик — профиль гостя. Без бонусов и рассылок. */
export function GuestBasePage() {
  const { db } = useStore();
  const navigate = useNavigate();
  const [filter, setFilter] = useState<'regular' | 'lost' | 'issues' | 'all'>('regular');
  if (!db) return <Skeleton lines={8} />;
  const known = db.guests.filter((g) => g.status === 'known');
  const list = known.filter((g) => (filter === 'all' ? true : filter === 'lost' ? isLost(g) : filter === 'issues' ? issuesOf(g).length > 0 : g.regular));
  const regular = known.filter((g) => g.regular);
  const back30 = regular.filter((g) => (g.lastVisit ?? '') >= LOST_BEFORE).length;
  return (
    <div className="page">
      <div className="page-head"><h1>База гостей</h1><span className="srcs"><Src k="crm" /><Src k="pos" /><Src k="staff" /></span></div>
      <div className="kpis" data-demo="guest-kpis">
        <div><b>{regular.length}</b><span>постоянных гостей</span></div>
        <div><b>{back30} из {regular.length}</b><span>были за последние 30 дней</span></div>
        <div><b>{known.filter(isLost).length}</b><span>давно не были</span></div>
        <div><b>{known.reduce((n, g) => n + issuesOf(g).length, 0)}</b><span>проблем за 30 дней</span></div>
      </div>
      <Seg label="Фильтр гостей" value={filter} onChange={setFilter} options={[{ v: 'regular', l: 'Постоянные' }, { v: 'lost', l: 'Давно не были' }, { v: 'issues', l: 'Были проблемы' }, { v: 'all', l: 'Все' }]} />
      <div className="base-table" data-demo="guest-base" role="table" aria-label="Гости">
        <div className="bt-row bt-head" role="row"><span>Гость</span><span>Визитов</span><span>Как часто</span><span>Последний</span><span>Средний чек</span><span>Проблемы</span></div>
        {list.map((g) => (
          <button key={g.id} className="bt-row" role="row" data-hl={`guest-${g.displayName}`} onClick={() => navigate(`/base/${g.id}`)}>
            <span><b>{g.displayName}</b> <span className="muted small">{g.phone}</span>{db.preferences.some((p) => p.guestId === g.id && p.kind === 'allergy') && <span className="pill pill-red">аллергия</span>}{g.relations?.some((r) => r.guestId) && <span className="muted small"> · с {g.relations.filter((r) => r.guestId).map((r) => r.name).join(', ')}</span>}</span>
            <span>{g.visitsCount ?? 0}</span>
            <span>{g.freqDays ? `раз в ${g.freqDays} дн.` : '—'}</span>
            <span className={isLost(g) ? 'warn-text' : ''}>{ddmm(g.lastVisit)}</span>
            <span>{g.avgCheck ? `${g.avgCheck.toLocaleString('ru-RU')} ₽` : '—'}</span>
            <span>{issuesOf(g).length || '—'}</span>
          </button>
        ))}
        {!list.length && (known.length ? <Empty title={filter === 'lost' ? 'Все постоянные гости были недавно' : filter === 'issues' ? 'Проблем за 30 дней не было' : 'По этому фильтру гостей нет'} action={filter !== 'all' ? <Btn small onClick={() => setFilter('all')}>Показать всех</Btn> : undefined} /> : <Empty title="Пока нет сохранённых гостей" text="Карточка появится, когда хостес или официант добавит гостя с телефоном." />)}
      </div>
      <p className="muted small">Карточки не склеиваются по имени. Приглашаем лично, своими каналами ресторана, и только с согласием гостя.</p>
    </div>
  );
}

/** Рекомендации к визиту. Задачей становится только то, что нужно сделать до прихода гостя. */
function guestRecs(g: Guest, issues: number): { text: string; task?: string; who: string; crit: string }[] {
  const out: { text: string; task?: string; who: string; crit: string }[] = [];
  if (g.birthday) out.push({ text: `День рождения ${g.birthday} — предложить забронировать стол и подготовить комплимент`, task: `${g.displayName}: день рождения ${g.birthday} — пригласить, подготовить комплимент`, who: 'u-misha', crit: 'Гостю написали или позвонили; ответ записан в карточку' });
  if (g.regular && (g.lastVisit ?? '') < '2026-11-16') out.push({ text: `Не был ${Math.round((Date.parse('2026-12-16') - Date.parse(g.lastVisit!)) / 86400000)} дней при обычной частоте раз в ${g.freqDays} — пригласить лично`, task: `Пригласить ${g.displayName} лично`, who: 'u-misha', crit: 'Гостю позвонили или написали; ответ записан в карточку' });
  if (issues > 0) out.push({ text: 'Когда придёт: менеджеру подойти в начале визита — в прошлый раз был недоволен', task: `${g.displayName}: менеджеру подойти в начале следующего визита`, who: 'u-misha', crit: 'Менеджер подошёл, отметка в истории гостя' });
  const tried = new Set((g.pastVisits ?? []).flatMap((v) => v.items.map((i) => i.replace(/ ×\d+$/, ''))));
  if (tried.size && !tried.has('Чизкейк')) out.push({ text: 'Когда придёт: предложить чизкейк, 420 ₽, без орехов — десерты берёт, этот ещё не заказывали', who: 'u-olya', crit: '' });
  return out.slice(0, 3);
}

/** Профиль гостя: аналитика визитов, что ел и когда, с кем приходит, проблемы и частота, рекомендации → задачи. */
export function GuestProfilePage() {
  const { db, actor } = useStore();
  const { id } = useParams();
  const [task, setTask] = useState<number | null>(null);
  const [period, setPeriod] = useState<'30' | '90' | 'all'>('all');
  if (!db || !actor) return <Skeleton lines={8} />;
  const g = db.guests.find((x) => x.id === id);
  if (!g) return <div className="page"><Empty title="Гость не найден" /><Link to="/base">‹ База гостей</Link></div>;
  const prefs = db.preferences.filter((p) => p.guestId === g.id);
  const issues = issuesOf(g);
  // История визитов: из карточки + визиты, закрытые в прототипе (их чек — сумма заказа этого гостя)
  const closedHere = db.visits.filter((v) => v.status === 'closed' && v.participants.some((p) => p.guestId === g.id)).map((v) => { const p = v.participants.find((x) => x.guestId === g.id)!; return { date: (v.closedAt ?? '').slice(0, 10), table: v.tableId, with: v.participants.filter((x) => x.id !== p.id).map((x) => x.label), items: p.order.map((o) => o.name), check: sumOrder(db, p.order), waiter: '—', liked: p.summary?.liked === 'unknown' ? undefined : p.summary?.liked } as NonNullable<typeof g.pastVisits>[number]; });
  const allVisits = [...closedHere, ...(g.pastVisits ?? [])].sort((a, b) => b.date.localeCompare(a.date));
  const from = period === 'all' ? '' : new Date(Date.parse('2026-12-17') - Number(period) * 86400000).toISOString().slice(0, 10);
  const pv = allVisits.filter((v) => v.date >= from);
  const total = pv.reduce((n, v) => n + v.check, 0);
  const avg = pv.length ? Math.round(total / pv.length) : 0;
  const lastVisit = allVisits[0]?.date ?? g.lastVisit;
  const lastNote = [...prefs].filter((p) => p.kind !== 'allergy').sort((a, b) => (b.updatedAt ?? '').localeCompare(a.updatedAt ?? ''))[0];
  const dishCount = new Map<string, number>();
  pv.forEach((v) => v.items.forEach((i) => { const k = i.replace(/ ×\d+$/, ''); dishCount.set(k, (dishCount.get(k) ?? 0) + 1); }));
  const dishes = [...dishCount.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);
  const months = ['2026-09', '2026-10', '2026-11', '2026-12'];
  const MN: Record<string, string> = { '09': 'сентябрь', '10': 'октябрь', '11': 'ноябрь', '12': 'декабрь' };
  const recs = guestRecs(g, issues.length + pv.filter((v) => v.liked === 'no').length);
  const canTask = actor.role !== 'owner';
  return (
    <div className="page" data-demo="guest-profile">
      <Link className="back" to="/base">‹ База гостей</Link>
      <div className="row wrap gp-head"><h1>{g.displayName}</h1><span className="muted">{g.phone}</span>{g.regular && <span className="pill pill-green">постоянный</span>}{prefs.filter((p) => p.kind === 'allergy').map((p) => <span key={p.id} className="pill pill-red">⚠ {p.text}</span>)}</div>
      <Seg label="Период" value={period} onChange={setPeriod} options={[{ v: '30', l: '30 дней' }, { v: '90', l: '90 дней' }, { v: 'all', l: 'Вся история' }]} />
      <div className="kpis">
        <div><b>{pv.length}</b><span>визитов за период</span></div>
        <div><b>{avg ? `${avg.toLocaleString('ru-RU')} ₽` : '—'}</b><span>средний чек = сумма ÷ визиты</span></div>
        <div><b>{total ? `${total.toLocaleString('ru-RU')} ₽` : '—'}</b><span>сумма за {pv.length} {pv.length % 10 === 1 && pv.length % 100 !== 11 ? 'визит' : pv.length % 10 >= 2 && pv.length % 10 <= 4 && (pv.length % 100 < 12 || pv.length % 100 > 14) ? 'визита' : 'визитов'} в карточке</span></div>
        <div><b>{g.freqDays ? `раз в ${g.freqDays} дн.` : '—'}</b><span>как часто приходит</span></div>
        <div><b>{ddmm(lastVisit)}</b><span>последний визит</span></div>
        {g.birthday && <div><b>{g.birthday}</b><span>день рождения</span></div>}
      </div>
      {isLost(g) && <p className="warn">Не был больше месяца — обычно приходил раз в {g.freqDays} дней.</p>}
      <div className="grid2 align-top">
        <Card title="✦ Рекомендации ИИ" demo="guest-recs">
          <p className="ai-brief"><b>Вывод:</b> {`${g.regular ? 'постоянный гость' : 'гость'}, ${pv.length} визитов за период${avg ? `, средний чек ${avg.toLocaleString('ru-RU')} ₽` : ''}.${prefs.some((p) => p.kind === 'allergy') ? ` ${prefs.find((p) => p.kind === 'allergy')!.text}.` : ''}${prefs.some((p) => /без алкоголя/i.test(p.text)) ? ' Без алкоголя — вино не предлагаем.' : ''}${lastNote ? ` Последняя запись команды: «${lastNote.text}».` : ''}${dishes[0] ? ` По истории заказов чаще всего: ${dishes[0][0].toLowerCase()}.` : ''}`}</p>
          {recs.length ? <ul className="ai-recs">{recs.map((r, i) => (
            <li key={r.text}><span>{r.text}</span>{canTask && r.task && (task === i ? null : <Btn small data-hl={`rec-task-${i}`} onClick={() => setTask(i)}>Поставить задачу</Btn>)}
              {r.task && task === i && <div className="inset" style={{ flexBasis: '100%' }}><TaskForm guestId={g.id} defaults={{ title: r.task, category: 'guest_service', priority: 'normal', assigneeId: r.who, criterion: r.crit }} onDone={() => setTask(null)} /></div>}</li>))}</ul>
            : <p className="muted small">Пока нечего предложить.</p>}
          <p className="muted small">Подсказка к визиту — с ценой. Задача ставится, только если нужно сделать что-то до прихода гостя.</p>
        </Card>
        <Card title="Что знаем о госте">
          <ul className="facts">{prefs.map((p) => <Fact key={p.id} p={p} />)}</ul>
          {dishes.length > 0 && <><h4>Любимые блюда</h4><ul className="bars">{dishes.map(([d, n]) => <li key={d}><span>{d}</span><i style={{ width: `${(n / pv.length) * 100}%` }} /><b>{n} из {pv.length}</b></li>)}</ul></>}
          <p className="muted small">{g.contactConsent ? 'Согласие на связь есть.' : 'Согласия на связь нет — не приглашаем и не пишем.'}</p>
        </Card>
      </div>
      <div className="grid2 align-top">
        <Card title="С кем приходит">
          {g.relations?.length ? <ul className="tree">{g.relations.map((r) => <li key={r.name}>{r.guestId ? <Link to={`/base/${r.guestId}`}><b>{r.name}</b></Link> : <b>{r.name}</b>} <span className="muted small">· {r.kind} · вместе {r.visits} виз.{r.guestId ? '' : ' · без карточки'}</span></li>)}</ul>
            : <p className="muted small">Приходит один.</p>}
          <p className="muted small">Пожелания спутников без карточки остаются в визите и не смешиваются с карточкой гостя.</p>
        </Card>
        <Card title={`Проблемы · ${issues.length + pv.filter((v) => v.liked && v.liked !== 'yes').length}`}>
          <ul className="plain">{issues.map((h, i) => <li key={i}><span className="muted small">{fmtDate(h.at)}</span> {h.text} <Src k={h.source} by={h.by} /></li>)}
            {pv.filter((v) => v.liked && v.liked !== 'yes').map((v) => <li key={v.date}><span className="muted small">{ddmm(v.date)}</span> {v.liked === 'no' ? 'Не понравилось' : 'Замечание'}: {v.note}</li>)}</ul>
          {issues.length + pv.filter((v) => v.liked === 'no').length === 0 && <p className="muted small">Серьёзных проблем не было.</p>}
        </Card>
      </div>
      <Card title="Календарь визитов" demo="guest-visits">
        <div className="cal">{months.map((m) => { const vs = pv.filter((v) => v.date.startsWith(m)); return (
          <div key={m} className="cal-m"><span className="muted small">{MN[m.slice(5)]}</span><div className="cal-days">{vs.length ? vs.map((v) => <span key={v.date} className={`cal-d${v.liked === 'no' ? ' bad' : ''}`} title={v.items.join(', ')}>{Number(v.date.slice(8))}</span>) : <span className="muted small">—</span>}</div></div>); })}</div>
        <table className="metrics visits"><thead><tr><th>Дата</th><th>Стол</th><th>С кем</th><th>Что ели</th><th>Чек</th><th>Официант</th><th>Итог</th></tr></thead>
          <tbody>{pv.map((v) => <tr key={v.date}><td>{ddmm(v.date)}</td><td>{v.table}</td><td>{v.with.join(', ') || '—'}</td><td>{v.items.join(', ')}</td><td>{v.check.toLocaleString('ru-RU')} ₽</td><td>{v.waiter}</td><td>{v.liked === 'yes' ? '👍' : v.liked === 'no' ? '👎' : '±'}{v.note ? ` ${v.note}` : ''}</td></tr>)}</tbody></table>
        {!pv.length && <p className="muted small">Визитов в истории пока нет.</p>}
        <p className="muted small"><Src k="pos" /> Чеки и блюда — из кассы, оценка и заметки — из итогов визита.</p>
      </Card>
      {g.history?.length ? <Card title="Заметки команды"><ul className="plain">{g.history.map((h, i) => <li key={i} className={h.issue ? 'issue' : ''}><span className="muted small">{fmtDate(h.at)}</span> {h.text} <Src k={h.source} by={h.by} /></li>)}</ul></Card> : null}
    </div>
  );
}
