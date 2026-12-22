---
status: current
covers:
  - apps/web/src/components/HeaderIcon.vue
  - apps/web/src/lib/header-icons.ts
  - apps/web/src/components/PageSwitch.vue
  - apps/web/src/components/RegionTabs.vue
---

# Compact header: icons instead of words (2026-12-22)

The header's buttons take much of the top bar's width. Settings → Header buttons offers an icon form: each page, Marks, the Field manual and each region tab shows a glyph, and its words move into its hint (`v-hint`, never a native tooltip) and its accessible name. Approved through a clickable mockup on 2026-12-22 (version 7, Active Earth glyph B).

## Glyphs

| Control      | Glyph                                                    |
| ------------ | -------------------------------------------------------- |
| Active Earth | a disk with the Americas in solid fill                   |
| Earthquakes  | a seismograph strip: quiet trace, a burst, coda          |
| Volcanoes    | an erupting cone, ash column and bombs                   |
| Space        | LASCO C2: occulting disk, the Sun's limb, streamers      |
| Field manual | a spiral notebook with a torn fore-edge                  |
| Marks        | a bookmark ribbon, its count beside it                   |
| Global       | the flattened Earth: an equal-area outline and graticule |
| West Coast   | a schematic coastline, Cape Flattery to the border       |
| Your regions | a box with a pencil, and a short name beside it ("CAS")  |
| More, New    | a chevron, a plus                                        |

## Scenarios

| #   | Given                                  | When                 | Then                                                                                                                                         |
| --- | -------------------------------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| H1  | default settings                       | the header shows     | the buttons read in words, as before; Field manual comes before Marks                                                                        |
| H2  | Settings → Header buttons → Icons      | the header shows     | each page, Field manual and Marks button shows its glyph and no visible words; its accessible name is its word, its hint the word and a line |
| H3  | icons, three marks                     | the header shows     | Marks shows its count beside the bookmark                                                                                                    |
| H4  | icons                                  | the region tabs show | Global and West Coast show their glyphs, named and hinted with their window; a reader's region shows the custom glyph and a short name       |
| H5  | icons                                  | the header shows     | Marks comes before the Field manual, which sits against Help                                                                                 |
| H6  | icons, room for everything             | the header lays out  | one line: title, regions, pages, Marks, Field manual, Help, Settings                                                                         |
| H7  | icons, not enough room (iPad portrait) | the header lays out  | the pages keep the first line with Help and Settings, the region tabs take the line below, and the title does not wrap                       |
| H8  | the reader picks Icons, then reloads   | the page loads       | the header is in icons (`headerButtons` in `tectonic.settings`); an unknown stored value reads as words                                      |

H6 and H7 are the existing one-line check (`watchOneLine`), which now measures the narrower icon buttons; the icon form adds only that the title never wraps. In both forms the title is at least 50 px tall (Help's 8 px top, a 34 px pill, 8 px again), so the pills on its line centre exactly where Help and Settings are pinned; a stylesheet test keeps that arithmetic. In icons, New region shows a plus glyph, hinted "New region · …".

## Short names

A reader's region shows the first three letters of a one-word name ("Cascadia" → "CAS") or the initials of up to three words ("Pacific Northwest" → "PN"), upper-cased with the name's own letters, diacritics kept.
