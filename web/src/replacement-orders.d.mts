import type { Order } from './api';
export interface ReplacementSuggestion { order: Order; existingShipment: boolean; sameCity: boolean }
export function buildReplacementSuggestions(orders: ReadonlyArray<Order>): Map<string, ReplacementSuggestion[]>;
