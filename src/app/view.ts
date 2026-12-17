import { createContext, useContext, useEffect, useState } from 'react';
import type { Role } from '../domain/types';
import type { Device } from './store';

/** Кто где работает: управляющая и собственник — в вебе, команда зала и менеджер смены — с телефона. */
export const defaultDevice = (role: Role): Device => (role === 'manager' || role === 'owner' ? 'web' : 'mobile');

/** Как сейчас показан интерфейс: телефон (mobile) и рамка телефона на широком экране (framed). */
export interface ViewInfo { mobile: boolean; framed: boolean }
export const ViewCtx = createContext<ViewInfo>({ mobile: false, framed: false });
export const useView = () => useContext(ViewCtx);

const NARROW = '(max-width: 700px)';
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && !!window.matchMedia?.(NARROW).matches);
  useEffect(() => {
    const m = window.matchMedia?.(NARROW);
    if (!m) return;
    const h = () => setNarrow(m.matches);
    m.addEventListener('change', h);
    return () => m.removeEventListener('change', h);
  }, []);
  return narrow;
}
