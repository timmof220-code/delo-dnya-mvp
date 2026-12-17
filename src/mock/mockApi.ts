import type { Db, Task, TaskStatus, User, Category, ShiftEvent } from '../domain/types';
import { isManager } from '../domain/types';
import { ApiError, type RestaurantApi, type TaskAction, type CreateTaskInput } from '../api/RestaurantApi';
import { createSeed, SCHEMA_VERSION, R, DEMO_NOTE, SHIFT_VOICE } from './seed';

const KEY = 'rta-mvp-db';
let delayRange: [number, number] = [200, 500];
/** Для модульных тестов: задержка сети мока (мс). */
export function setMockDelay(min: number, max = min) { delayRange = [min, max]; }
const delay = () => new Promise((r) => setTimeout(r, delayRange[0] + Math.random() * (delayRange[1] - delayRange[0])));
let memory: string | null = null; // запасной вариант, если localStorage недоступен

function load(): Db {
  let raw: string | null = null;
  try { raw = localStorage.getItem(KEY); } catch { raw = memory; }
  if (!raw) return createSeed();
  try {
    const db = JSON.parse(raw) as Db;
    if (db.schemaVersion !== SCHEMA_VERSION) return createSeed();
    return db;
  } catch { return createSeed(); }
}
function save(db: Db) {
  const raw = JSON.stringify(db);
  try { localStorage.setItem(KEY, raw); } catch { memory = raw; }
}

const pad = (n: number) => String(n).padStart(2, '0');
// Демонстрационные часы: время идёт от начала активной смены, по минуте на действие.
function now(db: Db): string {
  db.tick += 1;
  const open = db.shifts.find((s) => s.status === 'open') ?? db.shifts[db.shifts.length - 1];
  const base = open.id === 's-1612' ? { d: '2026-12-16', m: 21 * 60 + 30 } : { d: '2026-12-17', m: 10 * 60 + 15 };
  const total = Math.min(base.m + db.tick, 23 * 60 + 59);
  return `${base.d}T${pad(Math.floor(total / 60))}:${pad(total % 60)}:00+05:00`;
}
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8)}`;

// Таблица переходов статусов задачи (промт v2.1, п. 6.5)
export const TRANSITIONS: Record<TaskAction, { from: TaskStatus[]; to: TaskStatus }> = {
  assign: { from: ['draft', 'postponed'], to: 'assigned' },
  take: { from: ['assigned', 'returned'], to: 'in_progress' },
  complete: { from: ['in_progress'], to: 'done' },
  verify: { from: ['done'], to: 'verified' },
  return: { from: ['done'], to: 'in_progress' },
  postpone: { from: ['assigned', 'in_progress'], to: 'postponed' },
  resume: { from: ['postponed'], to: 'assigned' },
  reject: { from: ['draft', 'assigned', 'in_progress', 'postponed', 'done'], to: 'rejected' },
  delete: { from: ['draft', 'assigned', 'in_progress', 'postponed', 'done', 'verified', 'rejected', 'returned'], to: 'deleted' },
};

const ACTION_LABEL: Record<TaskAction, string> = {
  assign: 'Назначена', take: 'Взята в работу', complete: 'Выполнена', verify: 'Проверена', return: 'Возвращена на доработку',
  postpone: 'Отложена', resume: 'Возобновлена', reject: 'Отклонена', delete: 'Удалена',
};

export class MockRestaurantApi implements RestaurantApi {
  readonly mode = 'mock' as const;

  private async write<T>(fn: (db: Db) => T): Promise<T> {
    await delay();
    const db = load();
    if (db.settings.failWrites) throw new ApiError(503, 'NETWORK', 'Нет связи с сервером (симуляция сбоя). Введённые данные не потеряны — нажмите «Повторить».');
    const result = fn(db);
    save(db);
    return result;
  }
  private user(db: Db, id: string): User {
    const u = db.users.find((x) => x.id === id);
    if (!u) throw new ApiError(401, 'UNAUTHORIZED', 'Пользователь не найден');
    if (u.role === 'owner') throw new ApiError(403, 'FORBIDDEN_ROLE', 'Собственник видит сводку в режиме просмотра. Изменения вносит команда.');
    return u;
  }
  private requireManager(u: User) {
    if (!isManager(u.role)) throw new ApiError(403, 'FORBIDDEN_ROLE', 'Это может сделать менеджер смены или управляющий.');
  }
  private audit(db: Db, actorId: string, entity: string, entityId: string, action: string) {
    db.audit.unshift({ at: now(db), actorId, entity, entityId, action });
  }
  private notify(db: Db, userId: string | undefined, text: string, link: string, kind?: Db['notifications'][number]['kind']) {
    if (!userId) return;
    db.notifications.unshift({ id: uid('n'), userId, text, link, read: false, at: now(db), kind });
  }
  private base(db: Db, actorId: string, source = 'app') {
    const at = now(db);
    return { restaurantId: R, createdAt: at, createdBy: actorId, updatedAt: at, source, version: 1 };
  }

  async getSnapshot(): Promise<Db> { await delay(); return load(); }

  answerChecklist(actorId: string, itemId: string, answer: Db['checklist'][number]['answer'], comment: string) {
    return this.write((db) => {
      this.user(db, actorId);
      const item = db.checklist.find((c) => c.id === itemId);
      if (!item) throw new ApiError(404, 'NOT_FOUND', 'Пункт не найден');
      if (answer === 'action' && !comment.trim()) throw new ApiError(422, 'VALIDATION', 'Опишите, какое действие нужно', 'comment');
      item.answer = answer; item.comment = comment.trim(); item.answeredBy = actorId; item.answeredAt = now(db);
      // «Нужно действие» в чек-листе сразу становится черновиком события — не нужно писать второй раз
      if (answer === 'action' && !db.events.some((e) => e.sourceRef === itemId && e.state !== 'dismissed')) {
        const u = this.user(db, actorId);
        db.events.unshift({ ...this.base(db, actorId, 'checklist'), id: uid('ev'), shiftId: item.shiftId, title: `Чек-лист «${item.title}»: ${item.comment}`,
          category: item.title === 'Посуда' ? 'stock' : item.title === 'Оборудование' ? 'equipment' : 'shift_team', priority: 'normal', state: isManager(u.role) ? 'confirmed' : 'draft',
          origin: 'checklist', originLabel: `Чек-лист: ${u.name}`, authorId: actorId, sourceRef: itemId });
      }
      this.audit(db, actorId, 'checklist', itemId, `Ответ: ${answer ?? 'снят'}`);
    });
  }

  closeShift(actorId: string, shiftId: string) {
    return this.write((db) => {
      const u = this.user(db, actorId); this.requireManager(u);
      const s = db.shifts.find((x) => x.id === shiftId);
      if (!s || s.status !== 'open') throw new ApiError(409, 'INVALID_TRANSITION', 'Смена уже закрыта или ещё не открыта');
      const drafts = db.events.filter((e) => e.shiftId === shiftId && e.state === 'draft');
      if (drafts.length) throw new ApiError(422, 'VALIDATION', `Сначала подтвердите или удалите черновики событий: ${drafts.length}`);
      const open = db.tasks.filter((t) => t.shiftId === shiftId && ['draft', 'assigned', 'in_progress', 'postponed', 'done'].includes(t.status));
      const unchecked = db.checklist.filter((c) => c.shiftId === shiftId && c.answer === null).length;
      const at = now(db);
      s.status = 'closed'; s.closedSummary = { unchecked, carriedTaskIds: open.map((t) => t.id), closedBy: actorId, closedAt: at };
      s.version += 1; s.updatedAt = at;
      const next = db.shifts.find((x) => x.status === 'planned');
      if (next) { next.status = 'open'; open.forEach((t) => { t.history.push({ at, by: actorId, action: `Перенесена в смену «${next.label}»` }); }); }
      db.users.filter((x) => x.role === 'manager').forEach((m) => {
        this.notify(db, m.id, `Смену «${s.label}» передали в ${at.slice(11, 16)}. Открытых задач перенесено: ${open.length}`, '/', 'shift');
        this.notify(db, m.id, `Сводка за ${s.label.split(',')[0]} готова`, '/', 'summary');
      });
      this.audit(db, actorId, 'shift', shiftId, 'Смена закрыта');
    });
  }

  ackHandover(actorId: string, shiftId: string) {
    return this.write((db) => {
      this.user(db, actorId);
      const s = db.shifts.find((x) => x.id === shiftId);
      if (!s) throw new ApiError(404, 'NOT_FOUND', 'Смена не найдена');
      if (!s.handoverAcks.includes(actorId)) s.handoverAcks.push(actorId);
      this.audit(db, actorId, 'shift', shiftId, 'Передача смены принята');
    });
  }

  createEvent(actorId: string, input: { shiftId: string; title: string; category: Category; priority: 'high' | 'normal'; origin: 'manual' | 'checklist' }) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      if (!input.title.trim()) throw new ApiError(422, 'VALIDATION', 'Опишите событие хотя бы парой слов', 'title');
      const id = uid('ev');
      db.events.unshift({
        ...this.base(db, actorId), id, shiftId: input.shiftId, title: input.title.trim(), category: input.category, priority: input.priority,
        state: isManager(u.role) ? 'confirmed' : 'draft', origin: input.origin, originLabel: `${u.name}, вручную`, authorId: actorId,
      });
      this.audit(db, actorId, 'event', id, 'Событие создано');
      return id;
    });
  }

  parseNoteDemo(actorId: string, shiftId: string, text: string) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      if (!text.trim()) throw new ApiError(422, 'VALIDATION', 'Вставьте или напишите текст заметки', 'note');
      // Имитация ИИ-разбора. В продукте текст разбирает языковая модель (контракт API, п. 11):
      // делит на события, предлагает категорию, стол и гостя. Здесь распознаётся только демонстрационный текст.
      // В обоих случаях результат — черновики: в поток смены их пускает только менеджер.
      const isDemo = text.trim() === DEMO_NOTE;
      const items: Pick<ShiftEvent, 'title' | 'category' | 'priority' | 'tableId' | 'guestId'>[] = isDemo
        ? [
            // добавляются в начало списка, поэтому в ленте порядок обратный: задержка стола 7 — первой
            { title: 'Сергей спрашивал про свой рислинг', category: 'guest_service', priority: 'normal', guestId: 'g-102' },
            { title: 'Закончился рислинг', category: 'stock', priority: 'normal' },
            { title: 'Разбили три бокала у мойки', category: 'loss_incident', priority: 'normal' },
            { title: 'Задержка стола 7: долго ждали горячее', category: 'guest_service', priority: 'normal', tableId: 7 },
          ]
        : text.split(/[.!?\n]+/).map((s) => s.trim()).filter(Boolean).map((s) => ({ title: s, category: 'other' as Category, priority: 'normal' as const }));
      const ids: string[] = [];
      items.forEach((it) => {
        const id = uid('ev'); ids.push(id);
        db.events.unshift({ ...this.base(db, actorId, 'note_demo'), id, shiftId, ...it, state: 'draft', origin: 'note',
          originLabel: `Заметка: ${u.name}${isDemo ? ' · ИИ-разбор (имитация)' : ''}`, authorId: actorId });
      });
      this.notify(db, 'u-misha', `${u.name}: ${ids.length} черновика событий ждут подтверждения`, '/events');
      this.audit(db, actorId, 'event', ids.join(','), 'Заметка разобрана на черновики');
      return ids;
    });
  }

  updateEvent(actorId: string, eventId: string, patch: { title?: string; priority?: 'high' | 'normal'; category?: Category }) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      const e = db.events.find((x) => x.id === eventId);
      if (!e) throw new ApiError(404, 'NOT_FOUND', 'Событие не найдено');
      if (!isManager(u.role) && !(e.authorId === actorId && e.state === 'draft')) this.requireManager(u);
      if (patch.title !== undefined && !patch.title.trim()) throw new ApiError(422, 'VALIDATION', 'Название не может быть пустым', 'title');
      Object.assign(e, patch); e.version += 1; e.updatedAt = now(db);
      this.audit(db, actorId, 'event', eventId, 'Событие изменено');
    });
  }

  setEventState(actorId: string, eventId: string, state: 'draft' | 'confirmed' | 'dismissed') {
    return this.write((db) => {
      const u = this.user(db, actorId);
      const e = db.events.find((x) => x.id === eventId);
      if (!e) throw new ApiError(404, 'NOT_FOUND', 'Событие не найдено');
      const ownDraft = e.authorId === actorId && e.state === 'draft' && state === 'dismissed';
      const ownRestore = e.authorId === actorId && e.state === 'dismissed' && state === 'draft';
      if (!ownDraft && !ownRestore) this.requireManager(u);
      e.state = state; e.version += 1; e.updatedAt = now(db);
      this.audit(db, actorId, 'event', eventId, `Событие: ${state}`);
    });
  }

  createTask(actorId: string, input: CreateTaskInput) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      if (u.role === 'owner') throw new ApiError(403, 'FORBIDDEN', 'Собственник смотрит, но не ставит задачи');
      if (!input.title.trim()) throw new ApiError(422, 'VALIDATION', 'Сформулируйте задачу', 'title');
      if (!input.assigneeId) throw new ApiError(422, 'VALIDATION', 'Выберите ответственного', 'assigneeId');
      if (!input.dueAt) throw new ApiError(422, 'VALIDATION', 'Укажите срок', 'dueAt');
      if (input.dueAt < '2026-12-16T00:00') throw new ApiError(422, 'VALIDATION', 'Срок не может быть в прошлом', 'dueAt');
      const id = uid('t'); const at = now(db);
      const assignee = db.users.find((x) => x.id === input.assigneeId);
      const task: Task = {
        ...this.base(db, actorId), id, eventId: input.eventId, shiftId: input.shiftId, title: input.title.trim(), category: input.category,
        feedbackId: input.feedbackId, patternId: input.patternId, guestId: input.guestId, assigneeId: input.assigneeId, dueAt: input.dueAt, priority: input.priority, criterion: input.criterion.trim(), status: 'assigned',
        history: [{ at, by: actorId, action: `Создана и назначена: ${assignee?.name ?? ''}` }],
      };
      db.tasks.unshift(task);
      this.notify(db, input.assigneeId, `${u.name} назначил(а) задачу: ${task.title}`, `/tasks/${id}`);
      this.audit(db, actorId, 'task', id, 'Задача создана');
      return id;
    });
  }

  transitionTask(actorId: string, taskId: string, action: TaskAction, expectedVersion: number,
    payload: { assigneeId?: string; dueAt?: string; result?: string; comment?: string; attachment?: string } = {}) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      const t = db.tasks.find((x) => x.id === taskId);
      if (!t || t.status === 'deleted') throw new ApiError(404, 'NOT_FOUND', 'Задача не найдена');
      if (t.version !== expectedVersion) throw new ApiError(409, 'VERSION_CONFLICT', 'Задачу уже изменили. Обновите карточку и примените действие снова.');
      const rule = TRANSITIONS[action];
      if (!rule.from.includes(t.status)) throw new ApiError(409, 'INVALID_TRANSITION', `Из статуса «${t.status}» это действие недоступно`);
      const mgr = isManager(u.role); const isAssignee = t.assigneeId === actorId;
      const need = (ok: boolean, msg = 'Это может сделать менеджер смены или управляющий.') => { if (!ok) throw new ApiError(403, 'FORBIDDEN_ROLE', msg); };
      switch (action) {
        case 'assign': need(mgr); if (!payload.assigneeId) throw new ApiError(422, 'VALIDATION', 'Выберите ответственного', 'assigneeId'); t.assigneeId = payload.assigneeId; break;
        case 'take': need(isAssignee, 'Взять задачу может только назначенный исполнитель.'); break;
        case 'complete':
          need(isAssignee, 'Отметить выполнение может только исполнитель.');
          if (!payload.result?.trim()) throw new ApiError(422, 'VALIDATION', 'Опишите результат: что сделано и чем закончилось', 'result');
          t.result = payload.result.trim(); if (payload.attachment) t.attachment = payload.attachment; break;
        case 'verify': need(mgr && !isAssignee, 'Проверяет менеджер или управляющий, но не сам исполнитель.'); break;
        case 'return':
          need(mgr && !isAssignee, 'Вернуть может менеджер или управляющий.');
          if (!payload.comment?.trim()) throw new ApiError(422, 'VALIDATION', 'Напишите, что нужно доработать', 'comment'); break;
        case 'postpone':
          need(mgr || isAssignee);
          if (!payload.comment?.trim() || !payload.dueAt) throw new ApiError(422, 'VALIDATION', 'Укажите причину и новый срок', 'comment');
          t.dueAt = payload.dueAt; t.postponeReason = payload.comment.trim(); break;
        case 'resume': need(mgr || isAssignee); break;
        case 'reject': need((mgr && !isAssignee) || t.createdBy === actorId, 'Отменить задачу может тот, кто её поставил, или менеджер.'); if (!payload.comment?.trim()) throw new ApiError(422, 'VALIDATION', 'Укажите причину отклонения', 'comment'); break;
        case 'delete': need(u.role === 'manager' || (t.createdBy === actorId && t.status === 'draft'), 'Удалить задачу может управляющая.'); break;
      }
      const at = now(db);
      t.status = rule.to; t.version += 1; t.updatedAt = at;
      t.history.push({ at, by: actorId, action: ACTION_LABEL[action], comment: payload.result ?? payload.comment });
      if (action === 'complete') db.users.filter((x) => isManager(x.role) && x.id !== actorId).forEach((m) => this.notify(db, m.id, `${u.name}: задача ждёт проверки — ${t.title}`, `/tasks/${t.id}`));
      if (action === 'return') this.notify(db, t.assigneeId, `${u.name} вернул(а) на доработку: ${t.title}`, `/tasks/${t.id}`);
      if (action === 'verify') this.notify(db, t.assigneeId, `${u.name} проверил(а) результат: ${t.title}`, `/tasks/${t.id}`);
      if (action === 'assign') this.notify(db, t.assigneeId, `${u.name} назначил(а) задачу: ${t.title}`, `/tasks/${t.id}`);
      this.audit(db, actorId, 'task', taskId, ACTION_LABEL[action]);
      return t.status;
    });
  }

  async simulateConflict(taskId: string) {
    await delay();
    const db = load();
    const t = db.tasks.find((x) => x.id === taskId);
    if (!t) return;
    t.version += 1; t.updatedAt = now(db);
    t.history.push({ at: t.updatedAt, by: 'u-irina', action: 'Изменена с другого устройства (симуляция)' });
    save(db);
  }

  createGuest(actorId: string, input: { name: string; phone: string; consent: boolean }) {
    return this.write((db) => {
      this.user(db, actorId);
      if (!input.name.trim()) throw new ApiError(422, 'VALIDATION', 'Как зовут гостя?', 'name');
      const digits = input.phone.replace(/\D/g, '');
      if (digits.length < 10) throw new ApiError(422, 'VALIDATION', 'Телефон — 10–11 цифр: по нему узнаем гостя в следующий раз', 'phone');
      if (db.guests.some((g) => (g.phone ?? '').replace(/\D/g, '').endsWith(digits.slice(-4)) && g.displayName === input.name.trim())) throw new ApiError(409, 'DUPLICATE', 'Похоже, такой гость уже есть — найдите его в базе');
      const id = uid('g'); const at = now(db);
      db.guests.push({ restaurantId: R, createdAt: at, createdBy: actorId, updatedAt: at, source: 'app', version: 1, id, displayName: input.name.trim(),
        phone: `+7 9•• •••-${digits.slice(-4, -2)}-${digits.slice(-2)}`, status: 'known', contactConsent: input.consent, visitsCount: 0, history: [] });
      this.audit(db, actorId, 'guest', id, 'Карточка гостя создана');
      return id;
    });
  }

  setMenuItem(actorId: string, name: string, patch: { top?: boolean; tag?: 'starter' | 'hit' | null }) {
    return this.write((db) => {
      const u = this.user(db, actorId); if (u.role !== 'manager') throw new ApiError(403, 'FORBIDDEN', 'Подсказки залу настраивает управляющая');
      const m = db.menu.find((x) => x.name === name); if (!m) throw new ApiError(404, 'NOT_FOUND', 'Позиции нет в меню');
      if (patch.top !== undefined) m.top = patch.top;
      if (patch.tag !== undefined) { if (patch.tag) { m.tag = patch.tag; m.top = true; } else delete m.tag; }
      this.audit(db, actorId, 'menu', name, 'Подсказки залу изменены');
    });
  }

  addChecklistTemplate(actorId: string, input: { kind: string; title: string; role: Db['users'][number]['role'] }) {
    return this.write((db) => {
      const u = this.user(db, actorId); if (u.role !== 'manager') throw new ApiError(403, 'FORBIDDEN', 'Шаблоны чек-листов задаёт управляющая');
      if (!input.title.trim()) throw new ApiError(422, 'VALIDATION', 'Что нужно проверить?', 'title');
      const id = uid('tpl');
      db.checklistTemplates.push({ id, kind: input.kind, title: input.title.trim(), role: input.role });
      db.shifts.filter((s) => s.status !== 'closed').forEach((s) => db.checklist.push({ id: `${s.id}-${id}`, shiftId: s.id, title: input.title.trim(), answer: null, comment: '', kind: input.kind, role: input.role }));
      this.audit(db, actorId, 'checklist', id, 'Пункт чек-листа добавлен');
    });
  }

  requestSlot(actorId: string, slotId: string) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      const s = db.slots.find((x) => x.id === slotId); if (!s) throw new ApiError(404, 'NOT_FOUND', 'Смена не найдена');
      if (s.role !== u.role) throw new ApiError(403, 'FORBIDDEN', 'Эта смена для другой роли');
      if (s.userIds.includes(actorId) || s.requests.includes(actorId)) throw new ApiError(409, 'DUPLICATE', 'Вы уже записаны или ждёте подтверждения');
      s.requests.push(actorId);
      db.users.filter((x) => x.role === 'shiftManager').forEach((m) => this.notify(db, m.id, `${u.name} хочет взять смену ${s.label}`, '/roster', 'shift'));
    });
  }
  approveSlot(actorId: string, slotId: string, userId: string, ok: boolean, comment?: string) {
    return this.write((db) => {
      const u = this.user(db, actorId); this.requireManager(u);
      const s = db.slots.find((x) => x.id === slotId); if (!s) throw new ApiError(404, 'NOT_FOUND', 'Смена не найдена');
      s.requests = s.requests.filter((x) => x !== userId);
      if (ok) { if (s.userIds.length >= s.need) throw new ApiError(409, 'FULL', 'На эту смену уже набраны люди'); s.userIds.push(userId); }
      else { if (!comment?.trim()) throw new ApiError(422, 'VALIDATION', 'Напишите, почему отклоняете'); s.declines = [...(s.declines ?? []), { userId, comment: comment.trim() }]; }
      this.notify(db, userId, ok ? `Смена ${s.label} — ваша` : `Смена ${s.label}: в этот раз без вас. ${comment?.trim() ?? ''}`, '/schedule', 'shift');
    });
  }
  setSlotNeed(actorId: string, slotId: string, need: number) {
    return this.write((db) => {
      const u = this.user(db, actorId); if (u.role !== 'manager') throw new ApiError(403, 'FORBIDDEN', 'Потребность в людях задаёт управляющая');
      const s = db.slots.find((x) => x.id === slotId); if (!s) throw new ApiError(404, 'NOT_FOUND', 'Смена не найдена');
      s.need = Math.max(s.userIds.length, need);
      db.users.filter((x) => x.role === s.role).forEach((w) => { if (!s.userIds.includes(w.id)) this.notify(db, w.id, `Открыта смена ${s.label}: нужно ещё ${s.need - s.userIds.length}`, '/schedule', 'shift'); });
    });
  }
  setRoster(actorId: string, shiftId: string, userId: string, status: 'arrived' | 'late' | 'absent') {
    return this.write((db) => {
      const u = this.user(db, actorId); this.requireManager(u);
      const r = db.roster.find((x) => x.shiftId === shiftId && x.userId === userId);
      if (!r) throw new ApiError(404, 'NOT_FOUND', 'Сотрудника нет в выводе на смену');
      r.status = status; r.at = now(db);
    });
  }
  setCall(actorId: string, callId: string, status: 'done' | 'noanswer', note: string) {
    return this.write((db) => {
      this.user(db, actorId);
      const c = db.calls.find((x) => x.id === callId); if (!c) throw new ApiError(404, 'NOT_FOUND', 'Звонок не найден');
      c.status = status; c.note = note.trim() || c.note;
      const g = db.guests.find((x) => x.id === c.guestId);
      if (g && note.trim()) (g.history ??= []).unshift({ at: now(db), text: `Звонок: ${note.trim()}`, source: 'staff', by: this.user(db, actorId).name });
    });
  }
  addChecklist(actorId: string, name: string) {
    return this.write((db) => {
      const u = this.user(db, actorId); if (u.role !== 'manager') throw new ApiError(403, 'FORBIDDEN', 'Чек-листы создаёт управляющая');
      if (!name.trim()) throw new ApiError(422, 'VALIDATION', 'Как назовём чек-лист?', 'name');
      const key = uid('cl'); db.checklistNames[key] = name.trim();
      return key;
    });
  }

  parseShiftVoice(actorId: string, shiftId: string, text: string) {
    return this.write((db) => {
      const u = this.user(db, actorId); this.requireManager(u);
      if (!text.trim()) throw new ApiError(422, 'VALIDATION', 'Расскажите о смене текстом или голосом', 'text');
      // Имитация ИИ-разбора итога: в продукте — языковая модель на сервере. Результат — черновики, их подтверждает менеджер.
      const demo = text.trim() === SHIFT_VOICE;
      const items: Pick<ShiftEvent, 'title' | 'category' | 'priority' | 'tableId' | 'guestId'>[] = demo ? [
        { title: 'Кофемашина шумит — нужен мастер', category: 'equipment', priority: 'normal' },
        { title: 'Благодарность: Оля отлично отработала стол 7', category: 'kudos', priority: 'normal', tableId: 7 },
      ] : text.split(/[.!?\n]+/).map((s) => s.trim()).filter(Boolean).map((s) => ({ title: s, category: 'other' as Category, priority: 'normal' as const }));
      items.forEach((it) => db.events.unshift({ ...this.base(db, actorId, 'voice'), id: uid('ev'), shiftId, ...it, state: 'draft', origin: 'note', originLabel: `Итог голосом: ${u.name} · ИИ-разбор (имитация)`, authorId: actorId }));
      if (demo) { const a = (db.reportAnswers[shiftId] ??= {}); a.promises = 'Сергею позвонить, когда привезут рислинг'; a.equipment = 'Кофемашина шумит — нужен мастер'; }
    });
  }

  createTemporaryGuest(actorId: string, displayName: string) {
    return this.write((db) => {
      this.user(db, actorId);
      const id = uid('g');
      db.guests.push({ ...this.base(db, actorId), id, displayName: displayName.trim() || 'Временный гость', status: 'temporary', contactConsent: false });
      return id;
    });
  }

  openVisit(actorId: string, input: { shiftId: string; tableId: number; bookingId?: string; guestId: string; companions: number; companionNames?: string[]; companionGuestIds?: (string | undefined)[] }) {
    return this.write((db) => {
      this.user(db, actorId);
      if (db.visits.some((v) => v.tableId === input.tableId && v.shiftId === input.shiftId && v.status === 'open')) throw new ApiError(409, 'CONFLICT', 'За этим столом уже открыт визит');
      if (input.companions < 0 || input.companions > 11) throw new ApiError(422, 'VALIDATION', 'Число спутников от 0 до 11', 'companions');
      const g = db.guests.find((x) => x.id === input.guestId);
      if (!g) throw new ApiError(422, 'VALIDATION', 'Выберите гостя', 'guestId');
      const id = uid('v');
      db.visits.push({
        ...this.base(db, actorId), id, shiftId: input.shiftId, tableId: input.tableId, bookingId: input.bookingId, status: 'open', transferStatus: 'not_transferred',
        participants: [
          { id: uid('pt'), label: g.displayName, guestId: g.id, visitNotes: [], order: [] },
          ...Array.from({ length: input.companions }, (_, i) => { const cg = db.guests.find((x) => x.id === input.companionGuestIds?.[i] && x.status === 'known'); return { id: uid('pt'), label: cg?.displayName ?? (input.companionNames?.[i]?.trim() || `Гость ${i + 2}`), guestId: cg?.id, visitNotes: [], order: [] }; }),
        ],
      });
      this.audit(db, actorId, 'visit', id, `Визит открыт, стол ${input.tableId}`);
      return id;
    });
  }

  addOrderItem(actorId: string, visitId: string, participantId: string, item: { name: string; qty: number; wish: string }) {
    return this.write((db) => {
      this.user(db, actorId);
      const v = db.visits.find((x) => x.id === visitId); const p = v?.participants.find((x) => x.id === participantId);
      if (!v || !p) throw new ApiError(404, 'NOT_FOUND', 'Участник визита не найден');
      if (v.status !== 'open') throw new ApiError(409, 'INVALID_TRANSITION', 'Визит уже закрыт');
      if (!item.name.trim()) throw new ApiError(422, 'VALIDATION', 'Укажите позицию', 'name');
      if (db.stopList.some((x) => x.item === item.name.trim())) throw new ApiError(422, 'VALIDATION', `«${item.name.trim()}» в стоп-листе — предложите замену`, 'name');
      if (!(item.qty > 0)) throw new ApiError(422, 'VALIDATION', 'Количество должно быть больше нуля', 'qty');
      p.order.push({ id: uid('oi'), name: item.name.trim(), qty: item.qty, wish: item.wish.trim() });
      v.transferStatus = 'not_transferred'; v.version += 1; v.updatedAt = now(db);
    });
  }

  setTransferStatus(actorId: string, visitId: string, status: 'not_transferred' | 'transferred_manually') {
    return this.write((db) => {
      this.user(db, actorId);
      const v = db.visits.find((x) => x.id === visitId); if (!v) throw new ApiError(404, 'NOT_FOUND', 'Визит не найден');
      v.transferStatus = status; v.version += 1;
    });
  }

  saveParticipantSummary(actorId: string, visitId: string, participantId: string, summary: Db['visits'][number]['participants'][number]['summary'] & object,
    extra: { permanentText?: string; visitNote?: string }) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      const v = db.visits.find((x) => x.id === visitId); const p = v?.participants.find((x) => x.id === participantId);
      if (!v || !p) throw new ApiError(404, 'NOT_FOUND', 'Участник визита не найден');
      p.summary = summary;
      if (extra.visitNote?.trim()) p.visitNotes.push(extra.visitNote.trim());
      if (extra.permanentText?.trim()) {
        if (!p.guestId) throw new ApiError(422, 'VALIDATION', 'Постоянное предпочтение можно сохранить только подтверждённому гостю', 'permanentText');
        const at = now(db);
        db.preferences.push({ restaurantId: R, createdAt: at, createdBy: actorId, updatedAt: at, source: 'visit_summary', version: 1,
          id: uid('p'), guestId: p.guestId, text: extra.permanentText.trim(), authorName: `${u.name}, ${at.slice(8, 10)}.${at.slice(5, 7)}` });
      }
      v.version += 1; v.updatedAt = now(db);
      this.audit(db, actorId, 'visit', visitId, `Итог визита: ${p.label}`);
    });
  }

  closeVisit(actorId: string, visitId: string) {
    return this.write((db) => {
      this.user(db, actorId);
      const v = db.visits.find((x) => x.id === visitId); if (!v) throw new ApiError(404, 'NOT_FOUND', 'Визит не найден');
      if (v.status !== 'open') throw new ApiError(409, 'INVALID_TRANSITION', 'Визит уже закрыт');
      v.status = 'closed'; v.closedAt = now(db); v.version += 1;
      // Пример интеграции с сервисом чаевых: гости оставили чаевые по QR на чеке.
      if (!db.tips) db.tips = [];
      if (!db.tips.some((t) => t.shiftId === v.shiftId && t.tableId === v.tableId && t.source === 'tips'))
        db.tips.push({ id: uid('tp'), shiftId: v.shiftId, userId: actorId, tableId: v.tableId, amount: 150 * v.participants.length + 100, source: 'tips', at: now(db) });
      this.audit(db, actorId, 'visit', visitId, 'Визит закрыт');
    });
  }

  updatePreference(actorId: string, preferenceId: string, text: string | null) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      if (u.role === 'owner') throw new ApiError(403, 'FORBIDDEN', 'Собственник не меняет карточки гостей');
      const p = db.preferences.find((x) => x.id === preferenceId);
      if (!p) throw new ApiError(404, 'NOT_FOUND', 'Рекомендация не найдена');
      if (p.origin && p.origin !== 'staff') throw new ApiError(409, 'READ_ONLY', 'Это данные из внешней системы — их меняют там');
      if (text !== null && !text.trim()) throw new ApiError(422, 'VALIDATION', 'Напишите, что изменилось', 'text');
      const at = now(db); const g = db.guests.find((x) => x.id === p.guestId);
      const by = `${u.name}, ${at.slice(8, 10)}.${at.slice(5, 7)}`;
      if (g) { g.history = g.history ?? []; g.history.unshift({ at, text: text === null ? `Больше не актуально: «${p.text}»` : `Изменено: «${p.text}» → «${text.trim()}»`, source: 'staff', by: u.name }); }
      if (text === null) db.preferences = db.preferences.filter((x) => x.id !== p.id);
      else { p.text = text.trim(); p.authorName = by; p.updatedAt = at; p.version += 1; }
      this.audit(db, actorId, 'guest', p.guestId, text === null ? 'Рекомендация снята' : 'Рекомендация изменена');
    });
  }

  addTip(actorId: string, shiftId: string, tableId: number | undefined, amount: number) {
    return this.write((db) => {
      this.user(db, actorId);
      if (!Number.isFinite(amount) || amount <= 0) throw new ApiError(422, 'VALIDATION', 'Укажите сумму больше нуля', 'amount');
      if (!tableId || !db.restaurant.tables.includes(tableId)) throw new ApiError(422, 'VALIDATION', 'Укажите стол — так чаевые сравним с подсказками по этому столу', 'tableId');
      if (!db.tips) db.tips = [];
      db.tips.push({ id: uid('tp'), shiftId, userId: actorId, tableId, amount: Math.round(amount), source: 'staff', at: now(db) });
    });
  }

  ackGuestHint(actorId: string, guestId: string, shiftId: string) {
    return this.write((db) => {
      this.user(db, actorId);
      db.hintAcks.push({ guestId, userId: actorId, shiftId, at: now(db) });
    });
  }

  addParticipant(actorId: string, visitId: string, label: string, guestId?: string) {
    return this.write((db) => {
      this.user(db, actorId);
      const v = db.visits.find((x) => x.id === visitId); if (!v) throw new ApiError(404, 'NOT_FOUND', 'Визит не найден');
      if (v.status !== 'open') throw new ApiError(409, 'INVALID_TRANSITION', 'Визит уже закрыт');
      if (guestId && v.participants.some((p) => p.guestId === guestId)) throw new ApiError(409, 'DUPLICATE', 'Этот гость уже за столом');
      const g = guestId ? db.guests.find((x) => x.id === guestId) : undefined;
      v.participants.push({ id: uid('pt'), label: g?.displayName ?? (label.trim() || `Гость ${v.participants.length + 1}`), guestId: g?.id, visitNotes: [], order: [] });
      v.version += 1;
    });
  }

  deletePreference(actorId: string, prefId: string) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      if (!isManager(u.role) && u.role !== 'waiter' && u.role !== 'host' && u.role !== 'bartender') this.requireManager(u);
      const i = db.preferences.findIndex((x) => x.id === prefId); if (i < 0) throw new ApiError(404, 'NOT_FOUND', 'Предпочтение не найдено');
      db.preferences.splice(i, 1); // удаляется полностью; в журнале остаётся только факт удаления, без содержимого
      this.audit(db, actorId, 'preference', prefId, 'Предпочтение гостя удалено (по просьбе гостя или как ошибочное)');
    });
  }

  createFeedback(actorId: string, input: { scale: 'stars5' | 'nps10'; rating: number; text: string; sourceLabel: string }) {
    return this.write((db) => {
      const u = this.user(db, actorId); this.requireManager(u);
      const max = input.scale === 'stars5' ? 5 : 10; const min = input.scale === 'stars5' ? 1 : 0;
      if (!Number.isInteger(input.rating) || input.rating < min || input.rating > max) throw new ApiError(422, 'VALIDATION', input.scale === 'stars5' ? 'Звёзды — от 1 до 5' : 'NPS — от 0 до 10', 'rating');
      const id = uid('fb'); const at = now(db);
      db.feedback.unshift({ ...this.base(db, actorId, 'manual'), id, origin: 'manual', sourceLabel: input.sourceLabel.trim() || 'Устно гостю', occurredAt: at,
        text: input.text.trim(), scale: input.scale, rating: input.rating, interpretationConfirmed: false, association: 'anonymous' });
      this.audit(db, actorId, 'feedback', id, 'Отзыв записан вручную');
      return id;
    });
  }

  confirmFeedback(actorId: string, id: string, input: { category: Category; tone: 'positive' | 'mixed' | 'negative' }) {
    return this.write((db) => {
      const u = this.user(db, actorId); this.requireManager(u);
      const f = db.feedback.find((x) => x.id === id); if (!f) throw new ApiError(404, 'NOT_FOUND', 'Отзыв не найден');
      f.category = input.category; f.tone = input.tone; f.interpretationConfirmed = true; f.version += 1; f.updatedAt = now(db);
      this.audit(db, actorId, 'feedback', id, 'Разбор отзыва подтверждён');
    });
  }

  setFeedbackAssociation(actorId: string, id: string, visitId: string | null) {
    return this.write((db) => {
      const u = this.user(db, actorId); this.requireManager(u);
      const f = db.feedback.find((x) => x.id === id); if (!f) throw new ApiError(404, 'NOT_FOUND', 'Отзыв не найден');
      if (visitId && !db.visits.some((v) => v.id === visitId)) throw new ApiError(422, 'VALIDATION', 'Выберите визит', 'visitId');
      f.association = visitId ? 'visit' : 'anonymous'; f.visitId = visitId ?? undefined; f.version += 1;
      this.audit(db, actorId, 'feedback', id, visitId ? 'Отзыв связан с визитом' : 'Отзыв оставлен анонимным');
    });
  }

  async readNotification(actorId: string, id: string) {
    const db = load(); const n = db.notifications.find((x) => x.id === id && x.userId === actorId); if (n) n.read = true; db.tick += 1; save(db);
  }
  async markNotificationsRead(actorId: string) {
    const db = load(); db.notifications.forEach((n) => { if (n.userId === actorId) n.read = true; }); save(db);
  }
  async setFailWrites(on: boolean) { const db = load(); db.settings.failWrites = on; save(db); }
  async reset() { await delay(); save(createSeed()); }

  // Каждый путь демонстрации можно запустить первым: недостающие исходные данные создаются здесь.
  async ensureDemoPrerequisites(pathId: string) { void pathId; await delay(); }

  raiseSignal(actorId: string, input: { shiftId: string; tableId: number; kind: 'wait' | 'unhappy' | 'help'; note: string }) {
    return this.write((db) => {
      const u = this.user(db, actorId);
      const v = db.visits.find((x) => x.tableId === input.tableId && x.shiftId === input.shiftId && x.status === 'open');
      if (db.signals.some((x) => x.tableId === input.tableId && x.shiftId === input.shiftId && x.state === 'open')) throw new ApiError(409, 'INVALID_TRANSITION', 'По этому столу сигнал уже отправлен — менеджер уже идёт');
      const id = uid('sg');
      db.signals.unshift({ id, shiftId: input.shiftId, tableId: input.tableId, guestId: v?.participants[0]?.guestId, kind: input.kind, note: input.note.trim(), raisedBy: actorId, raisedAt: now(db), state: 'open' });
      db.users.filter((x) => x.role === 'shiftManager').forEach((m) => this.notify(db, m.id, `${u.name}: стол ${input.tableId} — ${input.kind === 'wait' ? 'долго ждут' : input.kind === 'unhappy' ? 'гость недоволен' : 'нужна помощь'}`, '/', 'event'));
      db.users.filter((x) => x.role === 'manager').forEach((m) => this.notify(db, m.id, `Стол ${input.tableId}: ${input.kind === 'wait' ? 'долго ждут' : 'гость недоволен'} — менеджер смены получил сигнал`, `/guests/${input.tableId}`, 'event'));
      this.audit(db, actorId, 'signal', id, 'Сигнал из зала');
      return id;
    });
  }

  handleSignal(actorId: string, signalId: string, action: string) {
    return this.write((db) => {
      const u = this.user(db, actorId); this.requireManager(u);
      const sg = db.signals.find((x) => x.id === signalId);
      if (!sg) throw new ApiError(404, 'NOT_FOUND', 'Сигнал не найден');
      if (sg.state === 'handled') throw new ApiError(409, 'INVALID_TRANSITION', 'Сигнал уже отработан');
      if (!action.trim()) throw new ApiError(422, 'VALIDATION', 'Отметьте, что сделали', 'action');
      const at = now(db);
      sg.state = 'handled'; sg.handledBy = actorId; sg.handledAt = at; sg.action = action.trim();
      const g = db.guests.find((x) => x.id === sg.guestId);
      if (g?.status === 'known') (g.history ??= []).unshift({ at, text: `${sg.kind === 'wait' ? 'Долго ждал заказ' : 'Был недоволен'}. ${sg.action}`, source: 'staff', by: u.name, issue: true });
      db.events.unshift({ ...this.base(db, actorId, 'signal'), id: uid('ev'), shiftId: sg.shiftId, title: `Стол ${sg.tableId}: ${sg.kind === 'wait' ? 'долго ждали' : 'гость недоволен'} — ${sg.action}`,
        category: 'guest_service', priority: 'normal', state: 'confirmed', origin: 'signal', originLabel: `Сигнал из зала · отработал ${u.name}`, authorId: actorId, tableId: sg.tableId, guestId: sg.guestId });
      this.notify(db, sg.raisedBy, `${u.name} подошёл к столу ${sg.tableId}: ${sg.action}`, `/guests/${sg.tableId}`);
      this.audit(db, actorId, 'signal', signalId, 'Сигнал отработан');
    });
  }

  saveReportAnswer(actorId: string, shiftId: string, key: string, value: string) {
    return this.write((db) => {
      const u = this.user(db, actorId); this.requireManager(u);
      (db.reportAnswers[shiftId] ??= {})[key] = value;
    });
  }

}
