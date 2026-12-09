/** Only http(s) links are allowed in href values that users can set (blocks javascript: and data: URLs). */
export function safeHttpUrl(u: unknown): string {
  try {
    const s = String(u ?? '').trim();
    const p = new URL(s);
    return p.protocol === 'https:' || p.protocol === 'http:' ? s : '';
  } catch {
    return '';
  }
}
