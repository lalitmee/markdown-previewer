import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import { createServer } from 'vite';
import pdfMake from 'pdfmake/build/pdfmake.js';

const directory = dirname(fileURLToPath(import.meta.url));
const root = resolve(directory, '../../..');
const dom = new JSDOM('<!doctype html><html><body></body></html>');
for (const key of ['window', 'document', 'DOMParser', 'XMLSerializer']) {
  globalThis[key] = key === 'window' ? dom.window : dom.window[key];
}

const faces = [
  ['Regular', 400, 'normal', 'normal'],
  ['Bold', 700, 'normal', 'bold'],
  ['Italic', 400, 'italic', 'italics'],
  ['BoldItalic', 700, 'italic', 'bolditalics'],
];
const fonts = {};
const virtualFiles = {};
const fontCss = {};
const licenses = {};
for (const family of ['GoogleSans', 'Roboto']) {
  fonts[family] = {};
  fontCss[family] = '';
  licenses[family] = await readFile(
    resolve(directory, `fonts/${family}-OFL.txt`),
    'utf8',
  );
  for (const [face, weight, style, pdfStyle] of faces) {
    const filename = `Comparison-${family}-${face}.ttf`;
    const data = await readFile(
      resolve(directory, `fonts/${family}-${face}.ttf`),
    );
    virtualFiles[filename] = data.toString('base64');
    fonts[family][pdfStyle] = filename;
    fontCss[family] +=
      `@font-face { font-family: '${family}'; font-style: ${style}; font-weight: ${weight}; font-display: block; src: url(data:font/ttf;base64,${data.toString('base64')}) format('truetype'); }\n`;
  }
}

// No HTTP listener, browser instance, or project configuration changes.
const cacheDirectory = await mkdtemp(join(tmpdir(), 'font-comparison-vite-'));
const vite = await createServer({
  root,
  cacheDir: cacheDirectory,
  configFile: false,
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, watch: null },
});
try {
  const { buildStandaloneHtml, buildPdfDefinition } = await vite.ssrLoadModule(
    '/src/lib/documentExport.js',
  );
  pdfMake.addVirtualFileSystem(virtualFiles);
  pdfMake.addFonts(fonts);
  const text = await readFile(resolve(directory, 'source.md'), 'utf8');
  const baseHtml = await buildStandaloneHtml({ text });

  for (const [name, bodyFont] of [
    ['google-sans', 'GoogleSans'],
    ['google-sans-headings-roboto-body', 'Roboto'],
  ]) {
    const families = [...new Set(['GoogleSans', bodyFont])];
    const licenseComments = families
      .map((family) => `/* ${licenses[family]} */`)
      .join('\n');
    const css =
      families.map((family) => fontCss[family]).join('\n') +
      `
      body { font-family: '${bodyFont}', sans-serif; font-synthesis: none; }
      h1, h2, h3, h4, h5, h6 { font-family: 'GoogleSans', sans-serif; }
    `;
    // A is the actual production export; B remains an isolated comparison.
    const html =
      name === 'google-sans'
        ? baseHtml
        : baseHtml
            .replace(
              /\/\* Export fonts:start \*\/[\s\S]*?\/\* Export fonts:end \*\//,
              '',
            )
            .replace('</style>', `${licenseComments}\n${css}</style>`);
    await writeFile(resolve(directory, `${name}.html`), html);

    const definition = await buildPdfDefinition({
      html: baseHtml,
      title: 'Export typography comparison',
      font: bodyFont,
    });
    definition.info.subject = name;
    for (const style of [
      'title',
      'tocTitle',
      ...Array.from({ length: 6 }, (_, i) => `html-h${i + 1}`),
    ]) {
      definition.styles[style] = {
        ...definition.styles[style],
        font: 'GoogleSans',
      };
    }
    const buffer = await pdfMake.createPdf(definition).getBuffer();
    await writeFile(resolve(directory, `${name}.pdf`), buffer);
    const pages =
      buffer.toString('latin1').match(/\/Type \/Page\b/g)?.length || 0;
    console.log(
      `${name}: HTML ${Buffer.byteLength(html)} bytes; PDF ${buffer.length} bytes; ${pages} pages`,
    );
  }
} finally {
  await vite.close();
  dom.window.close();
  await rm(cacheDirectory, { recursive: true, force: true });
}
