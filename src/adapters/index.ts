// Контракты внешних источников. В MVP подключений нет: продукт работает в независимом режиме.
// Адаптер только читает данные партнёра и сопоставляет их по устойчивому ключу, не перезаписывая собственные сущности.

export interface ExternalGuestSignal { externalId: string; displayName: string; preferences: string[]; source: string; fetchedAt: string }
export interface ExternalOrderSignal { externalId: string; tableId?: number; items: { name: string; qty: number }[]; source: string }

export interface SourceAdapter {
  id: 'goulash' | 'iiko' | 'restoplace' | 'uds' | 'remarked' | 'mozg' | 'checkoffice';
  title: string;
  status: 'not_connected' | 'connected' | 'error';
  note: string;
  fetchGuests?(): Promise<ExternalGuestSignal[]>;
  fetchOrders?(): Promise<ExternalOrderSignal[]>;
}

export const ADAPTERS: SourceAdapter[] = [
  { id: 'goulash', title: 'Касса и задачи (iiko, r_keeper)', status: 'not_connected', note: 'Меню, заказы, задачи сотрудникам. Контракт адаптера предлагается.' },
  { id: 'iiko', title: 'iiko', status: 'not_connected', note: 'Меню, заказы, столы. API опубликован, доступ не согласован.' },
  { id: 'restoplace', title: 'Restoplace', status: 'not_connected', note: 'Брони и карточки гостей. API и Webhook — тариф ПРО+.' },
  { id: 'uds', title: 'UDS', status: 'not_connected', note: 'Лояльность и предпочтения. Права и методы уточнить.' },
  { id: 'remarked', title: 'ReMarked', status: 'not_connected', note: 'Отзывы и история отклика гостя.' },
  { id: 'mozg', title: 'Мозг', status: 'not_connected', note: 'Аналитические сигналы через MCP, тариф PRO, только чтение.' },
  { id: 'checkoffice', title: 'CheckOffice', status: 'not_connected', note: 'Аудиты и чек-листы. API/MCP заявлены.' },
];
