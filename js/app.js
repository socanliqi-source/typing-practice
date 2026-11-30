// タイピング練習アプリ 本体（読み上げ・入力・Enter2回で回答・正誤判定・振り返り）

import { announce } from './announcer.js';
import { isCorrect, findWrongScript, WRONG_SCRIPT_MESSAGES, spellOut } from './judge.js';
import { unlockAudio, playBuzzer } from './sound.js';
import { loadQuestions, pickQuestions, SOURCE_LABELS } from './questions.js';
import { log } from './debug.js';
import { recordToday, streakMessage } from './streak.js';
import { startBgm, stopBgm, preloadBgm } from './bgm.js';
import { BGM_DEFAULT_ON } from './config.js';

const QUESTIONS_PER_ROUND = 10;
const SPACE_REPEAT_COUNT = 3;      // 空欄でスペースを3回 → お題を聞き直す
const SPACE_REPEAT_WINDOW = 2000;  // 3回の間隔（ミリ秒）
// モード選択の案内。BGMが今オンかオフかも伝える（起動直後は、キーを押すまで音が出ないため）
const guide = () => `医療用語編は1、普段使い編は0、英字編は2を押してください。BGMは今${bgmOn ? 'オン' : 'オフ'}です。切り替えは9です。`;
const MODE_KEYS_HINT = '1か0か2を押してください。';
const BGM_KEY = 'typing-practice:bgm';
const START_DELAY = 700;           // モードを選んでから1問目を読むまで（ミリ秒）
const MODE_NAMES = { medical: '医療用語編', daily: '普段使い編', english: '英字編' };

const field = document.getElementById('field');
const ui = {
  title: document.getElementById('screen-title'),
  progress: document.getElementById('progress'),
  question: document.getElementById('question-text'),
  message: document.getElementById('message'),
  review: document.getElementById('review'),
};

// state: loading → mode（モード選択）→ typing（入力中）⇄ confirm（確認待ち）→ ... → mode
const app = {
  state: 'loading',
  all: [],
  mode: null,
  round: [],
  index: 0,
  results: [],
  lastReview: null,
  refocusPending: false,
  composing: false,
  lastCompositionEnd: 0,
  confirmedValue: null,
  firstEnterTimer: null,
  ignoreInputUntil: 0,
  spaceCount: 0,
  lastSpaceAt: 0,
};

// ---------- 表示と読み上げ ----------

function say(text) {
  ui.message.textContent = text;
  announce(text);
  log('SAY', text);
}

function currentQuestion() {
  return app.round[app.index];
}

// 英字編では、英字を1文字ずつ読む（日本語の声では英単語の読みがあいまいになるため）
function speakable(text) {
  return app.mode === 'english' ? spellOut(text) : text;
}

function questionSpeech() {
  return `第${app.index + 1}問。${speakable(currentQuestion())}`;
}

// ---------- モード選択 ----------

function showModeSelect(prefix = '') {
  app.state = 'mode';
  app.mode = null;
  field.value = '';
  ui.title.textContent = 'タイピング練習';
  ui.progress.textContent = '1：医療用語編　0：普段使い編　2：英字編';
  ui.question.textContent = '';
  say(prefix + guide());
}

function selectMode(digit) {
  if (digit === '1') startRound('medical');
  else if (digit === '0') startRound('daily');
  else if (digit === '2') startRound('english');
  else if (digit === '9') toggleBgm();
  else say(MODE_KEYS_HINT);
}

// ---------- BGM（モード選択画面の9で切り替え。設定は端末に保存） ----------

function loadBgmSetting() {
  try {
    const v = localStorage.getItem(BGM_KEY);
    return v === null ? BGM_DEFAULT_ON : v === 'on';
  } catch {
    return BGM_DEFAULT_ON;
  }
}

let bgmOn = loadBgmSetting();

function toggleBgm() {
  bgmOn = !bgmOn;
  try { localStorage.setItem(BGM_KEY, bgmOn ? 'on' : 'off'); } catch { /* 保存できなくても続ける */ }
  if (bgmOn) startBgm();
  else stopBgm();
  say(bgmOn ? 'BGMをオンにしました。' : 'BGMをオフにしました。');
}

// 利用者の操作のたびに呼ぶ。Safariは操作がないと音を出せないので、最初の操作でBGMを始める
function onUserGesture() {
  unlockAudio();
  if (bgmOn) startBgm();
}

// iPadの日本語入力は、入力欄を空にしても「変換前の文字」を内部に持ち続けることがある。
// そのままだと、モード選択で押した数字があとで回答に混ざるので、
// 入力欄からいったんフォーカスを外して戻し、日本語入力の状態をリセットする。
// （キー操作のイベントの中で呼ぶこと。そうしないとiPadではフォーカスが戻らない）
//
// 外してすぐ戻すと、iPadが「外れた」ことに気づかず、数字が残ったままになる。
// そこで、キーを押したとき（keydown）に外し、キーを離したとき（keyup）に戻す。
// keyup が届かなかったときのために、少したったら自動でも戻す。
let refocusTimer = null;

function resetIme() {
  field.blur();
  field.value = '';
  app.composing = false;
  app.refocusPending = true;
  log('resetIme: blur');
  clearTimeout(refocusTimer);
  refocusTimer = setTimeout(refocusField, 600);
}

function refocusField() {
  clearTimeout(refocusTimer);
  if (!app.refocusPending) return;
  app.refocusPending = false;
  field.value = '';
  field.focus();
  log('resetIme: focus', document.activeElement === field);
}

document.addEventListener('keyup', () => {
  if (app.refocusPending) refocusField();
});


function startRound(mode) {
  const round = pickQuestions(app.all, mode, QUESTIONS_PER_ROUND);
  if (round.length === 0) {
    say(`${MODE_NAMES[mode]}のお題がありません。` + guide());
    return;
  }
  // 状態を先に切り替える（途中で何か失敗しても、モード選択のまま固まらないように）
  app.state = 'busy';
  app.mode = mode;
  app.round = round;
  app.index = 0;
  app.results = [];
  app.lastReview = null;
  if (ui.review) ui.review.hidden = true;
  ui.title.textContent = MODE_NAMES[mode];
  // 数字キーを押した直後は、VoiceOverがキーの読み上げや入力欄の変化を話すため、
  // すぐにお題を出すと打ち消されることがある。少し待ってから読み上げる。
  // （入力欄の名前を途中で変えると、それも読み上げが割り込む原因になるので変えない）
  // 待っている間に入った文字（日本語入力の「１」など）は消す。
  field.value = '';
  app.ignoreInputUntil = Date.now() + START_DELAY;
  setTimeout(() => askQuestion(`${MODE_NAMES[mode]}です。`), START_DELAY);
}

// ---------- 出題と回答 ----------

function askQuestion(prefix = '') {
  app.state = 'typing';
  app.confirmedValue = null;
  field.value = '';
  ui.progress.textContent = `${app.index + 1} / ${app.round.length}`;
  ui.question.textContent = currentQuestion();
  say(prefix + questionSpeech());
}

// 1回目のEnter：入力を確かめて「これでよろしいですか？」
function firstEnter({ silentIfEmpty = false } = {}) {
  if (app.state !== 'typing') return;
  // （ここに来るのは文字が確定したあとなので、入力欄を書き換えても日本語入力は乱れない）

  // 練習中のBGM切り替え：9だけを打ってEnter
  // （日本語入力が数字をつかまえてしまうため、練習中は9のあとにEnterで確定してもらう）
  const compact = toHalfWidth(field.value).replace(/[\s　]/g, '');
  if (/^[0-9]+$/.test(compact)) {
    field.value = '';
    if (compact.includes('9')) toggleBgm();
    return;
  }

  // iPadの日本語入力は、モード選択の画面で押した数字（９や１など）を内部に残し、
  // 回答にくっつけてしまうことがある。お題はひらがなか英字だけなので、
  // 回答に混ざった数字と、先頭の空白は取り除く。
  if (/[0-9０-９]|^[\s　]/.test(field.value)) {
    log('strip digits', JSON.stringify(field.value));
    field.value = field.value.replace(/[0-9０-９]/g, '').replace(/^[\s　]+/, '');
  }
  const value = field.value;
  if (!value.trim()) {
    if (!silentIfEmpty) say('まだ入力されていません。');
    return;
  }
  const wrong = findWrongScript(value, app.mode);
  if (wrong) {
    say(WRONG_SCRIPT_MESSAGES[wrong]);
    return;
  }
  app.state = 'confirm';
  app.confirmedValue = value;
  say('これでよろしいですか？'); // 入力内容は読み上げない
}

// 2回目のEnter：回答を送る
function submit() {
  const answer = field.value;
  const question = currentQuestion();
  const correct = isCorrect(answer, question, app.mode);
  app.results.push({ question, answer, correct });
  log('SUBMIT', JSON.stringify({ question, answer, correct }));

  field.value = '';
  app.confirmedValue = null;
  app.index += 1;

  const feedback = correct ? '正解です。' : `入力は、${speakable(answer)}、です。`;
  const hasNext = app.index < app.round.length;

  if (correct) {
    next(feedback, hasNext);
  } else {
    // ブブーを先に鳴らし、鳴り終わるころに読み上げる
    app.state = 'busy';
    playBuzzer();
    setTimeout(() => next(feedback, hasNext), 600);
  }
}

function next(feedback, hasNext) {
  if (hasNext) {
    askQuestion(feedback);
  } else {
    review(feedback);
  }
}

// ---------- 振り返り（10問終了後） ----------

function buildReview() {
  const total = app.results.length;
  const mistakes = app.results.filter((r) => !r.correct);
  const score = total - mistakes.length;
  let text = `${total}問終わりました。${total}問中${score}問正解です。`;
  if (mistakes.length === 0) {
    text += '全問正解です。';
  } else {
    text += '間違えた問題です。';
    for (const m of mistakes) {
      text += `${speakable(m.question)}、を、${speakable(m.answer)}、と打ちました。`;
    }
  }
  const streak = recordToday();
  const streakText = streakMessage(streak);
  text += streakText;
  return { text, score, total, mistakes, streakText };
}

function showReviewOnScreen({ score, total, mistakes, streakText }) {
  if (!ui.review) return;
  ui.review.innerHTML = '';
  const head = document.createElement('p');
  head.textContent = `${total}問中 ${score}問正解　${streakText}`;
  ui.review.appendChild(head);
  if (mistakes.length) {
    const ul = document.createElement('ul');
    for (const m of mistakes) {
      const li = document.createElement('li');
      li.textContent = `「${m.question}」を「${m.answer}」と打ちました`;
      ul.appendChild(li);
    }
    ui.review.appendChild(ul);
  }
  ui.review.hidden = false;
}

function review(feedback) {
  const result = buildReview();
  app.lastReview = result.text;
  showReviewOnScreen(result);
  showModeSelect(`${feedback}${result.text}続けて練習するときは、`);
}

function handleEnter() {
  if (app.state === 'typing') firstEnter();
  else if (app.state === 'confirm') submit();
}

// 日本語入力の確定Enterのあと、文字が欄に入りきってから判定する
function scheduleFirstEnter() {
  clearTimeout(app.firstEnterTimer);
  app.firstEnterTimer = setTimeout(() => firstEnter({ silentIfEmpty: true }), 60);
}

// ---------- 聞き直し（空欄でスペース3回） ----------

function countSpace() {
  const now = Date.now();
  if (now - app.lastSpaceAt > SPACE_REPEAT_WINDOW) app.spaceCount = 0;
  app.spaceCount += 1;
  app.lastSpaceAt = now;
  log('SPACE', app.spaceCount);
  if (app.spaceCount >= SPACE_REPEAT_COUNT) {
    app.spaceCount = 0;
    // 練習の直後なら、振り返りももう一度読む
    if (app.state === 'mode') say((app.lastReview || '') + guide());
    else if (app.state === 'typing' || app.state === 'confirm') say(questionSpeech());
  }
}

// ---------- キー判定の小道具 ----------

function toHalfWidth(s) {
  return s.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0));
}

function digitFromKey(e) {
  const m = /^(?:Digit|Numpad)(\d)$/.exec(e.code || '');
  if (m) return m[1];
  const k = toHalfWidth(e.key || '');
  return /^\d$/.test(k) ? k : null;
}

function isSpaceKey(e) {
  return e.key === ' ' || e.key === '　' || e.code === 'Space';
}

// ---------- イベント ----------

field.addEventListener('compositionstart', () => {
  app.composing = true;
  log('compositionstart');
  if (app.state === 'confirm') app.state = 'typing'; // 打ち直し始めた
});

field.addEventListener('compositionend', (e) => {
  app.composing = false;
  app.lastCompositionEnd = Date.now();
  log('compositionend', JSON.stringify(e.data), 'value=', JSON.stringify(field.value));
  // Safariでは確定Enterより先にcompositionendが届くことがある。ここでも1回目のEnterとして扱う
  if (app.state === 'typing') scheduleFirstEnter();
});

// キー操作は入力欄ではなく document で受ける（capture）。
// 入力欄からフォーカスが外れたまま戻らなかったとき（iPadでは、キー操作の外で呼んだ focus() が
// 効かないことがある）でも、モード選択の数字やEnterを取りこぼさないようにするため。
document.addEventListener('keydown', (e) => {
  onUserGesture();
  log('keydown', `key=${JSON.stringify(e.key)}`, `code=${e.code}`, `keyCode=${e.keyCode}`,
    `isComposing=${e.isComposing}`, `state=${app.state}`, `focused=${document.activeElement === field}`);

  // 入力欄が外れていたら、このキー操作の中で戻す（キー操作の中なら iPad でも確実に戻る）
  if (document.activeElement !== field && app.state !== 'loading') {
    app.refocusPending = true;
    refocusField();
  }

  const imeKey = e.isComposing || e.keyCode === 229;

  if (app.state === 'loading') { e.preventDefault(); return; }

  if (app.state === 'mode') {
    const d = digitFromKey(e);
    if (d) {
      e.preventDefault();
      app.ignoreInputUntil = Date.now() + 300;
      resetIme();
      selectMode(d);
    } else if (isSpaceKey(e) && !imeKey) {
      e.preventDefault();
      countSpace();
    }
    return;
  }

  if (app.state === 'busy') {
    if (e.key === 'Enter') e.preventDefault();
    return;
  }

  if (e.key === 'Enter') {
    // 日本語入力を確定するEnter（＝1回目のEnter）
    if (imeKey || app.composing || Date.now() - app.lastCompositionEnd < 120) {
      if (app.state === 'typing') scheduleFirstEnter();
      return;
    }
    // 確定済みの状態でのEnter
    e.preventDefault();
    handleEnter();
    return;
  }

  if (isSpaceKey(e) && !imeKey && !app.composing && field.value === '') {
    e.preventDefault();
    countSpace();
  }
}, true);

field.addEventListener('input', (e) => {
  log('input', `type=${e.inputType}`, `isComposing=${e.isComposing}`, 'value=', JSON.stringify(field.value));

  // モードを選んだ直後に入った文字（日本語入力の「１」など）は、日本語入力ごと消す
  if (Date.now() < app.ignoreInputUntil) { resetIme(); return; }

  if (app.state === 'mode') {
    // 日本語入力中に数字を押すと全角になるので、入力欄の中身からも拾う。
    // モード選択の画面では入力欄に文字を残さない（日本語入力ごと消す）
    // 日本語入力が前の数字（前回選んだ「１」など）を持ち続けていると、入力欄には「１０」のように
    // 複数の数字が入る。いちばん新しく押したキーは最後の数字なので、最後の数字で選ぶ。
    const value = field.value;
    const digits = toHalfWidth(e.data || value).match(/[0-9]/g)
      || toHalfWidth(value).match(/[0-9]/g);
    app.ignoreInputUntil = Date.now() + 300;
    resetIme();
    if (digits) selectMode(digits[digits.length - 1]);
    else if (value.trim()) say(MODE_KEYS_HINT);
    return;
  }

  if (app.state === 'busy' || app.state === 'loading') return;

  // 空欄に打たれた空白（スペースキー）は消して、聞き直しの回数に数える
  if (!app.composing && field.value !== '' && /^[\s　]+$/.test(field.value)) {
    field.value = '';
    countSpace();
    return;
  }

  // 「これでよろしいですか？」のあとに文字を直したら、入力中に戻す
  if (app.state === 'confirm' && field.value !== app.confirmedValue) {
    app.state = 'typing';
  }
});

// 画面のどこを触っても入力欄に戻る（音もここで有効にする）
document.addEventListener('click', (e) => {
  onUserGesture();
  if (e.target !== field) field.focus();
});
document.addEventListener('touchend', onUserGesture, { passive: true });

// 思わぬエラーが起きたら記録する（?debug=1 で画面に出る）
window.addEventListener('error', (e) => log('ERROR', e.message, `${e.filename}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => log('ERROR', String(e.reason)));

// ---------- 起動 ----------

async function init() {
  field.focus();
  try {
    const { rows, source, skipped, filled } = await loadQuestions();
    app.all = rows;
    log('loaded', rows.length, 'questions from', source);
    // 支援する方向けに、どこから読んだお題かを画面の下に出す（読み上げはしない）
    const sourceBox = document.getElementById('source');
    if (sourceBox) {
      sourceBox.textContent = `お題：${SOURCE_LABELS[source]}（${rows.length}問）` +
        (filled.length ? `　${filled.map((m) => MODE_NAMES[m]).join('・')}はアプリ内のお題を使用` : '') +
        (skipped.length ? `　使えない文字のため除外：${skipped.join('、')}` : '');
    }
    // 読み込み直後だと読み上げを取りこぼすことがあるので、少し待つ
    setTimeout(() => showModeSelect(), 800);
  } catch (err) {
    log('ERROR', err.message);
    say('お題を読み込めませんでした。インターネットの接続を確かめて、開き直してください。');
  }
}

init();

// BGMがオンの設定なら、音のファイルだけ先に読んでおく（鳴らすのは最初のキー操作のとき）
if (bgmOn) preloadBgm();

// オフラインでも開けるようにする（https か localhost のときだけ動く。GitHub Pagesでは有効）
if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('sw.js').catch((err) => log('sw failed:', err.message));
}
