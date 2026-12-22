import React, { useMemo, useState } from 'react';
import {
  BellRing,
  History,
  Library,
  PauseCircle,
  PlayCircle,
  Plus,
  Sliders,
  Square,
  Trash2,
  Volume2,
} from 'lucide-react';
import { I9FitLogo } from './components/I9FitLogo';
import { MusicPlayerPanel } from './components/MusicPlayerPanel';
import { AnnouncementCard } from './components/AnnouncementCard';
import { AnnouncementModal } from './components/AnnouncementModal';
import { SpotifySetupModal } from './components/SpotifySetupModal';
import { AudioSettingsModal } from './components/AudioSettingsModal';
import { AudioLibraryModal } from './components/AudioLibraryModal';
import { useAudioConsole } from './hooks/useAudioConsole';
import { Announcement, LibraryAudioItem } from './types/audio';
import { BUILTIN_AUDIO_LIBRARY } from './data/seeds';
import {
  formatClockHMS,
  formatCountdown,
  formatFullDatePtBr,
} from './utils/scheduler';

type FilterTab = 'all' | 'interval' | 'fixed';

export default function App() {
  const {
    nowMs,
    announcements,
    settings,
    setSettings,
    todayLogs,
    clearTodayLogs,
    availableVoices,
    nextScheduled,
    activeAnnouncement,
    queuedAnnouncements,
    duckingPhase,
    effectiveVolumePct,
    triggerAnnouncement,
    stopActiveAnnouncement,
    currentTrack,
    isMusicPlaying,
    trackPositionMs,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTrack,
    spotifyConfig,
    spotifyStatus,
    spotifyError,
    connectSpotify,
    disconnectSpotify,
    saveAnnouncement,
    deleteAnnouncement,
    toggleAnnouncementEnabled,
  } = useAudioConsole();

  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [announcementModalOpen, setAnnouncementModalOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const [presetLibraryItem, setPresetLibraryItem] = useState<LibraryAudioItem | null>(null);
  const [libraryModalOpen, setLibraryModalOpen] = useState(false);
  const [spotifyModalOpen, setSpotifyModalOpen] = useState(false);
  const [duckingModalOpen, setDuckingModalOpen] = useState(false);

  const nowDate = useMemo(() => new Date(nowMs), [nowMs]);

  const filteredAnnouncements = useMemo(() => {
    if (filterTab === 'all') return announcements;
    return announcements.filter((a) => a.scheduleType === filterTab);
  }, [announcements, filterTab]);

  const openCreateModal = () => {
    setEditingAnnouncement(null);
    setPresetLibraryItem(null);
    setAnnouncementModalOpen(true);
  };

  const openEditModal = (item: Announcement) => {
    setEditingAnnouncement(item);
    setPresetLibraryItem(null);
    setAnnouncementModalOpen(true);
  };

  const handleScheduleFromLibrary = (item: LibraryAudioItem) => {
    setLibraryModalOpen(false);
    setEditingAnnouncement(null);
    setPresetLibraryItem(item);
    setAnnouncementModalOpen(true);
  };

  const duckingLabel =
    duckingPhase === 'ducking_down'
      ? 'Reduzindo volume da música...'
      : duckingPhase === 'chime'
        ? 'Tocando sinal de aviso...'
        : duckingPhase === 'speaking'
          ? 'Locução em andamento...'
          : duckingPhase === 'restoring'
            ? 'Restaurando volume da música...'
            : '';

  return (
    <div className="relative min-h-screen bg-[#0A0A0A] text-white overflow-x-hidden">
      {/* Subtle Centered Brand Watermark */}
      <div className="fixed inset-0 flex items-center justify-center pointer-events-none z-0 px-8">
        <I9FitLogo variant="watermark" className="w-full" />
      </div>

      {/* Main Console Container */}
      <div className="relative z-10 max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-col gap-6">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
          <I9FitLogo variant="header" />

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setDuckingModalOpen(true)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#121212]/90 hover:bg-[#1C1C1F] border border-white/10 text-xs font-semibold text-zinc-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sliders className="w-4 h-4 text-[#FACC15]" />
              <span>
                {settings.pauseMusicDuringAnnouncement || settings.duckingVolumePct === 0
                  ? 'Audio Ducking (Pausar)'
                  : `Audio Ducking (${settings.duckingVolumePct}%)`}
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                setSettings((prev) => ({ ...prev, globalPaused: !prev.globalPaused }))
              }
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                settings.globalPaused
                  ? 'bg-red-500/20 hover:bg-red-500/30 border-red-500/50 text-red-200'
                  : 'bg-[#121212]/90 hover:bg-[#1C1C1F] border-white/10 text-white'
              }`}
            >
              {settings.globalPaused ? (
                <>
                  <PlayCircle className="w-4 h-4 text-red-400" />
                  <span>Anúncios Pausados · Retomar</span>
                </>
              ) : (
                <>
                  <PauseCircle className="w-4 h-4 text-[#FACC15]" />
                  <span>Pausar Todos os Anúncios</span>
                </>
              )}
            </button>
          </div>
        </header>

        {/* Reception Hero Telemetry Strip: Digital Clock + Next Announcement / Live On-Air */}
        <section
          aria-label="Relógio e Próximo Anúncio"
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
        >
          {/* Digital Clock Card */}
          <div className="lg:col-span-5 rounded-xl bg-[#121212]/85 backdrop-blur-xl border border-white/10 px-6 py-5 flex items-center justify-between gap-4">
            <div className="flex flex-col">
              <span className="text-xs font-medium text-zinc-400">
                {formatFullDatePtBr(nowDate)}
              </span>
              <div className="font-display font-extrabold text-5xl sm:text-6xl tracking-tight text-[#FACC15] tabular-nums leading-none mt-1.5">
                {formatClockHMS(nowDate)}
              </div>
            </div>
            <div className="text-right hidden sm:flex flex-col items-end gap-1">
              <span className="text-xs text-zinc-400">Anúncios ativos</span>
              <span className="font-mono tabular-nums text-2xl font-bold text-white">
                {announcements.filter((a) => a.enabled).length}
                <span className="text-sm font-normal text-zinc-500">
                  /{announcements.length}
                </span>
              </span>
            </div>
          </div>

          {/* Next Announcement or Live Broadcast Banner */}
          <div
            className={`lg:col-span-7 rounded-xl backdrop-blur-xl border px-6 py-5 flex flex-wrap items-center justify-between gap-4 transition-colors ${
              activeAnnouncement
                ? 'bg-[#1D1908]/95 border-[#FACC15]'
                : settings.globalPaused
                  ? 'bg-red-950/30 border-red-500/30'
                  : 'bg-[#121212]/85 border-white/10'
            }`}
          >
            {activeAnnouncement ? (
              <>
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-[#FACC15] text-[#0A0A0A] flex items-center justify-center shrink-0">
                    <Volume2 className="w-6 h-6" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-bold text-[#FACC15]">
                      Anúncio no Ar · {duckingLabel}
                    </span>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white truncate">
                      {activeAnnouncement.title}
                    </h2>
                    {queuedAnnouncements.length > 0 && (
                      <span className="text-xs text-amber-200/90 mt-0.5 truncate">
                        Em standby ({queuedAnnouncements.length}):{' '}
                        {queuedAnnouncements.map((q) => q.title).join(', ')}
                      </span>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={stopActiveAnnouncement}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Square className="w-4 h-4 fill-current" />
                  <span>Interromper Anúncio</span>
                </button>
              </>
            ) : settings.globalPaused ? (
              <div className="flex items-center justify-between w-full gap-4">
                <div className="flex flex-col">
                  <span className="text-xs font-semibold text-red-300">
                    Agendador Automático Pausado
                  </span>
                  <h2 className="font-display text-2xl font-bold text-white mt-0.5">
                    Nenhum aviso automático será disparado até retomar
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setSettings((prev) => ({ ...prev, globalPaused: false }))
                  }
                  className="px-4 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FFD000] text-[#0A0A0A] text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Retomar Agora
                </button>
              </div>
            ) : nextScheduled ? (
              <>
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-12 h-12 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                    <BellRing className="w-6 h-6 text-[#FACC15]" />
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="text-xs font-medium text-zinc-400">
                      Próximo Anúncio Programado
                    </span>
                    <h2 className="font-display text-2xl sm:text-3xl font-bold text-white truncate">
                      {nextScheduled.announcement.title}
                    </h2>
                  </div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <span className="text-xs text-zinc-400 block">Disparo em</span>
                    <span className="font-mono tabular-nums text-2xl font-bold text-[#FACC15]">
                      {formatCountdown(nextScheduled.triggerAt - nowMs)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      triggerAnnouncement(nextScheduled.announcement, 'manual')
                    }
                    className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-white whitespace-nowrap cursor-pointer"
                  >
                    Antecipar
                  </button>
                </div>
              </>
            ) : (
              <div className="flex flex-col">
                <span className="text-xs font-medium text-zinc-400">
                  Próximo Anúncio Programado
                </span>
                <p className="text-lg font-semibold text-zinc-300 mt-0.5">
                  Nenhum anúncio ativo no momento
                </p>
              </div>
            )}
          </div>
        </section>

        {/* Main 2-Column Workspace */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Music Player + Today's Firing History */}
          <aside className="lg:col-span-4 flex flex-col gap-6">
            <MusicPlayerPanel
              currentTrack={currentTrack}
              isPlaying={isMusicPlaying}
              positionMs={trackPositionMs}
              settings={settings}
              effectiveVolumePct={effectiveVolumePct}
              duckingPhase={duckingPhase}
              spotifyStatus={spotifyStatus}
              spotifyError={spotifyError}
              hasSpotifyToken={Boolean(spotifyConfig.accessToken)}
              onTogglePlay={() => void togglePlayPause()}
              onPrev={() => void prevTrack()}
              onNext={() => void nextTrack()}
              onSeek={(ms) => void seekTrack(ms)}
              onMasterVolumeChange={(vol) =>
                setSettings((prev) => ({ ...prev, masterVolumePct: vol }))
              }
              onToggleDemoMode={(demo) =>
                setSettings((prev) => ({ ...prev, demoMode: demo }))
              }
              onOpenSpotifyModal={() => setSpotifyModalOpen(true)}
            />

            {/* Today's Firing Log */}
            <section
              aria-label="Histórico de Disparos do Dia"
              className="rounded-xl bg-[#121212]/85 backdrop-blur-xl border border-white/10 p-5 flex flex-col gap-4"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <History className="w-4 h-4 text-[#FACC15]" />
                  <h2 className="font-display text-lg font-bold tracking-wide text-white">
                    Histórico de Hoje
                  </h2>
                </div>
                {todayLogs.length > 0 && (
                  <button
                    type="button"
                    onClick={clearTodayLogs}
                    className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Limpar</span>
                  </button>
                )}
              </div>

              {todayLogs.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4 text-center">
                  Nenhum anúncio disparado hoje ainda. Use &ldquo;Testar Agora&rdquo; para validar o Audio Ducking.
                </p>
              ) : (
                <ul className="flex flex-col divide-y divide-white/10 max-h-[280px] overflow-y-auto pr-1">
                  {todayLogs.map((log) => (
                    <li
                      key={log.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-semibold text-zinc-200 truncate">
                          {log.title}
                        </span>
                        <span className="text-[11px] text-zinc-400">
                          {log.triggerMode === 'auto' ? 'Automático' : 'Teste Manual'} ·{' '}
                          {log.sourceType === 'tts'
                            ? 'Voz pt-BR'
                            : log.sourceType === 'library'
                              ? 'Biblioteca'
                              : 'Arquivo Áudio'}
                          {log.status === 'error' && log.detail
                            ? ` · Erro: ${log.detail}`
                            : ''}
                        </span>
                      </div>
                      <span
                        className={`font-mono tabular-nums shrink-0 ${
                          log.status === 'error' ? 'text-red-400' : 'text-[#FACC15]'
                        }`}
                      >
                        {new Date(log.triggeredAt).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </aside>

          {/* Right Column: Scheduled Announcements */}
          <section
            aria-label="Anúncios Automáticos"
            className="lg:col-span-8 flex flex-col gap-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
                  Anúncios Automáticos
                </h2>

                <div
                  role="tablist"
                  aria-label="Filtrar anúncios"
                  className="flex items-center p-1 rounded-lg bg-[#121212] border border-white/10"
                >
                  {(
                    [
                      { key: 'all', label: 'Todos' },
                      { key: 'interval', label: 'Intervalo' },
                      { key: 'fixed', label: 'Horário Fixo' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      role="tab"
                      aria-selected={filterTab === tab.key}
                      onClick={() => setFilterTab(tab.key)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        filterTab === tab.key
                          ? 'bg-[#FACC15] text-[#0A0A0A]'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setLibraryModalOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-lg bg-[#121212]/90 hover:bg-[#1C1C1F] border border-white/10 text-zinc-200 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Library className="w-4 h-4 text-[#FACC15]" />
                  <span>Biblioteca ({BUILTIN_AUDIO_LIBRARY.length})</span>
                </button>

                <button
                  type="button"
                  onClick={openCreateModal}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FFD000] text-[#0A0A0A] text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  <span>Novo Anúncio</span>
                </button>
              </div>
            </div>

            {filteredAnnouncements.length === 0 ? (
              <div className="rounded-xl bg-[#121212]/80 backdrop-blur-md border border-white/10 p-10 flex flex-col items-center justify-center text-center gap-3">
                <p className="text-base font-semibold text-zinc-200">
                  Nenhum anúncio encontrado nesta categoria.
                </p>
                <p className="text-sm text-zinc-400 max-w-md">
                  Crie um novo anúncio automático por intervalo ou horário fixo para a recepção da i9FIT Bangu.
                </p>
                <button
                  type="button"
                  onClick={openCreateModal}
                  className="mt-2 inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FFD000] text-[#0A0A0A] text-sm font-bold cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Criar Primeiro Anúncio</span>
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                {filteredAnnouncements.map((item) => {
                  const queueIdx = queuedAnnouncements.findIndex((q) => q.id === item.id);
                  return (
                    <AnnouncementCard
                      key={item.id}
                      announcement={item}
                      nowMs={nowMs}
                      globalPaused={settings.globalPaused}
                      isPlayingNow={activeAnnouncement?.id === item.id}
                      standbyPosition={queueIdx >= 0 ? queueIdx + 1 : undefined}
                      onToggleEnabled={toggleAnnouncementEnabled}
                      onTestNow={(ann) => triggerAnnouncement(ann, 'manual')}
                      onStopNow={stopActiveAnnouncement}
                      onEdit={openEditModal}
                      onDelete={deleteAnnouncement}
                    />
                  );
                })}
              </div>
            )}
          </section>
        </main>
      </div>

      {/* Modals */}
      <AnnouncementModal
        isOpen={announcementModalOpen}
        editingItem={editingAnnouncement}
        presetLibraryItem={presetLibraryItem}
        availableVoices={availableVoices}
        onClose={() => setAnnouncementModalOpen(false)}
        onSave={saveAnnouncement}
      />

      <AudioLibraryModal
        isOpen={libraryModalOpen}
        onClose={() => setLibraryModalOpen(false)}
        onTriggerWithDucking={(ann) => triggerAnnouncement(ann, 'manual')}
        onScheduleLibraryItem={handleScheduleFromLibrary}
      />

      <SpotifySetupModal
        isOpen={spotifyModalOpen}
        initialClientId={spotifyConfig.clientId}
        isConnected={Boolean(spotifyConfig.accessToken)}
        onClose={() => setSpotifyModalOpen(false)}
        onConnect={connectSpotify}
        onDisconnect={disconnectSpotify}
      />

      <AudioSettingsModal
        isOpen={duckingModalOpen}
        settings={settings}
        onUpdateSettings={setSettings}
        onClose={() => setDuckingModalOpen(false)}
      />
    </div>
  );
}
