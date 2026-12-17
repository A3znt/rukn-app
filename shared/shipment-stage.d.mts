export type Stage='creating'|'confirmed'|'booked'|'processing'|'on_way'|'postponed'|'delivery_failed'|'delivered'|'returning'|'returned'|'cancelled'|'released'|'attention';
export function stageOf(order:{status:Stage;darbStatus?:string;carrierDeletedAt?:string;deletedAt?:string}):Stage;
export function carrierStage(raw?:string):Stage|undefined;
export const stageNames:Record<Stage,string>;
