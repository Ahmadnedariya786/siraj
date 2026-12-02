/**
 * SIRAJ — SINGLE-SOURCE LAYERED ADAPTIVE ICON & MONOCHROME ASSET GENERATOR
 *
 * Reads canonical 108dp geometry & jewel palettes from src/lib/logo-spec.ts via esbuild
 * and emits:
 *   1. Android Adaptive Background VectorDrawables (jewel radial gradient + 8% guilloche ring)
 *   2. Android Adaptive Foreground VectorDrawables (baked dark offset depth + >=6dp 2-stop gold gradient + gem dot)
 *   3. Android Monochrome VectorDrawables (single-path evenOdd silhouette per edition)
 *   4. Android mipmap-anydpi-v26 XMLs (5 standard + 5 themed with <monochrome> + app default + legacy aliases)
 *   5. Android 24dp Notification Small Icons (ic_stat_siraj, ic_stat_siraj_ed0..4, ic_stat_noor_mosque)
 *   6. Android 24dp Quick Settings Tile Icons (ic_qs_siraj, ic_qs_siraj_ed0..4)
 *   7. Legacy mipmap-{mdpi..xxxhdpi} PNGs & Web/PWA icon PNGs via sharp
 *
 * Usage: node scripts/generate-layered-icons.cjs
 */

const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const RES_DIR = path.join(ROOT, 'android', 'app', 'src', 'main', 'res');
const DRAWABLE_DIR = path.join(RES_DIR, 'drawable');
const ANYDPI_DIR = path.join(RES_DIR, 'mipmap-anydpi-v26');
const XML_DIR = path.join(RES_DIR, 'xml');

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

function toAlphaHex(opacity, hex) {
  const clean = hex.replace('#', '');
  const a = Math.max(0, Math.min(255, Math.round(opacity * 255)))
    .toString(16)
    .padStart(2, '0')
    .toUpperCase();
  return `#${a}${clean}`;
}

/**
 * Scales & centers an SVG path string from 108x108 safe zone into targetSize x targetSize (e.g. 24x24).
 */
function scalePathData(d, scale, srcCenter = 54, dstCenter = 12) {
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens) return d;

  const out = [];
  let cmd = '';
  let argIdx = 0;

  const fmt = (n) => {
    const val = Number(n);
    return Number.isInteger(val) ? String(val) : val.toFixed(2).replace(/\.?0+$/, '');
  };

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (/^[a-zA-Z]$/.test(tok)) {
      cmd = tok;
      argIdx = 0;
      out.push(tok);
      continue;
    }

    const num = parseFloat(tok);
    const upper = cmd.toUpperCase();

    if (upper === 'A') {
      // A rx ry x-axis-rotation large-arc-flag sweep-flag x y
      const mod7 = argIdx % 7;
      if (mod7 === 0 || mod7 === 1) {
        out.push(fmt(num * scale));
      } else if (mod7 === 5 || mod7 === 6) {
        out.push(fmt((num - srcCenter) * scale + dstCenter));
      } else {
        out.push(tok);
      }
    } else if (upper === 'Z') {
      out.push(tok);
    } else {
      out.push(fmt((num - srcCenter) * scale + dstCenter));
    }
    argIdx++;
  }

  return out.join(' ').replace(/\s+([A-Za-z])/g, ' $1');
}

function parseRotateTransform(transformStr) {
  if (!transformStr) return null;
  const m = transformStr.match(/rotate\(\s*([-+\d.]+)\s+([-+\d.]+)\s+([-+\d.]+)\s*\)/);
  if (!m) return null;
  return {
    rotation: parseFloat(m[1]),
    pivotX: parseFloat(m[2]),
    pivotY: parseFloat(m[3]),
  };
}

function resolveAndroidFill(fill, palette) {
  if (!fill) return null;
  if (fill === 'gold') return 'GRADIENT_GOLD';
  if (fill === 'gem') return palette.gemColor;
  if (fill === 'jewel-glass') return toAlphaHex(0.84, palette.bgEdge);
  if (fill === 'kaaba-top') return '#273043';
  if (fill === 'kaaba-left') return '#151B29';
  if (fill === 'kaaba-right') return '#0B0F18';
  return fill;
}

function buildBackgroundDrawableXml(spec, guillochePath) {
  const { palette } = spec;
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">

    <!-- Baked Jewel Radial Gradient (${palette.bgLabel}) -->
    <path android:pathData="M0,0h108v108h-108z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:type="radial"
                android:centerX="54"
                android:centerY="49.68"
                android:gradientRadius="69">
                <item android:offset="0.0" android:color="${palette.bgCenter}" />
                <item android:offset="0.55" android:color="${palette.bgMid}" />
                <item android:offset="1.0" android:color="${palette.bgEdge}" />
            </gradient>
        </aapt:attr>
    </path>

    <!-- 8%-Opacity Guilloche Ring Pattern Path -->
    <path
        android:pathData="${guillochePath}"
        android:strokeColor="#14FFF4B8"
        android:strokeWidth="0.75"
        android:fillColor="#00000000" />
</vector>
`;
}

function renderAndroidGoldGradientAttr(attrName, palette) {
  return `        <aapt:attr name="${attrName}">
            <gradient
                android:type="linear"
                android:startX="22"
                android:startY="22"
                android:endX="86"
                android:endY="86">
                <item android:offset="0.0" android:color="${palette.goldStart}" />
                <item android:offset="1.0" android:color="${palette.goldEnd}" />
            </gradient>
        </aapt:attr>`;
}

function renderAndroidStrokePath(s, palette, isDepth) {
  const rot = parseRotateTransform(s.transform);
  const depthHex = toAlphaHex(0.64, palette.depthColor);
  const fillVal = isDepth
    ? s.fill
      ? depthHex
      : '#00000000'
    : resolveAndroidFill(s.fill, palette) || '#00000000';

  const lines = [];
  if (rot) {
    lines.push(`        <group android:pivotX="${rot.pivotX}" android:pivotY="${rot.pivotY}" android:rotation="${rot.rotation}">`);
  }

  if (isDepth) {
    lines.push(
      `        <path android:pathData="${s.d}" android:strokeColor="${depthHex}" android:strokeWidth="${s.strokeWidth}" android:strokeLineCap="round" android:strokeLineJoin="round" android:fillColor="${fillVal}" />`
    );
  } else {
    const hasGradFill = fillVal === 'GRADIENT_GOLD';
    const fillAttr = hasGradFill ? '' : ` android:fillColor="${fillVal}"`;
    lines.push(
      `        <path android:pathData="${s.d}" android:strokeWidth="${s.strokeWidth}" android:strokeLineCap="round" android:strokeLineJoin="round"${fillAttr}>`
    );
    lines.push(renderAndroidGoldGradientAttr('android:strokeColor', palette));
    if (hasGradFill) {
      lines.push(renderAndroidGoldGradientAttr('android:fillColor', palette));
    }
    lines.push(`        </path>`);
  }

  if (rot) {
    lines.push(`        </group>`);
  }
  return lines.join('\n');
}

function renderAndroidFillPath(f, palette, isDepth) {
  const depthHex = toAlphaHex(0.64, palette.depthColor);
  if (isDepth) {
    return `        <path android:pathData="${f.d}" android:fillColor="${depthHex}" />`;
  }
  const resolved = resolveAndroidFill(f.fill, palette);
  if (resolved === 'GRADIENT_GOLD') {
    const alphaAttr = f.fillOpacity !== undefined ? ` android:fillAlpha="${f.fillOpacity}"` : '';
    return [
      `        <path android:pathData="${f.d}"${alphaAttr}>`,
      renderAndroidGoldGradientAttr('android:fillColor', palette),
      `        </path>`,
    ].join('\n');
  }
  const alphaAttr = f.fillOpacity !== undefined ? ` android:fillAlpha="${f.fillOpacity}"` : '';
  return `        <path android:pathData="${f.d}" android:fillColor="${resolved}"${alphaAttr} />`;
}

function buildForegroundDrawableXml(spec) {
  const { palette } = spec;
  const backStrokes = spec.primaryStrokes.filter((s) => s.layer === 'back');
  const frontStrokes = spec.primaryStrokes.filter((s) => s.layer !== 'back');
  const gemCirclePath = `M${spec.gemDot.cx},${spec.gemDot.cy - spec.gemDot.r} A${spec.gemDot.r},${spec.gemDot.r} 0 1,1 ${(spec.gemDot.cx - 0.01).toFixed(2)},${spec.gemDot.cy - spec.gemDot.r} Z`;

  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">

    <!-- Depth Layer: Baked Darker Offset Path (Zero Filters) -->
    <group
        android:translateX="${spec.depthOffset.dx}"
        android:translateY="${spec.depthOffset.dy}">
${spec.backingFills.map((f) => renderAndroidFillPath(f, palette, true)).join('\n')}
${spec.primaryStrokes.map((s) => renderAndroidStrokePath(s, palette, true)).join('\n')}
${spec.accentFills.map((f) => renderAndroidFillPath(f, palette, true)).join('\n')}
    </group>

    <!-- Foreground Layer: >=6dp Two-Stop Gold Gradient + Gem Highlight Dot -->
    <group>
${backStrokes.map((s) => renderAndroidStrokePath(s, palette, false)).join('\n')}
${spec.backingFills.map((f) => renderAndroidFillPath(f, palette, false)).join('\n')}
${frontStrokes.map((s) => renderAndroidStrokePath(s, palette, false)).join('\n')}
${spec.accentFills.map((f) => renderAndroidFillPath(f, palette, false)).join('\n')}
        <path android:pathData="${gemCirclePath}" android:fillColor="${palette.gemColor}" />
    </group>
</vector>
`;
}

function buildMonochromeDrawableXml(spec) {
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <!-- Single-Path Silhouette for ${spec.palette.name} (Android 13+ Themed Icons) -->
    <path
        android:fillColor="#000000"
        android:fillType="evenOdd"
        android:pathData="${spec.monochromePath}" />
</vector>
`;
}

function buildSmallMonochrome24dpXml(spec, purposeLabel) {
  // Scale 66dp safe zone into 20dp inside 24dp viewport (2dp padding on all sides)
  const scale = 20 / 66;
  const scaledPath = scalePathData(spec.monochromePath, scale, 54, 12);
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <!-- ${purposeLabel}: ${spec.palette.name} single-path monochrome silhouette -->
    <path
        android:fillColor="#FFFFFFFF"
        android:fillType="evenOdd"
        android:pathData="${scaledPath}" />
</vector>
`;
}

function buildShortcutIcon48dpXml(spec) {
  // 48dp Android App Shortcut icon: edition jewel badge + monochrome-layer silhouette
  const scale = 30 / 66;
  const scaledMono = scalePathData(spec.monochromePath, scale, 54, 24);
  const { palette } = spec;
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:aapt="http://schemas.android.com/aapt"
    android:width="48dp"
    android:height="48dp"
    android:viewportWidth="48"
    android:viewportHeight="48">
    <!-- Monochrome-layer shortcut silhouette on edition jewel disc (${palette.name}) -->
    <path android:pathData="M24,2 A22,22 0 1,1 23.99,2 Z">
        <aapt:attr name="android:fillColor">
            <gradient
                android:type="radial"
                android:centerX="24"
                android:centerY="21"
                android:gradientRadius="23">
                <item android:offset="0.0" android:color="${palette.bgCenter}" />
                <item android:offset="0.65" android:color="${palette.bgMid}" />
                <item android:offset="1.0" android:color="${palette.bgEdge}" />
            </gradient>
        </aapt:attr>
    </path>
    <path
        android:pathData="M24,2.8 A21.2,21.2 0 1,1 23.99,2.8 Z"
        android:fillColor="#00000000"
        android:strokeColor="${palette.goldStart}"
        android:strokeAlpha="0.55"
        android:strokeWidth="1.2" />
    <path
        android:fillColor="${palette.goldStart}"
        android:fillType="evenOdd"
        android:pathData="${scaledMono}" />
</vector>
`;
}

function buildWidgetSeal24dpXml(spec) {
  // 24dp compact emblem seal (displayed at 16dp beside سِراج widget wordmark)
  const scale = 14.5 / 66;
  const scaledMono = scalePathData(spec.monochromePath, scale, 54, 12);
  const { palette } = spec;
  return `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <!-- Widget Compact Emblem Seal: ${palette.name} -->
    <path
        android:pathData="M12,1.5 A10.5,10.5 0 1,1 11.99,1.5 Z"
        android:fillColor="${palette.bgMid}"
        android:strokeColor="${palette.goldStart}"
        android:strokeWidth="1.4" />
    <path
        android:fillColor="${palette.goldStart}"
        android:fillType="evenOdd"
        android:pathData="${scaledMono}" />
</vector>
`;
}

function buildStaticShortcutsXml() {
  // Static shortcuts are immutable in Android's ShortcutManager and cannot be updated dynamically
  // when logoEdition changes. Keep this manifest resource empty so SirajIconHelper.syncAppShortcuts()
  // manages shortcut_qibla, shortcut_tasbeeh, and shortcut_prayers dynamically with active edition monochrome icons.
  return `<?xml version="1.0" encoding="utf-8"?>
<shortcuts xmlns:android="http://schemas.android.com/apk/res/android" />
`;
}

function buildAdaptiveIconXml({ background, foreground, monochrome }) {
  const monoLine = monochrome
    ? `\n    <monochrome android:drawable="${monochrome}"/>`
    : '';
  return `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="${background}"/>
    <foreground android:drawable="${foreground}"/>${monoLine}
</adaptive-icon>
`;
}

async function generate() {
  const specMod = loadLogoSpec();
  const { EDITION_GEOMETRIES, GUILLOCHE_RING_PATH, buildEditionSvgString } = specMod;

  fs.mkdirSync(DRAWABLE_DIR, { recursive: true });
  fs.mkdirSync(ANYDPI_DIR, { recursive: true });
  fs.mkdirSync(XML_DIR, { recursive: true });

  console.log('Generating layered adaptive icons from src/lib/logo-spec.ts...');

  // 1. Drawable XMLs per edition
  for (let ed = 0; ed < 5; ed++) {
    const n = ed + 1;
    const spec = EDITION_GEOMETRIES[ed];

    fs.writeFileSync(
      path.join(DRAWABLE_DIR, `ic_launcher_logo_${n}_background.xml`),
      buildBackgroundDrawableXml(spec, GUILLOCHE_RING_PATH)
    );
    fs.writeFileSync(
      path.join(DRAWABLE_DIR, `ic_launcher_logo_${n}_foreground.xml`),
      buildForegroundDrawableXml(spec)
    );
    fs.writeFileSync(
      path.join(DRAWABLE_DIR, `ic_launcher_logo_${n}_monochrome.xml`),
      buildMonochromeDrawableXml(spec)
    );

    // Also keep legacy ic_launcher_ed{ed}_foreground.xml synced
    fs.writeFileSync(
      path.join(DRAWABLE_DIR, `ic_launcher_ed${ed}_foreground.xml`),
      buildForegroundDrawableXml(spec)
    );

    // 24dp Notification Small Icons, QS Tile Icons, 48dp App Shortcuts & 24dp Widget Seals
    fs.writeFileSync(
      path.join(DRAWABLE_DIR, `ic_stat_siraj_ed${ed}.xml`),
      buildSmallMonochrome24dpXml(spec, 'Notification Small Icon')
    );
    fs.writeFileSync(
      path.join(DRAWABLE_DIR, `ic_qs_siraj_ed${ed}.xml`),
      buildSmallMonochrome24dpXml(spec, 'Quick Settings Tile Icon')
    );
    fs.writeFileSync(
      path.join(DRAWABLE_DIR, `ic_shortcut_siraj_ed${ed}.xml`),
      buildShortcutIcon48dpXml(spec)
    );
    fs.writeFileSync(
      path.join(DRAWABLE_DIR, `ic_widget_seal_ed${ed}.xml`),
      buildWidgetSeal24dpXml(spec)
    );

    // Adaptive Icon XMLs: Standard (toggle OFF) & Themed (toggle ON -> includes <monochrome>)
    const stdXml = buildAdaptiveIconXml({
      background: `@drawable/ic_launcher_logo_${n}_background`,
      foreground: `@drawable/ic_launcher_logo_${n}_foreground`,
    });
    const themedXml = buildAdaptiveIconXml({
      background: `@drawable/ic_launcher_logo_${n}_background`,
      foreground: `@drawable/ic_launcher_logo_${n}_foreground`,
      monochrome: `@drawable/ic_launcher_logo_${n}_monochrome`,
    });

    fs.writeFileSync(path.join(ANYDPI_DIR, `ic_launcher_logo_${n}.xml`), stdXml);
    fs.writeFileSync(path.join(ANYDPI_DIR, `ic_launcher_logo_${n}_round.xml`), stdXml);
    fs.writeFileSync(path.join(ANYDPI_DIR, `ic_launcher_logo_${n}_themed.xml`), themedXml);
    fs.writeFileSync(path.join(ANYDPI_DIR, `ic_launcher_logo_${n}_themed_round.xml`), themedXml);

    fs.writeFileSync(path.join(ANYDPI_DIR, `ic_launcher_ed${ed}.xml`), stdXml);
    fs.writeFileSync(path.join(ANYDPI_DIR, `ic_launcher_ed${ed}_round.xml`), stdXml);
  }

  // Default shared drawables (Edition 0 Royal Mihrab)
  const ed0 = EDITION_GEOMETRIES[0];
  fs.writeFileSync(
    path.join(DRAWABLE_DIR, 'ic_launcher_background.xml'),
    buildBackgroundDrawableXml(ed0, GUILLOCHE_RING_PATH)
  );
  fs.writeFileSync(
    path.join(DRAWABLE_DIR, 'ic_launcher_foreground.xml'),
    buildForegroundDrawableXml(ed0)
  );
  fs.writeFileSync(
    path.join(DRAWABLE_DIR, 'ic_launcher_monochrome.xml'),
    buildMonochromeDrawableXml(ed0)
  );
  fs.writeFileSync(
    path.join(DRAWABLE_DIR, 'ic_stat_siraj.xml'),
    buildSmallMonochrome24dpXml(ed0, 'Notification Small Icon')
  );
  fs.writeFileSync(
    path.join(DRAWABLE_DIR, 'ic_stat_noor_mosque.xml'),
    buildSmallMonochrome24dpXml(ed0, 'Notification Small Icon')
  );
  fs.writeFileSync(
    path.join(DRAWABLE_DIR, 'ic_qs_siraj.xml'),
    buildSmallMonochrome24dpXml(ed0, 'Quick Settings Tile Icon')
  );
  fs.writeFileSync(
    path.join(DRAWABLE_DIR, 'ic_shortcut_siraj.xml'),
    buildShortcutIcon48dpXml(ed0)
  );
  fs.writeFileSync(
    path.join(DRAWABLE_DIR, 'ic_widget_seal.xml'),
    buildWidgetSeal24dpXml(ed0)
  );
  fs.writeFileSync(
    path.join(XML_DIR, 'shortcuts.xml'),
    buildStaticShortcutsXml()
  );

  // Application-level fallback adaptive icon (Edition 0)
  const appDefaultXml = buildAdaptiveIconXml({
    background: '@drawable/ic_launcher_logo_1_background',
    foreground: '@drawable/ic_launcher_logo_1_foreground',
    monochrome: '@drawable/ic_launcher_logo_1_monochrome',
  });
  fs.writeFileSync(path.join(ANYDPI_DIR, 'ic_launcher.xml'), appDefaultXml);
  fs.writeFileSync(path.join(ANYDPI_DIR, 'ic_launcher_round.xml'), appDefaultXml);

  // Legacy mipmap raster buckets for API < 26 & launcher fallbacks
  const buckets = [
    { dir: 'mipmap-mdpi', launcher: 48, fg: 108 },
    { dir: 'mipmap-hdpi', launcher: 72, fg: 162 },
    { dir: 'mipmap-xhdpi', launcher: 96, fg: 216 },
    { dir: 'mipmap-xxhdpi', launcher: 144, fg: 324 },
    { dir: 'mipmap-xxxhdpi', launcher: 192, fg: 432 },
  ];

  for (const bucket of buckets) {
    const outDir = path.join(RES_DIR, bucket.dir);
    fs.mkdirSync(outDir, { recursive: true });

    for (let ed = 0; ed < 5; ed++) {
      const n = ed + 1;
      const svgFull = buildEditionSvgString(ed, { size: bucket.launcher, variant: 'launcher' });
      const bufSquare = await sharp(Buffer.from(svgFull))
        .resize(bucket.launcher, bucket.launcher)
        .png()
        .toBuffer();

      fs.writeFileSync(path.join(outDir, `ic_launcher_logo_${n}.png`), bufSquare);

      // Circular mask for _round PNG
      const circleMask = Buffer.from(
        `<svg width="${bucket.launcher}" height="${bucket.launcher}"><circle cx="${bucket.launcher / 2}" cy="${bucket.launcher / 2}" r="${bucket.launcher / 2}" fill="#fff"/></svg>`
      );
      const bufRound = await sharp(bufSquare)
        .composite([{ input: circleMask, blend: 'dest-in' }])
        .png()
        .toBuffer();

      fs.writeFileSync(path.join(outDir, `ic_launcher_logo_${n}_round.png`), bufRound);

      if (ed === 0) {
        fs.writeFileSync(path.join(outDir, 'ic_launcher.png'), bufSquare);
        fs.writeFileSync(path.join(outDir, 'ic_launcher_round.png'), bufRound);
      }
    }
  }

  console.log('✓ Generated all 5 layered adaptive icon sets, monochrome silhouettes, 24dp notification/QS icons, and mipmap PNGs.');
}

generate().catch((err) => {
  console.error('Icon generation failed:', err);
  process.exit(1);
});
