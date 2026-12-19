export type DisplayMode = 'translated' | 'dual' | 'original';

export type SubtitleColorPreset = 'white' | 'amber' | 'ice';

export type AppView = 'studio' | 'files' | 'guide';

export type InspectorTab = 'controls' | 'transcript' | 'popup';

export interface LanguageOption {
  code: string;
  name: string;
  nativeName: string;
  rtl?: boolean;
}

export interface SubtitleSettings {
  enabled: boolean;
  targetLang: string;
  displayMode: DisplayMode;
  fontSize: number;
  bgOpacity: number;
  bottomOffset: number;
  colorPreset: SubtitleColorPreset;
  fontWeight: 'medium' | 'semibold';
}

export interface MovieCue {
  id: string;
  startSec: number;
  endSec: number;
  original: string;
}

export interface MovieScene {
  id: string;
  title: string;
  year: number;
  genre: string;
  sourceLang: string;
  sourceLangCode: string;
  durationSec: number;
  channelName: string;
  viewsLabel: string;
  stillUrl: string;
  cues: MovieCue[];
  seedTranslations: Record<string, string[]>;
}

export interface ExtensionTextFile {
  path: string;
  language: 'json' | 'javascript' | 'css' | 'html' | 'markdown';
  description: string;
  content: string;
}

export interface ExtensionBinaryFile {
  path: string;
  data: Uint8Array;
}

export interface ExtensionPackage {
  textFiles: ExtensionTextFile[];
  binaryFiles: ExtensionBinaryFile[];
}
