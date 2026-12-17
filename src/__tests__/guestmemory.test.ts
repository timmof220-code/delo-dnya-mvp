import { beforeEach, describe, expect, it } from 'vitest';
import { MockRestaurantApi, setMockDelay } from '../mock/mockApi';
import type { ApiError } from '../api/RestaurantApi';

const api = new MockRestaurantApi();
const fails = async (p: Promise<unknown>) => { try { await p; } catch (e) { return e as ApiError; } throw new Error('ожидалась ошибка'); };
beforeEach(async () => { setMockDelay(0); await api.reset(); });

describe('рекомендации о госте', () => {
  it('официант правит запись со слов гостя — старая версия остаётся в истории', async () => {
    await api.updatePreference('u-kostya', 'p-2', 'Любит облепиховый чай');
    const db = await api.getSnapshot();
    expect(db.preferences.find((p) => p.id === 'p-2')?.text).toBe('Любит облепиховый чай');
    expect(db.preferences.find((p) => p.id === 'p-2')?.authorName).toContain('Костя');
    expect(db.guests.find((g) => g.id === 'g-101')?.history?.[0].text).toContain('Любит облепиховый морс');
  });
  it('пустой текст не сохраняется, «больше не актуально» снимает запись, собственник не правит', async () => {
    expect((await fails(api.updatePreference('u-kostya', 'p-2', '  '))).code).toBe('VALIDATION');
    expect((await fails(api.updatePreference('u-viktor', 'p-2', 'x'))).status).toBe(403);
    await api.updatePreference('u-kostya', 'p-2', null);
    expect((await api.getSnapshot()).preferences.some((p) => p.id === 'p-2')).toBe(false);
  });
  it('данные из внешней системы не меняются в Servessa', async () => {
    const db = await api.getSnapshot();
    const ext = db.preferences.find((p) => p.origin && p.origin !== 'staff');
    if (ext) expect((await fails(api.updatePreference('u-olya', ext.id, 'x'))).status).toBe(409);
  });
});

describe('чаевые', () => {
  it('после закрытия стола чаевые приходят из сервиса чаевых; наличные добавляются вручную', async () => {
    const v = await api.openVisit('u-olya', { shiftId: 's-1612', tableId: 4, bookingId: 'bk-1', guestId: 'g-101', companions: 2, companionNames: ['Алина', 'Дима'] });
    await api.closeVisit('u-olya', typeof v === 'string' ? v : (await api.getSnapshot()).visits.find((x) => x.tableId === 4)!.id);
    let db = await api.getSnapshot();
    expect(db.tips.some((t) => t.tableId === 4 && t.source === 'tips' && t.userId === 'u-olya')).toBe(true);
    expect((await fails(api.addTip('u-olya', 's-1612', 4, 0))).code).toBe('VALIDATION');
    expect((await fails(api.addTip('u-olya', 's-1612', undefined, 200))).field).toBe('tableId');
    await api.addTip('u-olya', 's-1612', 4, 200);
    db = await api.getSnapshot();
    expect(db.tips.filter((t) => t.userId === 'u-olya' && t.source === 'staff').map((t) => t.amount)).toEqual([200]);
  });
});
