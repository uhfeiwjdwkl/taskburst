export const DEFAULT_PRINT_LAYOUT = { margin: 12, eventHeight: 88 };
export function printLayout(margin: number, eventHeight: number) {
  return { margin: Math.min(40, Math.max(0, Number.isFinite(margin) ? margin : 12)), eventHeight: Math.min(200, Math.max(48, Number.isFinite(eventHeight) ? eventHeight : 88)) };
}
