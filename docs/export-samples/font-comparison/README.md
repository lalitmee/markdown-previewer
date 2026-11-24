# Export font comparison

Treatment A (Google Sans throughout) is now the default for HTML and PDF exports.
Its HTML is generated directly through the production export path. Treatment B
remains an isolated comparison. Both treatments use the same [source.md](source.md),
export pipeline, font sizes, margins, table colors, and column-sizing rules.
Only font assignment changes visually.

## Open the four documents

### A: Google Sans throughout

- [Standalone HTML](google-sans.html)
- [PDF](google-sans.pdf)

Google Sans is used for headings, body text, tables, emphasis, and page numbers.

### B: Google Sans headings with Roboto body

- [Standalone HTML](google-sans-headings-roboto-body.html)
- [PDF](google-sans-headings-roboto-body.pdf)

Google Sans is used for headings, the PDF title, and the contents heading.
Roboto is used for body text, tables (including column headers), emphasis,
contents entries, and page numbers.

## How to compare

1. Open the two HTML files at the same window width and browser zoom. Wait for
   the embedded fonts to load before judging layout. Both files work offline.
2. Open the two PDFs at the same zoom. Compare corresponding sections rather
   than assuming identical page positions: font metrics change pagination.
3. Read the longer paragraphs, then inspect the mixed-content table and numeric
   table. Check character recognition, bold/italic contrast, small text, and
   whether rows become unnecessarily tall.
4. Check the dense matrix and repeating headers. Both documents should retain
   FINAL-30 and FONT-COMPARISON-END.
5. Compare regular, bold, italic, and bold-italic specimens; all use actual
   embedded faces, not simulated styles.

## Checks and observations after the sizing fix

- Both PDFs generated as five A4 portrait pages.
- All used PDF font faces are embedded subsets, as checked with pdffonts.
- Text bounding-box checks found no words outside the horizontal content
  margins in either PDF. Both final markers survived extraction.
- The original Google Sans Owner wrap was an implementation defect, not a
  readability disadvantage of the font. Column sizing estimated five points
  per character and the comparison selected its font after sizing.
- The allocator now measures the actual selected font, including bold/italic
  faces. Short headers and compact values receive protected minimum widths
  before prose shares the remaining space. If those minimums truly exceed the
  page budget, cells can still wrap rather than overflow or lose content.
- Owner is now one line in both PDFs. Real-font regression tests cover the
  original sample and a constrained table with several competing prose columns.
- Treatment A (Google Sans throughout) was selected and is now the default for
  both document exports. Its bundled fonts are shared between HTML and PDF.
  The app UI font is unchanged.
- The experiment deliberately retains the current 12pt PDF body / 16px HTML
  body defaults. Compare treatments within each format, not physical text size
  between a browser and a PDF viewer.
- The page review also exposed separate document-structure issues: page one
  repeats the title and shows an empty Contents heading. Those remain outside
  this font/wrapping fix and should be addressed in a document-level cleanup.

## Font provenance and scope

- Google Sans: official [v14.000 release](https://github.com/googlefonts/googlesans/releases/tag/v14.000),
  using its static Regular, Bold, Italic, and BoldItalic TrueType faces.
- Roboto: official Google Fonts
  [upright](https://github.com/google/fonts/blob/main/ofl/roboto/Roboto%5Bwdth,wght%5D.ttf)
  and [italic](https://github.com/google/fonts/blob/main/ofl/roboto/Roboto-Italic%5Bwdth,wght%5D.ttf)
  variable fonts, instantiated at weights 400/700 and width 100 into static
  Regular, Bold, Italic, and BoldItalic faces.
- The comparison fonts in fonts/ were prepared with FontTools and subset to
  Latin, extended Latin, general punctuation, and currency ranges. Production
  Google Sans fonts in [src/assets/fonts](../../../src/assets/fonts/README.md)
  have broader Latin, Greek, Cyrillic, and symbol coverage. Treatment A uses
  those production fonts; none of these are universal multilingual fonts.
- This sample contains no code font comparison or CJK/emoji coverage test.
- Both families use the SIL Open Font License. Copyright and complete licenses
  are retained in fonts/GoogleSans-OFL.txt and fonts/Roboto-OFL.txt. HTML files
  also include the applicable license text alongside their embedded fonts.
- The mixed treatment is larger because it embeds two families. These are
  comparison artifacts, not a production bundle-size estimate.

## Regenerate

After installing the repository's existing dependencies, run from the repo root:

```sh
node docs/export-samples/font-comparison/generate.mjs
```

The generator uses the included font subsets and current export code. It
requires no font downloads, new project dependencies, browser instance, or
changes to application configuration. If adding text outside the included
character ranges, prepare broader font subsets before regenerating.

The included font files are the reproducible inputs. FontTools was used only
for their initial preparation and is not required to rerun the generator.
