# Export fonts

HTML and PDF exports use Google Sans v14.000, from the official
[Google Sans release](https://github.com/googlefonts/googlesans/releases/tag/v14.000).
The four static TrueType faces provide regular, bold, italic, and bold italic
without synthetic styles. See [GoogleSans-OFL.txt](GoogleSans-OFL.txt) for the
copyright and SIL Open Font License.

These production subsets are broader than the original font-comparison subsets.
They retain available Latin (including Vietnamese), Greek, Cyrillic, punctuation,
currency, and common symbol glyphs in the ranges below. They are not universal
Unicode fonts: CJK, emoji, and other scripts require separate coverage work.
HTML can fall back to system fonts for missing glyphs; PDF does not have that
browser fallback.

## Reproduce the subsets

Download and extract the official v14.000 static font release, then run the
following for each of Regular, Bold, Italic, and BoldItalic, replacing FACE:

```sh
uv run --with fonttools pyftsubset /path/to/GoogleSans-FACE.ttf \
  --output-file=src/assets/fonts/GoogleSans-FACE.ttf \
  --unicodes='U+0000-052F,U+1D00-1FFF,U+2000-2BFF,U+A640-A69F,U+FE00-FE0F,U+FEFF,U+FF00-FFEF,U+FFFD' \
  --layout-features='*' --name-IDs='*' --name-legacy --name-languages='*'
```

FontTools is only a preparation tool, not a project dependency. Normal builds and
exports require no downloads. `src/lib/exportFonts.js` loads the bundled bytes
on demand and shares them between HTML data URLs and pdfmake's virtual file
system. HTML includes the license alongside its embedded font definitions.

Code in HTML keeps its existing monospace styling; the font choice applies to
headings, prose, tables, and other document text. This does not change the app UI.
