// VoiceOverへの読み上げ（aria-live）。アプリ独自の音声合成は使わない。
// 同じ文を続けて読ませても無視されないよう、2つの領域を交互に使う。
// 新しい文を入れると、VoiceOverは読み上げ中の文を止めて新しい文を読む。

const regions = [
  document.getElementById('live-a'),
  document.getElementById('live-b'),
];
let current = 0;
let timer = null;

export function announce(text) {
  clearTimeout(timer);
  regions.forEach((r) => { r.textContent = ''; });
  current = 1 - current;
  const region = regions[current];
  // いったん空にしてから少し待って入れると、VoiceOverが確実に変化を拾う
  timer = setTimeout(() => { region.textContent = text; }, 50);
}
