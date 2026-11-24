import regular from '../assets/fonts/GoogleSans-Regular.ttf?inline';
import bold from '../assets/fonts/GoogleSans-Bold.ttf?inline';
import italic from '../assets/fonts/GoogleSans-Italic.ttf?inline';
import boldItalic from '../assets/fonts/GoogleSans-BoldItalic.ttf?inline';
import license from '../assets/fonts/GoogleSans-OFL.txt?raw';

// Shared offline font bytes for HTML and PDF; loaded only when exporting.
const faces = [
  ['normal', 'Regular', 400, 'normal', regular],
  ['bold', 'Bold', 700, 'normal', bold],
  ['italics', 'Italic', 400, 'italic', italic],
  ['bolditalics', 'BoldItalic', 700, 'italic', boldItalic],
];

export const fontVfs = Object.fromEntries(
  faces.map(([, face, , , uri]) => [
    `Export-GoogleSans-${face}.ttf`,
    uri.slice(uri.indexOf(',') + 1),
  ]),
);

export const fontFamily = Object.fromEntries(
  faces.map(([style, face]) => [style, `Export-GoogleSans-${face}.ttf`]),
);

export const fontCss = `/* Export fonts:start */
/* ${license} */
${faces.map(([, , weight, style, uri]) => `@font-face { font-family: 'GoogleSans'; font-weight: ${weight}; font-style: ${style}; font-display: swap; src: url('${uri}') format('truetype'); }`).join('\n')}
/* Export fonts:end */`;
