import type { Order } from './api';
export type ActionKind = 'review' | 'failed' | 'ready' | 'postponed' | 'stale';
export interface ActionEntry { order: Order; kind: ActionKind; updated: number | null }
export function buildActionQueue(orders: ReadonlyArray<Order>, now?: number): ActionEntry[];
