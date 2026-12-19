import {useMemo, useState} from 'react';
import {Check, Copy, Download, FileCode2} from 'lucide-react';
import type {SubtitleSettings} from '../types';
import {buildExtensionPackage} from '../utils/extensionBuilder';

interface ExtensionFilesViewProps {
  settings: SubtitleSettings;
  endpointOrigin: string;
  onDownload: () => void;
  downloading: boolean;
}

export function ExtensionFilesView({
  settings,
  endpointOrigin,
  onDownload,
  downloading,
}: ExtensionFilesViewProps) {
  const pkg = useMemo(
    () => buildExtensionPackage(settings, endpointOrigin),
    [settings, endpointOrigin],
  );
  const [selectedPath, setSelectedPath] = useState(pkg.textFiles[0].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const activeFile = pkg.textFiles.find((f) => f.path === selectedPath) ?? pkg.textFiles[0];

  const iconPreviews = useMemo(() => {
    return pkg.binaryFiles.map((file) => {
      let binary = '';
      for (let i = 0; i < file.data.length; i++) {
        binary += String.fromCharCode(file.data[i]);
      }
      return {
        path: file.path,
        src: `data:image/png;base64,${btoa(binary)}`,
        bytes: file.data.length,
      };
    });
  }, [pkg.binaryFiles]);

  async function handleCopy() {
    await navigator.clipboard.writeText(activeFile.content);
    setCopiedPath(activeFile.path);
    setTimeout(() => setCopiedPath(null), 1800);
  }

  return (
    <section className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="mb-6 flex flex-col gap-3 border-b border-white/[0.08] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-[#E8EBF0]">
            Chrome Extension Package
          </h1>
          <p className="mt-1 text-sm text-[#9AA3B2]">
            Manifest V3 source generated with your active language ({settings.targetLang.toUpperCase()}) and subtitle style defaults.
          </p>
        </div>

        <button
          type="button"
          onClick={onDownload}
          disabled={downloading}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-white/[0.14] bg-[#1C2028] px-4 py-2 text-sm font-medium text-[#E8EBF0] transition-colors hover:border-[#E5A93C]/60 disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {downloading ? 'Building zip...' : 'Download .ZIP Package'}
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[260px_1fr]">
        {/* File Explorer Sidebar */}
        <div className="flex flex-col gap-5 rounded-lg border border-white/[0.08] bg-[#15181E] p-3">
          <div className="flex flex-col gap-0.5">
            <div className="px-2.5 py-1.5 text-xs font-medium text-[#9AA3B2]">Source files</div>
            {pkg.textFiles.map((file) => {
              const isSelected = file.path === activeFile.path;
              return (
                <button
                  key={file.path}
                  type="button"
                  onClick={() => setSelectedPath(file.path)}
                  className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-left text-sm transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E5A93C] ${
                    isSelected
                      ? 'bg-[#E5A93C]/15 text-[#F6D365] font-medium'
                      : 'text-[#E8EBF0]/85 hover:bg-white/[0.05]'
                  }`}
                >
                  <FileCode2 className="h-4 w-4 shrink-0 opacity-75" aria-hidden="true" />
                  <span className="truncate font-mono text-xs">{file.path}</span>
                </button>
              );
            })}
          </div>

          <div className="border-t border-white/[0.08] pt-3 px-2.5">
            <div className="mb-2.5 text-xs font-medium text-[#9AA3B2]">Bundled PNG icons</div>
            <div className="flex items-center gap-3">
              {iconPreviews.map((icon) => (
                <div key={icon.path} className="flex flex-col items-center gap-1">
                  <img
                    src={icon.src}
                    alt={icon.path}
                    className="h-9 w-9 rounded border border-white/[0.1] bg-[#0D0F12] object-contain p-1"
                  />
                  <span className="font-mono text-[10px] tabular-nums text-[#9AA3B2]">
                    {icon.path.replace('icons/icon', '').replace('.png', 'px')}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Code Viewer */}
        <div className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-white/[0.08] bg-[#15181E]">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] px-4 py-3">
            <div className="min-w-0">
              <div className="font-mono text-sm font-medium text-[#E8EBF0]">{activeFile.path}</div>
              <div className="text-xs text-[#9AA3B2]">{activeFile.description}</div>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/[0.12] bg-[#1C2028] px-3 py-1.5 text-xs font-medium text-[#E8EBF0] hover:border-[#E5A93C]/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedPath === activeFile.path ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#E5A93C]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy file
                </>
              )}
            </button>
          </div>

          <pre className="cinema-scroll max-h-[62vh] overflow-auto bg-[#0D0F12] p-4 font-mono text-xs leading-relaxed text-[#E8EBF0]/90">
            <code>{activeFile.content}</code>
          </pre>
        </div>
      </div>
    </section>
  );
}
