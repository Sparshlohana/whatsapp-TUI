const unicode = require('blessed/lib/unicode');

// blessed's width tables predate emoji and count every emoji as 1 column,
// while terminals draw them 2 wide. That mismatch shifts the rest of the row
// and scatters text across panes, so teach blessed the real widths.
const STRIP = /[\u{FE0E}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}]/gu;
const WIDE_EMOJI = /((?![\u{1F1E6}-\u{1F1FF}\u{1F3FB}-\u{1F3FF}])\p{Emoji_Presentation})/gu;

// Emoji newer than Unicode 11. VS Code's terminal (xterm.js, unicode11 table)
// gives these a single cell, so they must stay 1 wide there; a trailing space
// leaves room for the glyph to overflow into.
const NEW_EMOJI_RANGES = [
  [0x1f6d6, 0x1f6d8], [0x1f6dc, 0x1f6df], [0x1f6fb, 0x1f6fc], [0x1f7f0, 0x1f7f0],
  [0x1f90c, 0x1f90c], [0x1f972, 0x1f972], [0x1f977, 0x1f979], [0x1f9a3, 0x1f9a4],
  [0x1f9ab, 0x1f9ad], [0x1f9cb, 0x1f9cc], [0x1fa74, 0x1fa77], [0x1fa7b, 0x1fa7c],
  [0x1fa83, 0x1fa8a], [0x1fa8e, 0x1fa8f], [0x1fa96, 0x1fac6], [0x1fac8, 0x1fac8],
  [0x1facd, 0x1fadc], [0x1fadf, 0x1faea], [0x1faef, 0x1faf8],
];
const NEW_EMOJI = new RegExp(
  `([${NEW_EMOJI_RANGES.map(([a, b]) => `\\u{${a.toString(16)}}-\\u{${b.toString(16)}}`).join('')}])`,
  'gu'
);
const inRanges = (cp, ranges) => ranges.some(([a, b]) => cp >= a && cp <= b);

const isStripped = (cp) =>
  cp === 0xfe0e || cp === 0xfe0f || cp === 0x200d ||
  (cp >= 0x1f3fb && cp <= 0x1f3ff) || (cp >= 0xe0020 && cp <= 0xe007f);

let patched = false;

function patchEmojiWidth({
  legacyTerminal = process.env.TERM_PROGRAM === 'vscode' || process.env.WP_CHAT_NARROW_EMOJI === '1',
} = {}) {
  if (patched) return;
  patched = true;

  const isNarrow = (cp) => legacyTerminal && inRanges(cp, NEW_EMOJI_RANGES);
  const isWide = (cp) =>
    !(cp >= 0x1f1e6 && cp <= 0x1f1ff) &&
    !(cp >= 0x1f3fb && cp <= 0x1f3ff) &&
    !isNarrow(cp) &&
    /\p{Emoji_Presentation}/u.test(String.fromCodePoint(cp));

  const origCharWidth = unicode.charWidth;
  unicode.charWidth = function charWidth(str, i) {
    const cp = typeof str === 'number' ? str : unicode.codePointAt(str, i || 0);
    if (cp > 0x7f) {
      if (isStripped(cp)) return 0;
      if (isWide(cp)) return 2;
    }
    return origCharWidth(str, i);
  };

  const origAll = unicode.chars.all;
  unicode.chars.all = {
    [Symbol.replace](str, rep) {
      let s = String(str).replace(STRIP, '').replace(origAll, rep);
      if (legacyTerminal) {
        const parts = s.split(NEW_EMOJI);
        s = parts
          .map((p, idx) => {
            if (idx % 2) return p;
            const body = p.replace(WIDE_EMOJI, rep);
            return idx > 0 && body[0] !== ' ' ? ` ${body}` : body;
          })
          .join('');
      } else {
        s = s.replace(WIDE_EMOJI, rep);
      }
      return s;
    },
  };
}

module.exports = { patchEmojiWidth };
