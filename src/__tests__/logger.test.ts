import { beforeEach, describe, expect, it } from 'vitest';
import { logger, withLogging } from '../lib/logger';
import { MockRestaurantApi, setMockDelay } from '../mock/mockApi';

beforeEach(() => { setMockDelay(0); logger.clear(); logger.setSink(() => {}); });

describe('логирование слоя API', () => {
  it('пишет метод, участника, код ответа и не пишет содержимое', async () => {
    const api = withLogging(new MockRestaurantApi());
    await api.reset();
    await api.parseNoteDemo('u-olya', 's-1612', 'Гостья Марина просила столик у окна');
    await api.createTask('u-viktor', { title: 'x', category: 'other', assigneeId: 'u-artem', dueAt: '2026-12-18T12:00', priority: 'normal', criterion: 'y', shiftId: 's-1612' }).catch(() => undefined);
    const recs = logger.recent();
    const ok = recs.find((r) => r.method === 'parseNoteDemo')!;
    expect(ok).toMatchObject({ level: 'debug', event: 'api.ok', actorId: 'u-olya', status: 200 });
    const fail = recs.find((r) => r.method === 'createTask')!;
    expect(fail).toMatchObject({ level: 'warn', event: 'api.fail', status: 403, code: 'FORBIDDEN_ROLE' });
    expect(JSON.stringify(recs)).not.toContain('Марина');
  });
});
