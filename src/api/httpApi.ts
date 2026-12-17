import type { Db, Category, ChecklistAnswer, TaskStatus, VisitSummary } from '../domain/types';
import { ApiError, type RestaurantApi, type TaskAction, type CreateTaskInput } from './RestaurantApi';

// Заготовка HTTP-реализации по контракту docs/API-CONTRACT.md (редакция 1.3, Servessa MVP v1.2).
// В MVP не используется: сервера нет. Включается VITE_API_MODE=http и VITE_API_BASE_URL.
export class HttpRestaurantApi implements RestaurantApi {
  readonly mode = 'http' as const;
  constructor(private baseUrl: string, private restaurantId = 'r-1') {}

  private async req<T>(method: string, path: string, actorId?: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    const res = await fetch(`${this.baseUrl}/restaurants/${this.restaurantId}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(actorId ? { 'X-Demo-User': actorId } : {}), ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new ApiError(res.status, err.code ?? 'HTTP_ERROR', err.message ?? `Ошибка ${res.status}`, err.field);
    }
    return res.status === 204 ? (undefined as T) : res.json();
  }

  getSnapshot() { return this.req<Db>('GET', '/snapshot'); }
  answerChecklist(a: string, itemId: string, answer: ChecklistAnswer, comment: string) { return this.req<void>('PATCH', `/checklist-items/${itemId}`, a, { answer, comment }); }
  closeShift(a: string, shiftId: string) { return this.req<void>('POST', `/shifts/${shiftId}/close`, a); }
  ackHandover(a: string, shiftId: string) { return this.req<void>('POST', `/shifts/${shiftId}/handover-ack`, a); }
  createEvent(a: string, input: { shiftId: string; title: string; category: Category; priority: 'high' | 'normal'; origin: 'manual' | 'checklist' }) { return this.req<string>('POST', '/events', a, input); }
  parseNoteDemo(a: string, shiftId: string, text: string) { return this.req<string[]>('POST', '/events/parse-demo', a, { shiftId, text }); }
  updateEvent(a: string, id: string, patch: { title?: string; priority?: 'high' | 'normal'; category?: Category }) { return this.req<void>('PATCH', `/events/${id}`, a, patch); }
  setEventState(a: string, id: string, state: 'draft' | 'confirmed' | 'dismissed') { return this.req<void>('POST', `/events/${id}/state`, a, { state }); }
  createTask(a: string, input: CreateTaskInput) { return this.req<string>('POST', '/tasks', a, input); }
  transitionTask(a: string, id: string, action: TaskAction, expectedVersion: number, payload?: object) {
    return this.req<TaskStatus>('POST', `/tasks/${id}/transitions`, a, { action, ...payload }, { 'If-Match': String(expectedVersion) });
  }
  async simulateConflict() { throw new ApiError(400, 'MOCK_ONLY', 'Симуляция конфликта доступна только в mock-режиме'); }
  createTemporaryGuest(a: string, displayName: string) { return this.req<string>('POST', '/guests', a, { displayName, status: 'temporary' }); }
  openVisit(a: string, input: { shiftId: string; tableId: number; bookingId?: string; guestId: string; companions: number; companionNames?: string[]; companionGuestIds?: (string | undefined)[] }) { return this.req<string>('POST', '/visits', a, input); }
  addOrderItem(a: string, visitId: string, participantId: string, item: object) { return this.req<void>('POST', `/visits/${visitId}/participants/${participantId}/order-items`, a, item); }
  setTransferStatus(a: string, visitId: string, status: string) { return this.req<void>('PATCH', `/visits/${visitId}`, a, { transferStatus: status }); }
  saveParticipantSummary(a: string, visitId: string, participantId: string, summary: VisitSummary, extra: object) {
    return this.req<void>('PUT', `/visits/${visitId}/participants/${participantId}/summary`, a, { summary, ...extra });
  }
  closeVisit(a: string, visitId: string) { return this.req<void>('POST', `/visits/${visitId}/close`, a); }
  ackGuestHint(a: string, guestId: string, shiftId: string) { return this.req<void>('POST', `/guests/${guestId}/hint-ack`, a, { shiftId }); }
  updatePreference(a: string, id: string, text: string | null) { return this.req<void>(text === null ? 'DELETE' : 'PATCH', `/preferences/${id}`, a, text === null ? undefined : { text }); }
  addTip(a: string, shiftId: string, tableId: number | undefined, amount: number) { return this.req<void>('POST', `/shifts/${shiftId}/tips`, a, { tableId, amount }); }
  addParticipant(a: string, visitId: string, label: string, guestId?: string) { return this.req<void>('POST', `/visits/${visitId}/participants`, a, { label, guestId }); }
  createGuest(a: string, input: { name: string; phone: string; consent: boolean }) { return this.req<string>('POST', '/guests', a, input); }
  setMenuItem(a: string, name: string, patch: { top?: boolean; tag?: 'starter' | 'hit' | null }) { return this.req<void>('PATCH', `/menu/${encodeURIComponent(name)}`, a, patch); }
  addChecklistTemplate(a: string, input: { kind: string; title: string; role: string }) { return this.req<void>('POST', '/checklist-templates', a, input); }
  addChecklist(a: string, name: string) { return this.req<string>('POST', '/checklists', a, { name }); }
  requestSlot(a: string, slotId: string) { return this.req<void>('POST', `/slots/${slotId}/requests`, a); }
  approveSlot(a: string, slotId: string, userId: string, ok: boolean, comment?: string) { return this.req<void>('POST', `/slots/${slotId}/requests/${userId}`, a, { ok, comment }); }
  setSlotNeed(a: string, slotId: string, need: number) { return this.req<void>('PATCH', `/slots/${slotId}`, a, { need }); }
  setRoster(a: string, shiftId: string, userId: string, status: string) { return this.req<void>('PUT', `/shifts/${shiftId}/roster/${userId}`, a, { status }); }
  setCall(a: string, callId: string, status: string, note: string) { return this.req<void>('PATCH', `/calls/${callId}`, a, { status, note }); }
  parseShiftVoice(a: string, shiftId: string, text: string) { return this.req<void>('POST', `/shifts/${shiftId}/voice-summary`, a, { text }); }
  deletePreference(a: string, id: string) { return this.req<void>('DELETE', `/preferences/${id}`, a); }
  createFeedback(a: string, input: object) { return this.req<string>('POST', '/feedback', a, input); }
  confirmFeedback(a: string, id: string, input: object) { return this.req<void>('POST', `/feedback/${id}/confirm`, a, input); }
  setFeedbackAssociation(a: string, id: string, visitId: string | null) { return this.req<void>('PATCH', `/feedback/${id}`, a, { visitId }); }
  markNotificationsRead(a: string) { return this.req<void>('POST', '/notifications/read-all', a); }
  readNotification(a: string, id: string) { return this.req<void>('POST', `/notifications/${id}/read`, a); }
  async setFailWrites() { /* только mock */ }
  async reset() { throw new ApiError(400, 'MOCK_ONLY', 'Сброс демо доступен только в mock-режиме'); }
  async ensureDemoPrerequisites() { /* только mock */ }
  raiseSignal(a: string, input: { shiftId: string; tableId: number; kind: 'wait' | 'unhappy' | 'help'; note: string }) { return this.req<string>('POST', '/signals', a, input); }
  handleSignal(a: string, id: string, action: string) { return this.req<void>('POST', `/signals/${id}/handle`, a, { action }); }
  saveReportAnswer(a: string, shiftId: string, key: string, value: string) { return this.req<void>('PUT', `/shifts/${shiftId}/report/answers/${key}`, a, { value }); }
}
