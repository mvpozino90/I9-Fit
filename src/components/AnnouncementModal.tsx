import React, { useState, useEffect } from 'react';
import { FileAudio, Library, Megaphone, Play, Square, Upload, Volume2, X } from 'lucide-react';
import {
  Announcement,
  AudioSourceType,
  LibraryAudioItem,
  ScheduleType,
  WeekdayIndex,
} from '../types/audio';
import { BUILTIN_AUDIO_LIBRARY, WEEKDAY_LABELS } from '../data/seeds';
import { saveAudioFile } from '../utils/audioStorage';
import { audioEngine } from '../services/audioEngine';

interface AnnouncementModalProps {
  isOpen: boolean;
  editingItem: Announcement | null;
  presetLibraryItem?: LibraryAudioItem | null;
  availableVoices: SpeechSynthesisVoice[];
  onClose: () => void;
  onSave: (payload: Omit<Announcement, 'id' | 'createdAt'> & { id?: string }) => void;
}

const INTERVAL_PRESETS = [15, 30, 45, 60, 90, 120];

export const AnnouncementModal: React.FC<AnnouncementModalProps> = ({
  isOpen,
  editingItem,
  presetLibraryItem,
  availableVoices,
  onClose,
  onSave,
}) => {
  const [title, setTitle] = useState('');
  const [enabled, setEnabled] = useState(true);
  const [scheduleType, setScheduleType] = useState<ScheduleType>('interval');
  const [intervalMinutes, setIntervalMinutes] = useState(45);
  const [fixedTime, setFixedTime] = useState('09:00');
  const [daysOfWeek, setDaysOfWeek] = useState<WeekdayIndex[]>([1, 2, 3, 4, 5, 6]);
  const [sourceType, setSourceType] = useState<AudioSourceType>('library');
  const [ttsText, setTtsText] = useState('');
  const [ttsVoiceURI, setTtsVoiceURI] = useState('');
  const [ttsRate, setTtsRate] = useState(1.0);
  const [ttsPitch, setTtsPitch] = useState(1.0);
  const [audioFileId, setAudioFileId] = useState<string | undefined>(undefined);
  const [libraryAudioUrl, setLibraryAudioUrl] = useState<string | undefined>(
    BUILTIN_AUDIO_LIBRARY[0]?.url
  );
  const [audioFileName, setAudioFileName] = useState<string | undefined>(
    BUILTIN_AUDIO_LIBRARY[0]?.title
  );
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const [previewingUrl, setPreviewingUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) {
      audioEngine.stopPreviewAudio();
      setPreviewingUrl(null);
      setIsPreviewing(false);
      return;
    }
    setErrorMsg(null);
    setPendingFile(null);

    if (editingItem) {
      setTitle(editingItem.title);
      setEnabled(editingItem.enabled);
      setScheduleType(editingItem.scheduleType);
      setIntervalMinutes(editingItem.intervalMinutes);
      setFixedTime(editingItem.fixedTime);
      setDaysOfWeek(editingItem.daysOfWeek);
      setSourceType(editingItem.sourceType);
      setTtsText(editingItem.ttsText);
      setTtsVoiceURI(editingItem.ttsVoiceURI);
      setTtsRate(editingItem.ttsRate);
      setTtsPitch(editingItem.ttsPitch);
      setAudioFileId(editingItem.audioFileId);
      setLibraryAudioUrl(editingItem.libraryAudioUrl || BUILTIN_AUDIO_LIBRARY[0]?.url);
      setAudioFileName(editingItem.audioFileName);
    } else if (presetLibraryItem) {
      setTitle(presetLibraryItem.title);
      setEnabled(true);
      setScheduleType('interval');
      setIntervalMinutes(45);
      setFixedTime('18:00');
      setDaysOfWeek([1, 2, 3, 4, 5, 6]);
      setSourceType('library');
      setTtsText(presetLibraryItem.transcript);
      setTtsVoiceURI('');
      setTtsRate(1.0);
      setTtsPitch(1.0);
      setAudioFileId(undefined);
      setLibraryAudioUrl(presetLibraryItem.url);
      setAudioFileName(presetLibraryItem.title);
    } else {
      setTitle('');
      setEnabled(true);
      setScheduleType('interval');
      setIntervalMinutes(30);
      setFixedTime('18:00');
      setDaysOfWeek([1, 2, 3, 4, 5, 6]);
      setSourceType('library');
      setTtsText('');
      setTtsVoiceURI('');
      setTtsRate(1.0);
      setTtsPitch(1.0);
      setAudioFileId(undefined);
      setLibraryAudioUrl(BUILTIN_AUDIO_LIBRARY[0]?.url);
      setAudioFileName(BUILTIN_AUDIO_LIBRARY[0]?.title);
    }
  }, [isOpen, editingItem, presetLibraryItem]);

  if (!isOpen) return null;

  const toggleDay = (day: WeekdayIndex) => {
    setDaysOfWeek((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day].sort()
    );
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('audio/')) {
      setErrorMsg('Selecione um arquivo de áudio válido (MP3, WAV, OGG ou M4A).');
      return;
    }
    setErrorMsg(null);
    setPendingFile(file);
    setAudioFileName(file.name);
  };

  const handlePreviewTts = async () => {
    if (!ttsText.trim()) {
      setErrorMsg('Digite o texto do anúncio para ouvir a prévia.');
      return;
    }
    setErrorMsg(null);
    setIsPreviewing(true);
    audioEngine.markPreviewAudio(true);
    try {
      await audioEngine.speakAnnouncement({
        text: ttsText,
        voiceURI: ttsVoiceURI,
        rate: ttsRate,
        pitch: ttsPitch,
      });
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      audioEngine.markPreviewAudio(false);
      setIsPreviewing(false);
    }
  };

  const handlePreviewLibrary = async (item: LibraryAudioItem) => {
    if (previewingUrl === item.url) {
      audioEngine.stopPreviewAudio();
      setPreviewingUrl(null);
      return;
    }
    setErrorMsg(null);
    setPreviewingUrl(item.url);
    audioEngine.markPreviewAudio(true);
    try {
      await audioEngine.playAudioUrl(item.url);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      audioEngine.markPreviewAudio(false);
      setPreviewingUrl((curr) => (curr === item.url ? null : curr));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setErrorMsg('Informe um título para o anúncio.');
      return;
    }

    if (sourceType === 'tts' && !ttsText.trim()) {
      setErrorMsg('Digite o texto que será falado no anúncio.');
      return;
    }

    if (sourceType === 'file' && !pendingFile && !audioFileId) {
      setErrorMsg('Faça upload de um arquivo MP3 ou WAV.');
      return;
    }

    if (sourceType === 'library' && !libraryAudioUrl) {
      setErrorMsg('Selecione um áudio da biblioteca.');
      return;
    }

    if (scheduleType === 'fixed' && daysOfWeek.length === 0) {
      setErrorMsg('Selecione ao menos um dia da semana para o horário fixo.');
      return;
    }

    let finalFileId = audioFileId;
    let finalFileName = audioFileName;

    if (sourceType === 'file' && pendingFile) {
      finalFileId = `file-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      finalFileName = pendingFile.name;
      await saveAudioFile(finalFileId, pendingFile);
    }

    const selectedLibItem = BUILTIN_AUDIO_LIBRARY.find((i) => i.url === libraryAudioUrl);
    if (sourceType === 'library' && selectedLibItem) {
      finalFileName = selectedLibItem.title;
    }

    audioEngine.stopPreviewAudio();

    onSave({
      id: editingItem?.id,
      title: title.trim(),
      enabled,
      scheduleType,
      intervalMinutes: Math.max(1, Number(intervalMinutes) || 30),
      fixedTime,
      daysOfWeek,
      sourceType,
      ttsText:
        sourceType === 'library' && selectedLibItem
          ? selectedLibItem.transcript
          : ttsText.trim(),
      ttsVoiceURI,
      ttsRate,
      ttsPitch,
      audioFileId: finalFileId,
      libraryAudioUrl: sourceType === 'library' ? libraryAudioUrl : undefined,
      audioFileName: finalFileName,
      lastTriggeredAt: editingItem?.lastTriggeredAt,
    });

    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-announcement-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#121212] border border-white/15 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <h2
            id="modal-announcement-title"
            className="font-display text-2xl font-bold tracking-wide text-white"
          >
            {editingItem ? 'Editar Anúncio Agendado' : 'Novo Anúncio Agendado'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar janela"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 flex flex-col gap-5">
          {errorMsg && (
            <div className="rounded-lg bg-red-500/15 border border-red-500/40 px-4 py-3 text-sm text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Title */}
          <div className="flex flex-col gap-2">
            <label htmlFor="ann-title" className="text-sm font-semibold text-zinc-200">
              Título do Anúncio
            </label>
            <input
              id="ann-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Guardar os pesos, Fechamento da academia..."
              className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FACC15]"
            />
          </div>

          {/* Schedule Type */}
          <div className="flex flex-col gap-3">
            <span className="text-sm font-semibold text-zinc-200">
              Tipo de Disparo
            </span>
            <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#0A0A0A] border border-white/10">
              <button
                type="button"
                onClick={() => setScheduleType('interval')}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  scheduleType === 'interval'
                    ? 'bg-[#FACC15] text-[#0A0A0A]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Intervalo Recorrente
              </button>
              <button
                type="button"
                onClick={() => setScheduleType('fixed')}
                className={`py-2 px-3 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  scheduleType === 'fixed'
                    ? 'bg-[#FACC15] text-[#0A0A0A]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                Horário Fixo
              </button>
            </div>

            {scheduleType === 'interval' ? (
              <div className="flex flex-col gap-2.5 rounded-xl bg-[#0A0A0A]/80 border border-white/10 p-4">
                <div className="flex flex-wrap gap-2">
                  {INTERVAL_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setIntervalMinutes(mins)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                        intervalMinutes === mins
                          ? 'bg-[#FACC15] text-[#0A0A0A] border-[#FACC15]'
                          : 'bg-[#161616] text-zinc-300 border-white/10 hover:border-white/25'
                      }`}
                    >
                      {mins >= 60 ? `${mins / 60}h${mins % 60 ? ` ${mins % 60}m` : ''}` : `${mins} min`}
                    </button>
                  ))}
                </div>
                <div className="flex items-center gap-3 mt-1">
                  <label htmlFor="interval-custom" className="text-xs text-zinc-400">
                    Repetir a cada (minutos):
                  </label>
                  <input
                    id="interval-custom"
                    type="number"
                    min={1}
                    max={720}
                    value={intervalMinutes}
                    onChange={(e) => setIntervalMinutes(Number(e.target.value))}
                    className="w-24 rounded-lg bg-[#161616] border border-white/15 px-3 py-1.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#FACC15]"
                  />
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 rounded-xl bg-[#0A0A0A]/80 border border-white/10 p-4">
                <div className="flex items-center gap-4">
                  <label htmlFor="fixed-time" className="text-xs font-medium text-zinc-300">
                    Horário do disparo:
                  </label>
                  <input
                    id="fixed-time"
                    type="time"
                    value={fixedTime}
                    onChange={(e) => setFixedTime(e.target.value)}
                    className="rounded-lg bg-[#161616] border border-white/15 px-3 py-1.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-[#FACC15]"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <span className="text-xs text-zinc-400">Dias da semana ativos:</span>
                  <div className="flex flex-wrap gap-1.5">
                    {WEEKDAY_LABELS.map((day) => {
                      const active = daysOfWeek.includes(day.index);
                      return (
                        <button
                          key={day.index}
                          type="button"
                          onClick={() => toggleDay(day.index)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#FACC15] text-[#0A0A0A] border-[#FACC15]'
                              : 'bg-[#161616] text-zinc-400 border-white/10 hover:text-white'
                          }`}
                        >
                          {day.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Audio Source Type */}
          <div className="flex flex-col gap-3">
            <span className="text-sm font-semibold text-zinc-200">Fonte do Áudio</span>
            <div className="grid grid-cols-3 gap-2 p-1 rounded-lg bg-[#0A0A0A] border border-white/10">
              <button
                type="button"
                onClick={() => setSourceType('library')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  sourceType === 'library'
                    ? 'bg-[#FACC15] text-[#0A0A0A]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Library className="w-4 h-4 shrink-0" />
                <span className="truncate">Biblioteca ({BUILTIN_AUDIO_LIBRARY.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSourceType('tts')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  sourceType === 'tts'
                    ? 'bg-[#FACC15] text-[#0A0A0A]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <Megaphone className="w-4 h-4 shrink-0" />
                <span className="truncate">Voz pt-BR</span>
              </button>
              <button
                type="button"
                onClick={() => setSourceType('file')}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  sourceType === 'file'
                    ? 'bg-[#FACC15] text-[#0A0A0A]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                <FileAudio className="w-4 h-4 shrink-0" />
                <span className="truncate">Upload MP3</span>
              </button>
            </div>

            {sourceType === 'library' ? (
              <div className="flex flex-col gap-2 rounded-xl bg-[#0A0A0A]/80 border border-white/10 p-3 max-h-[240px] overflow-y-auto">
                {BUILTIN_AUDIO_LIBRARY.map((item) => {
                  const selected = libraryAudioUrl === item.url;
                  const playing = previewingUrl === item.url;
                  return (
                    <div
                      key={item.id}
                      onClick={() => {
                        setLibraryAudioUrl(item.url);
                        setAudioFileName(item.title);
                        if (!title.trim()) setTitle(item.title);
                      }}
                      className={`flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 cursor-pointer transition-colors ${
                        selected
                          ? 'bg-[#1C1808] border-[#FACC15]'
                          : 'bg-[#141414] border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="text-xs font-bold text-white truncate">
                          {item.title}
                        </span>
                        <span className="text-[11px] text-zinc-400 truncate">
                          {item.category} · {item.voiceLabel}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void handlePreviewLibrary(item);
                        }}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-xs font-semibold text-[#FACC15] shrink-0 cursor-pointer"
                      >
                        {playing ? (
                          <>
                            <Square className="w-3 h-3 fill-current" />
                            <span>Parar</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span>Ouvir</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : sourceType === 'tts' ? (
              <div className="flex flex-col gap-4 rounded-xl bg-[#0A0A0A]/80 border border-white/10 p-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="tts-text" className="text-xs font-medium text-zinc-300">
                    Texto do aviso (lido automaticamente em Português do Brasil)
                  </label>
                  <textarea
                    id="tts-text"
                    rows={3}
                    value={ttsText}
                    onChange={(e) => setTtsText(e.target.value)}
                    placeholder="Digite aqui a mensagem que será falada no sistema de som da academia..."
                    className="w-full rounded-lg bg-[#161616] border border-white/15 px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 focus:outline-none focus:border-[#FACC15]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5 sm:col-span-1">
                    <label htmlFor="tts-voice" className="text-xs text-zinc-400">
                      Voz do Sistema
                    </label>
                    <select
                      id="tts-voice"
                      value={ttsVoiceURI}
                      onChange={(e) => setTtsVoiceURI(e.target.value)}
                      className="rounded-lg bg-[#161616] border border-white/15 px-3 py-2 text-xs text-white focus:outline-none focus:border-[#FACC15]"
                    >
                      <option value="">Padrão Português (pt-BR)</option>
                      {availableVoices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs text-zinc-400">
                      <span>Velocidade</span>
                      <span className="font-mono tabular-nums text-white">
                        {ttsRate.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.7}
                      max={1.35}
                      step={0.05}
                      value={ttsRate}
                      onChange={(e) => setTtsRate(Number(e.target.value))}
                      className="i9-slider mt-1"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex justify-between text-xs text-zinc-400">
                      <span>Tom (Pitch)</span>
                      <span className="font-mono tabular-nums text-white">
                        {ttsPitch.toFixed(2)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.7}
                      max={1.35}
                      step={0.05}
                      value={ttsPitch}
                      onChange={(e) => setTtsPitch(Number(e.target.value))}
                      className="i9-slider mt-1"
                    />
                  </div>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={isPreviewing}
                    onClick={handlePreviewTts}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-[#FACC15] cursor-pointer disabled:opacity-50"
                  >
                    <Volume2 className="w-4 h-4" />
                    <span>{isPreviewing ? 'Falando prévia...' : 'Ouvir Prévia da Voz'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col gap-3 rounded-xl bg-[#0A0A0A]/80 border border-white/10 p-4">
                <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 hover:border-[#FACC15] bg-[#161616]/60 px-4 py-6 cursor-pointer transition-colors">
                  <Upload className="w-6 h-6 text-[#FACC15]" />
                  <span className="text-sm font-medium text-white text-center">
                    {audioFileName
                      ? `Selecionado: ${audioFileName}`
                      : 'Clique para selecionar um arquivo MP3 ou WAV'}
                  </span>
                  <span className="text-xs text-zinc-400">
                    O arquivo fica salvo localmente no navegador da recepção
                  </span>
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
              </div>
            )}
          </div>

          <div className="pt-4 border-t border-white/10 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm font-semibold text-zinc-300 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FFD000] text-sm font-bold text-[#0A0A0A] cursor-pointer"
            >
              {editingItem ? 'Salvar Alterações' : 'Criar Anúncio'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
