public facing side of the Aleucia TTRPG world.

## Pages

Every protected page (everything but the `index.html` login page and the
`player.html` redirect) is built by Jekyll, which GitHub Pages runs on every
push, from `_layouts/page.html`. The layout holds the shared `<head>` (auth
guard first, fonts, stylesheet), the top bar, the back link and the scripts
every page needs (`auth.js`, `nav-menu.js`, `dom-helpers.js`, `back-link.js`,
`content-store.js`). A page file is only its front matter and the markup
inside `<main>`:

```
---
layout: page
title: Equipment            # tab title, after "Aleucia — "
back_href: home.html        # optional "← Back to …" link
back_label: Home
wide: true                  # optional: the wider page-content--wide column
leaflet: true               # optional: loads Leaflet (assets/vendor/leaflet) for maps
fonts: [ "Caveat:wght@400" ]  # optional extra Google Fonts families
styles: [ assets/css/books.css?v=2 ]  # optional extra stylesheets
body_class: books-body      # optional
scripts:                    # this page's own scripts, after the shared ones
  - assets/js/world.js?v=18
init: initJournalsPage();   # optional inline call once the scripts have loaded
---
      <h1 class="page-title">Equipment</h1>
      ...
```

To preview the site locally, build it with Jekyll rather than opening the
files directly:

```
gem install jekyll
jekyll serve
```

## Testing

```
npm install
npm test
```

Runs on Node + [Vitest](https://vitest.dev) (jsdom environment). The suite covers:

- `tests/unit/` — the pure logic in `assets/js/*.js` (auth/session handling, the
  auth guard, the content-store cache, character-data helpers, world.js
  helpers, the relationship graph, the player nav menu). These scripts are
  loaded exactly as a `<script>` tag would, so no source changes were needed
  to test them.
- `tests/data/` — validates `data/*.json` against `data-schema.json`'s field
  list, and cross-checks the exported data itself (relationship edges resolve
  to real entities, image paths resolve to real files, manifest counts match
  the data on disk, the `auth.js` roster matches `data/characters.json`).
- `tests/static/` — every protected page loads `assets/js/guard.js` first (see
  `SECURITY.md`; for a page built from `_layouts/page.html`, that means the
  layout does), and every internal link/asset reference across the site,
  including the files a page's front matter names, resolves to a real file.

CI runs this on every push and pull request via `.github/workflows/test.yml`.

## Map thumbnails

`data/maps/index.json`'s `imageFile` entries are the full-resolution map
exports (several MB each), which is too slow for the location and assets-list
card grids to load a dozen of at once. `scripts/generate-map-thumbnails.py`
derives a compressed `thumbFile` for each map that's missing one, or whose
source image changed (Cast's `imageHash` no longer matches the recorded
`thumbHash`).

`.github/workflows/map-thumbnails.yml` runs this automatically on every push
that touches `data/maps/index.json` or `data/assets/maps/**` (i.e. every data
re-export from the vault; Cast carries `thumbFile`/`thumbHash` forward for
maps whose image is unchanged, so only new or replaced images are redone) and
commits any new thumbnails back to
the branch — new maps get one without anyone having to remember to run the
script. `tests/data/data-integrity.test.js` fails if a map is ever missing
its `thumbFile`, which is the signal that workflow didn't run (e.g. a fork
PR, where the default `GITHUB_TOKEN` can't push back).

To run it yourself — required for a fork PR, or just to check before
pushing:

```
pip install Pillow
python3 scripts/generate-map-thumbnails.py
```

## Spell writing circles

Every spell gets a spell writing circle, drawn per the Gorilla of Destiny's
[Spell Writing Guide](https://www.drivethrurpg.com/en/product/429711/The-Spell-Writing-Guide)
and shown in the spell's expanded card on the Spell Book. `scripts/generate-spell-circles.py`
(standard library only, no pip packages) writes one SVG per spell in
`data/spells.json` to `assets/spell-circles/<spell-slug>.svg`, and removes
circles for spells that are gone. Damage type and area of effect aren't in
`spells.json`, so they are read from the rules text; each SVG's `<desc>` lists
the values used.

It is part of the build: `npm run build` runs it, and
`.github/workflows/spell-circles.yml` runs it on every push that touches
`data/spells.json` and commits the result (GitHub Pages only runs Jekyll, so
the circles are committed, like the map thumbnails). `npm test` fails if a
circle is missing, orphaned or stale — rerun `npm run build` to fix.

## Spell glyphs

The Spell Book can also show each spell as a spell glyph instead of its
writing circle: the "Notation" switch above the spell list flips every spell
between **Wizard** (the circle, the default), **Glyph** and **Sigil**, and the browser
remembers the choice. Glyphs are drawn in the page by
`assets/js/spell-glyph.js`, so there is nothing to build or commit. The
spell's level picks the ornament, the three inner circles hold its school,
save and effect, and the outer ring carries components, area, duration,
range, target and casting time. The inner sigils are drawn as SVG paths
(`GLYPH_SIGILS` in `spell-glyph.js`), not taken from a font, so they look
the same on every device.

`spells.json` has no save, effect or target, so those (and the area) are read
from the rules text; the glyph's `<desc>` lists the values used. When the
rules text misleads the reader, add a correction for that spell to
`GLYPH_OVERRIDES` in `spell-glyph.js`.

## Spell sigils

The third notation, **Sigil**, writes every spell by one rule set but draws
it in the hand of the spell's school (`SIGIL_STYLES` in
`assets/js/spell-sigil.js`). Illusion wavers, leaves faint after-images and
frays into mist. Evocation crackles with lightning, burns with a crown of
flame and is warped as if by heat. Abjuration is double-walled and
battlemented, Conjuration chained with portal arches, Divination an
astrolabe of eyes, Enchantment a vine of hearts and Transmutation a gear of
alchemical elements. Necromancy is carved like Norse runes and has a layout
of its own (below). Every other school reads from the rim inwards:

| Mark | Means |
| --- | --- |
| Nodes on the rim (wisps, seals, shields, …) | Level: one per level, none for a cantrip |
| Mouth at 9 o'clock, hand at 3, diamond at 6 | Verbal, somatic, material (a filled diamond has a cost) |
| Bands inside the rim | Duration: none instantaneous, 1 ≤ 1 minute, 2 ≤ 1 hour, 3 ≤ 1 day, 4 longer |
| Tether down from the core to a crescent | Concentration |
| Central figure | Area: circle sphere, triangle cone, square cube, stadium cylinder, bar line, rayed circle emanation, diamond point |
| Small rings (squares for objects) round the core | Targets, when there is no area: one per creature |
| Chevrons above the core | Range: none self, 1 touch, 2 ≤ 30 ft, 3 ≤ 60 ft, 4 ≤ 150 ft, 5 farther, 6 miles or sight |
| Frame of the core | Casting time: ring action, double ring bonus action, barbed ring reaction, square minutes, hexagon hours; dotted halo ritual |
| Sigil inside the core | The save (the glyph's save sigils) |

### Necromancy: the Helm of Awe

Nothing of a necromancy sigil reaches outside its circle, and every stroke
is straight, as if carved. The rim is a runestone band spelling the spell's
name in the Elder Futhark (`sigilRunes`), words parted by two dots; the
**level** is the number of framed death-rune (inverted Algiz) cartouches set
into it. Inside stands Ægishjálmur, the Helm of Awe. Each of its eight arms,
clockwise from the top, carries one parameter: the shape at the arm's end
says what kind, and the crossbars along it count. The Helm also grows more
elaborate with each level, every level keeping the ornament of those below
it: spurs below the arms' ends (1st), a second ring with diamonds at the
centre (2nd), forked spur tips (3rd), short staves between the arms (4th),
an octagon binding the arms (5th), the short staves lengthened, crossed and
tipped with tridents (6th), barbs on the octagon (7th), diamonds on the short
staves and a star at the centre (8th) and twin staves flanking every arm
(9th). A cantrip's Helm is bare.

| Arm | End | Crossbars |
| --- | --- | --- |
| Top: casting time | trident action, fork bonus action, inward barb reaction, square minutes, diamond hours; two dots ritual | — |
| Range | bar self, T touch, arrow feet, double arrow miles, sight or other | as the chevrons above (0–6) |
| Right: area | octagon sphere, triangle cone, square cube, pillar cylinder, long T-topped staff line, star emanation, small diamond point, bar none | size: 1 ≤ 10 ft, 2 ≤ 20, 3 ≤ 30, 4 ≤ 60, 5 more |
| Duration | zigzag instantaneous, fork lasting, barred diamond (an eye) concentration | as the bands above (0–4) |
| Bottom: components | bar; runes along the arm: Ansuz (speech) verbal, Mannaz (the body) somatic, Fehu (wealth) material, framed when it has a cost | — |
| Save | framed rune: Uruz Str, Ehwaz Dex, Eihwaz Con, Kaunan Int, Laguz Wis, Sowilo Cha, Thurisaz melee attack, Tiwaz ranged attack, Isa none | — |
| Left: effect | framed rune: Hagalaz aggressive, Algiz defensive, Naudiz control, Raido mobility, Jera utility, Pertho summoning; two dots for half damage on a save | — |
| Target | diamond creature, barred diamond one you can see, square objects, triangle area, bar self or none | one per target |

The sigil reads the same attributes as the glyph (`spellGlyphAttributes`),
so `spell-glyph.js` must load first and `GLYPH_OVERRIDES` correct both. The
flourishes are seeded from the spell's id, so a spell always looks the same.

## Cache busting

GitHub Pages (and browsers) cache `assets/css/style.css` and the page
scripts, so a page can load new HTML/JS alongside a stale stylesheet and
render broken. Every page links the stylesheet as `style.css?v=N` — bump
`N` in `_layouts/page.html` and `index.html` whenever a change adds or renames CSS classes
that new markup depends on.

## Recipe books

`books.html` is the library of recipe books, and `books.html?book=<id>`
lays one out as a handwritten book ready to print: a cover with the book's
sketch, a foreword and contents page, one page per recipe (its sketch,
description, what it makes, what you need, the method and the author's
margin note) and a closing page. "Print this book" waits for the fonts and
sketches, then opens the print dialog; the paper size (A5, A4 or US Letter)
is picked above the book and remembered. "Save as PDF" in that dialog keeps
a copy.

The handwriting is a script typeface (each book uses one of three "hands",
picked from its author so a scribe always writes the same way), lines set a
little off true, and rules, underlines and frames drawn as wobbly SVG ink
strokes. Everything is seeded from the book, so it looks the same every time.
The code is `assets/js/books.js` and `assets/css/books.css`.

Everything a book needs is in `data/books.json` (data-schema.json's `books`
table): Obsidian Cast embeds every recipe in full, ingredients by name, and
copies each sketch under `data/assets/`. The sketches themselves are drawn in
the vault by `scripts/generate_sketches.py`. A recipe book's page in the Item
Catalog links to its printable copy.

## Letters and books in other languages

A letter or recipe book can be written in another language. Set its note's
`Language` (the correspondence template's Language field, or a `language:`
key) to `Elvish`, `Draconic`, `Dwarvish` and so on. A letter note keeps the
text as written under `# Content - Original` and the English under
`# Content - Translated` (an older note's `# Description` still works as the
English). A `{ .Draconic }` line marking the original's font in Obsidian is
dropped on export.

The site shows the original in that language's font. A character who knows
the language (their `char_language`) gets a **Draconic / English** switch
above the letter or book. Everyone else sees only the original, with a note
saying they can't read it. The switch is remembered per browser, and a book
prints in whichever version is showing. Blank, `Common` and `Halfling` mean
plain English. A letter with no Original section shows its English in the
language's font, and so does a recipe book, which has no separate original.

`assets/js/languages.js` holds the fonts, matching the vault's
`FantasyFonts.css` snippet: Iokharic for Draconic; Davek for Dwarvish,
Giant, Gnomish, Goblin, Orc and Primordial; Rellanic for Elvish, Sylvan and
Undercommon; Barazhad for Infernal and Abyssal. These are Pixel Sagas fonts
by Neale Davidson, served from `assets/fonts/`. Their licence is free for
personal use, so this site should stay non-commercial. Celestial, Druidic,
Thieves' Cant and any unlisted language (Deep Speech, Sahuagin, …) use a free
Google Font for a real Unicode script, with each English letter swapped for
one of its glyphs.

To change a language's font, put the `.woff2` in `assets/fonts/` and point
its script's `src` at it (see `assets/fonts/README.md`).

This is a table prop, not a secret: the English is in the page data, and
these fonts only change how ordinary letters look.
