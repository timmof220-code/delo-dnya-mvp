import { beforeEach, describe, expect, it } from 'vitest';
import { MockRestaurantApi, setMockDelay, TRANSITIONS } from '../mock/mockApi';
import type { ApiError, TaskAction } from '../api/RestaurantApi';
import type { TaskStatus } from '../domain/types';

const api = new MockRestaurantApi();
const task = async (id: string) => (await api.getSnapshot()).tasks.find((t) => t.id === id)!;
const fails = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as ApiError; } throw new Error('ожидалась ошибка'); };

beforeEach(async () => { setMockDelay(0); await api.reset(); });

describe('таблица переходов статусов', () => {
  const ALL: TaskStatus[] = ['draft', 'assigned', 'in_progress', 'done', 'verified', 'returned', 'postponed', 'rejected', 'deleted'];
  it('из проверенной задачи можно только удалить', () => {
    const allowed = (Object.keys(TRANSITIONS) as TaskAction[]).filter((a) => TRANSITIONS[a].from.includes('verified'));
    expect(allowed).toEqual(['delete']);
  });
  it('выполнить можно только задачу в работе, проверить и вернуть — только выполненную', () => {
    expect(TRANSITIONS.complete.from).toEqual(['in_progress']);
    expect(TRANSITIONS.verify.from).toEqual(['done']);
    expect(TRANSITIONS.return.from).toEqual(['done']);
  });
  it('из удалённой задачи переходов нет', () => {
    for (const a of Object.keys(TRANSITIONS) as TaskAction[]) expect(TRANSITIONS[a].from).not.toContain('deleted');
  });
  it('все целевые статусы входят в модель', () => {
    for (const a of Object.keys(TRANSITIONS) as TaskAction[]) expect(ALL).toContain(TRANSITIONS[a].to);
  });
});

describe('цикл задачи: назначена → в работе → выполнена → возврат → проверена', () => {
  it('проходит полный цикл и пишет историю', async () => {
    let t = await task('t-401');
    await api.transitionTask('u-artem', t.id, 'take', t.version);
    t = await task('t-401');
    expect((await fails(api.transitionTask('u-artem', t.id, 'complete', t.version, { result: ' ' }))).code).toBe('VALIDATION');
    await api.transitionTask('u-artem', t.id, 'complete', t.version, { result: 'Лампа заменена, чек в папке' });
    t = await task('t-401');
    await api.transitionTask('u-misha', t.id, 'return', t.version, { comment: 'Нет фото чека' });
    t = await task('t-401');
    expect(t.status).toBe('in_progress');
    await api.transitionTask('u-artem', t.id, 'complete', t.version, { result: 'Фото чека приложено' });
    t = await task('t-401');
    await api.transitionTask('u-irina', t.id, 'verify', t.version);
    t = await task('t-401');
    expect(t.status).toBe('verified');
    expect(t.history.map((h) => h.action)).toEqual(expect.arrayContaining(['Взята в работу', 'Выполнена', 'Возвращена на доработку', 'Проверена']));
  });

  it('недопустимый переход возвращает 409 INVALID_TRANSITION', async () => {
    const t = await task('t-401'); // assigned
    const e = await fails(api.transitionTask('u-irina', t.id, 'verify', t.version));
    expect([e.status, e.code]).toEqual([409, 'INVALID_TRANSITION']);
  });

  it('устаревшая версия возвращает 409 VERSION_CONFLICT', async () => {
    const t = await task('t-401');
    await api.transitionTask('u-artem', t.id, 'take', t.version);
    const e = await fails(api.transitionTask('u-artem', t.id, 'postpone', t.version, { comment: 'нет лампы', dueAt: '2026-12-18T12:00' }));
    expect([e.status, e.code]).toEqual([409, 'VERSION_CONFLICT']);
  });
});

describe('права ролей', () => {
  it('собственник только смотрит: любая запись — 403', async () => {
    const t = await task('t-402');
    const e = await fails(api.transitionTask('u-viktor', t.id, 'verify', t.version));
    expect([e.status, e.code]).toEqual([403, 'FORBIDDEN_ROLE']);
  });
  it('задачу может поставить любой сотрудник, кроме собственника', async () => {
    await api.createTask('u-dasha', { title: 'Позвонить гостю брони 21:00', category: 'other', assigneeId: 'u-misha', dueAt: '2026-12-18T12:00', priority: 'normal', criterion: 'y', shiftId: 's-1612' });
    const e = await fails(api.createTask('u-viktor', { title: 'x', category: 'other', assigneeId: 'u-artem', dueAt: '2026-12-18T12:00', priority: 'normal', criterion: 'y', shiftId: 's-1612' }));
    expect(e.status).toBe(403);
  });
  it('взять задачу может только назначенный исполнитель', async () => {
    const t = await task('t-401');
    expect((await fails(api.transitionTask('u-olya', t.id, 'take', t.version))).status).toBe(403);
  });
  it('исполнитель не проверяет сам себя', async () => {
    await api.reset();
    const id = await api.createTask('u-irina', { title: 'Сверить остатки вина', category: 'stock', assigneeId: 'u-misha', dueAt: '2026-12-18T12:00', priority: 'normal', criterion: 'Акт сверки', shiftId: 's-1612' });
    let t = await task(id);
    await api.transitionTask('u-misha', id, 'take', t.version); t = await task(id);
    await api.transitionTask('u-misha', id, 'complete', t.version, { result: 'Сверено' }); t = await task(id);
    expect((await fails(api.transitionTask('u-misha', id, 'verify', t.version))).status).toBe(403);
    await api.transitionTask('u-irina', id, 'verify', t.version);
    expect((await task(id)).status).toBe('verified');
  });
  it('удалить задачу может только управляющая', async () => {
    const t = await task('t-402');
    expect((await fails(api.transitionTask('u-misha', t.id, 'delete', t.version))).status).toBe(403);
  });
});

describe('валидация и сбой сети', () => {
  it('срок задачи не может быть в прошлом', async () => {
    const e = await fails(api.createTask('u-irina', { title: 'x', category: 'other', assigneeId: 'u-artem', dueAt: '2026-12-01T12:00', priority: 'normal', criterion: 'y', shiftId: 's-1612' }));
    expect([e.status, e.field]).toEqual([422, 'dueAt']);
  });
  it('при сбое запись возвращает 503 и ничего не меняет', async () => {
    await api.setFailWrites(true);
    const before = await task('t-401');
    expect((await fails(api.transitionTask('u-artem', before.id, 'take', before.version))).status).toBe(503);
    expect((await task('t-401')).status).toBe('assigned');
    await api.setFailWrites(false);
  });
});
