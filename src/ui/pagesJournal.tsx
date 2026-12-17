import { useState } from 'react';
import { isManager } from '../domain/types';
import { fmtTime, useStore, userName } from '../app/store';
import { Card, Empty, Seg, Skeleton } from './common';

// Журнал изменений: кто, что и когда сделал. Прозрачность для управляющей, а не контроль ради санкций.
const ENTITY: Record<string, string> = { task: 'Задача', event: 'Событие', shift: 'Смена', checklist: 'Чек-лист', visit: 'Визит', feedback: 'Отзыв', preference: 'Данные гостя' };

export function JournalPage() {
  const { db, actor } = useStore();
  const [f, setF] = useState<'all' | 'task' | 'event' | 'shift' | 'guest'>('all');
  if (!db || !actor) return <Skeleton lines={6} />;
  if (!isManager(actor.role) && actor.role !== 'owner') return <div className="page"><h1>Журнал изменений</h1><Empty title="Доступно менеджеру и управляющей" /></div>;
  const rows = db.audit.filter((a) => f === 'all' || (f === 'guest' ? ['visit', 'preference', 'feedback'].includes(a.entity) : f === 'shift' ? ['shift', 'checklist'].includes(a.entity) : a.entity === f));
  const title = (a: (typeof db.audit)[number]) => {
    if (a.entity === 'task') return db.tasks.find((t) => t.id === a.entityId)?.title;
    if (a.entity === 'event') return a.entityId.split(',').map((id) => db.events.find((e) => e.id === id)?.title).filter(Boolean).join('; ');
    if (a.entity === 'shift') return db.shifts.find((s) => s.id === a.entityId)?.label;
    if (a.entity === 'checklist') return db.checklist.find((c) => c.id === a.entityId)?.title;
    if (a.entity === 'visit') { const v = db.visits.find((x) => x.id === a.entityId); return v ? `Стол ${v.tableId}` : undefined; }
    return undefined; // содержимое данных гостя в журнал не пишется
  };
  return (
    <div className="page">
      <h1>Журнал изменений</h1>
      <p className="muted">Кто, что и когда изменил. Помогает разобраться в ситуации без переспросов. Содержимое удалённых данных гостя здесь не хранится.</p>
      <Seg label="Фильтр журнала" value={f} onChange={setF} options={[{ v: 'all', l: 'Все' }, { v: 'task', l: 'Задачи' }, { v: 'event', l: 'События' }, { v: 'shift', l: 'Смены' }, { v: 'guest', l: 'Гости' }]} />
      <Card>
        {rows.length ? (
          <div className="scroll"><table className="journal"><thead><tr><th>Когда</th><th>Кто</th><th>Что</th><th>Объект</th></tr></thead>
            <tbody>{rows.slice(0, 200).map((a, i) => <tr key={i}><td>{fmtTime(a.at)}</td><td>{userName(db, a.actorId)}</td><td>{a.action}</td><td>{ENTITY[a.entity] ?? a.entity}{title(a) ? `: ${title(a)}` : ''}</td></tr>)}</tbody></table></div>
        ) : <Empty title="Записей пока нет" text="Действия команды появятся здесь после первых изменений." />}
      </Card>
    </div>
  );
}
