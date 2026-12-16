/**
 * Formats a numeric amount in Vietnamese Dong (e.g., 30000 -> "30.000đ").
 */
export function formatVnd(amount: number): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  return `${safeAmount.toLocaleString('vi-VN')}đ`;
}
