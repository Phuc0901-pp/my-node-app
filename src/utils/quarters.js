// src/utils/quarters.js
import dayjs from 'dayjs';

export function getQuarterRange(year, quarter) {
  const q = Math.max(1, Math.min(4, Number(quarter || 1)));
  const m0 = (q - 1) * 3; // 0,3,6,9
  const start = dayjs(new Date(year, m0, 1)).startOf('day');
  const end   = start.add(3, 'month').subtract(1, 'day').endOf('day');
  return { start, end };
}

export function currentQuarter(date = dayjs()) {
  const m = date.month(); // 0..11
  return Math.floor(m / 3) + 1; // 1..4
}

export function quarterLabel(year, quarter) {
  return `Q${quarter} • ${year}`;
}

export function isInQuarter(d, year, quarter) {
  const { start, end } = getQuarterRange(year, quarter);
  const x = dayjs(d);
  return x.isValid() && (x.isAfter(start) || x.isSame(start)) && (x.isBefore(end) || x.isSame(end));
}

export function dailyKey(date = new Date()) {
  return dayjs(date).format('YYYY_MM_DD');
}
