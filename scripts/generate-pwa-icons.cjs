/**
 * Generates Web/PWA icons directly from src/lib/logo-spec.ts (Edition 0 — Royal Mihrab).
 * Outputs:
 *   - public/icons/icon-192.png (192x192)
 *   - public/icons/icon-512.png (512x512)
 *   - public/icons/icon-maskable-192.png (192x192, 80% safe zone on #0f172a)
 *   - public/icons/icon-maskable-512.png (512x512, 80% safe zone on #0f172a)
 *   - public/icons/apple-touch-icon.png (180x180)
 *   - public/favicon.ico (16x16 + 32x32 PNG-encoded ICO)
 */

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const ICONS_DIR = path.join(ROOT, 'public', 'icons');

function loadLogoSpec() {
  const result = esbuild.buildSync({
    entryPoints: [path.join(ROOT, 'src', 'lib', 'logo-spec.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    write: false,
    logLevel: 'error',
  });
  const mod = { exports: {} };
  const fn = new Function('require', 'module', 'exports', result.outputFiles[0].text);
  fn(require, mod, mod.exports);
  return mod.exports;
}

/**
 * Builds a valid multi-resolution .ico file wrapping PNG buffers (Vista+ standard).
 */
function buildIcoFromPngs(entries) {
  const count = entries.length;
  const headerSize = 6;
  const dirEntrySize = 16;
  let offset = headerSize + count * dirEntrySize;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type = 1 (ICO)
  header.writeUInt16LE(count, 4);

  const dirBuffers = [];
  const dataBuffers = [];

  for (const { size, png } of entries) {
    const dir = Buffer.alloc(dirEntrySize);
    dir.writeUInt8(size >= 256 ? 0 : size, 0); // width
    dir.writeUInt8(size >= 256 ? 0 : size, 1); // height
    dir.writeUInt8(0, 2); // color count
    dir.writeUInt8(0, 3); // reserved
    dir.writeUInt16LE(1, 4); // planes
    dir.writeUInt16LE(32, 6); // bpp
    dir.writeUInt32LE(png.length, 8); // size of image data
    dir.writeUInt32LE(offset, 12); // offset
    offset += png.length;
    dirBuffers.push(dir);
    dataBuffers.push(png);
  }

  return Buffer.concat([header, ...dirBuffers, ...dataBuffers]);
}

async function generate() {
  const { buildEditionSvgString } = loadLogoSpec();
  fs.mkdirSync(ICONS_DIR, { recursive: true });

  const renderStandard = async (size) => {
    const svg = buildEditionSvgString(0, { size, variant: 'launcher' });
    return sharp(Buffer.from(svg))
      .resize(size, size)
      .png({ compressionLevel: 9, palette: false })
      .toBuffer();
  };

  const renderMaskable = async (size) => {
    // 80% safe zone centered on #0f172a background
    const innerSize = Math.round(size * 0.78);
    const offset = Math.round((size - innerSize) / 2);
    const svg = buildEditionSvgString(0, { size: innerSize, variant: 'launcher' });
    const innerPng = await sharp(Buffer.from(svg))
      .resize(innerSize, innerSize)
      .png({ compressionLevel: 9 })
      .toBuffer();

    return sharp({
      create: {
        width: size,
        height: size,
        channels: 4,
        background: '#0f172a',
      },
    })
      .composite([{ input: innerPng, top: offset, left: offset }])
      .png({ compressionLevel: 9 })
      .toBuffer();
  };

  const [icon192, icon512, mask192, mask512, apple180, fav16, fav32] = await Promise.all([
    renderStandard(192),
    renderStandard(512),
    renderMaskable(192),
    renderMaskable(512),
    renderStandard(180),
    renderStandard(16),
    renderStandard(32),
  ]);

  fs.writeFileSync(path.join(ICONS_DIR, 'icon-192.png'), icon192);
  fs.writeFileSync(path.join(ICONS_DIR, 'icon-512.png'), icon512);
  fs.writeFileSync(path.join(ICONS_DIR, 'icon-maskable-192.png'), mask192);
  fs.writeFileSync(path.join(ICONS_DIR, 'icon-maskable-512.png'), mask512);
  fs.writeFileSync(path.join(ICONS_DIR, 'apple-touch-icon.png'), apple180);

  const icoBuffer = buildIcoFromPngs([
    { size: 16, png: fav16 },
    { size: 32, png: fav32 },
  ]);
  fs.writeFileSync(path.join(ROOT, 'public', 'favicon.ico'), icoBuffer);

  console.log('✓ Generated single-source PWA icons in public/icons/ and public/favicon.ico');
}

generate().catch((err) => {
  console.error('PWA icon generation failed:', err);
  process.exit(1);
});
