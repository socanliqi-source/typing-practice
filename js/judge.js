// 正誤判定

// 句読点と空白は、あってもなくても正解にする
const IGNORED = /[、。，．,.\s　]/g;

export function normalize(text) {
  return text.normalize('NFC').replace(IGNORED, '');
}

export function isCorrect(answer, question) {
  return normalize(answer) === normalize(question);
}

// ひらがな以外に変換されていないかを調べる（不正解には数えず、打ち直してもらう）
const KANJI = /[㐀-䶿一-鿿豈-﫿々〆]/;
const KATAKANA = /[ァ-ヺヽ-ヿｦ-ﾝ]/; // 長音「ー」は除く
const ALPHABET = /[A-Za-zＡ-Ｚａ-ｚ]/;

export function findWrongScript(text) {
  if (KANJI.test(text)) return 'kanji';
  if (KATAKANA.test(text)) return 'katakana';
  if (ALPHABET.test(text)) return 'alphabet';
  return null;
}

export const WRONG_SCRIPT_MESSAGES = {
  kanji: '漢字に変換されています。ひらがなで打ち直してください。',
  katakana: 'カタカナに変換されています。ひらがなで打ち直してください。',
  alphabet: '英字が入力されています。かな入力に切り替えて、打ち直してください。',
};
