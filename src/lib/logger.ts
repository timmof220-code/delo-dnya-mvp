/**
 * Структурированное логирование слоя API.
 * Пишем только служебные поля: метод, роль/ид участника, длительность, код результата.
 * Аргументы вызова (тексты заметок, имена гостей, предпочтения) в лог не попадают.
 */
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export interface LogRecord {
  ts: string;
  level: LogLevel;
  event: string;
  method?: string;
  actorId?: string;
  ms?: number;
  status?: number;
  code?: string;
}

const MAX = 200;
const buffer: LogRecord[] = [];
let sink: (r: LogRecord) => void = (r) => {
  const fn = r.level === 'error' ? console.error : r.level === 'warn' ? console.warn : console.debug;
  fn('[api]', JSON.stringify(r));
};

export const logger = {
  log(level: LogLevel, event: string, fields: Omit<LogRecord, 'ts' | 'level' | 'event'> = {}) {
    const r: LogRecord = { ts: new Date().toISOString(), level, event, ...fields };
    buffer.push(r);
    if (buffer.length > MAX) buffer.shift();
    sink(r);
  },
  recent(): readonly LogRecord[] { return buffer; },
  setSink(fn: (r: LogRecord) => void) { sink = fn; },
  clear() { buffer.length = 0; },
};

const ACTOR_FIRST = /^u-/;

/** Оборачивает любой объект API: каждый асинхронный метод логируется с длительностью и кодом ответа. */
export function withLogging<T extends object>(target: T): T {
  return new Proxy(target, {
    get(obj, prop, recv) {
      const value = Reflect.get(obj, prop, recv);
      if (typeof value !== 'function') return value;
      const method = String(prop);
      return (...args: unknown[]) => {
        const started = performance.now();
        const actorId = typeof args[0] === 'string' && ACTOR_FIRST.test(args[0]) ? args[0] : undefined;
        const out = (value as (...a: unknown[]) => unknown).apply(obj, args);
        if (!(out instanceof Promise)) return out;
        return out.then(
          (res) => { logger.log('debug', 'api.ok', { method, actorId, ms: Math.round(performance.now() - started), status: 200 }); return res; },
          (err: { status?: number; code?: string }) => {
            const status = err?.status ?? 0;
            logger.log(status >= 500 || status === 0 ? 'error' : 'warn', 'api.fail', { method, actorId, ms: Math.round(performance.now() - started), status, code: err?.code });
            throw err;
          },
        );
      };
    },
  });
}
