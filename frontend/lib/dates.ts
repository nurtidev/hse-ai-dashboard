/** Месяцы и окна по датам: чистые функции без часовых поясов. */

const pad = (n: number) => String(n).padStart(2, "0");

/** Date → "2026-12-10". */
export function isoDay(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Date → "2026-12". */
export function isoMonth(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

/** "2026-12" ± n месяцев → "2027-02". */
export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return isoMonth(new Date(y, m - 1 + n, 1));
}

/** Окно [from, to] из `months` месяцев, заканчивающееся датой `end`; offset — сдвиг назад на столько же окон. */
export function windowDates(end: Date, months: number, offset = 0): { from: string; to: string } {
  const to = new Date(end.getFullYear(), end.getMonth() - months * offset, end.getDate());
  const from = new Date(to.getFullYear(), to.getMonth() - months, to.getDate() + 1);
  return { from: isoDay(from), to: isoDay(to) };
}
