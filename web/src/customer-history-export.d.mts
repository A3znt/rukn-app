export interface CustomerHistoryRow {
  phone: string; phoneKind: string; customer: string; orderNumber: string; createdAt: string;
  outcome: string; status: string; cancellationReason: string; city: string; area: string;
  product: string; creator: string; shipmentReference: string; archived: boolean;
}
export function exportCustomerHistoryCsv(rows: CustomerHistoryRow[]): string;
