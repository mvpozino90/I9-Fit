import React from 'react';
import { Bell, Sliders, X } from 'lucide-react';
import { AudioSettings } from '../types/audio';
import { audioEngine } from '../services/audioEngine';

interface AudioSettingsModalProps {
  isOpen: boolean;
  settings: AudioSettings;
  onUpdateSettings: (updater: (prev: AudioSettings) => AudioSettings) => void;
  onClose: () => void;
}

export const AudioSettingsModal: React.FC<AudioSettingsModalProps> = ({
  isOpen,
  settings,
  onUpdateSettings,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-ducking-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-lg rounded-2xl bg-[#121212] border border-white/15 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Sliders className="w-5 h-5 text-[#FACC15]" />
            <h2
              id="modal-ducking-title"
              className="font-display text-2xl font-bold tracking-wide text-white"
            >
              Configurações de Audio Ducking
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-6">
          {/* Ducking Volume Percentage */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-200">
                Volume da música durante o anúncio
              </span>
              <span className="text-sm font-mono tabular-nums font-bold text-[#FACC15]">
                {settings.pauseMusicDuringAnnouncement || settings.duckingVolumePct === 0
                  ? 'Pausar (0%)'
                  : `${settings.duckingVolumePct}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={45}
              step={5}
              disabled={Boolean(settings.pauseMusicDuringAnnouncement)}
              value={settings.duckingVolumePct}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  duckingVolumePct: Number(e.target.value),
                }))
              }
              className="i9-slider w-full disabled:opacity-40"
            />
            <p className="text-xs text-zinc-400">
              Percentual relativo ao volume atual (recomendado: 15% para manter uma trilha discreta ao fundo). Em 0%, o sistema pausa o Spotify automaticamente.
            </p>
          </div>

          {/* Explicit Pause Spotify During Announcement Switch */}
          <div className="rounded-xl bg-[#0A0A0A] border border-white/10 p-4 flex items-center justify-between gap-4">
            <div className="flex flex-col">
              <span className="text-sm font-semibold text-white">
                Pausar música durante o anúncio
              </span>
              <span className="text-xs text-zinc-400">
                Pausa o Spotify (ou Modo Demo) antes do aviso e retoma automaticamente ao finalizar
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={Boolean(settings.pauseMusicDuringAnnouncement)}
              onClick={() =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  pauseMusicDuringAnnouncement: !prev.pauseMusicDuringAnnouncement,
                }))
              }
              className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                settings.pauseMusicDuringAnnouncement
                  ? 'bg-[#FACC15] border-[#FACC15]'
                  : 'bg-[#1F1F23] border-white/15'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-5 w-5 transform rounded-full transition-transform ${
                  settings.pauseMusicDuringAnnouncement
                    ? 'translate-x-6 bg-[#0A0A0A]'
                    : 'translate-x-1 bg-zinc-400'
                }`}
              />
            </button>
          </div>

          {/* Fade Duration */}
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-semibold text-zinc-200">
                Suavidade da transição (Fade)
              </span>
              <span className="text-sm font-mono tabular-nums font-bold text-white">
                {settings.duckFadeMs} ms
              </span>
            </div>
            <input
              type="range"
              min={150}
              max={1200}
              step={50}
              value={settings.duckFadeMs}
              onChange={(e) =>
                onUpdateSettings((prev) => ({
                  ...prev,
                  duckFadeMs: Number(e.target.value),
                }))
              }
              className="i9-slider w-full"
            />
          </div>

          {/* Reception Chime */}
          <div className="rounded-xl bg-[#0A0A0A] border border-white/10 p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex flex-col">
                <span className="text-sm font-semibold text-white">
                  Sino / Gongo de Aviso antes da fala
                </span>
                <span className="text-xs text-zinc-400">
                  Chama atenção dos alunos antes de iniciar o locutor
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.chimeEnabled}
                onClick={() =>
                  onUpdateSettings((prev) => ({
                    ...prev,
                    chimeEnabled: !prev.chimeEnabled,
                  }))
                }
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
                  settings.chimeEnabled
                    ? 'bg-[#FACC15] border-[#FACC15]'
                    : 'bg-[#1F1F23] border-white/15'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full transition-transform ${
                    settings.chimeEnabled
                      ? 'translate-x-6 bg-[#0A0A0A]'
                      : 'translate-x-1 bg-zinc-400'
                  }`}
                />
              </button>
            </div>

            {settings.chimeEnabled && (
              <div className="flex items-center gap-4 pt-2 border-t border-white/10">
                <div className="flex-1 flex flex-col gap-1.5">
                  <div className="flex justify-between text-xs text-zinc-400">
                    <span>Volume do sino</span>
                    <span className="font-mono tabular-nums text-white">
                      {settings.chimeVolumePct}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={15}
                    max={100}
                    step={5}
                    value={settings.chimeVolumePct}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        chimeVolumePct: Number(e.target.value),
                      }))
                    }
                    className="i9-slider w-full"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void audioEngine.playReceptionChime(settings.chimeVolumePct)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#FACC15] whitespace-nowrap cursor-pointer"
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>Testar Sino</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FFD000] text-sm font-bold text-[#0A0A0A] cursor-pointer"
            >
              Concluído
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
