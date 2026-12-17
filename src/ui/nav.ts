import { createContext } from 'react';
import type { Role } from '../domain/types';

/** Экран открыт в телефонном виде: «Ещё» показывает то, чего нет в нижних вкладках. */
export const MobileContext = createContext(false);

export type NavItem = [string, string];
export function webNav(role: Role): NavItem[] {
  if (role === 'owner') return [['/', 'Сегодня'], ['/metrics', 'Результаты'], ['/menu', 'Меню'], ['/base', 'Гости'], ['/tasks', 'Решения'], ['/journal', 'Журнал']];
  // Управляющая: шесть пунктов в двух группах; остальное — в «Ещё». Пункт с '#' — подпись группы, не ссылка.
  if (role === 'manager') return [['#смена', 'Смена'], ['/', 'Сегодня'], ['/tasks', 'Задачи'], ['/report', 'Итоги смен'], ['#анализ', 'Анализ'], ['/metrics', 'Результаты'], ['/ask', 'Спросить ИИ'], ['/more', 'Ещё']];
  if (role === 'shiftManager') return [['/', 'Сегодня'], ['/guests', 'Столы'], ['/roster', 'Вывод на смену'], ['/report', 'Итог смены'], ['/shift', 'Чек-листы'], ['/tasks', 'Задачи'], ['/more', 'Ещё']];
  return [['/', 'Сегодня'], ['/guests', 'Столы'], ['/schedule', 'Мои смены'], ['/tasks', 'Задачи'], ['/more', 'Ещё']];
}
// На телефоне — пять вкладок внизу экрана, остальное в «Ещё»
export function mobileNav(role: Role): NavItem[] {
  if (role === 'owner') return [['/', 'Сегодня'], ['/base', 'Гости'], ['/tasks', 'Решения'], ['/journal', 'Журнал'], ['/more', 'Ещё']];
  if (role === 'manager') return [['/', 'Сегодня'], ['/ask', 'ИИ'], ['/report', 'Итоги'], ['/tasks', 'Задачи'], ['/more', 'Ещё']];
  if (role === 'shiftManager') return [['/', 'Сегодня'], ['/guests', 'Столы'], ['/report', 'Итог смены'], ['/tasks', 'Задачи'], ['/more', 'Ещё']];
  return [['/', 'Сегодня'], ['/guests', 'Столы'], ['/schedule', 'Смены'], ['/tasks', 'Задачи'], ['/more', 'Ещё']];
}

