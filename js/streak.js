// 連続練習日数。
// 10問を最後まで終えた日を「練習した日」として端末内（localStorage）に保存し、
// 今日から1日ずつさかのぼって、続けて練習した日数を数える。

const KEY = 'typing-practice:days';
const KEEP_DAYS = 400; // 保存しておく日数の上限（古いものから消す）

// 端末の時刻での日付（例：2026-11-14）
export function dateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadDays() {
  try {
    const days = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(days) ? days : [];
  } catch {
    return [];
  }
}

function saveDays(days) {
  try {
    localStorage.setItem(KEY, JSON.stringify(days.slice(-KEEP_DAYS)));
  } catch {
    // 保存できない環境（プライベートブラウズなど）では記録しない
  }
}

export function countStreak(days, today = new Date()) {
  const set = new Set(days);
  let n = 0;
  for (;;) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - n);
    if (!set.has(dateKey(d))) return n;
    n += 1;
  }
}

// 今日を練習した日として記録し、連続日数を返す
export function recordToday(today = new Date()) {
  const days = loadDays();
  const key = dateKey(today);
  if (!days.includes(key)) {
    days.push(key);
    days.sort();
    saveDays(days);
  }
  return countStreak(days, today);
}

export function streakMessage(n) {
  return n >= 2 ? `今日で${n}日連続です。` : '今日で1日目です。';
}
