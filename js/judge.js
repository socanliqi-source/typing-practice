// 正誤判定

// 句読点と空白は、あってもなくても正解にする
const IGNORED = /[、。，．,.\s　]/g;

export function normalize(text) {
  return text.normalize('NFC').replace(IGNORED, '');
}

// 英字は、全角を半角にそろえ、大文字・小文字を区別せず、空白を無視して比べる
export function normalizeAlphabet(text) {
  return text.normalize('NFKC').toLowerCase().replace(/[\s　]/g, '');
}

// mode が 'english'（英字編）のときは英字として判定する
export function isCorrect(answer, question, mode) {
  if (mode === 'english') return normalizeAlphabet(answer) === normalizeAlphabet(question);
  return normalize(answer) === normalize(question);
}

// ひらがな以外に変換されていないかを調べる（不正解には数えず、打ち直してもらう）
const KANJI = /[㐀-䶿一-鿿豈-﫿々〆]/;
const KATAKANA = /[ァ-ヺヽ-ヿｦ-ﾝ]/; // 長音「ー」は除く
const ALPHABET = /[A-Za-zＡ-Ｚａ-ｚ]/;
const KANA = /[ぁ-ゖァ-ヺー]/;

export function findWrongScript(text, mode) {
  if (mode === 'english') {
    // 英字編では、かなや漢字が入っていたら知らせる（日本語入力のまま打っている）
    if (KANA.test(text) || KANJI.test(text)) return 'kana';
    return null;
  }
  if (KANJI.test(text)) return 'kanji';
  if (KATAKANA.test(text)) return 'katakana';
  if (ALPHABET.test(text)) return 'alphabet';
  return null;
}

// 英字編のお題として使えるか（英字と、単語の間の空白だけ）
export function isAlphabetQuestion(text) {
  return /^[A-Za-z]+(?: [A-Za-z]+)*$/.test(text);
}

export const WRONG_SCRIPT_MESSAGES = {
  kanji: '漢字に変換されています。ひらがなで打ち直してください。',
  katakana: 'カタカナに変換されています。ひらがなで打ち直してください。',
  alphabet: '英字が入力されています。かな入力に切り替えて、打ち直してください。',
  kana: 'かなが入力されています。英字入力に切り替えて、打ち直してください。',
};

// 英字を1文字ずつ読み上げるための読み方
const LETTER_NAMES = {
  a: 'エー', b: 'ビー', c: 'シー', d: 'ディー', e: 'イー', f: 'エフ', g: 'ジー',
  h: 'エイチ', i: 'アイ', j: 'ジェー', k: 'ケー', l: 'エル', m: 'エム', n: 'エヌ',
  o: 'オー', p: 'ピー', q: 'キュー', r: 'アール', s: 'エス', t: 'ティー', u: 'ユー',
  v: 'ブイ', w: 'ダブリュー', x: 'エックス', y: 'ワイ', z: 'ゼット',
};

// 例：'copy' → 'シー、オー、ピー、ワイ'。英字以外の文字はそのまま読ませる
export function spellOut(text) {
  return [...text.normalize('NFKC')]
    .map((c) => {
      if (/\s/.test(c)) return 'スペース';
      const lower = c.toLowerCase();
      if (!LETTER_NAMES[lower]) return c;
      return c === lower ? LETTER_NAMES[lower] : `大文字の${LETTER_NAMES[lower]}`;
    })
    .join('、');
}
