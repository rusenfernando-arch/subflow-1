import test from 'node:test';
import assert from 'node:assert/strict';
import {buildExtensionPackage} from './extensionBuilder';
import {DEFAULT_SUBTITLE_SETTINGS} from '../data/movies';

test('buildExtensionPackage generates valid MV3 manifest with YouTube permissions', () => {
  const pkg = buildExtensionPackage(
    {
      ...DEFAULT_SUBTITLE_SETTINGS,
      targetLang: 'si',
      displayMode: 'dual',
      fontSize: 26,
      colorPreset: 'ice',
    },
    'https://example-studio.app',
  );

  const manifestFile = pkg.textFiles.find((f) => f.path === 'manifest.json');
  assert.ok(manifestFile, 'manifest.json must exist');
  const manifest = JSON.parse(manifestFile.content);
  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.content_scripts[0].matches, ['https://www.youtube.com/*']);
  assert.equal(manifest.background.service_worker, 'background.js');
  assert.equal(manifest.action.default_popup, 'popup.html');

  const contentFile = pkg.textFiles.find((f) => f.path === 'content.js');
  assert.ok(contentFile, 'content.js must exist');
  assert.ok(contentFile.content.includes('"targetLang": "si"'));
  assert.ok(contentFile.content.includes('"fontSize": 26'));
  assert.ok(contentFile.content.includes('"colorPreset": "ice"'));
  assert.ok(contentFile.content.includes('https://example-studio.app/api/translate'));

  const requiredPaths = [
    'manifest.json',
    'content.js',
    'content.css',
    'background.js',
    'popup.html',
    'popup.css',
    'popup.js',
    'README.md',
  ];
  for (const p of requiredPaths) {
    assert.ok(
      pkg.textFiles.some((f) => f.path === p),
      `Missing expected extension file: ${p}`,
    );
  }
});

test('buildExtensionPackage generates valid PNG binary icons for 16, 48, and 128px', () => {
  const pkg = buildExtensionPackage(DEFAULT_SUBTITLE_SETTINGS, 'http://localhost:3000');
  const pngSig = [137, 80, 78, 71, 13, 10, 26, 10];
  assert.equal(pkg.binaryFiles.length, 3);

  for (const [path, expectedSize] of [
    ['icons/icon16.png', 16],
    ['icons/icon48.png', 48],
    ['icons/icon128.png', 128],
  ] as const) {
    const file = pkg.binaryFiles.find((f) => f.path === path);
    assert.ok(file, `Missing icon ${path}`);
    assert.deepEqual(Array.from(file.data.subarray(0, 8)), pngSig);
    // Read width/height from IHDR chunk (big-endian uint32 at offsets 16 and 20)
    const view = new DataView(file.data.buffer, file.data.byteOffset, file.data.byteLength);
    assert.equal(view.getUint32(16, false), expectedSize);
    assert.equal(view.getUint32(20, false), expectedSize);
  }
});
