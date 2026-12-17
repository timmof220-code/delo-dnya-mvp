import type { Db, Category, ChecklistAnswer, Role, TaskStatus, VisitSummary } from '../domain/types';

// Контракт слоя данных. Компоненты интерфейса не обращаются к хранилищу напрямую:
// ui → app (операции) → api (этот интерфейс) → mock | http.

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string, public field?: string) { super(message); }
}

export type TaskAction = 'assign' | 'take' | 'complete' | 'verify' | 'return' | 'postpone' | 'resume' | 'reject' | 'delete';

export interface CreateTaskInput {
  title: string; category: Category; assigneeId?: string; dueAt?: string; priority: 'high' | 'normal';
  criterion: string; eventId?: string; feedbackId?: string; patternId?: string; guestId?: string; shiftId: string;
}

export interface RestaurantApi {
  readonly mode: 'mock' | 'http';
  getSnapshot(): Promise<Db>;

  // смена
  answerChecklist(actorId: string, itemId: string, answer: ChecklistAnswer, comment: string): Promise<void>;
  closeShift(actorId: string, shiftId: string): Promise<void>;
  ackHandover(actorId: string, shiftId: string): Promise<void>;

  // события
  createEvent(actorId: string, input: { shiftId: string; title: string; category: Category; priority: 'high' | 'normal'; origin: 'manual' | 'checklist' }): Promise<string>;
  parseNoteDemo(actorId: string, shiftId: string, text: string): Promise<string[]>;
  updateEvent(actorId: string, eventId: string, patch: { title?: string; priority?: 'high' | 'normal'; category?: Category }): Promise<void>;
  setEventState(actorId: string, eventId: string, state: 'draft' | 'confirmed' | 'dismissed'): Promise<void>;

  // задачи
  createTask(actorId: string, input: CreateTaskInput): Promise<string>;
  transitionTask(actorId: string, taskId: string, action: TaskAction, expectedVersion: number,
    payload?: { assigneeId?: string; dueAt?: string; result?: string; comment?: string; attachment?: string }): Promise<TaskStatus>;
  simulateConflict(taskId: string): Promise<void>;

  // гости и визиты
  createTemporaryGuest(actorId: string, displayName: string): Promise<string>;
  createGuest(actorId: string, input: { name: string; phone: string; consent: boolean }): Promise<string>;
  setMenuItem(actorId: string, name: string, patch: { top?: boolean; tag?: 'starter' | 'hit' | null }): Promise<void>;
  addChecklistTemplate(actorId: string, input: { kind: string; title: string; role: Role }): Promise<void>;
  addChecklist(actorId: string, name: string): Promise<string>;
  requestSlot(actorId: string, slotId: string): Promise<void>;
  approveSlot(actorId: string, slotId: string, userId: string, ok: boolean, comment?: string): Promise<void>;
  setSlotNeed(actorId: string, slotId: string, need: number): Promise<void>;
  setRoster(actorId: string, shiftId: string, userId: string, status: 'arrived' | 'late' | 'absent'): Promise<void>;
  setCall(actorId: string, callId: string, status: 'done' | 'noanswer', note: string): Promise<void>;
  parseShiftVoice(actorId: string, shiftId: string, text: string): Promise<void>;
  openVisit(actorId: string, input: { shiftId: string; tableId: number; bookingId?: string; guestId: string; companions: number; companionNames?: string[]; companionGuestIds?: (string | undefined)[] }): Promise<string>;
  addOrderItem(actorId: string, visitId: string, participantId: string, item: { name: string; qty: number; wish: string }): Promise<void>;
  setTransferStatus(actorId: string, visitId: string, status: 'not_transferred' | 'transferred_manually'): Promise<void>;
  saveParticipantSummary(actorId: string, visitId: string, participantId: string, summary: VisitSummary,
    extra: { permanentText?: string; visitNote?: string }): Promise<void>;
  closeVisit(actorId: string, visitId: string): Promise<void>;
  ackGuestHint(actorId: string, guestId: string, shiftId: string): Promise<void>;
  /** Изменить или убрать рекомендацию о госте (то, что записала команда). text = null — «больше не актуально». */
  updatePreference(actorId: string, preferenceId: string, text: string | null): Promise<void>;
  /** Наличные чаевые, внесённые официантом вручную. */
  addTip(actorId: string, shiftId: string, tableId: number | undefined, amount: number): Promise<void>;
  addParticipant(actorId: string, visitId: string, label: string, guestId?: string): Promise<void>;
  deletePreference(actorId: string, prefId: string): Promise<void>;

  // сигналы из зала и итог смены
  raiseSignal(actorId: string, input: { shiftId: string; tableId: number; kind: 'wait' | 'unhappy' | 'help'; note: string }): Promise<string>;
  handleSignal(actorId: string, signalId: string, action: string): Promise<void>;
  saveReportAnswer(actorId: string, shiftId: string, key: string, value: string): Promise<void>;

  // обратная связь гостей
  createFeedback(actorId: string, input: { scale: 'stars5' | 'nps10'; rating: number; text: string; sourceLabel: string }): Promise<string>;
  confirmFeedback(actorId: string, id: string, input: { category: Category; tone: 'positive' | 'mixed' | 'negative' }): Promise<void>;
  setFeedbackAssociation(actorId: string, id: string, visitId: string | null): Promise<void>;

  // служебное
  markNotificationsRead(actorId: string): Promise<void>;
  readNotification(actorId: string, id: string): Promise<void>;
  setFailWrites(on: boolean): Promise<void>;
  reset(): Promise<void>;
  ensureDemoPrerequisites(pathId: string): Promise<void>;
}
