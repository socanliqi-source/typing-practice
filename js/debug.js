// 画面下にキー操作の記録を出す道具（iPadの日本語入力や音の動きを確かめるため）。
// config.js の DEBUG_LOG が true のとき、または URLの末尾に ?debug=1 を付けたときに出る。
// VoiceOverには読ませない（aria-hidden）。公開前に DEBUG_LOG を false にする。

import { DEBUG_LOG } from './config.js';

const enabled = DEBUG_LOG || new URLSearchParams(location.search).has('debug');
const box = document.getElementById('debug-log');
const lines = [];

if (enabled) box.hidden = false;

export function log(...parts) {
  if (!enabled) return;
  const t = new Date().toISOString().slice(17, 23);
  lines.unshift(`${t} ${parts.join(' ')}`);
  if (lines.length > 60) lines.pop();
  box.textContent = lines.join('\n');
}
