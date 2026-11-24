# Export visual-testing samples

These Markdown files are reusable inputs, not saved export snapshots. Open this
folder in Markdown Previewer, select a sample, and export that same source to
both HTML and PDF. Alternatively, paste a sample into the editor.

## Samples

- [01-table-basics.md](01-table-basics.md): compact fields beside prose, numeric
  alignment, inline formatting, empty cells, and short tables.
- [02-wide-tables.md](02-wide-tables.md): 8- and 12-column tables.
- [03-long-content.md](03-long-content.md): long URLs, identifiers, inline code,
  explicit line breaks, and a single long unbroken token.
- [04-pagination.md](04-pagination.md): 120 numbered rows with a final marker.
- [05-tall-row.md](05-tall-row.md): one cell containing 400 numbered sentences,
  followed by a final row.
- [06-structure-and-unicode.md](06-structure-and-unicode.md): headerless tables,
  multiple header rows, spans, nesting, and international text.

## Repeatable visual check

1. Use the same sample and export both formats from the current app build.
2. Open HTML at roughly 375px, 900px, and 1440px viewport widths. Check that
   content uses the available width minus page padding, without a centered
   fixed-width cap.
3. Check that only genuinely wide tables scroll horizontally. Tab to their
   labelled scroll region and verify that all columns remain reachable.
4. Compare header fill, bold labels, header divider, alternating body rows,
   cell padding proportions, text color, and horizontal separators in both
   exports. Their design should match; fonts, wrapping, physical dimensions,
   and pagination are not expected to be pixel-identical.
5. Check that IDs/statuses remain readable while prose gets more room, and
   numeric alignment, links, emphasis, empty cells, and line breaks survive.
6. In PDFs, inspect every page edge for clipping, repeated column headers, and
   missing content. The pagination sample must end at ROW-120-END. The tall-row
   sample must contain Sentence 400 and FINAL-ROW-AFTER-TALL-CELL.
7. Print-preview the HTML. Confirm wide content wraps instead of being clipped,
   and check table continuation/header behavior separately from direct PDF export.

## Known boundaries

- PDFs remain A4 portrait. Very dense tables may fit but still need a future
  landscape or column-grouping option for comfortable reading.
- PDF fonts and browser system fonts differ. CJK, emoji, and other unsupported
  glyphs may be missing from PDF output; the Unicode sample makes that visible,
  not a promise of complete font coverage.
- Automated integration tests load these same samples and exercise the real PDF
  engine. They complement visual inspection; they do not prove pixel parity.
- Keep source samples in version control. When comparing builds, save generated
  outputs/screenshots outside this folder so stale PDFs do not become the baseline.
