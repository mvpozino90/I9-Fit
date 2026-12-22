import React, { useState, useEffect } from 'react';
import { CalendarPlus, Library, Play, Square, Volume2, X } from 'lucide-react';
import { BUILTIN_AUDIO_LIBRARY } from '../data/seeds';
import { Announcement, LibraryAudioItem } from '../types/audio';
import { audioEngine } from '../services/audioEngine';

interface AudioLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTriggerWithDucking: (announcement: Announcement) => void;
  onScheduleLibraryItem: (item: LibraryAudioItem) => void;
}

export const AudioLibraryModal: React.FC<AudioLibraryModalProps> = ({
  isOpen,
  onClose,
  onTriggerWithDucking,
  onScheduleLibraryItem,
}) => {
  const [previewingId, setPreviewingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      audioEngine.stopPreviewAudio();
      setPreviewingId(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handlePreview = async (item: LibraryAudioItem) => {
    if (previewingId === item.id) {
      audioEngine.stopPreviewAudio();
      setPreviewingId(null);
      return;
    }
    setPreviewingId(item.id);
    audioEngine.markPreviewAudio(true);
    try {
      await audioEngine.playAudioUrl(item.url);
    } finally {
      audioEngine.markPreviewAudio(false);
      setPreviewingId((curr) => (curr === item.id ? null : curr));
    }
  };

  const handleBroadcastNow = (item: LibraryAudioItem) => {
    audioEngine.stopPreviewAudio();
    setPreviewingId(null);
    const adHoc: Announcement = {
      id: item.id,
      title: item.title,
      enabled: true,
      scheduleType: 'interval',
      intervalMinutes: 45,
      fixedTime: '09:00',
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      sourceType: 'library',
      ttsText: item.transcript,
      ttsVoiceURI: '',
      ttsRate: 1.0,
      ttsPitch: 1.0,
      libraryAudioUrl: item.url,
      audioFileName: item.title,
      createdAt: Date.now(),
    };
    onTriggerWithDucking(adHoc);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-library-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#121212] border border-white/15 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Library className="w-5 h-5 text-[#FACC15]" />
            <div>
              <h2
                id="modal-library-title"
                className="font-display text-2xl font-bold tracking-wide text-white"
              >
                Biblioteca de Áudios Oficiais
              </h2>
              <p className="text-xs text-zinc-400">
                Locuções gravadas da i9FIT Bangu disponíveis para disparo imediato ou agendamento
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar biblioteca"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {BUILTIN_AUDIO_LIBRARY.map((item) => {
            const isPreviewing = previewingId === item.id;
            return (
              <article
                key={item.id}
                className="rounded-xl bg-[#0A0A0A] border border-white/10 p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-bold text-white leading-snug">
                      {item.title}
                    </h3>
                  </div>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {item.category} · {item.voiceLabel}
                  </p>
                  <p className="text-xs text-zinc-300 mt-2.5 leading-relaxed line-clamp-2">
                    {item.transcript}
                  </p>
                </div>

                <div className="pt-3 border-t border-white/10 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handlePreview(item)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-semibold text-zinc-200 cursor-pointer"
                  >
                    {isPreviewing ? (
                      <>
                        <Square className="w-3.5 h-3.5 fill-current text-[#FACC15]" />
                        <span>Parar</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current text-[#FACC15]" />
                        <span>Ouvir</span>
                      </>
                    )}
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onScheduleLibraryItem(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white cursor-pointer"
                    >
                      <CalendarPlus className="w-3.5 h-3.5 text-[#FACC15]" />
                      <span>Agendar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBroadcastNow(item)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#FACC15] hover:bg-[#FFD000] text-xs font-bold text-[#0A0A0A] cursor-pointer"
                    >
                      <Volume2 className="w-3.5 h-3.5" />
                      <span>Tocar Agora</span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
};
