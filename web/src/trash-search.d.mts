import type { Order } from './api';
export function matchesArchivedOrder(order: Order, query: string, displayNumber: string): boolean;
export function archivedShipmentText(order: Order): string;
