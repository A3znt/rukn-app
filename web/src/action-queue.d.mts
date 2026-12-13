import type { ReplacementSuggestion } from './replacement-orders.mjs';
import type { Order } from './api';
export type ActionKind = 'released' | 'review' | 'failed' | 'ready' | 'postponed' | 'stale' | 'replacement' | 'replacementReview' | 'returning';
export interface ActionEntry { order: Order; kind: ActionKind; updated: number | null }
export function buildActionQueue(orders: ReadonlyArray<Order>, now?: number, replacements?: ReadonlyMap<string, readonly ReplacementSuggestion[]>): ActionEntry[];
