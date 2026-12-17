import type { RestaurantApi } from './RestaurantApi';
import { MockRestaurantApi } from '../mock/mockApi';
import { HttpRestaurantApi } from './httpApi';
import { withLogging } from '../lib/logger';

const mode = (import.meta.env.VITE_API_MODE as string | undefined) ?? 'mock';
const baseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

export const api: RestaurantApi = withLogging(mode === 'http' && baseUrl ? new HttpRestaurantApi(baseUrl) : new MockRestaurantApi());
export { ApiError } from './RestaurantApi';
