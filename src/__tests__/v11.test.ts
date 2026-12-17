import { beforeEach, describe, expect, it } from 'vitest';
import { MockRestaurantApi, setMockDelay } from '../mock/mockApi';
import { SHIFT_VOICE } from '../mock/seed';
import type { ApiError } from '../api/RestaurantApi';

const api = new MockRestaurantApi();
const fails = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as ApiError; } throw new Error('ожидалась ошибка'); };
beforeEach(async () => { setMockDelay(0); await api.reset(); });

describe('v1.1', () => {
  it('гостя из базы добавляют к столу, дубль за тем же столом — нельзя', async () => {
    const v = await api.openVisit('u-olya', { shiftId: 's-1612', tableId: 9, guestId: 'g-105', companions: 0, companionNames: [] });
    const id = typeof v === 'string' ? v : (await api.getSnapshot()).visits.find((x) => x.tableId === 9)!.id;
    await api.addParticipant('u-olya', id, '', 'g-106');
    expect((await api.getSnapshot()).visits.find((x) => x.id === id)!.participants[1].label).toBe('Ольга');
    expect((await fails(api.addParticipant('u-olya', id, '', 'g-106'))).status).toBe(409);
  });
  it('новая карточка гостя — с телефоном', async () => {
    expect((await fails(api.createGuest('u-dasha', { name: 'Ника', phone: '12', consent: true }))).field).toBe('phone');
    const g = await api.createGuest('u-dasha', { name: 'Ника', phone: '+7 912 000-11-22', consent: true });
    expect((await api.getSnapshot()).guests.find((x) => x.id === g)?.phone).toContain('11-22');
  });
  it('подсказки залу и шаблоны чек-листов задаёт только управляющая', async () => {
    expect((await fails(api.setMenuItem('u-misha', 'Тирамису', { tag: 'hit' }))).status).toBe(403);
    await api.setMenuItem('u-irina', 'Тирамису', { tag: 'hit' });
    expect((await api.getSnapshot()).menu.find((m) => m.name === 'Тирамису')).toMatchObject({ tag: 'hit', top: true });
    await api.addChecklistTemplate('u-irina', { kind: 'close', title: 'Окна закрыты', role: 'waiter' });
    expect((await api.getSnapshot()).checklist.some((c) => c.shiftId === 's-1612' && c.title === 'Окна закрыты' && c.kind === 'close')).toBe(true);
  });
  it('итог смены голосом: черновики событий и ответы на вопросы', async () => {
    await api.parseShiftVoice('u-misha', 's-1612', SHIFT_VOICE);
    const db = await api.getSnapshot();
    expect(db.events.filter((e) => e.state === 'draft' && e.originLabel.startsWith('Итог голосом')).length).toBe(2);
    expect(db.reportAnswers['s-1612'].promises).toContain('Сергею');
    expect((await fails(api.parseShiftVoice('u-olya', 's-1612', 'x'))).status).toBe(403);
  });
});
