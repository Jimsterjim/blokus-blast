/* Icons and the dice characters used for reactions. */
'use strict';
const I = (d, x = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${x}>${d}</svg>`;
const ICON = {
  menu: I('<path d="M4 7h16M4 12h16M4 17h16"/>'), back: I('<path d="M15 5l-7 7 7 7"/>'), close: I('<path d="M6 6l12 12M18 6L6 18"/>'),
  book: I('<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 14v3M8 20h8M9.5 20q.3-3 2.5-3t2.5 3"/>'),
  card: I('<rect x="5" y="3.5" width="14" height="17" rx="2.5"/><path d="M8.5 8h3M8.5 12h3M8.5 16h3M15 8h.6M15 12h.6M15 16h.6"/>'),
  chat: I('<path d="M4.5 5.5h15v10.5h-8.5L6.500 19.500V16h-2z"/>'), send: I('<path d="M5 12h13M12.500 6.500L18.500 12l-6 5.500"/>'),
  smile: I('<rect x="4" y="4" width="16" height="16" rx="4.500"/><path d="M8.500 13.500q3.500 3.600 7 0M9 9.300v.5M15 9.300v.5"/>'),
  x: '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.500 2.500l7 7M9.500 2.500l-7 7" stroke="#ff5a63" stroke-width="2.800" stroke-linecap="round"/></svg>',
  lead: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 15.500L2 6l4.700 3.600L10 3.500l3.300 6.100L18 6l-1 9.500z" fill="#f5a80b" stroke="#6a3a00" stroke-width="1.300" stroke-linejoin="round"/></svg>'
};
const EMOTES = ['Yay', 'Haha', 'Whoa', 'Grr', 'Cool', 'Oof'];
function emoteSVG(m, i) {
  const { hi, c, lo, pip } = SKINS[i] || SKINS.bone, ink = '#1b0a10';
  const L = (d, w = 5, s = ink) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const limb = d => L(d, 13) + L(d, 7, c), glove = (x, y) => `<circle cx="${x}" cy="${y}" r="8.5" fill="#fff" stroke="${ink}" stroke-width="3.5"/>`;
  const eye = (x, y, r, px = 0, py = 0, pr = r * .5) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#fff" stroke="${ink}" stroke-width="3"/><circle cx="${x + px}" cy="${y + py}" r="${pr}" fill="${ink}"/><circle cx="${x + px - pr * .35}" cy="${y + py - pr * .4}" r="${pr * .35}" fill="#fff"/>`;
  const star = (x, y, r, f) => `<path d="M${x} ${y - r}L${x + r * .3} ${y - r * .3}L${x + r} ${y}L${x + r * .3} ${y + r * .3}L${x} ${y + r}L${x - r * .3} ${y + r * .3}L${x - r} ${y}L${x - r * .3} ${y - r * .3}Z" fill="${f}" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>`;
  const legs = `<path d="M58 124v14M88 124v14" stroke="${ink}" stroke-width="13" stroke-linecap="round"/><path d="M58 124v12M88 124v12" stroke="${c}" stroke-width="7"/><path d="M44 146q0-11 14-11 9 0 9 11zM80 146q0-11 10-11 14 0 14 11z" fill="#fff" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round"/>`;
  // A toy block with a lit top and a shaded side
  const body = `<path d="M34 52L48 38H122L108 52Z" fill="${hi}"/><path d="M108 52L122 38V112L108 126Z" fill="${lo}"/><rect x="34" y="52" width="74" height="74" fill="${c}"/><path d="M41 59h26M41 59v18" stroke="${hi}" stroke-width="6" stroke-linecap="round" fill="none"/><path d="M34 52L48 38H122V112L108 126H34ZM34 52H108V126M108 52L122 38" fill="none" stroke="${ink}" stroke-width="4.5" stroke-linejoin="round"/>` + [[64, 45], [92, 45]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="5.5" ry="2.8" fill="${pip}"/>`).join('') + [[115, 57], [115, 82], [115, 107]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="3" ry="5" fill="${pip}"/>`).join('');
  const cheeks = `<ellipse cx="46" cy="98" rx="6" ry="4" fill="#ff7aa8" opacity=".65"/><ellipse cx="97" cy="98" rx="6" ry="4" fill="#ff7aa8" opacity=".65"/>`;
  const X = (x, y) => L(`M${x - 7} ${y - 7}L${x + 7} ${y + 7}M${x + 7} ${y - 7}L${x - 7} ${y + 7}`, 5);
  const art = [
    // Yay: arms up, big grin, confetti
    () => limb('M36 84Q14 72 14 44') + limb('M112 80Q136 70 138 40') + glove(14, 40) + glove(138, 36) + legs + body + eye(56, 78, 10, 1, -2) + eye(87, 78, 10, 1, -2) + cheeks +
      `<path d="M52 95H91Q89 117 71 117T52 95Z" fill="#6b1230" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/><path d="M60 110Q71 103 82 110 78 117 71 117T60 110Z" fill="#ff6f91"/>` +
      star(34, 22, 9, '#facc15') + star(118, 18, 7, '#fff') + `<rect x="66" y="8" width="8" height="8" rx="1.5" fill="#22c55e" transform="rotate(25 70 12)"/><rect x="92" y="22" width="7" height="7" rx="1.5" fill="#f472b6" transform="rotate(-20 95 25)"/><rect x="48" y="26" width="6" height="6" rx="1.5" fill="#60a5fa"/>`,
    // Haha: eyes squeezed shut, tears, holding its belly
    () => legs + body + L('M46 72L60 79L46 86') + L('M97 72L83 79L97 86') + `<path d="M48 91H94Q93 119 71 119T48 91Z" fill="#6b1230" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/><path d="M53 93H89V99H53Z" fill="#fff"/><path d="M58 112Q71 102 84 112 79 119 71 119T58 112Z" fill="#ff6f91"/>` +
      `<path d="M30 74Q16 84 22 92T36 86ZM112 72Q128 80 124 90T110 86Z" fill="#7dd3fc" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>` + limb('M34 104Q18 116 42 121') + limb('M112 102Q130 116 102 122') + glove(46, 121) + glove(98, 122),
    // Whoa: huge eyes, round mouth, hands on cheeks
    () => legs + body + eye(54, 73, 14, 0, 0, 5) + eye(89, 73, 14, 0, 0, 5) + L('M42 52Q50 45 59 50', 4.5) + L('M84 50Q92 45 101 52', 4.5) + `<ellipse cx="71" cy="106" rx="10" ry="13" fill="#6b1230" stroke="${ink}" stroke-width="4"/>` + limb('M34 116Q16 116 32 101') + limb('M112 114Q130 112 112 100') + glove(37, 100) + glove(106, 100) + L('M66 26V10M42 28L34 14M94 26L102 12', 5, '#facc15'),
    // Grr: angry brows, clenched teeth, steam
    () => limb('M36 100Q14 98 18 120') + limb('M112 98Q134 96 130 118') + glove(19, 121) + glove(130, 119) + legs + body + `<rect x="34" y="52" width="74" height="28" fill="#dc2626" opacity=".28"/>` + eye(55, 82, 10, 3, 1) + eye(88, 82, 10, -3, 1) + L('M40 64L65 76', 7) + L('M103 64L78 76', 7) +
      `<rect x="50" y="100" width="43" height="16" rx="5" fill="#fff" stroke="${ink}" stroke-width="4"/>` + L('M61 100V116M71.5 100V116M82 100V116', 3) + [[24, 34], [132, 28]].map(([x, y]) => `<path d="M${x - 11} ${y + 4}a8 8 0 0 1 4-13 9 9 0 0 1 16 1 7 7 0 0 1 1 13z" fill="#fff" stroke="${ink}" stroke-width="3" stroke-linejoin="round"/>`).join(''),
    // Cool: shades, smirk, thumbs up
    () => limb('M36 100Q18 106 30 118') + glove(33, 118) + legs + body + `<path d="M38 68H104V74Q103 90 90 90 77 90 74 77H68Q65 90 52 90 39 90 38 74Z" fill="${ink}" stroke="${ink}" stroke-width="4" stroke-linejoin="round"/><path d="M45 74L55 74 48 84ZM80 74L90 74 83 84Z" fill="#fff" opacity=".6"/>` + L('M57 104Q75 114 90 99', 5) + limb('M112 104Q134 106 134 88') +
      `<path d="M128 74Q126 58 133 57T139 70H146Q150 71 149 76L147 87Q146 91 141 91H128Q124 91 124 86V78Q124 74 128 74Z" fill="#fff" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round"/>` + star(22, 60, 9, '#facc15') + star(30, 34, 6, '#fff'),
    // Oof: X eyes, tongue out, bandage, stars circling
    () => limb('M36 102Q16 108 14 128') + limb('M112 100Q134 106 134 126') + glove(14, 130) + glove(134, 128) + legs + body + X(55, 80) + X(88, 80) + L('M50 106Q58 98 66 105T82 104 94 103', 5) + `<path d="M74 106Q74 123 83 122T89 105Z" fill="#ff6f91" stroke="${ink}" stroke-width="3.5" stroke-linejoin="round"/><g transform="rotate(-24 92 60)"><rect x="78" y="55" width="28" height="11" rx="5" fill="#ffe0b8" stroke="${ink}" stroke-width="3"/><path d="M89 58v5M94 58v5" stroke="#c98f55" stroke-width="2.5"/></g><ellipse cx="76" cy="22" rx="46" ry="11" fill="none" stroke="#fff" stroke-width="3" stroke-dasharray="5 7" opacity=".8"/>` + star(34, 18, 10, '#facc15') + star(78, 32, 9, '#facc15') + star(118, 16, 10, '#facc15')
  ];
  return `<svg viewBox="0 0 152 152" aria-hidden="true"><g>${(art[m] || art[0])()}</g></svg>`;
}
