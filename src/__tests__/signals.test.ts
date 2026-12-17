import { beforeEach, describe, expect, it } from 'vitest';
import { MockRestaurantApi, setMockDelay } from '../mock/mockApi';
import type { ApiError } from '../api/RestaurantApi';

const api = new MockRestaurantApi();
const fails = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as ApiError; } throw new Error('ожидалась ошибка'); };
beforeEach(async () => { setMockDelay(0); await api.reset(); });

describe('сигнал из зала', () => {
  it('официант зовёт менеджера, менеджер отмечает действие — факт попадает в историю гостя и в события смены', async () => {
    const id = await api.raiseSignal('u-olya', { shiftId: 's-1612', tableId: 7, kind: 'wait', note: '' });
    expect((await fails(api.raiseSignal('u-olya', { shiftId: 's-1612', tableId: 7, kind: 'wait', note: '' }))).status).toBe(409);
    expect((await fails(api.handleSignal('u-olya', id, 'Комплимент: десерт'))).status).toBe(403);
    expect((await fails(api.handleSignal('u-misha', id, ' '))).code).toBe('VALIDATION');
    await api.handleSignal('u-misha', id, 'Комплимент: десерт');
    const db = await api.getSnapshot();
    expect(db.signals[0].state).toBe('handled');
    expect(db.guests.find((g) => g.id === 'g-102')?.history?.[0].text).toContain('Комплимент: десерт');
    expect(db.events.some((e) => e.origin === 'signal' && e.tableId === 7 && e.state === 'confirmed')).toBe(true);
  });
  it('собственник не может отправить сигнал', async () => {
    expect((await fails(api.raiseSignal('u-viktor', { shiftId: 's-1612', tableId: 7, kind: 'wait', note: '' }))).status).toBe(403);
  });
});

describe('итог смены', () => {
  it('ответы «что ещё уточнить» сохраняет только менеджер', async () => {
    expect((await fails(api.saveReportAnswer('u-olya', 's-1612', 'promises', 'нет'))).status).toBe(403);
    await api.saveReportAnswer('u-misha', 's-1612', 'promises', 'Сергею позвонить');
    expect((await api.getSnapshot()).reportAnswers['s-1612'].promises).toBe('Сергею позвонить');
  });
});
