// BGM。assets/bgm.mp3 をくり返し再生する。
//
// iPadのSafariでは <audio> の音量（volume）を変えられないため、
// Web Audio で読み込んで、音量を小さく絞ってから流す。
// お題やVoiceOverの声のじゃまにならないよう、ごく小さな音量にする。

import { unlockAudio, getAudioContext, ensureAudioContext } from './sound.js';
import { BGM_URL, BGM_VOLUME } from './config.js';
import { log } from './debug.js';

let playing = false;   // 再生中（または再生の準備中）か
let source = null;     // 今鳴っている音
let master = null;     // 音量
let buffer = null;     // 読み込んで変換した音のデータ
let loading = null;    // 読み込み中の処理
let generation = 0;    // オン・オフのたびに増やす（読み込み待ちの古い再生を取り消すため）

// 起動時に、曲の読み込みと変換を先に済ませておく（音を出すのは操作のあと）。
// こうしておくと、最初のキー操作のその場ですぐに鳴らせる。
// （iPadのSafariは、操作から時間がたってから鳴らそうとすると音が出ないことがある）
export function preloadBgm() {
  if (buffer) return Promise.resolve();
  if (!loading) {
    loading = fetch(BGM_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.arrayBuffer();
      })
      .then((data) => {
        // 音を出すための土台（AudioContext）は、iPadでは利用者の操作の中で作らないと
        // 鳴らなくなることがある。そこで変換だけは「音を出さない土台」で先に済ませる。
        // 変換した音のデータは、あとで作る本物の土台でもそのまま使える。
        const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
        const decoder = OAC ? new OAC(2, 1, 44100) : ensureAudioContext();
        if (!decoder) return;
        return new Promise((resolve, reject) => {
          decoder.decodeAudioData(data, resolve, reject);
        }).then((decoded) => { buffer = decoded; log('bgm ready', decoded.duration.toFixed(1) + 's'); });
      })
      .catch((err) => { log('bgm load failed:', err && err.message); })
      .finally(() => { loading = null; });
  }
  return loading;
}

export function isBgmPlaying() {
  return playing;
}

// キー操作のイベントの中で呼ぶ（Safariは操作がないと音を出せないため）
export async function startBgm() {
  const ctx = unlockAudio();
  if (!ctx || playing) return;
  playing = true;
  const myTurn = ++generation;

  // 読み込みが済んでいれば、待たずにその場で鳴らす
  if (!buffer) { log('bgm waiting for load'); await preloadBgm(); }
  // 待っている間にオフ（やオフ→オン）にされたら、この回は鳴らさない
  if (myTurn !== generation || !playing) return;
  if (!buffer) { playing = false; return; }
  log('bgm start, ctx', ctx.state);

  master = ctx.createGain();
  master.gain.setValueAtTime(0, ctx.currentTime);
  master.gain.linearRampToValueAtTime(BGM_VOLUME, ctx.currentTime + 3); // 3秒かけて少しずつ
  master.connect(ctx.destination);

  playSource(ctx);
  watchContext(ctx);
}

// 曲を最初から流す。最後まで行ったら最初に戻ってくり返す（loop）。
// 万一くり返しが止まってしまったときも、オンのままなら最初から流し直す。
function playSource(ctx) {
  const s = ctx.createBufferSource();
  s.buffer = buffer;
  s.loop = true;
  s.connect(master);
  s.onended = () => {
    log('bgm ended, ctx', ctx.state);
    if (playing && source === s && master) playSource(ctx);
  };
  s.start();
  source = s;
}

// iPadでは、VoiceOverやほかの音の影響で音が一時停止（interrupted / suspended）されることがある。
// そうなったら再開を試みる（だめでも、次のキー操作で再開する）
let watching = false;
function watchContext(ctx) {
  if (watching) return;
  watching = true;
  ctx.addEventListener('statechange', () => {
    log('audio state', ctx.state);
    if (playing && ctx.state !== 'running' && ctx.state !== 'closed') {
      ctx.resume().catch(() => {});
    }
  });
}

export function stopBgm() {
  if (!playing) return;
  playing = false;
  generation += 1;
  const ctx = getAudioContext();
  if (!ctx || !source) return; // まだ鳴り始めていない
  const oldSource = source;
  const oldMaster = master;
  const now = ctx.currentTime;
  oldMaster.gain.cancelScheduledValues(now);
  oldMaster.gain.setValueAtTime(oldMaster.gain.value, now);
  oldMaster.gain.linearRampToValueAtTime(0, now + 1); // 1秒かけて消す
  setTimeout(() => {
    oldSource.onended = null;
    try { oldSource.stop(); } catch { /* すでに止まっている */ }
    oldSource.disconnect();
    oldMaster.disconnect();
  }, 1100);
  source = null;
  master = null;
}
