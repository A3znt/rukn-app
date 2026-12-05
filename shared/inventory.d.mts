export interface StockRow { productId: string; variantId: string; ready: number; making: number; threshold: number; updatedAt: string; version: string }
export interface StockItem { warehouseProductId: string; warehouseVariantId: string; product: string; quantity: number }
export type StockStatus = 'untracked' | 'empty' | 'low' | 'ready';
export function stockKey(productId: string, variantId: string): string;
export function stockWarnings(items: ReadonlyArray<StockItem>, stock: ReadonlyArray<StockRow>): Array<{ key: string; name: string; requested: number; stock?: StockRow; shortage: number | null }>;
export function stockStatus(stock?: StockRow): StockStatus;
