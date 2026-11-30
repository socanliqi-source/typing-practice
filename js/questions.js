// お題の読み込み。
// 1. Googleスプレッドシート（公開CSV）から最新のお題を取得し、端末に保存する
// 2. 取得できないとき（オフラインなど）は、前回端末に保存したお題を使う
// 3. それもなければ、アプリに同梱した data/questions.csv を使う

import { SHEET_CSV_URL, SHEET_TIMEOUT } from './config.js';
import { findWrongScript, isAlphabetQuestion } from './judge.js';
import { log } from './debug.js';

export const MODES = {
  medical: '医療',
  daily: '普段',
  english: '英字',
};

const CACHE_KEY = 'typing-practice:questions';

export const SOURCE_LABELS = {
  sheet: 'スプレッドシート（最新）',
  cache: '端末に保存したお題',
  bundled: 'アプリ内のお題',
};

// 戻り値：{ rows, source, skipped, filled }
// スプレッドシート（または端末の保存）に、あるモードのお題が1件もないときは、
// そのモードだけ同梱CSVのお題で補う（filled に補ったモード名が入る）
export async function loadQuestions() {
  const result = await loadPrimary();
  if (result.source === 'bundled') return { ...result, filled: [] };
  const missing = Object.keys(MODES).filter((m) => !result.rows.some((q) => q.mode === m));
  if (missing.length === 0) return { ...result, filled: [] };
  try {
    const bundled = parseQuestions(await fetchText('data/questions.csv', SHEET_TIMEOUT));
    const extra = bundled.rows.filter((q) => missing.includes(q.mode));
    log('filled from bundled csv:', missing.join(','), extra.length);
    return { ...result, rows: [...result.rows, ...extra], filled: missing.filter((m) => extra.some((q) => q.mode === m)) };
  } catch (err) {
    log('bundled fill failed:', err.message);
    return { ...result, filled: [] };
  }
}

async function loadPrimary() {
  if (SHEET_CSV_URL) {
    try {
      const csv = await fetchText(SHEET_CSV_URL, SHEET_TIMEOUT);
      const parsed = parseQuestions(csv);
      if (parsed.rows.length === 0) throw new Error('お題が1件もありません');
      saveCache(csv);
      return { ...parsed, source: 'sheet' };
    } catch (err) {
      log('sheet failed:', err.message);
    }
  }

  const cached = loadCache();
  if (cached) {
    const parsed = parseQuestions(cached);
    if (parsed.rows.length) return { ...parsed, source: 'cache' };
  }

  const csv = await fetchText('data/questions.csv', SHEET_TIMEOUT);
  return { ...parseQuestions(csv), source: 'bundled' };
}

async function fetchText(url, timeout) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

function saveCache(csv) {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({ savedAt: Date.now(), csv }));
  } catch (err) {
    log('cache save failed:', err.message);
  }
}

function loadCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? JSON.parse(raw).csv : null;
  } catch {
    return null;
  }
}

// ---------- CSV ----------

// 1列目＝モード（医療／普段／英字）、2列目＝お題。3列目以降（メモなど）は無視する。
// 医療・普段のお題はひらがな、英字のお題は英字（単語の間の半角スペースは可）。
// 見出し行やモードが空の行は飛ばす。正解できない文字が入っている行は飛ばす。
export function parseQuestions(text) {
  const rows = [];
  const skipped = [];
  for (const cells of parseCsv(text)) {
    const mode = (cells[0] || '').trim();
    const question = (cells[1] || '').trim();
    if (!question) continue;
    let key = null;
    if (mode.includes(MODES.medical)) key = 'medical';
    else if (mode.includes(MODES.daily)) key = 'daily';
    else if (mode.includes(MODES.english)) key = 'english';
    if (!key) continue; // 見出し行など
    const usable = key === 'english' ? isAlphabetQuestion(question) : !findWrongScript(question);
    if (!usable) {
      skipped.push(question);
      continue;
    }
    rows.push({ mode: key, text: question });
  }
  if (skipped.length) log('skipped (unusable characters):', skipped.join(' / '));
  return { rows, skipped };
}

// ダブルクォートで囲まれた値（中にカンマや改行があるもの）にも対応した、簡単なCSV読み取り
export function parseCsv(text) {
  const out = [];
  let row = [];
  let cell = '';
  let quoted = false;
  text = text.replace(/^﻿/, '');
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') {
      quoted = true;
    } else if (c === ',') {
      row.push(cell); cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); out.push(row); row = []; cell = '';
    } else {
      cell += c;
    }
  }
  if (cell !== '' || row.length) { row.push(cell); out.push(row); }
  return out;
}

// 重複なしでランダムに n 問選ぶ
export function pickQuestions(all, mode, n) {
  const list = all.filter((q) => q.mode === mode).map((q) => q.text);
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list.slice(0, n);
}
