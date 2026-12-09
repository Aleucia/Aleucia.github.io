// Spell sigils: a third spell notation, beside the wizard's writing circle
// and the spell glyph. Its rules are the same for every spell, but each
// school of magic draws them in its own hand:
//
//   Necromancy     carved like Norse runes, nothing outside the circle: a
//                  runestone band spelling the spell's name in the Elder
//                  Futhark, and the Helm of Awe, whose eight arms carry the
//                  spell's parameters (it has its own layout: see the Helm
//                  of Awe section below).
//   Illusion       wavering lines with faint after-images, a rim dissolving
//                  into mist, wisps for nodes, all softly blurred.
//   Evocation      crackling, lightning-jagged lines, a crown of flame,
//                  sparks and embers, elemental seals, the whole circle
//                  warped as if by heat.
//   Abjuration     double-walled lines and a battlemented rim, shields.
//   Conjuration    a chain of summoning links, archways, a portal spiral.
//   Divination     fine astrolabe lines, eyes, rays of light.
//   Enchantment    swaying lines, a leafy vine, hearts, love-knots.
//   Transmutation  a gear-toothed rim, alchemical elements, a hexagram.
//
// What the sigil says (the same in every school but Necromancy), from the
// rim inwards:
//
// * Level: the number of nodes on the rim (wisps, elemental seals,
//   shields, ...), the first at the top. A cantrip has none.
// * Components: three fixed slots just inside the rim. A mouth at 9 o'clock
//   (verbal), a hand at 3 o'clock (somatic) and a diamond at 6 o'clock
//   (material; filled when the material has a cost). An empty slot means the
//   component isn't needed.
// * Duration: the number of bands inside the rim. None for instantaneous;
//   1 up to a minute, 2 up to an hour, 3 up to a day, 4 for longer.
// * Concentration: a tether from the core down towards the bands, ending
//   in a crescent.
// * Area: the figure inscribed in the middle: a circle for a sphere, a
//   triangle for a cone, a square for a cube, a stadium for a cylinder, a
//   bar for a line, a rayed circle for an emanation and a small diamond for
//   a point. A spell without an area shows its targets instead, one small
//   ring per creature (a square for objects).
// * Range: the number of chevrons rising from the core. None for self, 1
//   for touch, then 2 up to 30 ft, 3 up to 60 ft, 4 up to 150 ft, 5 beyond
//   and 6 for miles, sight or anything stranger.
// * Casting time: the frame of the core. A ring for an action, a double
//   ring for a bonus action, a ring with four barbs for a reaction, a square
//   for minutes and a hexagon for hours. A dotted halo marks a ritual.
// * Save: the core holds the spell glyph's save sigil.
//
// The attributes are read by spellGlyphAttributes() (spell-glyph.js, which
// must be loaded first, after dom-helpers.js for escapeHtml), so both
// notations agree on every spell. A spell is
// drawn the same way every time: its flourishes are seeded from its id.

const SIGIL_RIM = 248;
const SIGIL_CORE = 40;
const SIGIL_FIGURE = 140;
const SIGIL_BAND = 202; // the outermost band; the rest step inwards by 13
const SIGIL_SLOT = 222; // the component slots
const SIGIL_RUNE_BAND = 258; // the middle of Necromancy's runic band

// Each school's ink; the CSS can override it through [data-school].
const SIGIL_COLOURS = {
  Abjuration: "#9cc3e6", Conjuration: "#6fd6c6", Divination: "#dfe8ff", Enchantment: "#f4a6c8",
  Evocation: "#ff8a3d", Illusion: "#c9b6ff", Necromancy: "#d2362b", Transmutation: "#e0b05a"
};

// ---------------------------------------------------------------- geometry

function sigilNum(n) {
  return String(Math.round(n * 10) / 10);
}

// A point at radius r from the centre; 0 degrees is the top, clockwise.
function sigilPt(r, deg) {
  const a = deg * Math.PI / 180;
  return [300 + r * Math.sin(a), 300 - r * Math.cos(a)];
}

function sigilCirclePts(r, n) {
  const pts = [];
  for (let i = 0; i < n; i++) pts.push(sigilPt(r, i * 360 / n));
  return pts;
}

function sigilStraight(pts, closed) {
  return "M" + pts.map(function (p) { return sigilNum(p[0]) + " " + sigilNum(p[1]); }).join("L") + (closed ? "Z" : "");
}

// A smooth curve through the points (Catmull-Rom as cubic Béziers).
function sigilSmooth(pts, closed) {
  const n = pts.length;
  const at = function (i) {
    return closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))];
  };
  const f = function (p) { return sigilNum(p[0]) + " " + sigilNum(p[1]); };
  let d = "M" + f(pts[0]);
  const count = closed ? n : n - 1;
  for (let i = 0; i < count; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    d += "C" + f([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]) + " " +
      f([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]) + " " + f(p2);
  }
  return d + (closed ? "Z" : "");
}

// Points every `step` units along a polyline, so a style can bend it.
function sigilResample(pts, closed, step) {
  const out = [];
  const segs = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < segs; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.max(1, Math.round(len / step));
    for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]);
  }
  if (!closed) out.push(pts[pts.length - 1]);
  return out;
}

// Moves each point along its normal by offset(i).
function sigilDisplace(pts, closed, offset) {
  const n = pts.length;
  return pts.map(function (p, i) {
    const prev = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
    const next = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
    const dx = next[0] - prev[0], dy = next[1] - prev[1];
    const len = Math.hypot(dx, dy) || 1;
    const o = offset(i);
    return [p[0] - dy / len * o, p[1] + dx / len * o];
  });
}

// A seeded random source, so a spell's sigil never changes between visits.
function sigilRandom(seed) {
  let h = 2166136261;
  const s = String(seed);
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  let t = h >>> 0;
  const next = function () {
    t = (t + 0x6D2B79F5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  next.range = function (lo, hi) { return lo + (hi - lo) * next(); };
  return next;
}

function sigilPathTag(d, w, extra) {
  return '<path d="' + d + '" stroke-width="' + sigilNum(w) + '"' + (extra || "") + "/>";
}

// Something drawn in a local frame whose -y axis points outwards, its
// origin on the circle of radius r at angle deg.
function sigilAt(r, deg, inner) {
  return '<g transform="rotate(' + sigilNum(deg) + ' 300 300) translate(300 ' + sigilNum(300 - r) + ')">' +
    inner + "</g>";
}

// A level node: drawn larger than the rim's own ornament, so it can be counted.
function sigilNodeAt(r, deg, inner) {
  return sigilAt(r, deg, '<g transform="scale(1.45)">' + inner + "</g>");
}

function sigilRegular(n, r, startDeg) {
  const pts = [];
  for (let i = 0; i < n; i++) pts.push(sigilPt(r, startDeg + i * 360 / n));
  return pts;
}

function sigilFilled(d, extra) {
  return '<path d="' + d + '" fill="currentColor" stroke="none"' + (extra || "") + "/>";
}

function sigilGlowFilter(id, blur) {
  return '<filter id="' + id + '" x="-10%" y="-10%" width="120%" height="120%">' +
    '<feGaussianBlur in="SourceGraphic" stdDeviation="' + blur + '" result="blur"/>' +
    '<feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
}

// ------------------------------------------------------------------ styles
//
// A style draws the sigil's lines in its school's hand:
//   line(pts, closed, w, rng, opts)  any line of the structure; opts.corners
//                                    marks a polygon given by its vertices
//   band(r, rng)                     one duration band
//   rim(rng)                         the boundary
//   node(deg, i, rng)                one level node on the rim
//   flourish(rng)                    decoration behind, carrying no meaning
//   filter(id, seed)                 an optional SVG filter over the drawing

// The Elder Futhark, cut in straight strokes in a 12 x 20 box centred on
// the origin, the stave's top towards -y (outwards, on the rim).
const SIGIL_RUNE_SHAPES = (function () {
  const d = {
    fehu: "M-4 10V-10M-4 -3L4 -9M-4 3L4 -3",
    uruz: "M-4 10V-10L4 -4V10",
    thurisaz: "M-4 10V-10M-4 -5L3 0L-4 5",
    ansuz: "M-4 10V-10M-4 -10L4 -4M-4 -4L4 2",
    raido: "M-4 10V-10L3 -5L-4 0L4 10",
    kaunan: "M3 -8L-3 0L3 8",
    gebo: "M-5 -10L5 10M5 -10L-5 10",
    wunjo: "M-4 10V-10L3 -5L-4 0",
    hagalaz: "M-4 -10V10M4 -10V10M-4 -3L4 3",
    naudiz: "M0 -10V10M-4 -3L4 3",
    isa: "M0 -10V10",
    jera: "M-1 -8L-5 -3L-1 2M1 -2L5 3L1 8",
    eihwaz: "M0 -10V10M0 -10L4 -6M0 10L-4 6",
    pertho: "M-4 -10V10M-4 -10L3 -4V-1M-4 10L3 4V1",
    algiz: "M0 10V-10M0 -3L-5 -9M0 -3L5 -9",
    sowilo: "M3 -10L-3 -3L3 3L-3 10",
    tiwaz: "M0 -10V10M-5 -5L0 -10L5 -5",
    berkanan: "M-4 -10V10L4 5L-4 0L4 -5L-4 -10",
    ehwaz: "M-5 10V-10L0 -4L5 -10V10",
    mannaz: "M-5 10V-10L5 0M5 10V-10L-5 0",
    laguz: "M-3 10V-10L4 -4",
    ingwaz: "M0 -6L5 0L0 6L-5 0Z",
    dagaz: "M-5 -10V10M5 -10V10M-5 -10L5 10M5 -10L-5 10",
    othala: "M0 -10L5 -3L-4 10M0 -10L-5 -3L4 10",
    // The inverted Algiz, read as the rune of death.
    death: "M0 -10V10M0 3L-5 9M0 3L5 9"
  };
  const out = {};
  Object.keys(d).forEach(function (k) { out[k] = '<path fill="none" d="' + d[k] + '"/>'; });
  out.sep = '<circle cy="-4" r="1.8" fill="currentColor" stroke="none"/><circle cy="4" r="1.8" fill="currentColor" stroke="none"/>';
  return out;
})();

// A name spelled in the Elder Futhark, as SIGIL_RUNE_SHAPES keys: "th" and
// "ng" have runes of their own, c and q are written with Kaunan, v with
// Wunjo, x as k-s and y as Jera. Spaces part words with the two-dot mark.
function sigilRunes(text) {
  const letters = {
    a: "ansuz", b: "berkanan", c: "kaunan", d: "dagaz", e: "ehwaz", f: "fehu", g: "gebo", h: "hagalaz",
    i: "isa", j: "jera", k: "kaunan", l: "laguz", m: "mannaz", n: "naudiz", o: "othala", p: "pertho",
    q: "kaunan", r: "raido", s: "sowilo", t: "tiwaz", u: "uruz", v: "wunjo", w: "wunjo", y: "jera", z: "algiz"
  };
  const s = String(text || "").toLowerCase();
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const pair = s.slice(i, i + 2);
    if (pair === "th") { out.push("thurisaz"); i++; continue; }
    if (pair === "ng") { out.push("ingwaz"); i++; continue; }
    const ch = s[i];
    if (ch === "x") out.push("kaunan", "sowilo");
    else if (letters[ch]) out.push(letters[ch]);
    else if (/\s|[-\/]/.test(ch) && out.length && out[out.length - 1] !== "sep") out.push("sep");
  }
  while (out.length && out[out.length - 1] === "sep") out.pop();
  return out.length ? out : ["death"];
}

const SIGIL_PLAIN = {
  line: function (pts, closed, w) { return sigilPathTag(sigilStraight(pts, closed), w); },
  band: function (r, rng) { return this.line(sigilCirclePts(r, 120), true, 2.2, rng); },
  rim: function () {
    return sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_RIM, 180), true), 3) +
      sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_RIM + 8, 180), true), 1);
  },
  node: function (deg) {
    return sigilNodeAt(SIGIL_RIM, deg, '<circle r="7" fill="currentColor" stroke="none"/>');
  },
  flourish: function () { return ""; },
  filter: null
};

function sigilStyle(overrides) {
  return Object.assign({}, SIGIL_PLAIN, overrides);
}

const SIGIL_STYLES = {
  // Norse death-magic: everything is cut in straight strokes, as runes are
  // carved, and nothing reaches outside the circle. The rim is a runestone
  // band spelling the spell's name in the Elder Futhark; the level is the
  // number of death-rune cartouches set into it. Inside stands Ægishjálmur,
  // the Helm of Awe, the stave that strikes terror: each of its eight arms
  // carries one of the spell's parameters (see sigilHelmArms), so this
  // school writes its sigil on the Helm instead of the shared bands,
  // chevrons, figure and slots.
  Necromancy: sigilStyle({
    line: function (pts, closed, w) {
      return sigilPathTag(sigilStraight(pts, closed), w * 1.35, ' stroke-linejoin="miter"');
    },
    rim: function (rng, spell, attrs) {
      const inner = SIGIL_RUNE_BAND - 12, outer = SIGIL_RUNE_BAND + 12;
      let out = sigilPathTag(sigilStraight(sigilCirclePts(outer, 180), true), 3.5) +
        sigilPathTag(sigilStraight(sigilCirclePts(inner, 180), true), 2.5);
      // The inscription: the spell's name, again and again, words parted by
      // two dots, read clockwise from the top. The level's cartouches are
      // set into it evenly from the top, with a blank slot either side.
      const word = sigilRunes(spell && spell.name).concat(["sep"]);
      const slots = Math.floor(2 * Math.PI * SIGIL_RUNE_BAND / 15);
      const level = attrs ? attrs.level : 0;
      const marks = {};
      for (let i = 0; i < level; i++) {
        const at = Math.round(i * slots / level);
        marks[at] = "node";
        marks[(at + 1) % slots] = marks[(at + 1) % slots] || "blank";
        marks[(at - 1 + slots) % slots] = marks[(at - 1 + slots) % slots] || "blank";
      }
      let runes = "", nodes = "", n = 0;
      for (let i = 0; i < slots; i++) {
        const deg = i * 360 / slots;
        if (marks[i] === "node") {
          nodes += '<g class="sigil-node">' + sigilAt(SIGIL_RUNE_BAND, deg,
            sigilPathTag("M-10 -13H10V13H-10Z", 2.4, ' class="sigil-fill" stroke-linejoin="miter"') +
            '<g stroke-width="3" stroke-linejoin="miter">' + SIGIL_RUNE_SHAPES.death + "</g>") + "</g>";
        } else if (!marks[i]) {
          runes += sigilAt(SIGIL_RUNE_BAND, deg, '<g transform="scale(0.85)">' + SIGIL_RUNE_SHAPES[word[n % word.length]] + "</g>");
          n++;
        }
      }
      return out + '<g stroke-width="2.2" stroke-linejoin="miter">' + runes + "</g>" + nodes;
    },
    layout: function (attrs) {
      return sigilHelm(attrs);
    },
    filter: function (id) { return sigilGlowFilter(id, 2.5); }
  }),

  // Ethereal: every line wavers and leaves faint after-images, the rim
  // frays into mist, nodes are curling wisps and the whole is blurred.
  Illusion: sigilStyle({
    line: function (pts, closed, w, rng) {
      const base = sigilResample(pts, closed, 7);
      const echo = function (amp, phase, freq) {
        return sigilSmooth(sigilDisplace(base, closed, function (i) {
          return amp * Math.sin(phase + i * freq);
        }), closed);
      };
      const phase = rng() * 6.28;
      return sigilPathTag(echo(1.8, phase, 0.5), w, ' opacity="0.9"') +
        sigilPathTag(echo(3, phase + 2, 0.35), w * 0.6, ' opacity="0.3" transform="translate(3 -2)"') +
        sigilPathTag(echo(4, phase + 4, 0.25), w * 0.5, ' opacity="0.18" stroke-dasharray="2 7" transform="translate(-3 3)"');
    },
    // Bands keep a single faint echo, so they can still be counted.
    band: function (r, rng) {
      const base = sigilResample(sigilCirclePts(r, 120), true, 7);
      const phase = rng() * 6.28;
      return sigilPathTag(sigilSmooth(sigilDisplace(base, true, function (i) { return 1.6 * Math.sin(phase + i * 0.5); }), true), 2.2) +
        sigilPathTag(sigilSmooth(sigilDisplace(base, true, function (i) { return 2.5 * Math.sin(phase + 3 + i * 0.3); }), true),
          1, ' opacity="0.16" stroke-dasharray="2 6"');
    },
    rim: function (rng) {
      let out = this.line(sigilCirclePts(SIGIL_RIM, 90), true, 2.5, rng);
      [[272, 0.4], [281, 0.25], [290, 0.12]].forEach(function (ring) {
        const pts = sigilResample(sigilCirclePts(ring[0], 90), true, 8);
        out += sigilPathTag(sigilSmooth(sigilDisplace(pts, true, function (i) { return 2.5 * Math.sin(i * 0.3 + ring[0]); }), true),
          1.2, ' opacity="' + ring[1] + '" stroke-dasharray="' + Math.round(rng.range(20, 60)) + " " +
          Math.round(rng.range(10, 40)) + '"');
      });
      return out;
    },
    // A wisp curling off the rim from a small bead.
    node: function (deg, i) {
      const curl = '<g transform="scale(' + (i % 2 ? -1 : 1) + ' 1)">' +
        sigilPathTag("M0 0C6 -8 -7 -15 -1 -23C4 -31 14 -28 11 -20C9 -16 4 -18 5 -22", 2.2) +
        sigilPathTag("M0 0C8 -10 -10 -17 -3 -28", 1, ' opacity="0.35"') + "</g>";
      return sigilNodeAt(SIGIL_RIM, deg, curl + '<circle r="4.5" fill="currentColor" stroke="none"/>');
    },
    flourish: function (rng) {
      let out = "";
      // Motes drifting about the rim.
      for (let i = 0; i < 26; i++) {
        const p = sigilPt(rng.range(225, 292), rng.range(0, 360));
        out += '<circle cx="' + sigilNum(p[0]) + '" cy="' + sigilNum(p[1]) + '" r="' + sigilNum(rng.range(0.8, 2.4)) +
          '" fill="currentColor" stroke="none" opacity="' + sigilNum(rng.range(0.15, 0.6)) + '"/>';
      }
      // Long trails of mist curling round the outside.
      for (let i = 0; i < 4; i++) {
        const start = rng.range(0, 360), pts = [];
        for (let k = 0; k <= 12; k++) pts.push(sigilPt(268 + 14 * Math.sin(k * 0.7 + i), start + k * 6));
        out += sigilPathTag(sigilSmooth(pts, false), 1.4, ' opacity="0.22"');
      }
      return out;
    },
    filter: function (id) { return sigilGlowFilter(id, 3.5); }
  }),

  // Wild: lines crackle like lightning, the rim burns with a crown of
  // flame, sparks and embers fly off it, each node is an elemental seal
  // (flame, lightning, frost, wind) and the circle is warped by heat.
  Evocation: sigilStyle({
    line: function (pts, closed, w, rng) {
      const base = sigilResample(pts, closed, 8);
      const jag = function (amp) {
        return sigilStraight(sigilDisplace(base, closed, function () {
          return rng.range(-amp, amp) + (rng() < 0.12 ? rng.range(-6, 6) : 0);
        }), closed);
      };
      return sigilPathTag(jag(2.2), w * 1.1) + sigilPathTag(jag(3.5), w * 0.45, ' opacity="0.55"');
    },
    rim: function (rng) {
      let out = this.line(sigilCirclePts(SIGIL_RIM, 90), true, 3, rng);
      // The crown of flame: tongues of random height, leaning as they rise.
      const tongue = function (deg, h, w, lean, opacity) {
        return sigilAt(SIGIL_RIM + 1, deg, sigilFilled(
          "M" + sigilNum(-w) + " 0Q" + sigilNum(-w * 0.4 + lean * 0.3) + " " + sigilNum(-h * 0.6) + " " + sigilNum(lean) +
          " " + sigilNum(-h) + "Q" + sigilNum(w * 0.4 + lean * 0.2) + " " + sigilNum(-h * 0.45) + " " + sigilNum(w) + " 0Z",
          ' opacity="' + opacity + '"'));
      };
      for (let i = 0; i < 44; i++) {
        out += tongue(i * 360 / 44 + rng.range(-3, 3), rng.range(10, 38), rng.range(4, 8), rng.range(-12, 12), 0.4);
      }
      for (let i = 0; i < 60; i++) {
        out += tongue(i * 6 + rng.range(-2, 2), rng.range(5, 15), rng.range(2.5, 4), rng.range(-5, 5), 0.85);
      }
      return out;
    },
    node: function (deg, i) {
      const emblems = [
        // flame
        sigilPathTag("M0 -10C6 -4 8 2 4 7C2 9 -2 9 -4 7C-8 2 -5 -4 0 -10Z", 1.8),
        // lightning
        sigilFilled("M3 -11L-5 1L0 1L-3 11L6 -2L1 -2Z"),
        // frost
        sigilPathTag("M0 -10V10M-8.7 -5L8.7 5M-8.7 5L8.7 -5", 1.8),
        // wind
        sigilPathTag("M-9 3C-9 -9 9 -9 9 0C9 7 0 8 -1 2C-2 -2 3 -3 4 0", 1.8)
      ];
      return sigilNodeAt(SIGIL_RIM, deg,
        sigilPathTag("M-7 -16L-11 -27M0 -16V-30M7 -16L11 -27", 1.8) +
        '<circle r="15" stroke-width="2.5" class="sigil-fill"/>' + emblems[i % emblems.length]);
    },
    flourish: function (rng) {
      let out = "";
      // A firestorm turning inside the circle.
      const arms = 3 + Math.floor(rng() * 2), turn = rng() < 0.5 ? 1 : -1, start = rng.range(0, 360);
      for (let a = 0; a < arms; a++) {
        const pts = [];
        for (let k = 0; k <= 24; k++) pts.push(sigilPt(50 + k * 7.5, start + a * 360 / arms + turn * k * 6));
        out += sigilPathTag(sigilSmooth(pts, false), 3, ' opacity="0.2"');
      }
      // Forked lightning striking in from the rim.
      const bolts = 3 + Math.floor(rng() * 3);
      for (let b = 0; b < bolts; b++) {
        const a = rng.range(0, 360), pts = [];
        let r = SIGIL_RIM - 6, deg = a;
        while (r > 90) {
          pts.push(sigilPt(r, deg));
          r -= rng.range(12, 24);
          deg += rng.range(-5, 5);
        }
        out += sigilPathTag(sigilStraight(pts, false), 1.8, ' opacity="0.6"');
        const fork = pts[Math.floor(pts.length / 2)];
        const forkEnd = sigilPt(Math.hypot(fork[0] - 300, fork[1] - 300) - 34, a + rng.range(-16, 16));
        out += sigilPathTag(sigilStraight([fork, [(fork[0] + forkEnd[0]) / 2 + rng.range(-6, 6),
          (fork[1] + forkEnd[1]) / 2 + rng.range(-6, 6)], forkEnd], false), 1.2, ' opacity="0.5"');
      }
      for (let i = 0; i < 46; i++) {
        const a = rng.range(0, 360), r = rng.range(258, 282), len = rng.range(4, 12);
        const p = sigilPt(r, a), q = sigilPt(r + len, a + rng.range(-4, 4));
        out += sigilPathTag(sigilStraight([p, q], false), 1.2, ' opacity="' + sigilNum(rng.range(0.35, 0.9)) + '"');
      }
      for (let i = 0; i < 24; i++) {
        const p = sigilPt(rng.range(150, 296), rng.range(0, 360));
        out += '<circle cx="' + sigilNum(p[0]) + '" cy="' + sigilNum(p[1]) + '" r="' + sigilNum(rng.range(0.8, 2)) +
          '" fill="currentColor" stroke="none" opacity="' + sigilNum(rng.range(0.3, 0.8)) + '"/>';
      }
      return out;
    },
    filter: function (id, seed) {
      return '<filter id="' + id + '" x="-10%" y="-10%" width="120%" height="120%">' +
        '<feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="2" seed="' + seed + '" result="noise"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="noise" scale="9" xChannelSelector="R" yChannelSelector="G" result="warp"/>' +
        '<feGaussianBlur in="warp" stdDeviation="2.5" result="glow"/>' +
        '<feMerge><feMergeNode in="glow"/><feMergeNode in="warp"/></feMerge></filter>';
    }
  }),

  // Warding: every line is a double wall, the rim is battlemented and the
  // nodes are shields.
  Abjuration: sigilStyle({
    line: function (pts, closed, w) {
      const d = sigilStraight(pts, closed);
      return sigilPathTag(d, w * 2.8, ' stroke-linejoin="miter"') +
        sigilPathTag(d, w * 1.1, ' class="sigil-cut" stroke-linejoin="miter"');
    },
    rim: function (rng) {
      const pts = [];
      for (let i = 0; i < 48; i++) {
        const a = i * 7.5;
        pts.push(sigilPt(SIGIL_RIM - 6, a), sigilPt(SIGIL_RIM + 6, a), sigilPt(SIGIL_RIM + 6, a + 3.75),
          sigilPt(SIGIL_RIM - 6, a + 3.75));
      }
      return sigilPathTag(sigilStraight(pts, true), 2, ' stroke-linejoin="miter"') +
        this.line(sigilCirclePts(SIGIL_RIM - 14, 120), true, 1.3, rng);
    },
    node: function (deg) {
      return sigilNodeAt(SIGIL_RIM + 6, deg,
        sigilPathTag("M-10 0L10 0L10 -12Q10 -21 0 -27Q-10 -21 -10 -12Z", 2.2, ' class="sigil-fill"') +
        sigilPathTag("M0 -3V-23M-6 -13H6", 1.6));
    },
    flourish: function () {
      return '<g opacity="0.22">' + sigilPathTag(sigilStraight(sigilRegular(6, SIGIL_RIM - 14, 0), true), 1.5) +
        sigilPathTag(sigilStraight(sigilRegular(6, SIGIL_RIM - 14, 30), true), 1.5) + "</g>";
    }
  }),

  // Summoning: a chain of links round the rim, archways for nodes, bands
  // that turn, and a portal spiral behind.
  Conjuration: sigilStyle({
    band: function (r) {
      return sigilPathTag(sigilStraight(sigilCirclePts(r, 120), true), 1.8, ' stroke-dasharray="16 6"');
    },
    rim: function () {
      let out = sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_RIM - 7, 180), true), 2) +
        sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_RIM + 7, 180), true), 2);
      for (let i = 0; i < 44; i++) {
        const p = sigilPt(SIGIL_RIM, i * 360 / 44);
        out += '<circle cx="' + sigilNum(p[0]) + '" cy="' + sigilNum(p[1]) + '" r="5" stroke-width="1.5" class="sigil-fill"/>';
      }
      return out;
    },
    node: function (deg) {
      return sigilNodeAt(SIGIL_RIM + 4, deg,
        sigilPathTag("M-10 0V-17A10 10 0 0 1 10 -17V0Z", 2.2, ' class="sigil-fill"') +
        sigilPathTag("M-5 0V-17A5 5 0 0 1 5 -17V0", 1.4) +
        '<circle cy="-31" r="2.6" fill="currentColor" stroke="none"/>');
    },
    flourish: function () {
      const pts = [];
      for (let k = 0; k <= 160; k++) {
        const t = k / 160;
        pts.push(sigilPt(30 + t * 225, t * 1080));
      }
      return sigilPathTag(sigilSmooth(pts, false), 1.4, ' opacity="0.18"');
    }
  }),

  // Seeing: fine precise lines with pricked vertices, an astrolabe rim,
  // eyes for nodes and rays of light from the centre.
  Divination: sigilStyle({
    line: function (pts, closed, w, rng, opts) {
      let out = sigilPathTag(sigilStraight(pts, closed), w * 0.75);
      if (opts && opts.corners) {
        pts.forEach(function (p) {
          out += '<circle cx="' + sigilNum(p[0]) + '" cy="' + sigilNum(p[1]) + '" r="3.5" fill="currentColor" stroke="none"/>';
        });
      }
      return out;
    },
    rim: function () {
      let ticks = "";
      for (let a = 0; a < 360; a += 5) {
        ticks += sigilStraight([sigilPt(SIGIL_RIM, a), sigilPt(SIGIL_RIM + (a % 30 ? 4 : 10), a)], false);
      }
      return sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_RIM, 180), true), 2) +
        sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_RIM + 10, 180), true), 1) +
        sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_RIM - 6, 180), true), 0.8) + sigilPathTag(ticks, 1);
    },
    node: function (deg) {
      return sigilNodeAt(SIGIL_RIM + 8, deg,
        sigilPathTag("M-14 -13Q0 -25 14 -13Q0 -1 -14 -13Z", 2, ' class="sigil-fill"') +
        '<circle cy="-13" r="3.6" fill="currentColor" stroke="none"/>');
    },
    flourish: function (rng) {
      let out = "";
      for (let i = 0; i < 24; i++) {
        out += sigilStraight([sigilPt(SIGIL_CORE + 8, i * 15), sigilPt(SIGIL_RIM - 10, i * 15)], false);
      }
      let stars = "";
      for (let i = 0; i < 18; i++) {
        const p = sigilPt(rng.range(266, 292), rng.range(0, 360));
        stars += '<circle cx="' + sigilNum(p[0]) + '" cy="' + sigilNum(p[1]) + '" r="' + sigilNum(rng.range(0.8, 1.8)) +
          '" fill="currentColor" stroke="none" opacity="0.6"/>';
      }
      return sigilPathTag(out, 0.8, ' opacity="0.16"') + stars;
    }
  }),

  // Beguiling: lines sway, the rim is a vine in leaf, the nodes are hearts
  // and love-knots are tied between the slots.
  Enchantment: sigilStyle({
    line: function (pts, closed, w, rng) {
      const base = sigilResample(pts, closed, 10);
      const phase = rng() * 6.28;
      return sigilPathTag(sigilSmooth(sigilDisplace(base, closed, function (i) {
        return 2 * Math.sin(phase + i * 0.4);
      }), closed), w);
    },
    rim: function (rng) {
      const vine = [];
      for (let i = 0; i < 192; i++) vine.push(sigilPt(SIGIL_RIM + 5 * Math.sin(i * Math.PI / 4), i * 360 / 192));
      let leaves = "";
      for (let i = 0; i < 24; i++) {
        const out = i % 2 ? 1 : -1;
        leaves += sigilAt(SIGIL_RIM + out * 5, i * 15 + 3.75,
          sigilFilled("M0 0Q4 " + 4 * out + " 0 " + 9 * out + "Q-4 " + 4 * out + " 0 0Z", ' opacity="0.75"'));
      }
      return sigilPathTag(sigilSmooth(vine, true), 1.8) +
        sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_RIM - 10, 180), true), 1) + leaves;
    },
    node: function (deg) {
      return sigilNodeAt(SIGIL_RIM + 6, deg,
        sigilPathTag("M0 -2C-15 -12 -13 -26 -5 -26C-2 -26 0 -23 0 -21C0 -23 2 -26 5 -26C13 -26 15 -12 0 -2Z", 2.2,
          ' class="sigil-fill"'));
    },
    flourish: function () {
      let out = "";
      [45, 135, 225, 315].forEach(function (deg) {
        out += sigilAt(SIGIL_RIM - 30, deg, sigilPathTag("M0 0C10 -9 16 1 8 4C3 6 0 0 0 0C0 0 -3 6 -8 4C-16 1 -10 -9 0 0Z", 1.4));
      });
      return '<g opacity="0.45">' + out + "</g>";
    }
  }),

  // Changing: a gear-toothed rim, alchemical elements for nodes and the
  // hexagram of balanced opposites behind.
  Transmutation: sigilStyle({
    rim: function () {
      const pts = [];
      for (let i = 0; i < 40; i++) {
        const a = i * 9;
        pts.push(sigilPt(SIGIL_RIM - 7, a), sigilPt(SIGIL_RIM + 7, a + 1.8), sigilPt(SIGIL_RIM + 7, a + 4.5),
          sigilPt(SIGIL_RIM - 7, a + 6.3));
      }
      return sigilPathTag(sigilStraight(pts, true), 2, ' stroke-linejoin="miter"') +
        sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_RIM - 14, 180), true), 1.4);
    },
    node: function (deg, i) {
      const shapes = [
        "M0 -32L11 -12L-11 -12Z", // fire
        "M0 -10L11 -30L-11 -30Z", // water
        "M0 -32L11 -12L-11 -12ZM-7 -19H7", // air
        "M0 -10L11 -30L-11 -30ZM-7 -23H7" // earth
      ];
      return sigilNodeAt(SIGIL_RIM + 2, deg, sigilPathTag(shapes[i % 4], 2.2, ' class="sigil-fill" stroke-linejoin="miter"'));
    },
    flourish: function () {
      return '<g opacity="0.22">' + sigilPathTag(sigilStraight(sigilRegular(3, SIGIL_RIM - 14, 0), true), 1.5) +
        sigilPathTag(sigilStraight(sigilRegular(3, SIGIL_RIM - 14, 180), true), 1.5) + "</g>";
    }
  })
};

// ------------------------------------------------------------------- rules

function sigilDurationTier(d) {
  switch (d.value) {
    case "Instantaneous": return 0;
    case "Rounds": return 1;
    case "Minutes": return (d.count || 1) <= 1 ? 1 : 2;
    case "Hours": return (d.count || 1) <= 1 ? 2 : 3;
    case "Days": case "Indefinite": return 4;
    default: return 1;
  }
}

function sigilRangeTier(r) {
  switch (r.value) {
    case "Self": return 0;
    case "Touch": return 1;
    case "Feet": return r.count <= 30 ? 2 : r.count <= 60 ? 3 : r.count <= 150 ? 4 : 5;
    default: return 6;
  }
}

// The figure for an area of effect, as polygons for the style's pen.
function sigilAreaShapes(area) {
  const R = SIGIL_FIGURE;
  switch (area) {
    case "Sphere": return [{ pts: sigilCirclePts(R, 120), closed: true }];
    case "Cone": return [{ pts: sigilRegular(3, R, 0), closed: true, corners: true }];
    case "Cube": return [{ pts: sigilRegular(4, R, 45), closed: true, corners: true }];
    case "Cylinder": {
      const pts = [];
      for (let k = 0; k <= 12; k++) pts.push([300 + 70 * Math.cos(Math.PI + k * Math.PI / 12), 300 - 80 + 70 * Math.sin(Math.PI + k * Math.PI / 12)]);
      for (let k = 0; k <= 12; k++) pts.push([300 + 70 * Math.cos(k * Math.PI / 12), 300 + 80 + 70 * Math.sin(k * Math.PI / 12)]);
      return [{ pts: pts, closed: true }];
    }
    case "Line": return [
      { pts: [[300 - R, 300], [300 + R, 300]], closed: false },
      { pts: [[300 - R, 288], [300 - R, 312]], closed: false },
      { pts: [[300 + R, 288], [300 + R, 312]], closed: false }
    ];
    case "Burst": {
      const shapes = [{ pts: sigilCirclePts(R - 14, 120), closed: true }];
      for (let i = 0; i < 12; i++) shapes.push({ pts: [sigilPt(R - 8, i * 30 + 15), sigilPt(R + 8, i * 30 + 15)], closed: false });
      return shapes;
    }
    case "Point": return [{ pts: sigilRegular(4, 70, 0), closed: true, corners: true }];
    default: return [];
  }
}

// The small marks for a spell's targets, when it has no area.
function sigilTargets(target) {
  if (["None", "Self", "Area"].indexOf(target.value) !== -1) return "";
  const n = Math.min(12, target.count || 1);
  let out = "";
  for (let i = 0; i < n; i++) {
    const p = sigilPt(96, 45 + i * 360 / n);
    const x = sigilNum(p[0]), y = sigilNum(p[1]);
    let mark;
    if (target.value === "Objects") {
      mark = '<rect x="' + sigilNum(p[0] - 7) + '" y="' + sigilNum(p[1] - 7) + '" width="14" height="14" stroke-width="2" class="sigil-fill"/>';
    } else {
      mark = '<circle cx="' + x + '" cy="' + y + '" r="8" stroke-width="2" class="sigil-fill"/>';
      if (target.value === "You can see") mark += '<circle cx="' + x + '" cy="' + y + '" r="2.6" fill="currentColor" stroke="none"/>';
    }
    out += '<g class="sigil-target" data-target="' + escapeHtml(target.value) + '">' + mark + "</g>";
  }
  return out;
}

// The component slots: a mouth, a hand and a diamond.
function sigilComponents(c) {
  const marks = [];
  const at = function (deg, kind, inner) {
    const p = sigilPt(SIGIL_SLOT, deg);
    marks.push('<g class="sigil-mark" data-component="' + kind + '" transform="translate(' + sigilNum(p[0]) + " " +
      sigilNum(p[1]) + ') scale(1.3)"><circle r="15" class="sigil-fill" stroke="none"/>' + inner + "</g>");
  };
  if (c.verbal) at(270, "verbal", sigilPathTag("M-11 -4Q0 12 11 -4M-6 -4Q0 2 6 -4", 2));
  if (c.somatic) at(90, "somatic", sigilPathTag("M-9 8H9M-6 8V-5M0 8V-10M6 8V-5", 2));
  if (c.material !== "None") {
    at(180, c.material === "Expensive Material" ? "costly material" : "material",
      sigilPathTag("M0 -11L9 0L0 11L-9 0Z", 2, c.material === "Expensive Material" ? ' fill="currentColor"' : ""));
  }
  return marks.join("");
}

// The core: its frame is the casting time, it holds the save sigil.
function sigilCore(attrs) {
  const R = SIGIL_CORE;
  let frame = '<circle r="' + R + '" stroke-width="2.5" class="sigil-fill"/>';
  switch (attrs.action.value) {
    case "Bonus Action":
      frame = '<circle r="' + (R + 7) + '" stroke-width="2" fill="none"/>' + frame; break;
    case "Reaction":
      frame += sigilPathTag([45, 135, 225, 315].map(function (deg) {
        const a = deg * Math.PI / 180;
        return "M" + sigilNum(R * Math.sin(a)) + " " + sigilNum(-R * Math.cos(a)) + "L" +
          sigilNum((R + 12) * Math.sin(a)) + " " + sigilNum(-(R + 12) * Math.cos(a));
      }).join(""), 2.5);
      break;
    case "Minutes":
      frame = sigilPathTag("M-44 -44H44V44H-44Z", 2, ' class="sigil-fill"') + frame; break;
    case "Hours":
      frame = sigilPathTag(sigilStraight(sigilRegular(6, 50, 0).map(function (p) { return [p[0] - 300, p[1] - 300]; }), true),
        2, ' class="sigil-fill"') + frame;
      break;
  }
  if (attrs.ritual) frame += '<circle r="' + (R + 15) + '" stroke-width="2.5" fill="none" stroke-dasharray="0.1 8"/>';
  let sigil = "";
  const save = typeof GLYPH_SIGILS !== "undefined" && GLYPH_SIGILS.save[attrs.save.value];
  if (save) {
    sigil = '<g transform="scale(0.85)"><path fill="none" stroke-width="2.6" d="' + save.d + '"/>' +
      (save.dots || []).map(function (dot) {
        return '<circle cx="' + dot[0] + '" cy="' + dot[1] + '" r="' + dot[2] + '" fill="currentColor" stroke="none"/>';
      }).join("") + "</g>";
  }
  return '<g class="sigil-core" data-action="' + escapeHtml(attrs.action.value) + '" data-save="' +
    escapeHtml(attrs.save.value) + '" transform="translate(300 300)">' + frame + sigil + "</g>";
}

function sigilDescribe(attrs, levelNodes, bands, chevrons) {
  return "Read as a sigil: " + levelNodes + " rim node" + (levelNodes === 1 ? "" : "s") + " (level), " +
    bands + " band" + (bands === 1 ? "" : "s") + " (duration), " + chevrons + " chevron" + (chevrons === 1 ? "" : "s") +
    " (range). " + glyphDescribe(attrs);
}

// ---------------------------------------------------------- the Helm of Awe
//
// Necromancy's sigil is written on Ægishjálmur. Its eight arms, clockwise
// from the top, each carry one parameter: the shape at the arm's end says
// what kind, and the crossbars along it count, where there is a count. The
// stave grows more elaborate with the spell's level (sigilHelmOrnaments).

const SIGIL_HELM_INNER = 58;
const SIGIL_HELM_END = 188;

// Terminals, drawn outwards from the arm's end in its local frame.
const SIGIL_HELM_TERMINALS = {
  trident: "M-14 0H14M-14 0V-18M14 0V-18M0 0V-26",
  fork: "M0 0L-12 -20M0 0L12 -20",
  barb: "M0 0V-24M-10 -14L0 -4L10 -14",
  square: "M0 0V-4M-11 -4H11V-24H-11Z",
  diamond: "M0 0L-12 -13L0 -26L12 -13Z",
  stop: "M-12 0H12",
  palm: "M0 0V-10M-12 -10H12",
  arrow: "M0 0V-26M-10 -16L0 -26L10 -16",
  farArrow: "M0 0V-30M-10 -16L0 -26L10 -16M-10 -20L0 -30L10 -20",
  octagon: "M0 0V-3M-5 -3H5L11 -9V-19L5 -25H-5L-11 -19V-9Z",
  triangle: "M0 0V-3M-12 -3H12L0 -26Z",
  pillar: "M0 0V-3M-7 -3H7V-28H-7ZM-7 -15.5H7",
  bar: "M0 0V-28M-7 -28H7",
  burst: "M0 0V-28M-11 -25L11 -3M-11 -3L11 -25M-13 -14H13",
  point: "M0 0V-6M0 -6L-6 -14L0 -22L6 -14Z",
  spark: "M0 0L-7 -10L7 -16L0 -26",
  eye: "M0 0L-12 -13L0 -26L12 -13ZM-5 -13H5",
  creature: "M0 0L-10 -12L0 -24L10 -12Z"
};

function sigilHelmCount(n, cap) {
  return Math.max(0, Math.min(cap, n || 0));
}

function sigilAreaTier(area) {
  if (!area.count) return 0;
  return area.count <= 10 ? 1 : area.count <= 20 ? 2 : area.count <= 30 ? 3 : area.count <= 60 ? 4 : 5;
}

// A framed rune for the arm's end.
function sigilHelmRune(key) {
  return sigilPathTag("M0 0V-2M-11 -2V-30H11V-2Z", 2.2, ' class="sigil-fill" stroke-linejoin="miter"') +
    '<g transform="translate(0 -16) scale(1.05)" stroke-width="2.6" stroke-linejoin="miter">' +
    SIGIL_RUNE_SHAPES[key] + "</g>";
}

const SIGIL_SAVE_RUNES = {
  "Strength": "uruz", "Dexterity": "ehwaz", "Constitution": "eihwaz", "Intelligence": "kaunan",
  "Wisdom": "laguz", "Charisma": "sowilo", "Melee Attack": "thurisaz", "Ranged Attack": "tiwaz", "None": "isa"
};
const SIGIL_EFFECT_RUNES = {
  "Aggressive": "hagalaz", "Defensive": "algiz", "Control": "naudiz", "Mobility": "raido", "Utility": "jera",
  "Summoning": "pertho"
};

// The eight arms, in order clockwise from the top: what each holds, its
// value, its terminal (a SIGIL_HELM_TERMINALS key or drawn markup), its
// crossbars and any runes carved along it.
function sigilHelmArms(attrs) {
  const a = attrs;
  const twoDots = '<circle cx="-19" cy="-12" r="2.4" fill="currentColor" stroke="none"/>' +
    '<circle cx="19" cy="-12" r="2.4" fill="currentColor" stroke="none"/>';
  const casting = { "Action": "trident", "Bonus Action": "fork", "Reaction": "barb", "Minutes": "square", "Hours": "diamond" };
  const range = { "Self": "stop", "Touch": "palm", "Feet": "arrow" };
  const area = { "Sphere": "octagon", "Cone": "triangle", "Cube": "square", "Cylinder": "pillar", "Line": "bar",
    "Burst": "burst", "Point": "point" };
  const target = { "Objects": "square", "You can see": "eye", "Area": "triangle", "None": "stop", "Self": "stop" };
  const counted = ["None", "Self", "Area"].indexOf(a.target.value) === -1;
  const c = a.components;
  return [
    { param: "casting time", value: a.action.value + (a.ritual ? " (ritual)" : ""),
      end: casting[a.action.value] || "trident", extra: a.ritual ? twoDots : "", bars: 0 },
    { param: "range", value: a.range.value, end: range[a.range.value] || "farArrow", bars: sigilRangeTier(a.range) },
    { param: "area", value: a.area.value, end: area[a.area.value] || "stop", bars: sigilAreaTier(a.area) },
    { param: "duration", value: (a.concentration ? "Concentration, " : "") + a.duration.value,
      end: a.concentration ? "eye" : a.duration.value === "Instantaneous" ? "spark" : "fork",
      bars: sigilDurationTier(a.duration) },
    { param: "components", value: [c.verbal ? "V" : "", c.somatic ? "S" : "", c.material !== "None" ? c.material : ""]
      .filter(Boolean).join(", ") || "None", end: "stop", bars: 0,
      runes: [c.verbal ? "ansuz" : null, c.somatic ? "mannaz" : null, c.material !== "None" ? "fehu" : null],
      costly: c.material === "Expensive Material" },
    { param: "save", value: a.save.value, end: sigilHelmRune(SIGIL_SAVE_RUNES[a.save.value] || "isa"), bars: 0 },
    { param: "effect", value: a.effect.value + (a.effect.partial ? " (partial)" : ""),
      end: sigilHelmRune(SIGIL_EFFECT_RUNES[a.effect.value] || "jera"), extra: a.effect.partial ? twoDots : "", bars: 0 },
    { param: "target", value: a.target.value, end: target[a.target.value] || "creature",
      bars: counted ? sigilHelmCount(a.target.count || 1, 6) : 0 }
  ];
}

// The Helm's ornament, which grows with the level: each level keeps what
// the levels below it have and adds one thing more. A cantrip's Helm is
// bare; a 9th-level spell's is a thicket of staves.
//   1  spurs below every arm's end
//   2  a second ring round the centre, diamonds where the arms leave it
//   3  forked tips on the spurs
//   4  short staves between the arms, ending in forks
//   5  an octagon binding the arms together
//   6  the short staves lengthen, crossed and ending in tridents
//   7  barbs on the octagon
//   8  diamonds on the short staves and an eight-pointed star at the centre
//   9  every arm flanked by twin staves
function sigilHelmOrnaments(level) {
  const tiers = [];
  const tier = function (n, inner) {
    if (level >= n) tiers.push('<g class="sigil-ornament" data-tier="' + n + '">' + inner + "</g>");
  };
  const each = function (fn, offset) {
    let out = "";
    for (let k = 0; k < 8; k++) out += fn((offset || 0) + k * 45, k);
    return out;
  };
  const miter = ' stroke-linejoin="miter"';
  const minorEnd = level >= 6 ? 136 : 104;
  tier(1, each(function (deg) {
    return sigilAt(146, deg, sigilPathTag("M-17 -24V-18L0 0L17 -18V-24", 3.4, miter));
  }));
  tier(2, sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_HELM_INNER + 4, 60), true), 2) + each(function (deg) {
    return sigilAt(SIGIL_HELM_INNER + 4, deg, sigilFilled("M0 7L-6 0L0 -7L6 0Z"));
  }));
  tier(3, each(function (deg) {
    return sigilAt(146, deg, sigilPathTag("M-17 -24L-22 -29M-17 -24L-12 -29M17 -24L12 -29M17 -24L22 -29", 2.4, miter));
  }));
  tier(4, each(function (deg) {
    const end = sigilAt(minorEnd, deg, level >= 6
      ? sigilPathTag("M-9 0H9M-9 0V-10M9 0V-10M0 0V-14", 2.4, miter)
      : sigilPathTag("M0 0L-7 -10M0 0L7 -10", 2.4, miter));
    return sigilPathTag(sigilStraight([sigilPt(SIGIL_HELM_INNER + 4, deg), sigilPt(minorEnd, deg)], false), 2.4) + end;
  }, 22.5));
  tier(5, sigilPathTag(sigilStraight(sigilRegular(8, 164, 0), true), 2.2, miter));
  tier(6, each(function (deg) {
    return sigilAt(100, deg, sigilPathTag("M-8 5V0H8V5", 2.4, miter));
  }, 22.5));
  tier(7, each(function (deg) {
    const r = 164 * Math.cos(Math.PI / 8);
    return sigilAt(r, deg, sigilFilled("M-6 0L0 -12L6 0Z"));
  }, 22.5));
  tier(8, each(function (deg) {
    return sigilAt(minorEnd + 16, deg, sigilPathTag("M0 0L-5 -6L0 -12L5 -6Z", 2.2, ' class="sigil-fill"' + miter));
  }, 22.5) + sigilPathTag(sigilStraight([0, 3, 6, 1, 4, 7, 2, 5].map(function (i) {
    return sigilPt(SIGIL_HELM_INNER - 12, i * 45);
  }), true), 1.6, miter));
  tier(9, each(function (deg) {
    return sigilPathTag(sigilStraight([sigilPt(SIGIL_HELM_INNER + 4, deg - 5.5), sigilPt(146, deg - 1.6)], false), 1.8) +
      sigilPathTag(sigilStraight([sigilPt(SIGIL_HELM_INNER + 4, deg + 5.5), sigilPt(146, deg + 1.6)], false), 1.8);
  }));
  return tiers.join("");
}

function sigilHelm(attrs) {
  const out = [sigilHelmOrnaments(attrs.level),
    // The Helm's centre: a double ring with the hub at its heart.
    sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_HELM_INNER - 8, 60), true), 2.8) +
    sigilPathTag(sigilStraight(sigilCirclePts(SIGIL_HELM_INNER - 18, 60), true), 1.6) +
    sigilPathTag("M300 288V312M288 300H312", 2.4) + '<circle cx="300" cy="300" r="4" fill="currentColor" stroke="none"/>'
  ];
  sigilHelmArms(attrs).forEach(function (arm, k) {
    const deg = k * 45;
    let g = sigilPathTag(sigilStraight([sigilPt(SIGIL_HELM_INNER - 8, deg), sigilPt(SIGIL_HELM_END, deg)], false), 4);
    for (let i = 0; i < arm.bars; i++) {
      g += '<g class="sigil-bar">' + sigilAt(80 + i * 12, deg, sigilPathTag("M-13 7V0H13V7", 3.4, ' stroke-linejoin="miter"')) + "</g>";
    }
    (arm.runes || []).forEach(function (rune, i) {
      if (!rune) return;
      const frame = rune === "fehu" && arm.costly
        ? sigilPathTag("M-10 -14H10V14H-10Z", 2.2, ' class="sigil-fill" stroke-linejoin="miter"')
        : '<rect x="-8" y="-12" width="16" height="24" class="sigil-fill" stroke="none"/>';
      g += '<g class="sigil-rune" data-rune="' + rune + '">' + sigilAt(96 + i * 38, deg, '<g transform="scale(1.35)">' +
        frame + '<g stroke-width="2.4" stroke-linejoin="miter">' + SIGIL_RUNE_SHAPES[rune] + "</g></g>") + "</g>";
    });
    const end = SIGIL_HELM_TERMINALS[arm.end] ? sigilPathTag(SIGIL_HELM_TERMINALS[arm.end], 2.6, ' stroke-linejoin="miter"') : arm.end;
    g += sigilAt(SIGIL_HELM_END, deg, '<g transform="scale(1.6)">' + end + (arm.extra || "") + "</g>");
    out.push('<g class="sigil-arm" data-param="' + arm.param + '" data-value="' + escapeHtml(arm.value) + '">' + g + "</g>");
  });
  return out.join("");
}

// The sigil as an SVG string. `uid` keeps the filter's id unique when
// several sigils share a page, and seeds the flourishes.
function spellSigilSvg(spell, uid) {
  const attrs = spellGlyphAttributes(spell);
  const seedText = String(uid || spell.id || spell.name || "x");
  const rng = sigilRandom(seedText);
  const style = SIGIL_STYLES[attrs.school] || SIGIL_PLAIN;
  const id = "sigil-" + seedText.replace(/[^A-Za-z0-9_-]/g, "-");
  const seed = Math.floor(sigilRandom(seedText + "/filter")() * 1000);

  const bands = sigilDurationTier(attrs.duration);
  const chevrons = sigilRangeTier(attrs.range);
  const structure = [];

  structure.push('<g class="sigil-flourish">' + style.flourish(rng) + "</g>");
  structure.push('<g class="sigil-rim">' + style.rim(rng, spell, attrs) + "</g>");
  if (style.layout) {
    // The school writes the spell its own way (Necromancy's Helm of Awe);
    // its rim carries the level.
    structure.push(style.layout(attrs, rng));
  } else {
    for (let i = 0; i < bands; i++) {
      structure.push('<g class="sigil-band">' + style.band(SIGIL_BAND - i * 13, rng) + "</g>");
    }
    sigilAreaShapes(attrs.area.value).forEach(function (shape) {
      structure.push('<g class="sigil-figure" data-area="' + escapeHtml(attrs.area.value) + '">' +
        style.line(shape.pts, shape.closed, 2.8, rng, { corners: shape.corners }) + "</g>");
    });
    for (let i = 0; i < chevrons; i++) {
      const y = 300 - (SIGIL_CORE + 20 + i * 14);
      structure.push('<g class="sigil-chevron">' + style.line([[288, y + 9], [300, y], [312, y + 9]], false, 2.8, rng) + "</g>");
    }
    if (attrs.concentration) {
      structure.push('<g class="sigil-tether">' + style.line([[300, 300 + SIGIL_CORE], [300, 438]], false, 2, rng) +
        sigilPathTag("M288 436A12 12 0 0 0 312 436A16 16 0 0 1 288 436Z", 2, ' fill="currentColor"') + "</g>");
    }
    for (let i = 0; i < attrs.level; i++) {
      structure.push('<g class="sigil-node">' + style.node(i * 360 / attrs.level, i, rng) + "</g>");
    }
  }

  const schoolKey = attrs.school ? attrs.school.toLowerCase() : "none";
  const filter = style.filter ? style.filter(id, seed) : "";
  return [
    '<svg class="spell-sigil" data-school="' + schoolKey + '" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 600" role="img"' +
      (attrs.school ? ' style="color:' + SIGIL_COLOURS[attrs.school] + '"' : "") + ">",
    "<title>" + escapeHtml(spell.name || "Spell") + " spell sigil</title>",
    "<desc>" + escapeHtml(style.layout ? "Read as the Helm of Awe: " + attrs.level + " cartouche" +
      (attrs.level === 1 ? "" : "s") + " in the rim (level), one parameter on each arm. " + glyphDescribe(attrs)
      : sigilDescribe(attrs, attrs.level, bands, chevrons)) + "</desc>",
    filter ? "<defs>" + filter + "</defs>" : "",
    '<g stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round"' +
      (filter ? ' filter="url(#' + id + ')"' : "") + ">",
    structure.join(""),
    "</g>",
    style.layout ? "" : '<g stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round">' +
      sigilTargets(attrs.target) + sigilComponents(attrs.components) + sigilCore(attrs) + "</g>",
    "</svg>"
  ].join("");
}
