// アプリの設定。
//
// SHEET_CSV_URL：お題を管理するGoogleスプレッドシートを「ウェブに公開」したときの
// CSVのアドレス（https://docs.google.com/spreadsheets/d/e/.../pub?...output=csv）。
// 空のままなら、アプリに同梱した data/questions.csv を使う。
//
// ※このアドレスは公開を前提にしたもので、秘密の情報ではありません。
//   ただし、知っている人は誰でもお題の一覧を見られます。
export const SHEET_CSV_URL =
  'https://docs.google.com/spreadsheets/d/e/2PACX-1vS8_A6U1pGEdiKBy_UrfeaRa5cZnpEb5HF0UVVPSFEJDfgpFUEBHyiC6vBgR6e1Qc406d0IUmkSxbHh/pub?gid=0&single=true&output=csv';

// 画面の下にキー操作の記録を出すか（開発中の確認用。公開する前に false にする）
export const DEBUG_LOG = false;

// BGMの音声ファイル。差し替えるときは、このファイルを置き換える
export const BGM_URL = 'assets/bgm.mp3';

// BGMの音量（0〜1。1が元の音量）。大きすぎるとVoiceOverの声が聞き取りにくくなるので、ごく小さくしている
export const BGM_VOLUME = 0.08;

// 初めて使うときにBGMをオンにしておくか（モード選択画面の9で切り替え、その設定は保存される）
export const BGM_DEFAULT_ON = false;

// スプレッドシートの読み込みを待つ最大時間（ミリ秒）。過ぎたら保存済みのお題を使う
export const SHEET_TIMEOUT = 6000;
