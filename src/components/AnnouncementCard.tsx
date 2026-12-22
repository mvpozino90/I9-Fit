import React, { useState } from 'react';
import {
  Clock,
  Edit3,
  FileAudio,
  Megaphone,
  Play,
  Repeat,
  Square,
  Trash2,
} from 'lucide-react';
import { Announcement } from '../types/audio';
import { WEEKDAY_LABELS } from '../data/seeds';
import { formatCountdown, getNextTriggerTimestamp } from '../utils/scheduler';

interface AnnouncementCardProps {
  announcement: Announcement;
  nowMs: number;
  globalPaused: boolean;
  isPlayingNow: boolean;
  standbyPosition?: number;
  onToggleEnabled: (id: string) => void;
  onTestNow: (announcement: Announcement) => void;
  onStopNow: () => void;
  onEdit: (announcement: Announcement) => void;
  onDelete: (id: string) => void;
}

export const AnnouncementCard: React.FC<AnnouncementCardProps> = ({
  announcement,
  nowMs,
  globalPaused,
  isPlayingNow,
  standbyPosition,
  onToggleEnabled,
  onTestNow,
  onStopNow,
  onEdit,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const nextTs = getNextTriggerTimestamp(announcement, nowMs);
  const msUntilNext = nextTs !== null ? Math.max(0, nextTs - nowMs) : null;

  const scheduleSummary =
    announcement.scheduleType === 'interval'
      ? `A cada ${announcement.intervalMinutes} min`
      : `${announcement.fixedTime} · ${
          announcement.daysOfWeek.length === 7
            ? 'Todos os dias'
            : announcement.daysOfWeek
                .map((d) => WEEKDAY_LABELS.find((w) => w.index === d)?.short)
                .filter(Boolean)
                .join(', ')
        }`;

  return (
    <article
      className={`rounded-xl backdrop-blur-md border p-5 flex flex-col justify-between gap-4 transition-colors ${
        isPlayingNow
          ? 'bg-[#18160B]/95 border-[#FACC15]'
          : standbyPosition
            ? 'bg-[#18160B]/60 border-[#FACC15]/50'
            : announcement.enabled
              ? 'bg-[#121212]/85 border-white/10 hover:border-white/20'
              : 'bg-[#121212]/55 border-white/5 opacity-75'
      }`}
    >
      <div className="flex flex-col gap-3">
        {/* Top Row: Title & Toggle Switch */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col min-w-0">
            <h3 className="text-lg font-bold text-white leading-snug truncate">
              {announcement.title}
            </h3>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-zinc-400 mt-1">
              <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
                {announcement.scheduleType === 'interval' ? (
                  <Repeat className="w-3.5 h-3.5 text-[#FACC15]" />
                ) : (
                  <Clock className="w-3.5 h-3.5 text-[#FACC15]" />
                )}
                <span>{scheduleSummary}</span>
              </span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1.5">
                {announcement.sourceType === 'tts' ? (
                  <Megaphone className="w-3.5 h-3.5 text-zinc-400" />
                ) : (
                  <FileAudio className="w-3.5 h-3.5 text-zinc-400" />
                )}
                <span>
                  {announcement.sourceType === 'tts'
                    ? 'Locução pt-BR'
                    : announcement.sourceType === 'library'
                      ? `Biblioteca: ${announcement.audioFileName || 'Estúdio'}`
                      : announcement.audioFileName || 'Áudio MP3/WAV'}
                </span>
              </span>
            </div>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={announcement.enabled}
            aria-label={
              announcement.enabled
                ? `Desativar anúncio ${announcement.title}`
                : `Ativar anúncio ${announcement.title}`
            }
            onClick={() => onToggleEnabled(announcement.id)}
            className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border transition-colors ${
              announcement.enabled
                ? 'bg-[#FACC15] border-[#FACC15]'
                : 'bg-[#1F1F23] border-white/15'
            }`}
          >
            <span
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full transition-transform ${
                announcement.enabled
                  ? 'translate-x-6 bg-[#0A0A0A]'
                  : 'translate-x-1 bg-zinc-400'
              }`}
            />
          </button>
        </div>

        {/* Message / File Content */}
        <p className="text-sm text-zinc-300 leading-relaxed line-clamp-3">
          {announcement.sourceType === 'tts' || announcement.sourceType === 'library'
            ? announcement.ttsText || announcement.audioFileName
            : `Arquivo carregado: ${announcement.audioFileName || 'Áudio personalizado'}`}
        </p>
      </div>

      {/* Bottom Row: Countdown & Actions */}
      <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs font-mono tabular-nums">
          {isPlayingNow ? (
            <span className="text-[#FACC15] font-semibold">
              Transmitindo anúncio agora
            </span>
          ) : standbyPosition ? (
            <span className="text-amber-300 font-semibold">
              Em standby · tocará em seguida (#{standbyPosition})
            </span>
          ) : !announcement.enabled ? (
            <span className="text-zinc-500">Agendamento desativado</span>
          ) : globalPaused ? (
            <span className="text-amber-400">Pausado pelo controle geral</span>
          ) : msUntilNext !== null ? (
            <span className="text-zinc-400">
              Próximo disparo em{' '}
              <strong className="text-white font-semibold">
                {formatCountdown(msUntilNext)}
              </strong>
            </span>
          ) : (
            <span className="text-zinc-500">Sem próximo horário</span>
          )}
        </div>

        <div className="flex items-center gap-2">
          {confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDelete(announcement.id)}
                className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="px-2.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 text-xs font-medium whitespace-nowrap cursor-pointer"
              >
                Cancelar
              </button>
            </div>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onEdit(announcement)}
                aria-label={`Editar ${announcement.title}`}
                className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-300 hover:text-white transition-colors cursor-pointer"
              >
                <Edit3 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Excluir ${announcement.title}`}
                className="p-2 rounded-lg bg-white/5 hover:bg-red-500/20 text-zinc-400 hover:text-red-400 transition-colors cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              {isPlayingNow ? (
                <button
                  type="button"
                  onClick={onStopNow}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-red-500 hover:bg-red-400 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Parar</span>
                </button>
              ) : standbyPosition ? (
                <button
                  type="button"
                  disabled
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-semibold whitespace-nowrap cursor-not-allowed"
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>Em standby (#{standbyPosition})</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onTestNow(announcement)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#FACC15] hover:bg-[#FFD000] text-[#0A0A0A] text-xs font-bold whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>Testar Agora</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </article>
  );
};
