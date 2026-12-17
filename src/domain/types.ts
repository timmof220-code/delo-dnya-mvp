// Доменная модель. Гость ≠ стол ≠ визит ≠ участник ≠ заказ.

export type Role = 'owner' | 'manager' | 'shiftManager' | 'waiter' | 'host' | 'bartender';

export interface User { id: string; name: string; role: Role; roleLabel: string }

export interface Base {
  restaurantId: string;
  createdAt: string;
  createdBy: string;
  updatedAt: string;
  source: string;
  version: number;
}

export type ShiftStatus = 'planned' | 'open' | 'closed';
export interface Shift extends Base {
  id: string;
  date: string; // YYYY-MM-DD
  label: string;
  startsAt: string;
  managerId: string;
  status: ShiftStatus;
  closedSummary?: { unchecked: number; carriedTaskIds: string[]; closedBy: string; closedAt: string };
  handoverAcks: string[]; // кто подтвердил приём смены
}

export type ChecklistAnswer = 'ok' | 'action' | 'na' | null;
export type ChecklistKind = string; // open, close или свой чек-лист управляющей
export interface ChecklistItem { id: string; shiftId: string; title: string; answer: ChecklistAnswer; comment: string; answeredBy?: string; answeredAt?: string; kind?: ChecklistKind; role?: Role }
export interface ChecklistTemplate { id: string; kind: ChecklistKind; title: string; role: Role }
/** Прошлый визит гостя — из кассы и итогов визита. */
export interface PastVisit { date: string; table: number; with: string[]; items: string[]; check: number; waiter: string; liked?: 'yes' | 'partly' | 'no'; note?: string }
export interface GuestRelation { guestId?: string; name: string; kind: string; visits: number }

/** Откуда продукт это знает. Всё, кроме «сотрудник», в прототипе — пример без настоящей интеграции. */
export type SourceKind = 'pos' | 'crm' | 'booking' | 'chat' | 'staff' | 'review' | 'tips';
export const SOURCE_LABEL: Record<SourceKind, string> = {
  pos: 'Касса', crm: 'База гостей', booking: 'Бронь', chat: 'Рабочий чат', staff: 'Сотрудник', review: 'Отзыв',
  tips: 'Сервис чаевых',
};
/** Чаевые официанта: из сервиса чаевых (пример интеграции) или наличные, внесённые вручную. */
export interface Tip { id: string; shiftId: string; userId: string; tableId?: number; amount: number; source: 'tips' | 'staff'; at: string }
export interface GuestHistory { at: string; text: string; source: SourceKind; by?: string; issue?: boolean }
export interface Guest extends Base {
  id: string; displayName: string; status: 'known' | 'temporary'; contactConsent: boolean; note?: string; visitsCount?: number; lastVisit?: string;
  regular?: boolean; avgCheck?: number; usual?: string[]; history?: GuestHistory[]; phone?: string; freqDays?: number; pastVisits?: PastVisit[]; relations?: GuestRelation[]; birthday?: string;
}
export type PreferenceKind = 'allergy' | 'seating' | 'drink' | 'other';
export interface Preference extends Base { id: string; guestId: string; text: string; authorName: string; kind?: PreferenceKind; origin?: SourceKind }

export interface Booking extends Base { id: string; shiftId: string; tableId: number; guestId: string; time: string; persons: number; occasion?: string; companions?: string[]; phone?: string }
/** Позиция меню (из кассы). top — «частые позиции», их выбирает менеджер. */
export interface MenuItem { name: string; top?: boolean; group: string; tag?: 'starter' | 'hit'; price?: number; cost?: number; soldWeek?: number; kcal?: number; p?: number; f?: number; c?: number; desc?: string; pair?: string; allergens?: string }
/** Смена в графике: сколько людей нужно на роль, кто записан, кто просится. */
export interface Slot { id: string; date: string; label: string; role: Role; need: number; userIds: string[]; requests: string[]; declines?: { userId: string; comment: string }[] }
/** Вывод на смену: кто должен выйти сегодня и отметка менеджера. */
export interface RosterEntry { shiftId: string; userId: string; status: 'planned' | 'arrived' | 'late' | 'absent'; at?: string }
/** Личный план сотрудника на месяц: продажи по позициям и выручка. */
export interface PersonalPlan { userId: string; month: string; revenueTarget: number; revenueDone: number; items: { name: string; target: number; done: number }[] }
/** План звонков хостес. */
export interface CallItem { id: string; guestId: string; reason: 'confirm' | 'invite' | 'birthday'; bookingId?: string; status: 'todo' | 'done' | 'noanswer'; note?: string }
export interface DayStat { date: string; revenue: number; plan: number; guests: number; regularShare: number; avgCheck: number }

export interface OrderItem { id: string; name: string; qty: number; wish: string }
export interface VisitSummary { drinks: 'alc' | 'nonalc' | 'unknown'; liked: 'yes' | 'partly' | 'no' | 'unknown'; note: string }
export interface Participant { id: string; label: string; guestId?: string; visitNotes: string[]; order: OrderItem[]; summary?: VisitSummary }

export interface Visit extends Base {
  id: string; shiftId: string; tableId: number; bookingId?: string; status: 'open' | 'closed';
  participants: Participant[]; transferStatus: 'not_transferred' | 'transferred_manually'; closedAt?: string;
}

export type Category =
  | 'guest_service' | 'shift_team' | 'training' | 'stock' | 'loss_incident'
  | 'equipment' | 'documents_costs' | 'events' | 'kudos' | 'other';

export type EventState = 'draft' | 'confirmed' | 'dismissed';
export interface ShiftEvent extends Base {
  id: string; shiftId: string; title: string; category: Category; priority: 'high' | 'normal';
  state: EventState; origin: 'checklist' | 'note' | 'visit' | 'manual' | 'demo' | 'chat' | 'pos' | 'signal';
  originLabel: string; authorId: string; tableId?: number; guestId?: string; sourceRef?: string;
}

export type TaskStatus = 'draft' | 'assigned' | 'in_progress' | 'done' | 'verified' | 'returned' | 'postponed' | 'rejected' | 'deleted';
export interface TaskHistory { at: string; by: string; action: string; comment?: string }
export interface Task extends Base {
  id: string; eventId?: string; feedbackId?: string; patternId?: string; guestId?: string; shiftId: string; title: string; category: Category;
  assigneeId?: string; dueAt?: string; priority: 'high' | 'normal'; criterion: string;
  status: TaskStatus; result?: string; attachment?: string; postponeReason?: string;
  history: TaskHistory[];
}

export interface Feedback extends Base {
  id: string; origin: 'demo_import' | 'manual'; sourceLabel: string; occurredAt: string; text: string;
  scale: 'stars5' | 'nps10'; rating: number; category?: Category; tone?: 'positive' | 'mixed' | 'negative';
  interpretationConfirmed: boolean; association: 'anonymous' | 'visit'; visitId?: string;
}

/** Сигнал из зала «в моменте»: официант просит менеджера подойти. Не задача и не оценка официанта. */
export interface Signal {
  id: string; shiftId: string; tableId: number; guestId?: string; kind: 'wait' | 'unhappy' | 'help'; note: string;
  raisedBy: string; raisedAt: string; state: 'open' | 'handled'; handledBy?: string; handledAt?: string; action?: string;
}
export const SIGNAL_LABEL: Record<Signal['kind'], string> = { wait: 'Долго ждут', unhappy: 'Гость недоволен', help: 'Нужна помощь' };
/** Повтор: одно и то же случается снова. Здесь управляющая принимает системное решение. */
export interface Pattern { id: string; title: string; detail: string; base: number; period: string; category: Category; sources: SourceKind[]; suggestion: string; assigneeId: string }
export interface PosSnapshot { shiftId: string; revenue: number; plan: number; guests: number; avgCheck: number }

export type NotificationKind = 'summary' | 'event' | 'shift' | 'weekly' | 'task';
export interface Notification { id: string; userId: string; text: string; link: string; read: boolean; at: string; kind?: NotificationKind }
export interface AuditEntry { at: string; actorId: string; entity: string; entityId: string; action: string }

export interface Db {
  schemaVersion: number;
  restaurant: { id: string; name: string; timezone: string; tables: number[] };
  users: User[];
  shifts: Shift[];
  checklist: ChecklistItem[];
  guests: Guest[];
  preferences: Preference[];
  bookings: Booking[];
  visits: Visit[];
  events: ShiftEvent[];
  tasks: Task[];
  feedback: Feedback[];
  notifications: Notification[];
  audit: AuditEntry[];
  hintAcks: { guestId: string; userId: string; shiftId: string; at: string }[];
  signals: Signal[];
  menu: MenuItem[];
  patterns: Pattern[];
  stopList: { item: string; since: string; replacement: string }[];
  pos: PosSnapshot[];
  reportAnswers: Record<string, Record<string, string>>;
  tips: Tip[];
  checklistTemplates: ChecklistTemplate[];
  slots: Slot[];
  roster: RosterEntry[];
  plans: PersonalPlan[];
  calls: CallItem[];
  days: DayStat[];
  checklistNames: Record<string, string>;
  settings: { failWrites: boolean };
  tick: number;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  guest_service: 'Сервис и гости',
  shift_team: 'Смена и команда',
  training: 'Обучение и развитие',
  stock: 'Остатки и закупки',
  loss_incident: 'Потери и инциденты',
  equipment: 'Оборудование и подрядчики',
  documents_costs: 'Документы и расходы',
  events: 'Мероприятия',
  kudos: 'Благодарность команде',
  other: 'Прочее',
};

export const STATUS_LABEL: Record<TaskStatus, string> = {
  draft: 'Черновик', assigned: 'Назначена', in_progress: 'В работе', done: 'На проверке',
  verified: 'Проверена', returned: 'Возвращена', postponed: 'Отложена', rejected: 'Отклонена', deleted: 'Удалена',
};

export const MANAGER_ROLES: Role[] = ['manager', 'shiftManager'];
export const isManager = (r: Role) => MANAGER_ROLES.includes(r);
export const isFloor = (r: Role) => r === 'waiter' || r === 'host' || r === 'bartender';
