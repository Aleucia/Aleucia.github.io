// Spell glyphs: the alternative spell notation to the wizard's writing circle
// (scripts/generate-spell-circles.py). Ported from spell_glyph_generator_3.html:
//
// * The spell's level picks the structure inside the main circle: a circle
//   through the seals for a cantrip (bold at 1st), two bold circles at 2nd,
//   and from 3rd a bold polygon with as many sides as the level, split into
//   cells by spokes from a central circle. The three seals sit on its lines.
// * Three inner circles hold the school, save and effect as drawn sigils.
// * Six groups of sigils are drawn around the outer ring, clockwise from the top:
//   components, area, duration, range, target, casting time (action). Counts
//   are written as Cistercian numerals.
//
// spells.json has no save, effect or target fields, so those - like the
// area of effect - are read from the rules text. spellGlyphAttributes()
// returns everything that was used, and the SVG's <desc> lists it.
//
// The glyph is drawn inline (not as an <img>) with currentColor, so it takes
// the page's colour; the filled circles use --glyph-bg.

// The three inner circles hold drawn sigils rather than font characters:
// each is a stroked path in a 40-unit box centred on its circle, built from
// a staff, crescents, rings, triangles and small terminal rings, in the
// manner of a summoning circle's seals. Dots are filled.
function sgLine(x1, y1, x2, y2) {
  return "M" + x1 + " " + y1 + "L" + x2 + " " + y2;
}
function sgPoly(points, closed) {
  return "M" + points.map(function (p) { return p[0] + " " + p[1]; }).join("L") + (closed ? "Z" : "");
}
function sgRing(cx, cy, r) {
  return "M" + (cx - r) + " " + cy + "a" + r + " " + r + " 0 1 0 " + 2 * r + " 0a" + r + " " + r + " 0 1 0 " +
    -2 * r + " 0";
}
// An arc from one point to another; sweep 1 bends clockwise.
function sgArc(x1, y1, x2, y2, r, sweep, large) {
  return "M" + x1 + " " + y1 + "A" + r + " " + r + " 0 " + (large ? 1 : 0) + " " + sweep + " " + x2 + " " + y2;
}
// A crescent of radius r whose horns point towards `deg` (0 = right, -90 = up).
function sgCrescent(cx, cy, r, deg) {
  const a = deg * Math.PI / 180;
  const vx = -Math.sin(a) * r, vy = Math.cos(a) * r;
  const h1 = [glyphFmt(cx + vx), glyphFmt(cy + vy)], h2 = [glyphFmt(cx - vx), glyphFmt(cy - vy)];
  return "M" + h1.join(" ") + "A" + r + " " + r + " 0 0 1 " + h2.join(" ") +
    "A" + r * 1.45 + " " + r * 1.45 + " 0 0 0 " + h1.join(" ");
}
// An open bowl of radius r whose mouth faces `deg` (-90 = up).
function sgBowl(cx, cy, r, deg) {
  const a = deg * Math.PI / 180;
  const vx = -Math.sin(a) * r, vy = Math.cos(a) * r;
  return "M" + glyphFmt(cx + vx) + " " + glyphFmt(cy + vy) + "A" + r + " " + r + " 0 0 1 " +
    glyphFmt(cx - vx) + " " + glyphFmt(cy - vy);
}

const GLYPH_SIGILS = {
  school: {
    // A dome over a threshold: the ward.
    "Abjuration": {
      d: [sgArc(-14, 3, 14, 3, 14, 1), sgLine(-19, 3, 19, 3), sgLine(0, -18, 0, 13), sgLine(-6, 9, 6, 9),
        sgRing(0, 16.5, 3.5)].join(""),
      dots: [[0, -4, 2.5]]
    },
    // A vessel with a thing rising out of it.
    "Conjuration": {
      d: [sgPoly([[-15, -2], [15, -2], [0, 18]], true), sgLine(0, -2, 0, -18), sgLine(-6, -12, 0, -18),
        sgLine(6, -12, 0, -18), sgLine(-8, -8, 8, -8)].join(""),
      dots: [[0, 5, 2.5]]
    },
    // The open eye under a crowned staff.
    "Divination": {
      d: [sgArc(-18, 4, 18, 4, 24, 1), sgArc(-18, 4, 18, 4, 24, 0), sgRing(0, 4, 5), sgLine(0, -5, 0, -18),
        sgLine(-5, -13, 5, -13)].join(""),
      dots: [[0, 4, 2]]
    },
    // Horns over a ring, the staff splitting into a fork: the lure.
    "Enchantment": {
      d: [sgCrescent(0, -12, 9, -90), sgRing(0, 3, 6), sgLine(0, 9, 0, 13), sgLine(0, 13, -6, 19),
        sgLine(0, 13, 6, 19)].join("")
    },
    // A burst of rays from a single point.
    "Evocation": {
      d: [sgRing(0, 0, 5)].concat([0, 45, 90, 135, 180, 225, 270, 315].map(function (deg, i) {
        const a = deg * Math.PI / 180, r2 = i % 2 ? 13 : 19;
        return sgLine(glyphFmt(8 * Math.cos(a)), glyphFmt(8 * Math.sin(a)),
          glyphFmt(r2 * Math.cos(a)), glyphFmt(r2 * Math.sin(a)));
      })).join(""),
      dots: [[0, 0, 2]]
    },
    // Two crescents back to back on a line: the mirror.
    "Illusion": {
      d: [sgCrescent(-13, 0, 11, 180), sgCrescent(13, 0, 11, 0), sgLine(-19, 0, 19, 0)].join(""),
      dots: [[-19, 0, 2], [19, 0, 2]]
    },
    // Downturned horns over an inverted cross.
    "Necromancy": {
      d: [sgCrescent(0, -8, 11, 90), sgLine(0, -8, 0, 13), sgLine(-8, 7, 8, 7), sgRing(0, 16.5, 3.5)].join(""),
      dots: [[-8, 7, 1.8], [8, 7, 1.8]]
    },
    // The serpent's ring, turning back on itself.
    "Transmutation": {
      d: [sgArc(14.1, 5.1, 7.5, -13, 15, 1, true), sgLine(7.5, -13, 0.3, -12.5), sgLine(7.5, -13, 4.3, -19.5),
        sgPoly([[0, -8], [7, 4], [-7, 4]], true)].join(""),
      dots: [[0, 0, 1.8]]
    }
  },
  save: {
    "None": { d: [sgRing(0, 0, 13), sgLine(-14, 14, 14, -14)].join("") },
    // The hammer.
    "Strength": {
      d: [sgPoly([[-11, -17], [11, -17], [11, -9], [-11, -9]], true), sgLine(0, -9, 0, 13), sgRing(0, 16.5, 3.5)].join("")
    },
    // The serpent: quick and turning.
    "Dexterity": {
      d: [sgArc(0, -16, 0, 0, 8, 0), sgArc(0, 0, 0, 16, 8, 1)].join(""),
      dots: [[0, -16, 2.2], [0, 16, 2.2]]
    },
    // The square of the body, its heart within.
    "Constitution": {
      d: [sgPoly([[-12, -12], [12, -12], [12, 12], [-12, 12]], true), sgRing(0, 0, 5),
        sgLine(-12, -12, -17, -17), sgLine(12, -12, 17, -17), sgLine(-12, 12, -17, 17), sgLine(12, 12, 17, 17)].join("")
    },
    // The triangle of the mind over its foundation.
    "Intelligence": {
      d: [sgPoly([[0, -17], [14, 8], [-14, 8]], true), sgLine(-18, 14, 18, 14), sgLine(0, 8, 0, 14)].join(""),
      dots: [[0, -1, 2.5]]
    },
    // The moon, and what it shows.
    "Wisdom": {
      d: [sgCrescent(-3, 0, 14, 0)].join(""),
      dots: [[8, 0, 3]]
    },
    // The crown.
    "Charisma": {
      d: [sgPoly([[-15, 8], [-15, -8], [-7.5, 1], [0, -14], [7.5, 1], [15, -8], [15, 8]], true),
        sgLine(-15, 14, 15, 14)].join(""),
      dots: [[-15, -11.5, 2], [0, -17.5, 2], [15, -11.5, 2]]
    },
    // The blade, point up.
    "Melee Attack": {
      d: [sgPoly([[-3, 6], [-3, -12], [0, -19], [3, -12], [3, 6]], false), sgLine(-10, 6, 10, 6), sgLine(0, 6, 0, 13),
        sgRing(0, 16.5, 3.5)].join("")
    },
    // The bow and its arrow.
    "Ranged Attack": {
      d: [sgArc(-4, -17, -4, 17, 19, 0), sgLine(-4, -17, -4, 17), sgLine(-18, 0, 18, 0), sgLine(18, 0, 12, -5),
        sgLine(18, 0, 12, 5), sgLine(-18, 0, -21, -4), sgLine(-14, 0, -17, -4)].join("")
    }
  },
  effect: {
    // The trident.
    "Aggressive": {
      d: [sgLine(0, -18, 0, 13), sgBowl(0, -12, 11, -90), sgLine(-11, -12, -11, -17), sgLine(11, -12, 11, -17),
        sgLine(-4, -14, 0, -18), sgLine(4, -14, 0, -18), sgRing(0, 16.5, 3.5)].join("")
    },
    // The shield.
    "Defensive": {
      d: ["M-13 -15L13 -15L13 0Q13 12 0 18Q-13 12 -13 0Z", sgLine(0, -15, 0, 18), sgLine(-13, -4, 13, -4)].join("")
    },
    // Two rings bound together: the chain.
    "Control": {
      d: [sgRing(-6, 0, 9), sgRing(6, 0, 9), sgLine(0, -18, 0, 18)].join(""),
      dots: [[0, -18, 2], [0, 18, 2]]
    },
    // Wings on a rising arrow.
    "Mobility": {
      d: [sgLine(0, 16, 0, -18), sgLine(-6, -12, 0, -18), sgLine(6, -12, 0, -18), sgArc(0, 0, -17, -8, 18, 1),
        sgArc(0, 0, 17, -8, 18, 0), sgArc(0, 7, -13, 1, 15, 1), sgArc(0, 7, 13, 1, 15, 0)].join("")
    },
    // The key.
    "Utility": {
      d: [sgRing(-11, 0, 6), sgLine(-5, 0, 19, 0), sgLine(12, 0, 12, 7), sgLine(17, 0, 17, 6)].join(""),
      dots: [[-11, 0, 2]]
    },
    // A crescent rising out of the ring: a thing called up.
    "Summoning": {
      d: [sgRing(0, 10, 7), sgLine(0, 3, 0, -9), sgCrescent(0, -9, 9, -90), sgLine(-4, 10, 4, 10)].join("")
    }
  }
};

// The mark for an effect that still lands on a successful save: a half-filled
// seal on the rim of the effect's circle.
const GLYPH_PARTIAL_SIGIL = { d: sgRing(0, 0, 7), half: true };

const GLYPH_NONE_SIGIL = { d: sgRing(0, 0, 13) + sgLine(-14, 14, 14, -14) };
const GLYPH_SELF_SIGIL = { d: sgRing(0, 0, 13), dots: [[0, 0, 4]] };
const GLYPH_CROSSHAIR_SIGIL = {
  d: [sgRing(0, 0, 9), sgLine(0, -17, 0, -12), sgLine(0, 12, 0, 17), sgLine(-17, 0, -12, 0), sgLine(12, 0, 17, 0)].join(""),
  dots: [[0, 0, 2.5]]
};
const GLYPH_EYE = sgArc(-17, 0, 17, 0, 22, 1) + sgArc(-17, 0, 17, 0, 22, 0) + sgRing(0, 0, 5);
const GLYPH_SPIRAL = "M0 0a3 3 0 0 1 6 0a6 6 0 0 1 -12 0a9 9 0 0 1 18 0a12 12 0 0 1 -24 0";
const GLYPH_HOURGLASS = {
  d: [sgPoly([[-9, -15], [9, -15], [-9, 15], [9, 15]], true), sgLine(-13, -15, 13, -15), sgLine(-13, 15, 13, 15)].join(""),
  dots: [[0, 11, 2.5]]
};
// The sun on the horizon.
const GLYPH_RISING_SUN = {
  d: [sgArc(-8, 7, 8, 7, 8, 1), sgLine(-18, 7, 18, 7)].concat([-90, -45, -135, -15, -165].map(function (deg) {
    const a = deg * Math.PI / 180;
    return sgLine(glyphFmt(12 * Math.cos(a)), glyphFmt(7 + 12 * Math.sin(a)),
      glyphFmt(18 * Math.cos(a)), glyphFmt(7 + 18 * Math.sin(a)));
  })).join("")
};
function sgStar(points, outer, inner) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const a = (i * 180 / points - 90) * Math.PI / 180, r = i % 2 ? inner : outer;
    pts.push([glyphFmt(r * Math.cos(a)), glyphFmt(r * Math.sin(a))]);
  }
  return sgPoly(pts, true);
}

// The sigils written around the outer ring, in the same 40-unit box.
const GLYPH_RING_SIGILS = {
  // A mouth and the sound leaving it.
  verbal: {
    d: [sgArc(-5, -6, -5, 6, 8, 1), sgArc(2, -11, 2, 11, 13, 1), sgArc(9, -16, 9, 16, 18, 1)].join(""),
    dots: [[-13, 0, 3]]
  },
  // The open hand.
  somatic: {
    d: [sgArc(-9, 3, 9, 3, 9, 0), sgLine(-9, 3, -14, -9), sgLine(-3, 2, -4, -16), sgLine(3, 2, 4, -16),
      sgLine(9, 3, 14, -9), sgLine(8, 8, 17, 4)].join("")
  },
  // The flask.
  material: {
    d: [sgPoly([[-3, -16], [-3, -6], [-12, 14], [12, 14], [3, -6], [3, -16]], false), sgLine(-6, -16, 6, -16),
      sgLine(-8, 6, 8, 6)].join("")
  },
  // The cut gem: a costly material or focus.
  costly: {
    d: [sgPoly([[-11, -5], [-5, -12], [5, -12], [11, -5], [0, 13]], true), sgLine(-11, -5, 11, -5),
      sgLine(-4, -5, 0, 13), sgLine(4, -5, 0, 13)].join("")
  },
  // The orb on its staff.
  focus: { d: [sgRing(0, -10, 6), sgLine(0, -4, 0, 17), sgLine(-5, 12, 5, 12)].join("") },
  // The candle: a mind held on the spell.
  concentration: {
    d: ["M0 -18C7 -10 6 -3 0 -1C-6 -3 -7 -10 0 -18Z", sgPoly([[-5, 3], [5, 3], [5, 17], [-5, 17]], true)].join("")
  },
  // A ring of candles.
  ritual: {
    d: sgRing(0, 0, 6),
    dots: [0, 72, 144, 216, 288].map(function (deg) {
      const a = (deg - 90) * Math.PI / 180;
      return [glyphFmt(14 * Math.cos(a)), glyphFmt(14 * Math.sin(a)), 2.5];
    })
  },
  area: {
    "None": GLYPH_NONE_SIGIL,
    "Target": GLYPH_CROSSHAIR_SIGIL,
    "Point": { d: sgPoly([[0, -10], [10, 0], [0, 10], [-10, 0]], true), dots: [[0, 0, 2.5]] },
    "Line": { d: [sgLine(-15, 0, 17, 0), sgLine(17, 0, 11, -5), sgLine(17, 0, 11, 5)].join(""), dots: [[-16, 0, 3]] },
    "Burst": {
      d: [0, 45, 90, 135, 180, 225, 270, 315].map(function (deg) {
        const a = deg * Math.PI / 180;
        return sgLine(glyphFmt(7 * Math.cos(a)), glyphFmt(7 * Math.sin(a)), glyphFmt(16 * Math.cos(a)),
          glyphFmt(16 * Math.sin(a)));
      }).join(""),
      dots: [[0, 0, 3.5]]
    },
    "Cone": { d: [sgPoly([[14, -13], [-15, 0], [14, 13]], false), sgArc(14, -13, 14, 13, 18, 1)].join(""), dots: [[-15, 0, 2.5]] },
    "Cube": {
      d: [sgPoly([[-12, -6], [6, -6], [6, 12], [-12, 12]], true), sgPoly([[-12, -6], [-6, -12], [12, -12], [12, 6], [6, 12]], false),
        sgLine(12, -12, 6, -6)].join("")
    },
    "Cylinder": {
      d: ["M-11 -10a11 4 0 1 0 22 0a11 4 0 1 0 -22 0", sgLine(-11, -10, -11, 10), sgLine(11, -10, 11, 10),
        "M-11 10a11 4 0 0 0 22 0"].join("")
    },
    "Sphere": { d: [sgRing(0, 0, 15), "M-15 0a15 5 0 1 0 30 0"].join("") }
  },
  duration: {
    "Instantaneous": { d: sgPoly([[5, -18], [-6, 1], [3, 1], [-5, 18]], false) + sgLine(-5, 18, -6, 11) + sgLine(-5, 18, 1, 14) },
    "Rounds": { d: [sgArc(14.1, 5.1, 7.5, -13, 15, 1, true), sgLine(7.5, -13, 0.3, -12.5), sgLine(7.5, -13, 4.3, -19.5)].join("") },
    "Minutes": GLYPH_HOURGLASS,
    "Hours": GLYPH_RISING_SUN,
    // Sun and moon: a day and a night.
    "Days": { d: [sgRing(-7, 0, 8), sgCrescent(9, 0, 9, 180)].join(""), dots: [[-7, 0, 2.5]] },
    "Indefinite": { d: "M0 0C5 -9 17 -9 17 0C17 9 5 9 0 0C-5 -9 -17 -9 -17 0C-17 9 -5 9 0 0" },
    "Special": { d: GLYPH_SPIRAL }
  },
  range: {
    "Self": GLYPH_SELF_SIGIL,
    // A fingertip meeting an orb.
    "Touch": { d: [sgRing(9, -9, 6), "M-16 16Q-8 2 3 -4", sgLine(-16, 16, -10, 4)].join("") },
    // A footprint.
    "Feet": {
      d: "M-6 5a6 10 0 1 0 12 0a6 10 0 1 0 -12 0",
      dots: [[-6, -10, 2], [-2, -13, 2.2], [3, -13, 2.2], [7, -10, 2]]
    },
    // The far mountains.
    "Miles": { d: [sgPoly([[-18, 12], [-7, -8], [0, 3], [7, -13], [18, 12]], false), sgLine(-18, 12, 18, 12)].join("") },
    "Sight": { d: GLYPH_EYE, dots: [[0, 0, 2.5]] },
    "Special": { d: GLYPH_SPIRAL }
  },
  target: {
    "None": GLYPH_NONE_SIGIL,
    "Self": GLYPH_SELF_SIGIL,
    "Target(s)": GLYPH_CROSSHAIR_SIGIL,
    "Area": { d: "M-14 -6V-14H-6M6 -14H14V-6M14 6V14H6M-6 14H-14V6", dots: [[0, 0, 2.5]] },
    // The chest.
    "Objects": { d: [sgPoly([[-14, -3], [14, -3], [14, 14], [-14, 14]], true), sgArc(-14, -3, 14, -3, 16, 1)].join(""), dots: [[0, 3, 2.5]] },
    // A figure.
    "Creature": { d: [sgRing(0, -9, 6), sgArc(-13, 17, 13, 17, 13, 1)].join("") },
    // The lashed eye.
    "You can see": {
      d: [GLYPH_EYE, sgLine(-8, 6.5, -11, 12), sgLine(0, 8, 0, 14), sgLine(8, 6.5, 11, 12)].join(""),
      dots: [[0, 0, 2.5]]
    },
    // A figure that hears.
    "Can understand you": {
      d: [sgRing(-6, -8, 5), sgArc(-16, 17, 4, 17, 10, 1), sgArc(4, -13, 4, -3, 6, 1), sgArc(9, -17, 9, 1, 10, 1)].join("")
    },
    // Three, one of them marked.
    "Choose": { d: sgRing(0, -9, 6.5), dots: [[0, -9, 2.5], [-10, 8, 2.5], [10, 8, 2.5]] }
  },
  action: {
    // The star with a spiral heart.
    "Action": { d: [sgStar(8, 18, 9), "M0 0a2 2 0 0 1 4 0a4 4 0 0 1 -8 0"].join("") },
    "Bonus Action": { d: sgStar(4, 17, 5) },
    // A strike turned back from a wall.
    "Reaction": {
      d: [sgLine(9, -17, 9, 17), sgPoly([[-17, -12], [6, 0], [-17, 12]], false), sgLine(-17, 12, -12, 5),
        sgLine(-17, 12, -9, 13)].join("")
    },
    "Minutes": GLYPH_HOURGLASS,
    "Hours": GLYPH_RISING_SUN
  }
};

// Counts are written in Cistercian numerals: one staff with a digit in each
// corner (units top right, tens top left, hundreds bottom right, thousands
// bottom left), so any count up to 9999 is a single narrow rune.
const GLYPH_CISTERCIAN = [
  [], [[0, 0, 1, 0]], [[0, 1, 1, 1]], [[0, 0, 1, 1]], [[0, 1, 1, 0]], [[0, 0, 1, 0], [0, 1, 1, 0]],
  [[1, 0, 1, 1]], [[0, 0, 1, 0], [1, 0, 1, 1]], [[0, 1, 1, 1], [1, 0, 1, 1]],
  [[0, 0, 1, 0], [0, 1, 1, 1], [1, 0, 1, 1]]
];
function glyphNumeral(n) {
  const w = 8, h = 9, top = 16;
  const parts = [sgLine(0, -top, 0, top)];
  String(Math.max(1, Math.min(9999, Math.round(n)))).split("").reverse().forEach(function (digit, place) {
    const sx = place % 2 ? -1 : 1, sy = place > 1 ? -1 : 1;
    GLYPH_CISTERCIAN[+digit].forEach(function (seg) {
      parts.push(sgLine(sx * seg[0] * w, sy * (seg[1] * h - top), sx * seg[2] * w, sy * (seg[3] * h - top)));
    });
  });
  return { d: parts.join(""), numeral: true };
}

const GLYPH_NUMBER_WORDS = {
  a: 1, an: 1, the: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, twelve: 12
};

function glyphText(spell) {
  return String((spell && spell.description) || "");
}

function glyphCastingTime(spell) {
  const text = String(spell.castingTime || "").toLowerCase();
  let match;
  if (/reaction/.test(text)) return { value: "Reaction" };
  if (/bonus action/.test(text)) return { value: "Bonus Action" };
  if ((match = text.match(/(\d+)\s*minute/))) return { value: "Minutes", count: +match[1] };
  if ((match = text.match(/(\d+)\s*hour/))) return { value: "Hours", count: +match[1] };
  return { value: "Action" };
}

function glyphRange(spell) {
  const text = String(spell.range || "").replace(/\s*\(.*\)/, "").trim().toLowerCase();
  let match;
  if (text === "self") return { value: "Self" };
  if (text === "touch") return { value: "Touch" };
  if (text === "sight") return { value: "Sight" };
  if ((match = text.match(/^(\d+)\s*(?:foot|feet)/))) return { value: "Feet", count: +match[1] };
  if ((match = text.match(/^(\d+)\s*miles?/))) return { value: "Miles", count: +match[1] };
  return { value: "Special" };
}

const GLYPH_AREA_SHAPES = {
  sphere: "Sphere", radius: "Sphere", emanation: "Burst", cone: "Cone", cube: "Cube",
  square: "Cube", cylinder: "Cylinder", line: "Line"
};
const GLYPH_AREA_PATTERN =
  /(\d+)[- ]foot(?:[- ](?:radius|diameter|long|wide))*[, ]*(?:[a-z-]+ )?(sphere|cone|cube|cylinder|line|emanation|square|radius)\b/i;

function glyphArea(spell) {
  // The range line is the most reliable ("Self (15-foot Cone)"); fall back
  // to the first shape the rules text mentions.
  const sources = [String(spell.range || ""), glyphText(spell)];
  for (let i = 0; i < sources.length; i++) {
    const match = sources[i].match(GLYPH_AREA_PATTERN);
    if (match) return { value: GLYPH_AREA_SHAPES[match[2].toLowerCase()], count: +match[1] };
  }
  if (/\ba point\b/i.test(glyphText(spell))) return { value: "Point" };
  return { value: "None" };
}

function glyphComponents(spell) {
  const text = String(spell.components || "");
  const letters = text.replace(/\(.*\)/, "").split(",").map(function (s) { return s.trim().toUpperCase(); });
  const material = letters.indexOf("M") === -1 ? "None"
    : /\bworth\b|\d+\+?\s*GP\b/i.test(text) ? "Expensive Material" : "Material";
  return {
    verbal: letters.indexOf("V") !== -1,
    somatic: letters.indexOf("S") !== -1,
    material: material,
    focus: "None"
  };
}

function glyphDuration(spell) {
  const text = String(spell.duration || "").replace(/^concentration,?\s*/i, "").trim().toLowerCase();
  let match;
  if (/^instantaneous/.test(text)) return { value: "Instantaneous" };
  if (/until dispelled|permanent/.test(text)) return { value: "Indefinite" };
  if ((match = text.match(/(\d+)\s*round/))) return { value: "Rounds", count: +match[1] };
  if ((match = text.match(/(\d+)\s*minute/))) return { value: "Minutes", count: +match[1] };
  if ((match = text.match(/(\d+)\s*hour/))) return { value: "Hours", count: +match[1] };
  if ((match = text.match(/(\d+)\s*day/))) return { value: "Days", count: +match[1] };
  return { value: "Special" };
}

// Whichever comes first in the rules text: a saving throw or a spell attack.
function glyphSave(spell) {
  const text = glyphText(spell);
  const candidates = [
    [/\b(Strength|Dexterity|Constitution|Intelligence|Wisdom|Charisma) saving throw/i, null],
    [/\bmelee spell attack/i, "Melee Attack"],
    [/\branged spell attack/i, "Ranged Attack"]
  ];
  let best = null;
  candidates.forEach(function (c) {
    const match = text.match(c[0]);
    if (match && (!best || match.index < best.index)) {
      best = { index: match.index, value: c[1] || match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase() };
    }
  });
  return { value: best ? best.value : "None" };
}

// The spell's purpose, judged from its name and rules text, most specific
// first. "Partial" marks a spell that still does half damage on a save.
function glyphEffect(spell, save) {
  const name = String(spell.name || "");
  const text = glyphText(spell);
  const partial = /half as much damage|half damage/i.test(text);
  let value;
  if (/\b(summon|conjure|familiar|steed|servant)\b/i.test(name) || /\byou (summon|conjure)\b/i.test(text)) {
    value = "Summoning";
  } else if (/\d+d\d+[^.]*\bdamage\b|\bdamage\b[^.]*\d+d\d+/i.test(text)) {
    value = "Aggressive";
  } else if (/\b(step|jump|fall|walk|fly|teleport|haste|longstrider)\b/i.test(name) ||
             /\bteleport|speed increases|flying speed|rate of descent/i.test(text)) {
    value = "Mobility";
  } else if (spell.school === "Abjuration" || /armor class|\bresistance\b|hit points/i.test(text)) {
    value = "Defensive";
  } else if (save !== "None" ||
             /\b(charmed|frightened|paralyzed|restrained|prone|incapacitated|unconscious|blinded|stunned)\b/i.test(text)) {
    value = "Control";
  } else {
    value = "Utility";
  }
  return { value: value, partial: partial };
}

function glyphTarget(spell, range, area) {
  const text = glyphText(spell);
  let match;
  if (area.value !== "None" && area.value !== "Point") return { value: "Area" };
  if (range.value === "Self") return { value: "Self" };
  if (/can understand you/i.test(text)) return { value: "Can understand you" };
  // Whichever the rules text names first: creatures or objects.
  const creature = text.match(/\b(?:up to )?(a|an|the|one|two|three|four|five|six|seven|eight|nine|ten|twelve|\d+) (?:willing )?(?:creatures?|humanoids?|beasts?|targets?)\b/i);
  const object = text.match(/\b(?:objects?|weapons?)\b/i);
  if (creature && (!object || creature.index < object.index)) {
    const word = creature[1].toLowerCase();
    const count = GLYPH_NUMBER_WORDS[word] || +word || 1;
    const seen = /you can see/i.test(text.slice(creature.index, creature.index + creature[0].length + 30));
    return { value: seen ? "You can see" : "Creature", count: count > 1 ? count : undefined };
  }
  if (object) return { value: "Objects" };
  if (/\bof your choice\b|\byou choose\b/i.test(text)) return { value: "Choose" };
  return { value: "None" };
}

// Corrections for spells whose rules text misleads the readers above, keyed
// by spell slug (the last segment of its id). Each entry replaces whole
// attributes, in the shape spellGlyphAttributes() returns.
const GLYPH_OVERRIDES = {
  "enlarge-reduce-xphb": { effect: { value: "Utility", partial: false } },
  "light-xphb": { target: { value: "Objects" } }
};

function spellGlyphAttributes(spell) {
  const range = glyphRange(spell);
  const area = glyphArea(spell);
  const save = glyphSave(spell);
  const slug = String(spell.id || "").split("/").pop();
  return Object.assign({
    level: Math.max(0, Math.min(9, Number(spell.level) || 0)),
    school: GLYPH_SIGILS.school[spell.school] ? spell.school : null,
    action: glyphCastingTime(spell),
    ritual: !!spell.ritual,
    range: range,
    area: area,
    components: glyphComponents(spell),
    duration: glyphDuration(spell),
    concentration: !!spell.concentration,
    save: save,
    effect: glyphEffect(spell, save.value),
    target: glyphTarget(spell, range, area)
  }, GLYPH_OVERRIDES[slug] || {});
}

// What each ring slot spells out, as sigil names in reading order; a count
// is written "#n" and drawn as a Cistercian numeral before its sigil.
function spellGlyphRing(attrs) {
  const withCount = function (attr, kind) {
    return (attr.count ? ["#" + attr.count] : []).concat(kind + ":" + attr.value);
  };
  const c = attrs.components;
  return {
    components: [
      c.verbal ? "verbal" : "", c.somatic ? "somatic" : "",
      c.material !== "None" ? "material" : "", c.material === "Expensive Material" ? "costly" : "",
      c.focus !== "None" ? "focus" : "", c.focus === "Expensive Focus" ? "costly" : ""
    ].filter(Boolean),
    area: withCount(attrs.area, "area"),
    duration: (attrs.concentration ? ["concentration"] : []).concat(withCount(attrs.duration, "duration")),
    range: withCount(attrs.range, "range"),
    target: withCount(attrs.target, "target"),
    action: withCount(attrs.action, "action").concat(attrs.ritual ? ["ritual"] : [])
  };
}

function glyphRingSigil(name) {
  if (name.charAt(0) === "#") return glyphNumeral(+name.slice(1));
  const parts = name.split(":");
  return parts.length > 1 ? GLYPH_RING_SIGILS[parts[0]][parts[1]] : GLYPH_RING_SIGILS[name];
}

function glyphFmt(n) {
  return String(Math.round(n * 1000) / 1000);
}

function glyphCircle(cx, cy, r, width, filled) {
  return '<circle cx="' + glyphFmt(cx) + '" cy="' + glyphFmt(cy) + '" r="' + r + '" stroke-width="' + width + '"' +
    (filled ? ' class="glyph-fill"' : ' fill="none"') + "/>";
}

function glyphPolygon(points, width) {
  return '<polygon fill="none" stroke-width="' + width + '" points="' +
    points.map(function (p) { return glyphFmt(p[0]) + "," + glyphFmt(p[1]); }).join(" ") + '"/>';
}

function glyphRegular(n, r, startDeg, step) {
  const points = [];
  for (let i = 0; i < n; i++) {
    const a = (startDeg + i * (step || 360 / n)) * Math.PI / 180;
    points.push([300 + r * Math.sin(a), 300 - r * Math.cos(a)]);
  }
  return points;
}

// The level is written in the structure inside the main circle, not in
// ornaments around it, and the three seals sit on that structure's lines.
// Every spell has the ring band (two rules and a 12-sided polygon) that
// carries the ring sigils. Inside the main circle:
//   cantrip   a fine circle through the three seals
//   1st       that circle, emboldened: the monad
//   2nd       two bold circles, each drawn on the line between the top
//             seal and one of the lower ones: the dyad
//   3rd-9th   a bold polygon with as many sides as the level, a vertex at
//             the top, in a fine circle. Spokes from a small central circle
//             divide it into one cell per side; the seals sit on three of
//             its corners, spaced as evenly as the count allows, and every
//             other corner holds a leaf. The central circle holds the
//             level's star ({5/2} ... {9/4}; a plain triangle or square
//             below 5th).
const GLYPH_BOLD = 4.5;
const GLYPH_FINE = 1.5;
const GLYPH_SEAL_ORBIT = 115.47;
const GLYPH_FIGURE_RADIUS = 155;
const GLYPH_HUB_RADIUS = 38;
const GLYPH_STAR_STEP = { 5: 2, 6: 2, 7: 3, 8: 3, 9: 4 };

function glyphGcd(a, b) {
  return b ? glyphGcd(b, a % b) : a;
}

function glyphAt(deg, r) {
  const a = deg * Math.PI / 180;
  return [300 + r * Math.sin(a), 300 - r * Math.cos(a)];
}

// The polygon corners the seals take: the top for the school, then a
// third and two thirds of the way round (clockwise) for effect and save.
function glyphSealCorners(level) {
  return { school: 0, effect: Math.round(level / 3), save: Math.round(2 * level / 3) };
}

// Where the level figure puts each seal: on a corner of the polygon,
// otherwise on the circle through all three.
function glyphSealCentres(level) {
  if (level >= 3) {
    const corners = glyphSealCorners(level);
    return {
      school: glyphAt(corners.school * 360 / level, GLYPH_FIGURE_RADIUS),
      effect: glyphAt(corners.effect * 360 / level, GLYPH_FIGURE_RADIUS),
      save: glyphAt(corners.save * 360 / level, GLYPH_FIGURE_RADIUS)
    };
  }
  return { school: glyphAt(0, GLYPH_SEAL_ORBIT), effect: glyphAt(120, GLYPH_SEAL_ORBIT), save: glyphAt(240, GLYPH_SEAL_ORBIT) };
}

// A leaf: a lens laid along the bearing, centred at radius r.
function glyphLeaf(deg, r) {
  const tip = glyphAt(deg, r - 36), end = glyphAt(deg, r + 36), mid = glyphAt(deg, r);
  return '<path class="glyph-fill" stroke-width="2.5" d="M' + glyphFmt(tip[0]) + " " + glyphFmt(tip[1]) +
    "A44 44 0 0 1 " + glyphFmt(end[0]) + " " + glyphFmt(end[1]) + "A44 44 0 0 1 " + glyphFmt(tip[0]) + " " + glyphFmt(tip[1]) +
    '"/><circle cx="' + glyphFmt(mid[0]) + '" cy="' + glyphFmt(mid[1]) + '" r="3" fill="currentColor" stroke="none"/>';
}

function glyphLevelGeometry(level) {
  const parts = [
    glyphCircle(300, 300, 210, 2.5),
    glyphPolygon(glyphRegular(12, 210, 0), 1),
    glyphCircle(300, 300, 250, 2.5),
    glyphCircle(300, 300, 255, 1)
  ];
  if (level === 0) {
    parts.push(glyphCircle(300, 300, GLYPH_SEAL_ORBIT, GLYPH_FINE));
  } else if (level === 1) {
    parts.push(glyphCircle(300, 300, GLYPH_SEAL_ORBIT, GLYPH_BOLD));
  } else if (level === 2) {
    const c = glyphSealCentres(level);
    parts.push(glyphCircle(300, 300, GLYPH_SEAL_ORBIT, GLYPH_FINE));
    ["save", "effect"].forEach(function (seal) {
      const mx = (c.school[0] + c[seal][0]) / 2, my = (c.school[1] + c[seal][1]) / 2;
      const r = Math.hypot(c.school[0] - c[seal][0], c.school[1] - c[seal][1]) / 2;
      parts.push(glyphCircle(mx, my, glyphFmt(r), GLYPH_BOLD));
    });
  } else {
    const R = GLYPH_FIGURE_RADIUS, hub = GLYPH_HUB_RADIUS;
    parts.push(glyphCircle(300, 300, R, GLYPH_FINE));
    // The spokes, from the hub to the main circle between the corners.
    for (let i = 0; i < level; i++) {
      const from = glyphAt((i + 0.5) * 360 / level, hub), to = glyphAt((i + 0.5) * 360 / level, 200);
      parts.push('<line stroke-width="' + GLYPH_FINE + '" x1="' + glyphFmt(from[0]) + '" y1="' + glyphFmt(from[1]) +
        '" x2="' + glyphFmt(to[0]) + '" y2="' + glyphFmt(to[1]) + '"/>');
    }
    parts.push(glyphPolygon(glyphRegular(level, R, 0), GLYPH_BOLD));
    // The leaves, on every corner the seals leave free.
    const corners = glyphSealCorners(level);
    const taken = [corners.school, corners.effect, corners.save];
    for (let i = 0; i < level; i++) {
      if (taken.indexOf(i) === -1) parts.push(glyphLeaf(i * 360 / level, R));
    }
    // The hub and its star.
    parts.push(glyphCircle(300, 300, hub, 2.5, true));
    const step = GLYPH_STAR_STEP[level] || 1;
    const copies = glyphGcd(level, step);
    for (let i = 0; i < copies; i++) {
      parts.push(glyphPolygon(glyphRegular(level / copies, hub - 6, i * 360 / level, step * 360 / level), GLYPH_FINE));
    }
  }
  return parts;
}

function glyphEscape(text) {
  return String(text).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function glyphDescribe(attrs) {
  const withCount = function (a, unit) { return (a.count ? a.count + " " + (unit || "") : "") + a.value; };
  const c = attrs.components;
  const components = [c.verbal ? "V" : "", c.somatic ? "S" : "", c.material !== "None" ? c.material : ""]
    .filter(Boolean).join(", ") || "None";
  return [
    "Level: " + attrs.level,
    "School: " + (attrs.school || "None"),
    "Casting time: " + withCount(attrs.action) + (attrs.ritual ? " (ritual)" : ""),
    "Range: " + withCount(attrs.range),
    "Area: " + withCount(attrs.area, "ft "),
    "Components: " + components,
    "Duration: " + (attrs.concentration ? "Concentration, " : "") + withCount(attrs.duration),
    "Save: " + attrs.save.value,
    "Effect: " + attrs.effect.value + (attrs.effect.partial ? " (partial on save)" : ""),
    "Target: " + withCount(attrs.target)
  ].join("; ");
}

// The inner circles ("seals") and the scale their 40-unit sigils are drawn at.
const GLYPH_SEAL_RADIUS = 42;
const GLYPH_SIGIL_SCALE = 1.4;

// One sigil, drawn centred on (cx, cy), scaled and turned by `deg`.
function glyphSigil(sigil, name, cx, cy, scale, deg) {
  scale = scale || GLYPH_SIGIL_SCALE;
  const parts = ['<g class="glyph-sigil" data-sigil="' + glyphEscape(name) + '" transform="translate(' +
    glyphFmt(cx) + " " + glyphFmt(cy) + ")" + (deg ? " rotate(" + glyphFmt(deg) + ")" : "") +
    " scale(" + scale + ')">'];
  if (sigil.half) {
    parts.push('<circle r="7" stroke-width="2" class="glyph-fill"/>',
      '<path d="M-7 0A7 7 0 0 0 7 0Z" fill="currentColor" stroke="none"/>');
  }
  parts.push('<path fill="none" stroke-width="' + glyphFmt(2.8 / scale) + '" stroke-linejoin="round" d="' + sigil.d + '"/>');
  (sigil.dots || []).forEach(function (dot) {
    parts.push('<circle cx="' + dot[0] + '" cy="' + dot[1] + '" r="' + dot[2] + '" fill="currentColor" stroke="none"/>');
  });
  parts.push("</g>");
  return parts.join("");
}

// The ring's sigils sit on a circle of this radius, each turned to face
// outward, at this scale and spacing (in glyph units along the ring).
const GLYPH_RING_RADIUS = 230;
const GLYPH_RING_SCALE = 0.84;
const GLYPH_RING_ADVANCE = 35;
const GLYPH_NUMERAL_ADVANCE = 20;

function glyphRingSlot(slot, names, centreDeg) {
  const advances = names.map(function (n) { return n.charAt(0) === "#" ? GLYPH_NUMERAL_ADVANCE : GLYPH_RING_ADVANCE; });
  let offset = -advances.reduce(function (a, b) { return a + b; }, 0) / 2;
  const items = names.map(function (name, i) {
    const deg = centreDeg + (offset + advances[i] / 2) / GLYPH_RING_RADIUS * 180 / Math.PI;
    offset += advances[i];
    const a = deg * Math.PI / 180;
    return glyphSigil(glyphRingSigil(name), name, 300 + GLYPH_RING_RADIUS * Math.sin(a),
      300 - GLYPH_RING_RADIUS * Math.cos(a), GLYPH_RING_SCALE, deg);
  });
  return '<g class="glyph-ring-slot" data-slot="' + slot + '">' + items.join("") + "</g>";
}

// The glyph as an SVG string. (`uid` is accepted for older callers; the
// glyph no longer needs a unique id.)
function spellGlyphSvg(spell, uid) {
  const attrs = spellGlyphAttributes(spell);
  const slots = spellGlyphRing(attrs);
  const ring = [
    ["components", 30], ["area", 90], ["duration", 150], ["range", 210], ["target", 270], ["action", 330]
  ].map(function (slot) { return glyphRingSlot(slot[0], slots[slot[0]], slot[1]); });

  const seals = glyphSealCentres(attrs.level);
  const inner = [
    ["school", attrs.school], ["save", attrs.save.value], ["effect", attrs.effect.value]
  ].map(function (slot) {
    slot.push(seals[slot[0]][0], seals[slot[0]][1]);
    let out = glyphCircle(slot[2], slot[3], GLYPH_SEAL_RADIUS, 2.5, true);
    if (slot[1]) out += glyphSigil(GLYPH_SIGILS[slot[0]][slot[1]], slot[0] + " " + slot[1], slot[2], slot[3]);
    if (slot[0] === "effect" && attrs.effect.partial) {
      out += glyphSigil(GLYPH_PARTIAL_SIGIL, "partial", slot[2], slot[3] + GLYPH_SEAL_RADIUS);
    }
    return out;
  });

  return [
    '<svg class="spell-glyph" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" role="img">',
    "<title>" + glyphEscape(spell.name || "Spell") + " spell glyph</title>",
    "<desc>" + glyphEscape(glyphDescribe(attrs)) + "</desc>",
    '<g stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">',
    glyphCircle(300, 300, 200, 3),
    glyphLevelGeometry(attrs.level).join(""),
    inner.join(""),
    ring.join(""),
    "</g>",
    "</svg>"
  ].join("");
}
