import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSrtContent,
  findActiveCueIndex,
  formatSrtTimestamp,
  formatTimecode,
  isRtlLanguage,
  mergeCaptionFragment,
  sanitizeCaptionText,
} from './subtitles';

test('formatTimecode pads minutes and seconds properly', () => {
  assert.equal(formatTimecode(0), '0:00');
  assert.equal(formatTimecode(7.9), '0:07');
  assert.equal(formatTimecode(65), '1:05');
  assert.equal(formatTimecode(-4), '0:00');
});

test('formatSrtTimestamp formats hours, minutes, seconds, and milliseconds', () => {
  assert.equal(formatSrtTimestamp(0), '00:00:00,000');
  assert.equal(formatSrtTimestamp(6.5), '00:00:06,500');
  assert.equal(formatSrtTimestamp(3661.25), '01:01:01,250');
});

test('buildSrtContent creates valid numbered SRT cue blocks', () => {
  const cues = [
    {id: '1', startSec: 0, endSec: 3.5, original: 'Hello there.'},
    {id: '2', startSec: 3.5, endSec: 8, original: 'Let us go.'},
  ];
  const srt = buildSrtContent(cues, ['Hola.', 'Vamos.']);
  assert.equal(
    srt,
    '1\n00:00:00,000 --> 00:00:03,500\nHola.\n\n2\n00:00:03,500 --> 00:00:08,000\nVamos.\n',
  );
});

test('findActiveCueIndex matches cue windows accurately', () => {
  const cues = [
    {id: 'a', startSec: 0, endSec: 5, original: 'One'},
    {id: 'b', startSec: 5, endSec: 12, original: 'Two'},
    {id: 'c', startSec: 12, endSec: 20, original: 'Three'},
  ];
  assert.equal(findActiveCueIndex(cues, 0), 0);
  assert.equal(findActiveCueIndex(cues, 4.9), 0);
  assert.equal(findActiveCueIndex(cues, 5), 1);
  assert.equal(findActiveCueIndex(cues, 15), 2);
  assert.equal(findActiveCueIndex(cues, 99), 2);
  assert.equal(findActiveCueIndex([], 3), -1);
});

test('isRtlLanguage detects right-to-left scripts', () => {
  assert.equal(isRtlLanguage('ar'), true);
  assert.equal(isRtlLanguage('ar-EG'), true);
  assert.equal(isRtlLanguage('he'), true);
  assert.equal(isRtlLanguage('es'), false);
  assert.equal(isRtlLanguage('si'), false);
});

test('sanitizeCaptionText strips zero-width chars and collapses whitespace', () => {
  assert.equal(sanitizeCaptionText('  Hello\u200B   world \n  now  '), 'Hello world now');
});

test('mergeCaptionFragment deduplicates rolling YouTube caption updates', () => {
  assert.equal(mergeCaptionFragment('The rain always', 'The rain always sounds louder'), 'The rain always sounds louder');
  assert.equal(mergeCaptionFragment('always sounds louder', 'sounds louder on this platform'), 'always sounds louder on this platform');
  assert.equal(mergeCaptionFragment('First sentence.', 'Completely new line.'), 'Completely new line.');
});
