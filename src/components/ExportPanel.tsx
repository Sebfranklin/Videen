import React, { useRef } from 'react';
import { Archive, Download, FileAudio, FileCode, FileJson, Image, Upload } from 'lucide-react';
import { FULL_SKILL } from '../engine/aiBridge';
import { buildProjectZip, parseProjectZip } from '../engine/projectZip';
import { useStudio } from '../hooks/useStudioStore';

export const ExportPanel: React.FC = () => {
  const {
    project,
    totalDuration,
    exportOptions,
    exporting,
    exportProgress,
    setExportOptions,
    updateProject,
    startExport,
    cancelExport,
    exportPng,
    exportWav,
    applyAiJsonText,
    assets,
    replaceProject,
    notify,
  } = useStudio();

  const importJsonRef = useRef<HTMLInputElement | null>(null);
  const importZipRef = useRef<HTMLInputElement | null>(null);

  const estBytes = () => {
    const hd = exportOptions.res === '1080p';
    const baseBr =
      exportOptions.quality === 'high'
        ? 5800000
        : exportOptions.quality === 'compact'
        ? 1800000
        : 3400000;
    const br = Math.round(baseBr * (hd ? 1.65 : 1));
    const b = (totalDuration * (br + 128000)) / 8;
    return b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : (b / 1e6).toFixed(b < 1e7 ? 1 : 0) + ' MB';
  };

  const downloadFile = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  return (
    <div className="flex flex-col gap-5 pb-6">
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">Save Finished Video</h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Estimated file size · {estBytes()}
            </p>
          </div>
          <span className="font-mono-tabular text-xs text-zinc-500">{project.meta.ratio}</span>
        </div>

        {/* Horizontal Scrollable Format, Resolution, FPS & Quality Bar */}
        <div className="space-y-2">
          <div className="text-xs font-medium text-zinc-500 dark:text-zinc-400">Quality &amp; Format</div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {(
              [
                { id: '720p', label: '720p Fast' },
                { id: '1080p', label: '1080p HD' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  setExportOptions((o) => ({ ...o, res: r.id }));
                  updateProject((d) => {
                    d.meta.res = r.id;
                  }, false);
                }}
                data-help-title={`Resolution: ${r.label}`}
                data-help-desc="720p exports faster and uses less storage; 1080p is sharpest Full HD."
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                  exportOptions.res === r.id
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {r.label}
              </button>
            ))}

            {([30, 24] as const).map((fps) => (
              <button
                key={fps}
                type="button"
                onClick={() => {
                  setExportOptions((o) => ({ ...o, fps }));
                  updateProject((d) => {
                    d.meta.fps = fps;
                  }, false);
                }}
                data-help-title={`${fps} Frames Per Second`}
                data-help-desc="30 fps is smooth for social reels; 24 fps gives a classic movie feel."
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                  exportOptions.fps === fps
                    ? 'bg-blue-600 border-blue-600 text-white'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {fps} fps
              </button>
            ))}

            {(
              [
                { id: 'high', label: 'High Quality' },
                { id: 'balanced', label: 'Balanced' },
                { id: 'compact', label: 'Smaller File' },
              ] as const
            ).map((q) => (
              <button
                key={q.id}
                type="button"
                onClick={() => setExportOptions((o) => ({ ...o, quality: q.id }))}
                data-help-title={`Bitrate: ${q.label}`}
                data-help-desc="Controls picture sharpness versus final file size."
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                  exportOptions.quality === q.id
                    ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-zinc-950'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {q.label}
              </button>
            ))}

            {(
              [
                { id: 'auto', label: 'Auto MP4' },
                { id: 'mp4', label: 'MP4' },
                { id: 'webm', label: 'WebM' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setExportOptions((o) => ({ ...o, format: f.id }))}
                data-help-title={`File Type: ${f.label}`}
                data-help-desc="Auto MP4 works on iPhone, Android, TikTok, Instagram, and YouTube."
                className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border whitespace-nowrap shrink-0 ${
                  exportOptions.format === f.id
                    ? 'bg-zinc-900 dark:bg-white border-zinc-900 dark:border-white text-white dark:text-zinc-950'
                    : 'bg-zinc-100 dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-700 dark:text-zinc-300'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {exporting && exportProgress && (
          <div className="p-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-white space-y-2.5">
            <div className="flex items-center justify-between text-xs font-medium">
              <span className="truncate">{exportProgress.status}</span>
              <span className="font-mono-tabular">{exportProgress.pct}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-150"
                style={{ width: `${exportProgress.pct}%` }}
              />
            </div>
            <button
              type="button"
              onClick={cancelExport}
              className="w-full min-h-[36px] rounded-lg bg-red-500/15 border border-red-500/30 text-red-400 text-xs font-semibold"
            >
              Cancel Save
            </button>
          </div>
        )}

        <button
          type="button"
          disabled={exporting}
          onClick={startExport}
          data-help-title="Save Finished Video"
          data-help-desc="Renders every clip, transition, effect, caption, and audio track into one downloadable video file."
          className="w-full inline-flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-sm font-semibold transition-colors"
        >
          <Download className="w-4 h-4" />
          <span>{exporting ? 'Creating Video…' : 'Create & Save Video'}</span>
        </button>
      </section>

      {/* Horizontal Scrollable Extra Downloads & Backups */}
      <section className="pt-4 border-t border-zinc-200 dark:border-zinc-800/80 space-y-2.5">
        <h3 className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">Other Exports &amp; Backups</h3>

        <input
          ref={importJsonRef}
          type="file"
          accept=".json,application/json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            try {
              applyAiJsonText(await f.text());
            } catch (err: unknown) {
              notify((err as Error)?.message || 'Invalid backup file', true);
            }
            e.target.value = '';
          }}
        />

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
          <button
            type="button"
            onClick={exportPng}
            data-help-title="Save Current Frame as Image"
            data-help-desc="Downloads the exact moment currently shown on the video screen as a PNG picture."
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            <Image className="w-3.5 h-3.5 text-zinc-500" />
            <span>Save Frame .PNG</span>
          </button>

          <button
            type="button"
            onClick={exportWav}
            data-help-title="Save Audio Only"
            data-help-desc="Exports just the mixed voiceover and music as a WAV sound file."
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            <FileAudio className="w-3.5 h-3.5 text-zinc-500" />
            <span>Save Audio .WAV</span>
          </button>

          <button
            type="button"
            onClick={() => {
              downloadFile(
                new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' }),
                `${(project.meta.title || 'royalcut').replace(/[^\w-]+/g, '_')}.studio.json`
              );
              notify('Saved project backup');
            }}
            data-help-title="Download Project Backup"
            data-help-desc="Saves your editing timeline to a file so you can reopen or move it later."
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            <FileJson className="w-3.5 h-3.5 text-zinc-500" />
            <span>Backup Project</span>
          </button>

          <button
            type="button"
            onClick={() => importJsonRef.current?.click()}
            data-help-title="Restore Project Backup"
            data-help-desc="Loads a previously saved .json project backup file."
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5 text-zinc-500" />
            <span>Restore Backup</span>
          </button>

          <button
            type="button"
            onClick={async () => {
              try {
                const used = new Set<string>();
                for (const t of project.tracks) if (t.asset) used.add(t.asset);
                if (project.audio.voice?.asset) used.add(project.audio.voice.asset);
                if (project.audio.bgm?.asset) used.add(project.audio.bgm.asset);
                const mine = assets.filter((a) => used.has(a.id));
                const zip = await buildProjectZip(
                  project,
                  mine.map((a) => ({
                    id: a.id,
                    meta: { id: a.id, type: a.type, name: a.name, mime: a.mime, width: a.width, height: a.height, duration: a.duration, hasAudio: a.hasAudio },
                    blob: a.blob,
                  }))
                );
                downloadFile(
                  new Blob([zip.buffer as ArrayBuffer], { type: 'application/zip' }),
                  `${(project.meta.title || 'videen').replace(/[^\w-]+/g, '_')}.zip`
                );
                notify(`Saved portable bundle with ${mine.length} file${mine.length === 1 ? '' : 's'}`);
              } catch (err: unknown) {
                notify((err as Error)?.message || 'ZIP export failed', true);
              }
            }}
            data-help-title="Export Portable ZIP"
            data-help-desc="Saves the project AND its photos/videos/music into one .zip you can move to any device."
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5 text-zinc-500" />
            <span>Export ZIP</span>
          </button>

          <input
            ref={importZipRef}
            type="file"
            accept=".zip,application/zip"
            className="hidden"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const bundle = await parseProjectZip(new Uint8Array(await f.arrayBuffer()));
                // Assets ride the same IDB the library uses; the project JSON
                // is applied exactly like a restored backup.
                const { idbPutAsset } = await import('../engine/idb');
                for (const a of bundle.assets) {
                  const m = a.meta as Record<string, unknown>;
                  await idbPutAsset({
                    id: a.id,
                    type: (m.type as 'video') || 'video',
                    name: (m.name as string) || a.id,
                    mime: (m.mime as string) || a.blob.type || 'application/octet-stream',
                    blob: a.blob,
                    width: Number(m.width || 0),
                    height: Number(m.height || 0),
                    duration: Number(m.duration || 0),
                    thumbUrl: '',
                    hasAudio: Boolean(m.hasAudio),
                  } as never);
                }
                if (applyAiJsonText(JSON.stringify(bundle.project))) {
                  notify(`Imported bundle (${bundle.assets.length} files)`);
                }
              } catch (err: unknown) {
                notify((err as Error)?.message || 'Invalid ZIP bundle', true);
              }
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => importZipRef.current?.click()}
            data-help-title="Import Portable ZIP"
            data-help-desc="Opens a .zip bundle (project + its files) exported earlier."
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            <Archive className="w-3.5 h-3.5 text-zinc-500" />
            <span>Import ZIP</span>
          </button>

          <button
            type="button"
            onClick={() => {
              downloadFile(new Blob([FULL_SKILL], { type: 'text/markdown' }), 'SKILL.md');
              notify('Downloaded SKILL.md');
            }}
            data-help-title="Download AI brief"
            data-help-desc="Downloads the technical guide if you want an external AI assistant to write edit instructions."
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 rounded-xl bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs font-medium text-zinc-800 dark:text-zinc-200 whitespace-nowrap shrink-0"
          >
            <FileCode className="w-3.5 h-3.5 text-zinc-500" />
            <span>AI Brief</span>
          </button>
        </div>
      </section>
    </div>
  );
};
