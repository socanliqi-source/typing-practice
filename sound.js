// 音の土台（効果音とBGMで共通の AudioContext）と、効果音（ブブー）。
// 音声ファイルは使わず、その場で音を作る。
// Safariは利用者が操作するまで音を鳴らせないため、キー操作のたびに unlockAudio() を呼ぶ。

import { log } from './debug.js';

let ctx = null;
let unlocked = false;

// 音の土台を用意する（まだ音は出せない状態でもよい。BGMの読み込みを先に済ませるために使う）
export function ensureAudioContext() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ctx) ctx = new AC();
  return ctx;
}

// 利用者の操作（キー・タップ）のイベントの中で呼ぶ
export function unlockAudio() {
  if (!ensureAudioContext()) return null;
  if (!unlocked) log('audio unlock, state', ctx.state);
  // iPadでは、ほかの音（VoiceOverなど）の影響で止まる（interrupted）ことがあるので、そのたびに再開する
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  // iPadのSafariは、操作の中で一度「音を鳴らす」と、その後も音を出せるようになる。
  // そのために、聞こえない一瞬の無音を鳴らしておく
  if (!unlocked) {
    const silent = ctx.createBufferSource();
    silent.buffer = ctx.createBuffer(1, 1, 22050);
    silent.connect(ctx.destination);
    silent.start(0);
    unlocked = true;
  }
  return ctx;
}

export function getAudioContext() {
  return ctx;
}

function tone(start, duration, frequency, volume) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
  gain.gain.setValueAtTime(volume, start + duration - 0.03);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

export function playBuzzer() {
  unlockAudio();
  if (!ctx) return;
  const t = ctx.currentTime + 0.01;
  tone(t, 0.16, 140, 0.12);        // ブ
  tone(t + 0.24, 0.36, 140, 0.12); // ブー
}
