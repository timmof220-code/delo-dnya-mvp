import type { Db, Base, ChecklistItem, ChecklistTemplate } from '../domain/types';

// Демонстрационные данные. Все имена и события вымышлены.
export const SCHEMA_VERSION = 10;
export const R = 'r-1';
/** Итог смены, надиктованный менеджером (демо). */
export const SHIFT_VOICE =
  'Вечер ровный. Оля отлично отработала стол 7, гость ушёл довольный. Сергею позвонить, когда привезут рислинг. Кофемашина шумит — нужен мастер.';
export const DEMO_NOTE =
  'Разбили три бокала у мойки. Стол 7 долго ждал горячее, договорились проверить через 15 минут. Закончился рислинг. Сергей спрашивал про свой рислинг.';

const b = (at: string, by: string, source = 'demo_seed'): Base => ({
  restaurantId: R, createdAt: at, createdBy: by, updatedAt: at, source, version: 1,
});

/** Шаблоны чек-листов задаёт управляющая: что проверить и кто отвечает. */
export const TEMPLATES: ChecklistTemplate[] = [
  { id: 'o1', kind: 'open', title: 'Зал: столы и сервировка', role: 'waiter' },
  { id: 'o2', kind: 'open', title: 'Стоп-лист сверен с кухней', role: 'shiftManager' },
  { id: 'o3', kind: 'open', title: 'Брони и рассадка на вечер', role: 'host' },
  { id: 'o4', kind: 'open', title: 'Бар: заготовки, лёд, оборудование', role: 'bartender' },
  { id: 'o5', kind: 'open', title: 'Задачи прошлой смены', role: 'shiftManager' },
  { id: 'o6', kind: 'open', title: 'Посуда', role: 'waiter' },
  { id: 'o7', kind: 'open', title: 'Брифинг: стартеры и хиты дня озвучены команде', role: 'shiftManager' },
  { id: 'o8', kind: 'open', title: 'Касса и терминал работают', role: 'shiftManager' },
  { id: 'z1', kind: 'close', title: 'Касса закрыта и сверена', role: 'shiftManager' },
  { id: 'z2', kind: 'close', title: 'Зал убран, столы сервированы на утро', role: 'waiter' },
  { id: 'z3', kind: 'close', title: 'Бар закрыт, бокалы посчитаны', role: 'bartender' },
  { id: 'z4', kind: 'close', title: 'Стоп-лист на завтра передан', role: 'shiftManager' },
  { id: 'z5', kind: 'close', title: 'Техника выключена', role: 'waiter' },
  { id: 'z6', kind: 'close', title: 'Итоги визитов постоянных гостей записаны', role: 'waiter' },
  { id: 's1', kind: 'sanitary', title: 'Температура холодильников записана', role: 'bartender' },
  { id: 's2', kind: 'sanitary', title: 'Сроки годности заготовок проверены', role: 'shiftManager' },
  { id: 's3', kind: 'sanitary', title: 'Санузлы проверены', role: 'host' },
];
const checklist = (shiftId: string): ChecklistItem[] =>
  TEMPLATES.map((t) => ({ id: `${shiftId}-${t.kind === 'open' ? 'c' + t.id.slice(1) : t.id}`, shiftId, title: t.title, answer: null, comment: '', kind: t.kind, role: t.role }));

export function createSeed(): Db {
  const t0 = '2026-12-16T17:00:00+05:00';
  return {
    schemaVersion: SCHEMA_VERSION,
    restaurant: { id: R, name: 'Тёплый свет', timezone: 'Asia/Yekaterinburg', tables: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
    users: [
      { id: 'u-irina', name: 'Ирина', role: 'manager', roleLabel: 'управляющая' },
      { id: 'u-misha', name: 'Миша', role: 'shiftManager', roleLabel: 'менеджер смены' },
      { id: 'u-olya', name: 'Оля', role: 'waiter', roleLabel: 'официант' },
      { id: 'u-kostya', name: 'Костя', role: 'waiter', roleLabel: 'официант, смена 17.12' },
      { id: 'u-artem', name: 'Артём', role: 'bartender', roleLabel: 'бармен-сомелье' },
      { id: 'u-dasha', name: 'Даша', role: 'host', roleLabel: 'хостес' },
      { id: 'u-viktor', name: 'Виктор Павлович', role: 'owner', roleLabel: 'собственник, просмотр' },
    ],
    shifts: [
      { ...b(t0, 'u-irina'), id: 's-1612', date: '2026-12-16', label: '16 декабря, вечер', startsAt: '2026-12-16T17:00:00+05:00', managerId: 'u-misha', status: 'open', handoverAcks: [] },
      { ...b(t0, 'u-irina'), id: 's-1712', date: '2026-12-17', label: '17 декабря, день', startsAt: '2026-12-17T10:00:00+05:00', managerId: 'u-misha', status: 'planned', handoverAcks: [] },
    ],
    checklist: [...checklist('s-1612'), ...checklist('s-1712')].map((c) => {
      // Демо: в вечерней смене 16.12 хостес, бармен и менеджер уже прошли свои пункты открытия; бармен закрыл бар.
      const pre: Record<string, [string, string]> = { 's-1612-c2': ['u-misha', '16:55'], 's-1612-c3': ['u-dasha', '16:50'], 's-1612-c4': ['u-artem', '16:58'], 's-1612-c5': ['u-misha', '17:00'], 's-1612-c7': ['u-misha', '17:05'], 's-1612-c8': ['u-misha', '16:52'], 's-1612-z3': ['u-artem', '23:10'], 's-1612-s1': ['u-artem', '17:02'], 's-1612-s2': ['u-misha', '17:10'], 's-1612-s3': ['u-dasha', '17:15'] };
      const x = pre[c.id];
      return x ? { ...c, answer: 'ok' as const, answeredBy: x[0], answeredAt: `2026-12-16T${x[1]}:00+05:00` } : c;
    }),
    guests: [
      { ...b('2026-11-20T19:00:00+05:00', 'u-olya', 'crm'), id: 'g-101', displayName: 'Марина', phone: '+7 9•• •••-41-07', status: 'known', contactConsent: true, note: 'Постоянная гостья', visitsCount: 6, lastVisit: '2026-12-02', regular: true, avgCheck: 2900, freqDays: 14, birthday: '24.12',
        relations: [{ name: 'Алина', kind: 'подруга', visits: 2 }, { name: 'Дима', kind: 'друг', visits: 1 }],
        pastVisits: [
          { date: '2026-12-02', table: 5, with: [], items: ['Морс облепиховый', 'Тыквенный суп', 'Десерт дня'], check: 2450, waiter: 'Оля', liked: 'yes' },
          { date: '2026-11-20', table: 4, with: ['Алина'], items: ['Морс облепиховый', 'Салат с печёной свёклой', 'Тирамису'], check: 3100, waiter: 'Оля', liked: 'yes', note: 'Предупредила об аллергии на орехи' },
          { date: '2026-11-06', table: 2, with: [], items: ['Капучино', 'Чизкейк'], check: 980, waiter: 'Костя', liked: 'yes' },
          { date: '2026-10-23', table: 4, with: ['Алина', 'Дима'], items: ['Морс облепиховый', 'Паста карбонара', 'Десерт дня'], check: 4200, waiter: 'Оля', liked: 'partly', note: 'Долго несли десерт' },
          { date: '2026-10-09', table: 6, with: [], items: ['Тыквенный суп', 'Морс облепиховый'], check: 1650, waiter: 'Костя', liked: 'yes' },
          { date: '2026-09-25', table: 4, with: [], items: ['Салат с печёной свёклой', 'Капучино'], check: 1400, waiter: 'Оля', liked: 'yes' },
        ],
        usual: ['Облепиховый морс', 'Тыквенный суп', 'Десерт дня'],
        history: [
          { at: '2026-12-02T20:10:00+05:00', text: 'Ужин вдвоём. Без алкоголя, взяла облепиховый морс', source: 'staff', by: 'Оля' },
          { at: '2026-11-20T19:30:00+05:00', text: 'Предупредила об аллергии на орехи', source: 'staff', by: 'Оля' },
          { at: '2026-11-20T19:00:00+05:00', text: 'Карта лояльности оформлена', source: 'crm' },
        ] },
      { ...b('2026-11-28T19:00:00+05:00', 'u-artem', 'crm'), id: 'g-102', displayName: 'Сергей', phone: '+7 9•• •••-20-33', status: 'known', contactConsent: true, note: 'Постоянный гость', visitsCount: 9, lastVisit: '2026-12-09', regular: true, avgCheck: 4100, freqDays: 10,
        relations: [{ name: 'Коллега', kind: 'деловые ужины', visits: 3 }],
        pastVisits: [
          { date: '2026-12-09', table: 7, with: ['коллега'], items: ['Рислинг, бокал ×2', 'Стейк рибай'], check: 5200, waiter: 'Оля', liked: 'yes' },
          { date: '2026-12-05', table: 7, with: [], items: ['Рислинг, бокал', 'Стейк рибай'], check: 3900, waiter: 'Костя', liked: 'no', note: 'Ждал горячее 30 минут' },
          { date: '2026-11-28', table: 3, with: ['коллега'], items: ['Рислинг, бокал ×2', 'Паста карбонара'], check: 4400, waiter: 'Оля', liked: 'yes' },
          { date: '2026-11-18', table: 7, with: [], items: ['Рислинг, бокал', 'Стейк рибай'], check: 3800, waiter: 'Оля', liked: 'yes' },
        ],
        usual: ['Рислинг, бокал', 'Стейк рибай'],
        history: [
          { at: '2026-12-09T20:30:00+05:00', text: 'Ужин с коллегой, два бокала рислинга', source: 'pos' },
          { at: '2026-12-05T21:10:00+05:00', text: 'Ждал горячее 30 минут — извинились, комплимент', source: 'staff', by: 'Миша', issue: true },
          { at: '2026-11-28T21:00:00+05:00', text: 'Просил тихий стол у окна', source: 'booking', by: 'Даша' },
        ] },
      { ...b('2026-10-03T19:00:00+05:00', 'u-dasha', 'crm'), id: 'g-103', displayName: 'Марина Л.', phone: '+7 9•• •••-88-15', status: 'known', contactConsent: false, note: 'Один визит в октябре', visitsCount: 1, lastVisit: '2026-10-03', avgCheck: 1800, usual: ['Паста карбонара'] },
      { ...b('2026-06-10T19:00:00+05:00', 'u-irina', 'crm'), id: 'g-105', displayName: 'Андрей', phone: '+7 9•• •••-77-02', status: 'known', contactConsent: true, note: 'Постоянный гость, приходит с женой Ольгой', visitsCount: 11, lastVisit: '2026-10-18', regular: true, avgCheck: 5200, freqDays: 30,
        relations: [{ guestId: 'g-106', name: 'Ольга', kind: 'жена', visits: 11 }],
        usual: ['Дегустационный сет', 'Игристое'],
        pastVisits: [
          { date: '2026-10-18', table: 9, with: ['Ольга'], items: ['Дегустационный сет ×2', 'Игристое ×2'], check: 9800, waiter: 'Оля', liked: 'yes', note: 'Годовщина свадьбы' },
          { date: '2026-09-12', table: 9, with: ['Ольга'], items: ['Стейк рибай', 'Пино нуар, бокал ×2'], check: 6100, waiter: 'Костя', liked: 'yes' },
        ],
        history: [{ at: '2026-10-18T20:00:00+05:00', text: 'Годовщина свадьбы с Ольгой, дегустационный сет', source: 'pos' }] },
      { ...b('2026-06-10T19:00:00+05:00', 'u-irina', 'crm'), id: 'g-106', displayName: 'Ольга', phone: '+7 9•• •••-77-19', status: 'known', contactConsent: true, note: 'Постоянная гостья, приходит с мужем Андреем', visitsCount: 11, lastVisit: '2026-10-18', regular: true, avgCheck: 5200, freqDays: 30,
        relations: [{ guestId: 'g-105', name: 'Андрей', kind: 'муж', visits: 11 }],
        usual: ['Дегустационный сет', 'Игристое'],
        history: [{ at: '2026-10-18T20:00:00+05:00', text: 'Годовщина свадьбы с Андреем', source: 'pos' }] },
      { ...b('2026-10-23T19:00:00+05:00', 'u-olya', 'crm'), id: 'g-108', displayName: 'Дима', phone: '+7 9•• •••-63-90', status: 'known', contactConsent: true, note: 'Друг Марины', visitsCount: 2, lastVisit: '2026-10-23', avgCheck: 1700,
        relations: [{ guestId: 'g-101', name: 'Марина', kind: 'подруга', visits: 1 }], usual: ['Паста карбонара'],
        pastVisits: [{ date: '2026-10-23', table: 4, with: ['Марина', 'Алина'], items: ['Паста карбонара', 'Пино нуар, бокал'], check: 1700, waiter: 'Оля', liked: 'yes' }] },
      { ...b('2026-12-16T17:00:00+05:00', 'u-dasha'), id: 'g-104', displayName: 'Гость без имени', status: 'temporary', contactConsent: false, note: 'Временная запись, без контактов' },
    ],
    preferences: [
      { ...b('2026-11-20T19:30:00+05:00', 'u-olya'), id: 'p-0', guestId: 'g-101', text: 'Аллергия: орехи', authorName: 'Оля, 20.11', kind: 'allergy', origin: 'staff' },
      { ...b('2026-12-02T20:10:00+05:00', 'u-olya'), id: 'p-1', guestId: 'g-101', text: 'Без алкоголя', authorName: 'Оля, 02.12', kind: 'drink', origin: 'staff' },
      { ...b('2026-12-02T20:10:00+05:00', 'u-olya'), id: 'p-2', guestId: 'g-101', text: 'Любит облепиховый морс', authorName: 'Оля, 02.12', origin: 'staff' },
      { ...b('2026-11-20T19:10:00+05:00', 'u-dasha'), id: 'p-2w', guestId: 'g-101', text: 'Любит стол у окна', authorName: 'Даша, 20.11', kind: 'seating', origin: 'staff' },
      { ...b('2026-11-20T19:12:00+05:00', 'u-dasha'), id: 'p-2c', guestId: 'g-101', text: 'Не звонить повторно — лучше написать', authorName: 'Даша, 20.11', origin: 'staff' },
      { ...b('2026-11-28T21:00:00+05:00', 'u-dasha'), id: 'p-3', guestId: 'g-102', text: 'Тихий стол у окна', authorName: 'Даша, 28.11', kind: 'seating', origin: 'booking' },
      { ...b('2026-11-28T21:00:00+05:00', 'u-artem'), id: 'p-4', guestId: 'g-102', text: 'Любимое вино — рислинг', authorName: 'Артём, 28.11', kind: 'drink', origin: 'staff' },
      { ...b('2026-10-18T20:00:00+05:00', 'u-irina'), id: 'p-5', guestId: 'g-105', text: 'Любят столик у камина', authorName: 'Ирина, 18.10', kind: 'seating', origin: 'staff' },
    ],
    bookings: [
      { ...b(t0, 'u-dasha'), id: 'bk-1', shiftId: 's-1612', tableId: 4, guestId: 'g-101', time: '19:30', persons: 3, occasion: 'праздник', companions: ['Алина', 'Дима'], phone: '+7 9•• •••-41-07' },
      { ...b(t0, 'u-dasha'), id: 'bk-2', shiftId: 's-1712', tableId: 2, guestId: 'g-101', time: '13:00', persons: 2, companions: ['Алина'], phone: '+7 9•• •••-41-07' },
      { ...b(t0, 'u-dasha'), id: 'bk-3', shiftId: 's-1712', tableId: 9, guestId: 'g-102', time: '14:30', persons: 1, phone: '+7 9•• •••-20-33' },
    ],
    visits: [
      {
        ...b('2026-12-16T20:50:00+05:00', 'u-dasha'), id: 'v-201', shiftId: 's-1612', tableId: 7, status: 'open', transferStatus: 'not_transferred',
        participants: [{ id: 'pt-1', label: 'Сергей', guestId: 'g-102', visitNotes: [], order: [{ id: 'oi-1', name: 'Стейк рибай', qty: 1, wish: 'medium' }] }],
      },
    ],
    events: [
      { ...b('2026-12-16T19:40:00+05:00', 'system', 'chat'), id: 'e-chat1', shiftId: 's-1612', title: 'Разбили три бокала у мойки', category: 'loss_incident', priority: 'normal', state: 'draft',
        origin: 'chat', originLabel: 'Рабочий чат · ИИ-разбор (пример)', authorId: 'u-artem' },
      { ...b('2026-12-16T18:10:00+05:00', 'system', 'pos'), id: 'e-pos1', shiftId: 's-1612', title: 'Рислинг закончился — в стоп-листе с 18:10', category: 'stock', priority: 'normal', state: 'confirmed',
        origin: 'pos', originLabel: 'Касса · пример', authorId: 'u-misha' },
    ],
    tasks: [
      {
        ...b('2026-12-14T12:00:00+05:00', 'u-irina'), id: 't-401', shiftId: 's-1612', title: 'Заменить лампу над барной стойкой', category: 'equipment',
        assigneeId: 'u-artem', dueAt: '2026-12-15T18:00:00+05:00', priority: 'normal', criterion: 'Лампа работает, чек в папке расходов', status: 'assigned',
        history: [{ at: '2026-12-14T12:00:00+05:00', by: 'u-irina', action: 'Назначена: Артём' }],
      },
      {
        ...b('2026-12-16T14:00:00+05:00', 'u-irina'), id: 't-402', shiftId: 's-1612', title: 'Обновить стоп-лист в меню на планшетах', category: 'shift_team',
        assigneeId: 'u-olya', dueAt: '2026-12-16T18:00:00+05:00', priority: 'normal', criterion: 'Стоп-лист совпадает с кухней', status: 'done',
        result: 'Обновила, сверила с шефом в 17:40', history: [
          { at: '2026-12-16T14:00:00+05:00', by: 'u-irina', action: 'Назначена: Оля' },
          { at: '2026-12-16T17:40:00+05:00', by: 'u-olya', action: 'Выполнена', comment: 'Обновила, сверила с шефом в 17:40' },
        ],
      },
    ],
    feedback: [
      { ...b('2026-12-16T15:20:00+05:00', 'system', 'demo_import'), id: 'fb-1', origin: 'demo_import', sourceLabel: 'Яндекс Карты (пример)', occurredAt: '2026-12-16T15:20:00+05:00',
        text: 'Долго ждали горячее, но официант очень внимательный', scale: 'stars5', rating: 4, category: 'guest_service', tone: 'mixed', interpretationConfirmed: false, association: 'anonymous' },
    ],
    notifications: [
      { id: 'n-sum', userId: 'u-irina', kind: 'summary', text: 'Сводка за 15 декабря готова', link: '/', read: false, at: '2026-12-16T09:00:00+05:00' },
      { id: 'n-week', userId: 'u-irina', kind: 'weekly', text: 'Итоги недели 08–14 декабря: повторы, решения, чек-листы', link: '/', read: false, at: '2026-12-15T09:00:00+05:00' },
      { id: 'n-shift', userId: 'u-irina', kind: 'shift', text: 'Смену 15.12 передали в 23:40, утренняя смена приняла', link: '/', read: true, at: '2026-12-16T10:05:00+05:00' },
      { id: 'n-plan', userId: 'u-irina', kind: 'event', text: 'План-факт 15:00: 41% дневного плана при обычных 55%', link: '/', read: true, at: '2026-12-15T15:00:00+05:00' },
    ],
    audit: [],
    hintAcks: [],
    signals: [],
    menu: [
      { name: 'Морс облепиховый', top: true, group: 'Напитки', price: 290, cost: 45, soldWeek: 96, kcal: 120, p: 0, f: 0, c: 29, desc: 'Облепиха, мёд, 400 мл' },
      { name: 'Хумус с лепёшкой', top: true, group: 'Кухня', tag: 'starter', price: 390, cost: 95, soldWeek: 58, kcal: 410, p: 14, f: 18, c: 46, desc: 'Нут, тахини, лепёшка из печи', allergens: 'кунжут, глютен', pair: 'Грюнер Вельтлинер, бокал' },
      { name: 'Лимонад домашний', group: 'Напитки', price: 320, cost: 60, soldWeek: 34, kcal: 140, p: 0, f: 0, c: 34, desc: 'Цитрус, мята' },
      { name: 'Вода без газа', group: 'Напитки', price: 190, cost: 40, soldWeek: 40, kcal: 0, p: 0, f: 0, c: 0, desc: '0,5 л' },
      { name: 'Капучино', top: true, group: 'Напитки', price: 260, cost: 55, soldWeek: 120, kcal: 110, p: 6, f: 5, c: 9, desc: 'Двойной эспрессо, молоко' },
      { name: 'Чай облепиховый', group: 'Напитки', price: 380, cost: 70, soldWeek: 44, kcal: 90, p: 0, f: 0, c: 22, desc: 'Чайник 600 мл' },
      { name: 'Рислинг, бокал', group: 'Вино', price: 650, cost: 210, soldWeek: 38, kcal: 120, p: 0, f: 0, c: 4, desc: 'Германия, полусухое, 150 мл', pair: 'Тыквенный суп, Стейк рибай' },
      { name: 'Грюнер Вельтлинер, бокал', top: true, group: 'Вино', tag: 'starter', price: 590, cost: 190, soldWeek: 41, kcal: 115, p: 0, f: 0, c: 3, desc: 'Австрия, сухое, 150 мл', pair: 'Хумус с лепёшкой, Салат с печёной свёклой' },
      { name: 'Пино нуар, бокал', group: 'Вино', price: 720, cost: 260, soldWeek: 22, kcal: 125, p: 0, f: 0, c: 4, desc: 'Франция, сухое, 150 мл', pair: 'Стейк рибай, Паста карбонара' },
      { name: 'Игристое, бокал', group: 'Вино', price: 690, cost: 230, soldWeek: 18, kcal: 110, p: 0, f: 0, c: 2, desc: 'Брют, 150 мл', pair: 'Дегустационный сет' },
      { name: 'Тыквенный суп', group: 'Кухня', price: 420, cost: 80, soldWeek: 64, kcal: 280, p: 6, f: 14, c: 30, desc: 'Тыква, сливки, семечки', allergens: 'молоко', pair: 'Рислинг, бокал' },
      { name: 'Стейк рибай', top: true, group: 'Кухня', tag: 'hit', price: 2400, cost: 980, soldWeek: 52, kcal: 690, p: 54, f: 52, c: 2, desc: '300 г, мраморная говядина, соус демиглас', pair: 'Пино нуар, бокал' },
      { name: 'Паста карбонара', group: 'Кухня', price: 690, cost: 160, soldWeek: 47, kcal: 720, p: 26, f: 34, c: 72, desc: 'Гуанчале, пекорино, желток', allergens: 'глютен, яйцо, молоко', pair: 'Пино нуар, бокал' },
      { name: 'Салат с печёной свёклой', group: 'Кухня', price: 480, cost: 110, soldWeek: 29, kcal: 310, p: 9, f: 18, c: 26, desc: 'Свёкла, козий сыр, грецкий орех', allergens: 'орехи, молоко', pair: 'Грюнер Вельтлинер, бокал' },
      { name: 'Дегустационный сет', group: 'Кухня', price: 3900, cost: 1650, soldWeek: 6, kcal: 1400, p: 70, f: 80, c: 90, desc: '6 подач от шефа', pair: 'Игристое, бокал' },
      { name: 'Десерт дня', top: true, group: 'Десерты', tag: 'hit', price: 390, cost: 90, soldWeek: 71, kcal: 380, p: 6, f: 20, c: 44, desc: 'Сегодня: облепиховый тарт без орехов', allergens: 'глютен, молоко' },
      { name: 'Тирамису', group: 'Десерты', price: 450, cost: 110, soldWeek: 33, kcal: 450, p: 8, f: 28, c: 40, desc: 'Маскарпоне, савоярди, кофе', allergens: 'глютен, яйцо, молоко' },
      { name: 'Чизкейк', group: 'Десерты', price: 420, cost: 95, soldWeek: 19, kcal: 420, p: 8, f: 26, c: 36, desc: 'Нью-Йорк, ягодный соус, без орехов', allergens: 'молоко, яйцо, глютен' },
    ],
    patterns: [
      { id: 'pt-delay', title: 'Задержка горячего', detail: 'Пятница и суббота вечером, при полной посадке', base: 2, period: 'за 7 дней', category: 'guest_service', sources: ['staff', 'review', 'pos'],
        suggestion: 'Разобрать с шефом загрузку горячего цеха в пятницу вечером: заготовки и второй повар на пик', assigneeId: 'u-misha' },
      { id: 'pt-glass', title: 'Бой бокалов', detail: 'Чаще у мойки, в конце смены', base: 9, period: 'бокалов за 7 дней', category: 'loss_incident', sources: ['chat', 'staff'],
        suggestion: 'Проверить стеллаж у мойки и порядок переноса посуды', assigneeId: 'u-artem' },
      { id: 'pt-stop', title: 'Рислинг в стоп-листе', detail: 'Его регулярно заказывают постоянные гости', base: 2, period: 'раза за месяц', category: 'stock', sources: ['pos', 'crm'],
        suggestion: 'Поднять минимальный остаток рислинга в закупке', assigneeId: 'u-artem' },
    ],
    stopList: [{ item: 'Рислинг, бокал', since: '18:10', replacement: 'Грюнер Вельтлинер, бокал' }],
    pos: [
      { shiftId: 's-1612', revenue: 184500, plan: 210000, guests: 126, avgCheck: 1464 },
      { shiftId: 's-1712', revenue: 61200, plan: 150000, guests: 38, avgCheck: 1610 },
    ],
    checklistTemplates: TEMPLATES,
    checklistNames: { open: 'Открытие', close: 'Закрытие', sanitary: 'Санитария (ХАССП)' },
    slots: [
      { id: 'sl-1', date: '2026-12-18', label: 'Чт 18.12 · вечер', role: 'waiter', need: 3, userIds: ['u-olya', 'u-kostya'], requests: [] },
      { id: 'sl-2', date: '2026-12-19', label: 'Пт 19.12 · вечер', role: 'waiter', need: 5, userIds: ['u-olya', 'u-kostya'], requests: [] },
      { id: 'sl-3', date: '2026-12-20', label: 'Сб 20.12 · вечер', role: 'waiter', need: 5, userIds: ['u-kostya'], requests: ['u-olya'] },
      { id: 'sl-4', date: '2026-12-19', label: 'Пт 19.12 · вечер', role: 'bartender', need: 2, userIds: ['u-artem'], requests: [] },
      { id: 'sl-5', date: '2026-12-21', label: 'Вс 21.12 · день', role: 'waiter', need: 3, userIds: [], requests: [] },
    ],
    roster: [
      { shiftId: 's-1612', userId: 'u-misha', status: 'arrived', at: '2026-12-16T16:45:00+05:00' },
      { shiftId: 's-1612', userId: 'u-olya', status: 'arrived', at: '2026-12-16T16:55:00+05:00' },
      { shiftId: 's-1612', userId: 'u-dasha', status: 'arrived', at: '2026-12-16T16:40:00+05:00' },
      { shiftId: 's-1612', userId: 'u-artem', status: 'late', at: '2026-12-16T17:20:00+05:00' },
      { shiftId: 's-1712', userId: 'u-kostya', status: 'planned' },
      { shiftId: 's-1712', userId: 'u-misha', status: 'planned' },
    ],
    plans: [
      { userId: 'u-olya', month: 'декабрь', revenueTarget: 520000, revenueDone: 318000, items: [{ name: 'Десерт дня', target: 60, done: 34 }, { name: 'Стейк рибай', target: 30, done: 21 }, { name: 'Вино, бокал', target: 80, done: 37 }] },
      { userId: 'u-kostya', month: 'декабрь', revenueTarget: 480000, revenueDone: 251000, items: [{ name: 'Десерт дня', target: 60, done: 18 }, { name: 'Стейк рибай', target: 30, done: 19 }, { name: 'Вино, бокал', target: 80, done: 52 }] },
      { userId: 'u-artem', month: 'декабрь', revenueTarget: 300000, revenueDone: 204000, items: [{ name: 'Вино, бокал', target: 160, done: 121 }, { name: 'Коктейли', target: 120, done: 64 }] },
    ],
    calls: [
      { id: 'cl-1', guestId: 'g-101', reason: 'confirm', bookingId: 'bk-1', status: 'todo' },
      { id: 'cl-2', guestId: 'g-102', reason: 'confirm', bookingId: 'bk-3', status: 'done', note: 'Подтвердил, будет один' },
      { id: 'cl-3', guestId: 'g-105', reason: 'invite', status: 'todo' },
      { id: 'cl-4', guestId: 'g-101', reason: 'birthday', status: 'todo' },
    ],
    days: [
      { date: '2026-12-10', revenue: 152000, plan: 170000, guests: 104, regularShare: 31, avgCheck: 1462 },
      { date: '2026-12-11', revenue: 214000, plan: 210000, guests: 141, regularShare: 28, avgCheck: 1518 },
      { date: '2026-12-12', revenue: 238000, plan: 230000, guests: 156, regularShare: 26, avgCheck: 1526 },
      { date: '2026-12-13', revenue: 201000, plan: 200000, guests: 133, regularShare: 34, avgCheck: 1511 },
      { date: '2026-12-14', revenue: 131000, plan: 150000, guests: 90, regularShare: 38, avgCheck: 1456 },
      { date: '2026-12-15', revenue: 196300, plan: 210000, guests: 131, regularShare: 33, avgCheck: 1498 },
      { date: '2026-12-16', revenue: 184500, plan: 210000, guests: 126, regularShare: 35, avgCheck: 1464 },
    ],
    tips: [
      { id: 'tp-1', shiftId: 's-1612', userId: 'u-olya', tableId: 2, amount: 380, source: 'tips', at: '2026-12-16T19:05:00+05:00' },
      { id: 'tp-2', shiftId: 's-1612', userId: 'u-olya', tableId: 9, amount: 250, source: 'tips', at: '2026-12-16T19:40:00+05:00' },
    ],
    reportAnswers: {},
    settings: { failWrites: false },
    tick: 0,
  };
}
