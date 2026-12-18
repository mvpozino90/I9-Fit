import React, { useState } from 'react';
import {
  Disc3,
  Pause,
  Play,
  Radio,
  Settings2,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AudioSettings, PlayerTrack, SpotifyConnectionStatus } from '../types/audio';
import { formatDurationMs } from '../utils/scheduler';
import { DuckingPhase } from '../hooks/useAudioConsole';

interface MusicPlayerPanelProps {
  currentTrack: PlayerTrack;
  isPlaying: boolean;
  positionMs: number;
  settings: AudioSettings;
  effectiveVolumePct: number;
  duckingPhase: DuckingPhase;
  spotifyStatus: SpotifyConnectionStatus;
  spotifyError: string | null;
  hasSpotifyToken: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (ms: number) => void;
  onMasterVolumeChange: (vol: number) => void;
  onToggleDemoMode: (demo: boolean) => void;
  onOpenSpotifyModal: () => void;
}

export const MusicPlayerPanel: React.FC<MusicPlayerPanelProps> = ({
  currentTrack,
  isPlaying,
  positionMs,
  settings,
  effectiveVolumePct,
  duckingPhase,
  spotifyStatus,
  spotifyError,
  hasSpotifyToken,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onMasterVolumeChange,
  onToggleDemoMode,
  onOpenSpotifyModal,
}) => {
  const [imgError, setImgError] = useState(false);

  const progressPct =
    currentTrack.durationMs > 0
      ? Math.min(100, (positionMs / currentTrack.durationMs) * 100)
      : 0;

  const isDucking = duckingPhase !== 'idle';

  return (
    <section
      aria-label="Reprodutor de Música"
      className="rounded-xl bg-[#121212]/85 backdrop-blur-xl border border-white/10 p-5 flex flex-col gap-5"
    >
      {/* Source Mode Switch + Spotify Setup */}
      <div className="flex items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Fonte de música"
          className="flex items-center p-1 rounded-lg bg-[#0A0A0A] border border-white/10"
        >
          <button
            type="button"
            role="tab"
            aria-selected={settings.demoMode}
            onClick={() => onToggleDemoMode(true)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              settings.demoMode
                ? 'bg-[#FACC15] text-[#0A0A0A]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Modo Demo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={!settings.demoMode}
            onClick={() => onToggleDemoMode(false)}
            className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              !settings.demoMode
                ? 'bg-[#FACC15] text-[#0A0A0A]'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            Spotify SDK
          </button>
        </div>

        <button
          type="button"
          onClick={onOpenSpotifyModal}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings2 className="w-3.5 h-3.5 text-[#FACC15]" />
          <span>Configurar Spotify</span>
        </button>
      </div>

      {/* Spotify connection feedback if Spotify mode selected */}
      {!settings.demoMode && (
        <div className="rounded-lg bg-[#0A0A0A]/80 border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex flex-col min-w-0">
            <span className="text-xs font-semibold text-white truncate">
              {!hasSpotifyToken
                ? 'Conta Spotify não conectada'
                : spotifyStatus === 'ready'
                  ? 'Spotify Conectado · i9FIT Bangu Recepção'
                  : spotifyStatus === 'connecting'
                    ? 'Conectando ao Spotify Web Playback SDK...'
                    : 'Aguardando dispositivo Spotify'}
            </span>
            {spotifyError && (
              <span className="text-[11px] text-red-400 mt-0.5 line-clamp-2">
                {spotifyError}
              </span>
            )}
          </div>
          {!hasSpotifyToken && (
            <button
              type="button"
              onClick={onOpenSpotifyModal}
              className="px-3 py-1.5 rounded-md bg-[#FACC15] hover:bg-[#FFD000] text-[#0A0A0A] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Conectar
            </button>
          )}
        </div>
      )}

      {/* Track Artwork + Metadata */}
      <div className="flex items-center gap-4">
        <div className="relative w-20 h-20 rounded-lg overflow-hidden bg-[#1A1A1A] border border-white/10 shrink-0">
          {!imgError && currentTrack.coverUrl ? (
            <img
              src={currentTrack.coverUrl}
              alt={`Capa de ${currentTrack.title}`}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-zinc-900 to-black">
              <Disc3 className="w-8 h-8 text-[#FACC15]" />
            </div>
          )}
        </div>

        <div className="flex flex-col min-w-0 flex-1">
          <div className="flex items-center gap-2 text-xs text-zinc-400">
            <Radio className="w-3.5 h-3.5 text-[#FACC15] shrink-0" />
            <span className="truncate">
              {settings.demoMode ? 'Trilha Ambiente (Simulação)' : 'Spotify Web Playback'}
            </span>
          </div>
          <h3 className="text-lg font-bold text-white truncate mt-1">
            {currentTrack.title}
          </h3>
          <p className="text-sm text-zinc-400 truncate">
            {currentTrack.artist} · {currentTrack.album}
          </p>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="flex flex-col gap-1.5">
        <input
          type="range"
          min={0}
          max={Math.max(1000, currentTrack.durationMs)}
          value={Math.min(positionMs, currentTrack.durationMs)}
          onChange={(e) => onSeek(Number(e.target.value))}
          aria-label="Progresso da música"
          className="i9-slider w-full"
          style={{
            background: `linear-gradient(to right, #FACC15 ${progressPct}%, rgba(255,255,255,0.12) ${progressPct}%)`,
            borderRadius: '9999px',
            height: '6px',
          }}
        />
        <div className="flex items-center justify-between text-xs font-mono tabular-nums text-zinc-400">
          <span>{formatDurationMs(positionMs)}</span>
          <span>{formatDurationMs(currentTrack.durationMs)}</span>
        </div>
      </div>

      {/* Transport Controls */}
      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={onPrev}
          aria-label="Música anterior"
          className="w-11 h-11 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/10 text-zinc-200 transition-colors cursor-pointer"
        >
          <SkipBack className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pausar música' : 'Tocar música'}
          className="w-14 h-14 rounded-full flex items-center justify-center bg-[#FACC15] hover:bg-[#FFD000] text-[#0A0A0A] shadow-lg shadow-[#FACC15]/15 transition-transform active:scale-95 cursor-pointer"
        >
          {isPlaying ? (
            <Pause className="w-6 h-6 fill-current" />
          ) : (
            <Play className="w-6 h-6 fill-current ml-0.5" />
          )}
        </button>

        <button
          type="button"
          onClick={onNext}
          aria-label="Próxima música"
          className="w-11 h-11 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/10 text-zinc-200 transition-colors cursor-pointer"
        >
          <SkipForward className="w-5 h-5" />
        </button>
      </div>

      {/* Master Volume + Live Ducking Readout */}
      <div className="pt-3 border-t border-white/10 flex flex-col gap-2">
        <div className="flex items-center justify-between text-xs">
          <span className="text-zinc-400 font-medium">
            {isDucking ? 'Volume Reduzido (Audio Ducking)' : 'Volume Principal da Música'}
          </span>
          <span
            className={`font-mono tabular-nums font-semibold ${
              isDucking ? 'text-[#FACC15]' : 'text-white'
            }`}
          >
            {effectiveVolumePct}%
            {isDucking && (
              <span className="text-zinc-500 font-normal ml-1">
                (base {settings.masterVolumePct}%)
              </span>
            )}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() =>
              onMasterVolumeChange(settings.masterVolumePct === 0 ? 75 : 0)
            }
            aria-label={settings.masterVolumePct === 0 ? 'Ativar som' : 'Silenciar'}
            className="text-zinc-400 hover:text-white transition-colors cursor-pointer"
          >
            {settings.masterVolumePct === 0 ? (
              <VolumeX className="w-4 h-4 text-zinc-500" />
            ) : (
              <Volume2 className="w-4 h-4 text-[#FACC15]" />
            )}
          </button>

          <input
            type="range"
            min={0}
            max={100}
            value={settings.masterVolumePct}
            onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
            aria-label="Volume principal"
            className="i9-slider flex-1"
          />
        </div>
      </div>
    </section>
  );
};
