import type { AgentSummary, Order } from './api';
export type FollowUpSection = 'shipping' | 'collection' | 'retry';
export function orderFollowUp(order: Order): { next: string; section: FollowUpSection | null };
export function orderAssignee(order: Order, agents?: ReadonlyArray<Pick<AgentSummary, 'id' | 'name'>>): string;
