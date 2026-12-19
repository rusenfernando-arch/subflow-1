import type {MovieCue, SubtitleColorPreset} from '../types';
import {SUPPORTED_LANGUAGES} from '../data/movies';

export function getLanguageByCode(code: string) {
  return (
    SUPPORTED_LANGUAGES.find((lang) => lang.code === code) ?? {
      code,
      name: code.toUpperCase(),
      nativeName: code.toUpperCase(),
      rtl: false,
    }
  );
}

export function isRtlLanguage(code: string): boolean {
  const base = code.toLowerCase().split('-')[0];
  return ['ar', 'he', 'fa', 'ur'].includes(base);
}

export function getSubtitleColorHex(preset: SubtitleColorPreset): string {
  switch (preset) {
    case 'amber':
      return '#F6D365';
    case 'ice':
      return '#A5F3FC';
    case 'white':
    default:
      return '#FFFFFF';
  }
}

export function formatTimecode(seconds: number): string {
  const clamped = Math.max(0, Math.floor(Number.isFinite(seconds) ? seconds : 0));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatSrtTimestamp(seconds: number): string {
  const clamped = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const totalMs = Math.round(clamped * 1000);
  const hours = Math.floor(totalMs / 3_600_000);
  const minutes = Math.floor((totalMs % 3_600_000) / 60_000);
  const secs = Math.floor((totalMs % 60_000) / 1000);
  const ms = totalMs % 1000;
  return `${hours.toString().padStart(2, '0')}:${minutes
    .toString()
    .padStart(2, '0')}:${secs.toString().padStart(2, '0')},${ms.toString().padStart(3, '0')}`;
}

export function buildSrtContent(cues: MovieCue[], translatedLines: string[]): string {
  return cues
    .map((cue, index) => {
      const text = (translatedLines[index] ?? cue.original).trim();
      return `${index + 1}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(
        cue.endSec,
      )}\n${text}`;
    })
    .join('\n\n')
    .concat('\n');
}

export function findActiveCueIndex(cues: MovieCue[], currentSec: number): number {
  if (cues.length === 0) return -1;
  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (currentSec >= cue.startSec && currentSec < cue.endSec) {
      return i;
    }
  }
  if (currentSec >= cues[cues.length - 1].endSec) {
    return cues.length - 1;
  }
  return 0;
}

export function sanitizeCaptionText(raw: string): string {
  return raw
    .replace(/\u200B|\u200C|\u200D|\uFEFF/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Merges streaming YouTube caption mutations so rolling auto-captions do not
 * emit duplicate words when YouTube appends text to an existing segment.
 */
export function mergeCaptionFragment(previous: string, incoming: string): string {
  const prev = sanitizeCaptionText(previous);
  const next = sanitizeCaptionText(incoming);
  if (!next) return prev;
  if (!prev) return next;
  if (next === prev || next.startsWith(prev)) return next;
  if (prev.endsWith(next)) return prev;

  const prevWords = prev.split(' ');
  const nextWords = next.split(' ');
  const maxOverlap = Math.min(prevWords.length, nextWords.length);
  for (let overlap = maxOverlap; overlap > 0; overlap--) {
    const tail = prevWords.slice(prevWords.length - overlap).join(' ').toLowerCase();
    const head = nextWords.slice(0, overlap).join(' ').toLowerCase();
    if (tail === head) {
      return [...prevWords, ...nextWords.slice(overlap)].join(' ');
    }
  }

  return next;
}
