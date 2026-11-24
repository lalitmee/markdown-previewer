# Structure and Unicode

## Headerless table

<table>
<tbody>
<tr><td>First body row</td><td>This must not be treated as a repeating header.</td></tr>
<tr><td>Second body row</td><td>This is the first striped body row.</td></tr>
<tr><td>Third body row</td><td>This returns to the plain background.</td></tr>
</tbody>
</table>

## Multiple header rows and spans

<table>
<thead>
<tr><th colspan="2">Project metadata</th><th rowspan="2">Notes</th></tr>
<tr><th>ID</th><th>State</th></tr>
</thead>
<tbody>
<tr><td>1</td><td>Ready</td><td>A longer note beside compact metadata.</td></tr>
<tr><td>2</td><td>Review</td><td>The second body row should be striped, regardless of the number of header rows.</td></tr>
</tbody>
</table>

## Nested table

<table>
<thead><tr><th>Section</th><th>Details</th></tr></thead>
<tbody>
<tr><td>Nested values</td><td><table><thead><tr><th>Key</th><th>Value</th></tr></thead><tbody><tr><td>Mode</td><td>Offline</td></tr><tr><td>State</td><td>Ready</td></tr></tbody></table></td></tr>
</tbody>
</table>

## International text and symbols

| Language | Content | Purpose |
| --- | --- | --- |
| Latin | Café, naïve, résumé, Straße | Accents and extended Latin glyphs |
| Japanese | 日本語の表と長い説明文 | Observe PDF font coverage |
| Arabic | مرحبا بالعالم | Observe glyph coverage and text direction |
| Symbols | ✓ → ± € £ | Observe symbol coverage |
| Emoji | 🧪 📄 | Observe unsupported PDF glyph behavior |

STRUCTURE-FINAL-MARKER
