import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  Announcement,
  AnnouncementLog,
  AudioSettings,
  PlayerTrack,
  SpotifyConfig,
  SpotifyConnectionStatus,
} from '../types/audio';
import {
  createSeedAnnouncements,
  DEFAULT_SETTINGS,
  DEMO_TRACKS,
  STORAGE_KEYS,
} from '../data/seeds';
import { useLocalStorage } from './useLocalStorage';
import { audioEngine } from '../services/audioEngine';
import {
  getDefaultRedirectUri,
  handleSpotifyRedirectCallback,
  loadSpotifyWebPlaybackSdk,
  rampSpotifyVolume,
  refreshSpotifyAccessToken,
  SpotifyPlaybackState,
  SpotifyPlayerInstance,
  startSpotifyPkceAuth,
  transferPlaybackToDevice,
} from '../services/spotifyService';
import { getNextTriggerTimestamp, shouldTriggerNow } from '../utils/scheduler';
import { deleteAudioFile } from '../utils/audioStorage';

export type DuckingPhase = 'idle' | 'ducking_down' | 'chime' | 'speaking' | 'restoring';

interface QueuedAnnouncement {
  announcement: Announcement;
  mode: 'auto' | 'manual';
}

export function useAudioConsole() {
  const [announcements, setAnnouncements] = useLocalStorage<Announcement[]>(
    STORAGE_KEYS.ANNOUNCEMENTS,
    () => createSeedAnnouncements(Date.now())
  );

  const [settings, setSettings] = useLocalStorage<AudioSettings>(
    STORAGE_KEYS.SETTINGS,
    DEFAULT_SETTINGS
  );

  const [logs, setLogs] = useLocalStorage<AnnouncementLog[]>(
    STORAGE_KEYS.LOGS,
    []
  );

  const [spotifyConfig, setSpotifyConfig] = useLocalStorage<SpotifyConfig>(
    STORAGE_KEYS.SPOTIFY,
    {
      clientId: '',
      accessToken: '',
      refreshToken: '',
      expiresAt: 0,
    }
  );

  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [availableVoices, setAvailableVoices] = useState<SpeechSynthesisVoice[]>([]);

  // Demo player state
  const [demoTrackIdx, setDemoTrackIdx] = useState(0);
  const [demoPlaying, setDemoPlaying] = useState(false);
  const [demoPositionMs, setDemoPositionMs] = useState(0);

  // Spotify SDK state
  const [spotifyStatus, setSpotifyStatus] = useState<SpotifyConnectionStatus>('disconnected');
  const [spotifyError, setSpotifyError] = useState<string | null>(null);
  const [spotifyDeviceId, setSpotifyDeviceId] = useState<string | null>(null);
  const [spotifyState, setSpotifyState] = useState<SpotifyPlaybackState | null>(null);
  const spotifyPlayerRef = useRef<SpotifyPlayerInstance | null>(null);

  // Audio ducking state
  const [activeAnnouncement, setActiveAnnouncement] = useState<Announcement | null>(null);
  const [duckingPhase, setDuckingPhase] = useState<DuckingPhase>('idle');
  const [effectiveVolumePct, setEffectiveVolumePct] = useState<number>(settings.masterVolumePct);
  const queueRef = useRef<QueuedAnnouncement[]>([]);
  const processingRef = useRef<boolean>(false);

  // Keep refs updated for async ducking pipeline & scheduler
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const announcementsRef = useRef(announcements);
  announcementsRef.current = announcements;
  const spotifyConfigRef = useRef(spotifyConfig);
  spotifyConfigRef.current = spotifyConfig;

  // Load pt-BR speech synthesis voices
  useEffect(() => {
    if (!('speechSynthesis' in window)) return;
    const loadVoices = () => {
      const voices = window.speechSynthesis.getVoices();
      const sorted = [...voices].sort((a, b) => {
        const aPt = a.lang.toLowerCase().startsWith('pt') ? 0 : 1;
        const bPt = b.lang.toLowerCase().startsWith('pt') ? 0 : 1;
        if (aPt !== bPt) return aPt - bPt;
        return a.name.localeCompare(b.name);
      });
      setAvailableVoices(sorted);
    };
    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;
    return () => {
      window.speechSynthesis.onvoiceschanged = null;
    };
  }, []);

  // Handle Spotify PKCE OAuth callback on load
  useEffect(() => {
    let active = true;
    handleSpotifyRedirectCallback()
      .then((newConfig) => {
        if (!active || !newConfig) return;
        setSpotifyConfig(newConfig);
        setSettings((prev) => ({ ...prev, demoMode: false }));
        setSpotifyError(null);
      })
      .catch((err: Error) => {
        if (!active) return;
        setSpotifyError(err.message);
      });
    return () => {
      active = false;
    };
  }, [setSpotifyConfig, setSettings]);

  // Initialize Spotify Web Playback SDK when connected and not in demo mode
  useEffect(() => {
    if (settings.demoMode || !spotifyConfig.accessToken) {
      if (spotifyPlayerRef.current) {
        spotifyPlayerRef.current.disconnect();
        spotifyPlayerRef.current = null;
      }
      setSpotifyDeviceId(null);
      setSpotifyStatus(spotifyConfig.accessToken ? 'disconnected' : 'disconnected');
      return;
    }

    let cancelled = false;
    setSpotifyStatus('connecting');
    setSpotifyError(null);

    const initPlayer = async () => {
      try {
        await loadSpotifyWebPlaybackSdk();
        if (cancelled || !window.Spotify) return;

        const player = new window.Spotify.Player({
          name: 'i9FIT Bangu Recepção',
          volume: settingsRef.current.masterVolumePct / 100,
          getOAuthToken: async (cb) => {
            const cfg = spotifyConfigRef.current;
            if (cfg.expiresAt > Date.now()) {
              cb(cfg.accessToken);
              return;
            }
            try {
              const refreshed = await refreshSpotifyAccessToken(cfg);
              setSpotifyConfig(refreshed);
              cb(refreshed.accessToken);
            } catch (err) {
              setSpotifyError((err as Error).message);
              setSpotifyStatus('error');
            }
          },
        });

        player.addListener('ready', (data) => {
          if (cancelled) return;
          const { device_id } = data as { device_id: string };
          setSpotifyDeviceId(device_id);
          setSpotifyStatus('ready');
          void transferPlaybackToDevice(spotifyConfigRef.current.accessToken, device_id);
        });

        player.addListener('not_ready', () => {
          if (cancelled) return;
          setSpotifyStatus('disconnected');
        });

        player.addListener('initialization_error', (data) => {
          if (cancelled) return;
          const { message } = data as { message: string };
          setSpotifyError(`Erro ao inicializar SDK: ${message}`);
          setSpotifyStatus('error');
        });

        player.addListener('authentication_error', (data) => {
          if (cancelled) return;
          const { message } = data as { message: string };
          setSpotifyError(`Falha de autenticação Spotify: ${message}`);
          setSpotifyStatus('error');
        });

        player.addListener('account_error', () => {
          if (cancelled) return;
          setSpotifyError('O Web Playback SDK exige uma conta Spotify Premium.');
          setSpotifyStatus('error');
        });

        player.addListener('player_state_changed', (state) => {
          if (cancelled) return;
          setSpotifyState((state as SpotifyPlaybackState | null) ?? null);
        });

        const connected = await player.connect();
        if (!connected && !cancelled) {
          setSpotifyError('Não foi possível conectar ao reprodutor Spotify.');
          setSpotifyStatus('error');
        }
        spotifyPlayerRef.current = player;
      } catch (err) {
        if (!cancelled) {
          setSpotifyError((err as Error).message);
          setSpotifyStatus('error');
        }
      }
    };

    void initPlayer();

    return () => {
      cancelled = true;
      if (spotifyPlayerRef.current) {
        spotifyPlayerRef.current.disconnect();
        spotifyPlayerRef.current = null;
      }
    };
  }, [settings.demoMode, spotifyConfig.accessToken, setSpotifyConfig]);

  // Sync effective volume when masterVolume changes while idle
  useEffect(() => {
    if (duckingPhase === 'idle') {
      setEffectiveVolumePct(settings.masterVolumePct);
      const linear = settings.masterVolumePct / 100;
      audioEngine.rampDemoVolume(linear, 80);
      if (spotifyPlayerRef.current && !settings.demoMode) {
        void spotifyPlayerRef.current.setVolume(linear).catch(() => undefined);
      }
    }
  }, [settings.masterVolumePct, settings.demoMode, duckingPhase]);

  // Handle Demo track progress ticker
  useEffect(() => {
    if (!settings.demoMode || !demoPlaying) {
      audioEngine.stopDemoMusic();
      return;
    }

    const currentTrack = DEMO_TRACKS[demoTrackIdx] ?? DEMO_TRACKS[0];
    audioEngine.startDemoMusic(effectiveVolumePct / 100, currentTrack.bpm ?? 118);

    const timer = window.setInterval(() => {
      setDemoPositionMs((prev) => {
        const next = prev + 500;
        if (next >= currentTrack.durationMs) {
          setDemoTrackIdx((idx) => (idx + 1) % DEMO_TRACKS.length);
          return 0;
        }
        return next;
      });
    }, 500);

    return () => {
      clearInterval(timer);
    };
  }, [settings.demoMode, demoPlaying, demoTrackIdx]);

  // Stop demo music when switching off demoMode
  useEffect(() => {
    if (!settings.demoMode && demoPlaying) {
      setDemoPlaying(false);
      audioEngine.stopDemoMusic();
    }
  }, [settings.demoMode, demoPlaying]);

  // Poll Spotify playback progress smoothly when playing
  useEffect(() => {
    if (settings.demoMode || !spotifyState || spotifyState.paused) return;
    const timer = window.setInterval(async () => {
      if (spotifyPlayerRef.current) {
        const fresh = await spotifyPlayerRef.current.getCurrentState();
        if (fresh) setSpotifyState(fresh);
      }
    }, 1000);
    return () => clearInterval(timer);
  }, [settings.demoMode, spotifyState?.paused]);

  const appendLog = useCallback(
    (entry: Omit<AnnouncementLog, 'id'>) => {
      const todayStr = new Date().toDateString();
      setLogs((prev) => {
        const onlyToday = prev.filter(
          (item) => new Date(item.triggeredAt).toDateString() === todayStr
        );
        return [
          {
            ...entry,
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          },
          ...onlyToday,
        ].slice(0, 60);
      });
    },
    [setLogs]
  );

  /**
   * Core sequential Audio Ducking pipeline.
   */
  const processQueue = useCallback(async () => {
    if (processingRef.current) return;
    const nextItem = queueRef.current.shift();
    if (!nextItem) return;

    processingRef.current = true;
    const { announcement, mode } = nextItem;
    const cfg = settingsRef.current;
    const originalMaster = cfg.masterVolumePct;
    const duckedPct = Math.round((originalMaster * cfg.duckingVolumePct) / 100);
    const originalLinear = originalMaster / 100;
    const duckedLinear = Math.max(0.01, (originalMaster * cfg.duckingVolumePct) / 10000);

    setActiveAnnouncement(announcement);
    setDuckingPhase('ducking_down');
    setEffectiveVolumePct(duckedPct);

    // Update lastTriggeredAt immediately for interval stability
    const triggeredTime = Date.now();
    setAnnouncements((prev) =>
      prev.map((item) =>
        item.id === announcement.id ? { ...item, lastTriggeredAt: triggeredTime } : item
      )
    );

    try {
      // 1. Smoothly fade music down
      audioEngine.rampDemoVolume(duckedLinear, cfg.duckFadeMs);
      await rampSpotifyVolume(
        spotifyPlayerRef.current,
        originalLinear,
        duckedLinear,
        cfg.duckFadeMs
      );

      // 2. Optional reception chime
      if (cfg.chimeEnabled) {
        setDuckingPhase('chime');
        await audioEngine.playReceptionChime(cfg.chimeVolumePct);
      }

      // 3. Play library MP3, uploaded audio, or speak pt-BR TTS
      setDuckingPhase('speaking');
      if (announcement.sourceType === 'library' && announcement.libraryAudioUrl) {
        await audioEngine.playAudioUrl(announcement.libraryAudioUrl);
      } else if (announcement.sourceType === 'file' && announcement.audioFileId) {
        await audioEngine.playUploadedAudio(announcement.audioFileId);
      } else {
        await audioEngine.speakAnnouncement({
          text: announcement.ttsText,
          voiceURI: announcement.ttsVoiceURI,
          rate: announcement.ttsRate,
          pitch: announcement.ttsPitch,
        });
      }

      appendLog({
        announcementId: announcement.id,
        title: announcement.title,
        triggeredAt: triggeredTime,
        triggerMode: mode,
        sourceType: announcement.sourceType,
        status: 'completed',
      });
    } catch (err) {
      appendLog({
        announcementId: announcement.id,
        title: announcement.title,
        triggeredAt: triggeredTime,
        triggerMode: mode,
        sourceType: announcement.sourceType,
        status: 'error',
        detail: (err as Error).message,
      });
    } finally {
      // 4. Smoothly restore music back to master level
      setDuckingPhase('restoring');
      const restoreTarget = settingsRef.current.masterVolumePct;
      const restoreLinear = restoreTarget / 100;
      setEffectiveVolumePct(restoreTarget);
      audioEngine.rampDemoVolume(restoreLinear, cfg.duckFadeMs + 150);
      await rampSpotifyVolume(
        spotifyPlayerRef.current,
        duckedLinear,
        restoreLinear,
        cfg.duckFadeMs + 150
      );

      setDuckingPhase('idle');
      setActiveAnnouncement(null);
      processingRef.current = false;

      if (queueRef.current.length > 0) {
        void processQueue();
      }
    }
  }, [appendLog, setAnnouncements]);

  const triggerAnnouncement = useCallback(
    (announcement: Announcement, mode: 'auto' | 'manual' = 'manual') => {
      // Avoid duplicate queued copies of the same announcement
      const alreadyQueued = queueRef.current.some(
        (q) => q.announcement.id === announcement.id
      );
      if (alreadyQueued) return;
      queueRef.current.push({ announcement, mode });
      void processQueue();
    },
    [processQueue]
  );

  const stopActiveAnnouncement = useCallback(() => {
    queueRef.current = [];
    audioEngine.stopActiveAnnouncementAudio();
  }, []);

  // 1-second precision clock + automatic announcement scheduler
  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);

      if (settingsRef.current.globalPaused) return;

      for (const item of announcementsRef.current) {
        if (shouldTriggerNow(item, currentNow)) {
          triggerAnnouncement(item, 'auto');
        }
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [triggerAnnouncement]);

  // Compute next upcoming announcement & countdown
  const nextScheduled = useMemo(() => {
    if (settings.globalPaused) return null;
    let earliest: { announcement: Announcement; triggerAt: number } | null = null;
    for (const item of announcements) {
      const ts = getNextTriggerTimestamp(item, nowMs);
      if (ts === null) continue;
      if (!earliest || ts < earliest.triggerAt) {
        earliest = { announcement: item, triggerAt: ts };
      }
    }
    return earliest;
  }, [announcements, nowMs, settings.globalPaused]);

  // Player controls unified across Demo & Spotify
  const currentTrack: PlayerTrack = useMemo(() => {
    if (!settings.demoMode && spotifyState?.track_window?.current_track) {
      const t = spotifyState.track_window.current_track;
      return {
        id: t.id,
        title: t.name,
        artist: t.artists.map((a) => a.name).join(', '),
        album: t.album.name,
        durationMs: t.duration_ms,
        coverUrl: t.album.images[0]?.url || DEMO_TRACKS[0].coverUrl,
      };
    }
    return DEMO_TRACKS[demoTrackIdx] ?? DEMO_TRACKS[0];
  }, [settings.demoMode, spotifyState, demoTrackIdx]);

  const isMusicPlaying = settings.demoMode
    ? demoPlaying
    : Boolean(spotifyState && !spotifyState.paused);

  const trackPositionMs = settings.demoMode
    ? demoPositionMs
    : spotifyState?.position ?? 0;

  const togglePlayPause = useCallback(async () => {
    if (settings.demoMode) {
      setDemoPlaying((p) => !p);
      return;
    }
    if (spotifyPlayerRef.current) {
      await spotifyPlayerRef.current.activateElement();
      await spotifyPlayerRef.current.togglePlay();
    }
  }, [settings.demoMode]);

  const nextTrack = useCallback(async () => {
    if (settings.demoMode) {
      setDemoTrackIdx((idx) => (idx + 1) % DEMO_TRACKS.length);
      setDemoPositionMs(0);
      return;
    }
    if (spotifyPlayerRef.current) {
      await spotifyPlayerRef.current.nextTrack();
    }
  }, [settings.demoMode]);

  const prevTrack = useCallback(async () => {
    if (settings.demoMode) {
      setDemoTrackIdx((idx) => (idx - 1 + DEMO_TRACKS.length) % DEMO_TRACKS.length);
      setDemoPositionMs(0);
      return;
    }
    if (spotifyPlayerRef.current) {
      await spotifyPlayerRef.current.previousTrack();
    }
  }, [settings.demoMode]);

  const seekTrack = useCallback(
    async (positionMs: number) => {
      if (settings.demoMode) {
        setDemoPositionMs(positionMs);
        return;
      }
      if (spotifyPlayerRef.current) {
        await spotifyPlayerRef.current.seek(positionMs);
      }
    },
    [settings.demoMode]
  );

  // Announcement CRUD
  const saveAnnouncement = useCallback(
    (payload: Omit<Announcement, 'id' | 'createdAt'> & { id?: string }) => {
      if (payload.id) {
        setAnnouncements((prev) =>
          prev.map((a) =>
            a.id === payload.id
              ? {
                  ...a,
                  ...payload,
                  id: a.id,
                  createdAt: a.createdAt,
                }
              : a
          )
        );
      } else {
        const newItem: Announcement = {
          ...payload,
          id: `ann-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          createdAt: Date.now(),
        };
        setAnnouncements((prev) => [newItem, ...prev]);
      }
    },
    [setAnnouncements]
  );

  const deleteAnnouncement = useCallback(
    (id: string) => {
      const target = announcementsRef.current.find((a) => a.id === id);
      if (target?.audioFileId) {
        void deleteAudioFile(target.audioFileId).catch(() => undefined);
      }
      setAnnouncements((prev) => prev.filter((a) => a.id !== id));
    },
    [setAnnouncements]
  );

  const toggleAnnouncementEnabled = useCallback(
    (id: string) => {
      setAnnouncements((prev) =>
        prev.map((a) =>
          a.id === id
            ? {
                ...a,
                enabled: !a.enabled,
                // Reset interval anchor cleanly when re-enabling
                lastTriggeredAt: !a.enabled ? Date.now() : a.lastTriggeredAt,
              }
            : a
        )
      );
    },
    [setAnnouncements]
  );

  const connectSpotify = useCallback(
    async (clientId: string) => {
      setSpotifyConfig((prev) => ({ ...prev, clientId: clientId.trim() }));
      await startSpotifyPkceAuth(clientId.trim(), getDefaultRedirectUri());
    },
    [setSpotifyConfig]
  );

  const disconnectSpotify = useCallback(() => {
    if (spotifyPlayerRef.current) {
      spotifyPlayerRef.current.disconnect();
      spotifyPlayerRef.current = null;
    }
    setSpotifyConfig((prev) => ({
      ...prev,
      accessToken: '',
      refreshToken: '',
      expiresAt: 0,
    }));
    setSpotifyStatus('disconnected');
    setSpotifyDeviceId(null);
    setSpotifyState(null);
    setSettings((prev) => ({ ...prev, demoMode: true }));
  }, [setSpotifyConfig, setSettings]);

  const todayLogs = useMemo(() => {
    const todayStr = new Date(nowMs).toDateString();
    return logs.filter((l) => new Date(l.triggeredAt).toDateString() === todayStr);
  }, [logs, nowMs]);

  const clearTodayLogs = useCallback(() => {
    setLogs([]);
  }, [setLogs]);

  return {
    nowMs,
    announcements,
    settings,
    setSettings,
    todayLogs,
    clearTodayLogs,
    availableVoices,
    nextScheduled,
    // Ducking status
    activeAnnouncement,
    duckingPhase,
    effectiveVolumePct,
    triggerAnnouncement,
    stopActiveAnnouncement,
    // Player
    currentTrack,
    isMusicPlaying,
    trackPositionMs,
    togglePlayPause,
    nextTrack,
    prevTrack,
    seekTrack,
    // Spotify
    spotifyConfig,
    setSpotifyConfig,
    spotifyStatus,
    spotifyError,
    spotifyDeviceId,
    connectSpotify,
    disconnectSpotify,
    // CRUD
    saveAnnouncement,
    deleteAnnouncement,
    toggleAnnouncementEnabled,
  };
}
