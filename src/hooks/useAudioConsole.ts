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
  fetchActivePlaybackState,
  getDefaultRedirectUri,
  handleSpotifyRedirectCallback,
  loadSpotifyWebPlaybackSdk,
  nextTrackWebApi,
  pauseSpotifyWebApi,
  previousTrackWebApi,
  rampSpotifyVolume,
  refreshSpotifyAccessToken,
  resumeSpotifyWebApi,
  seekTrackWebApi,
  setSpotifyWebApiVolume,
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

  // Audio ducking & standby queue state
  const [activeAnnouncement, setActiveAnnouncement] = useState<Announcement | null>(null);
  const [queuedAnnouncements, setQueuedAnnouncements] = useState<Announcement[]>([]);
  const [duckingPhase, setDuckingPhase] = useState<DuckingPhase>('idle');
  const [effectiveVolumePct, setEffectiveVolumePct] = useState<number>(settings.masterVolumePct);
  const queueRef = useRef<QueuedAnnouncement[]>([]);
  const activeAnnouncementRef = useRef<Announcement | null>(null);
  const processingRef = useRef<boolean>(false);
  const abortedRef = useRef<boolean>(false);

  // Keep refs updated for async ducking pipeline & scheduler
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const announcementsRef = useRef(announcements);
  announcementsRef.current = announcements;
  const spotifyConfigRef = useRef(spotifyConfig);
  spotifyConfigRef.current = spotifyConfig;
  const spotifyDeviceIdRef = useRef<string | null>(spotifyDeviceId);
  spotifyDeviceIdRef.current = spotifyDeviceId;
  const demoPlayingRef = useRef<boolean>(demoPlaying);
  demoPlayingRef.current = demoPlaying;
  const refreshPromiseRef = useRef<Promise<string> | null>(null);
  const pausedForAnnouncementRef = useRef<{
    spotify: boolean;
    demo: boolean;
    usedWebApi: boolean;
    apiDeviceId: string | null;
  }>({
    spotify: false,
    demo: false,
    usedWebApi: false,
    apiDeviceId: null,
  });

  const getValidAccessToken = useCallback(async (): Promise<string> => {
    const cfg = spotifyConfigRef.current;
    if (!cfg.accessToken) return '';
    if (cfg.expiresAt > Date.now() + 10_000) {
      return cfg.accessToken;
    }
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }
    const promise = (async () => {
      const refreshed = await refreshSpotifyAccessToken(cfg);
      spotifyConfigRef.current = refreshed;
      setSpotifyConfig(refreshed);
      return refreshed.accessToken;
    })();
    refreshPromiseRef.current = promise;
    try {
      return await promise;
    } finally {
      refreshPromiseRef.current = null;
    }
  }, [setSpotifyConfig]);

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

  const hasSpotifySession = Boolean(spotifyConfig.accessToken);

  // Initialize Spotify Web Playback SDK when connected and not in demo mode.
  // Depends on `hasSpotifySession` (boolean) instead of `accessToken` string so
  // refreshing the token every hour NEVER destroys and recreates the player.
  useEffect(() => {
    if (settings.demoMode || !hasSpotifySession) {
      if (spotifyPlayerRef.current) {
        spotifyPlayerRef.current.disconnect();
        spotifyPlayerRef.current = null;
      }
      spotifyDeviceIdRef.current = null;
      setSpotifyDeviceId(null);
      setSpotifyStatus('disconnected');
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
            try {
              const token = await getValidAccessToken();
              if (token) cb(token);
            } catch (err) {
              if (!cancelled) {
                setSpotifyError((err as Error).message);
                setSpotifyStatus('error');
              }
            }
          },
        });

        player.addListener('ready', async (data) => {
          if (cancelled) return;
          const { device_id } = data as { device_id: string };
          spotifyDeviceIdRef.current = device_id;
          setSpotifyDeviceId(device_id);
          setSpotifyStatus('ready');
          try {
            const token = await getValidAccessToken();
            if (token) {
              await transferPlaybackToDevice(token, device_id);
            }
          } catch {
            // Device transfer is best-effort
          }
        });

        player.addListener('not_ready', () => {
          if (cancelled) return;
          spotifyDeviceIdRef.current = null;
          setSpotifyDeviceId(null);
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

        player.addListener('playback_error', (data) => {
          if (cancelled) return;
          const { message } = data as { message: string };
          setSpotifyError(`Erro de reprodução Spotify: ${message}`);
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
  }, [settings.demoMode, hasSpotifySession, getValidAccessToken]);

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

  const BROADCAST_LOCK_KEY = 'i9fit_bangu_broadcast_lock_v1';
  const TAB_ID_REF = useRef<string>(`tab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const syncQueueState = useCallback(() => {
    setQueuedAnnouncements(queueRef.current.map((q) => q.announcement));
  }, []);

  const acquireCrossTabLock = useCallback((): boolean => {
    try {
      const raw = window.localStorage.getItem(BROADCAST_LOCK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { owner: string; expiresAt: number };
        if (parsed.owner !== TAB_ID_REF.current && parsed.expiresAt > Date.now()) {
          return false;
        }
      }
      window.localStorage.setItem(
        BROADCAST_LOCK_KEY,
        JSON.stringify({
          owner: TAB_ID_REF.current,
          expiresAt: Date.now() + 90_000,
        })
      );
      return true;
    } catch {
      return true;
    }
  }, []);

  const renewCrossTabLock = useCallback(() => {
    try {
      window.localStorage.setItem(
        BROADCAST_LOCK_KEY,
        JSON.stringify({
          owner: TAB_ID_REF.current,
          expiresAt: Date.now() + 90_000,
        })
      );
    } catch {
      // ignore storage errors
    }
  }, []);

  const releaseCrossTabLock = useCallback(() => {
    try {
      const raw = window.localStorage.getItem(BROADCAST_LOCK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { owner: string };
        if (parsed.owner !== TAB_ID_REF.current) return;
      }
      window.localStorage.removeItem(BROADCAST_LOCK_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  /**
   * Core sequential Audio Ducking & Standby Queue pipeline.
   * Ducks/pauses music ONCE at the start of the batch, plays every queued
   * announcement strictly one after another with a short gap, and restores
   * music only once after the entire standby queue is empty.
   */
  const processQueue = useCallback(async () => {
    if (processingRef.current) return;
    if (queueRef.current.length === 0) return;

    // Cross-tab guard: if another open reception tab is currently speaking,
    // stay in standby and wait until it finishes before starting our queue.
    if (!acquireCrossTabLock()) {
      window.setTimeout(() => {
        if (!processingRef.current && queueRef.current.length > 0) {
          void processQueue();
        }
      }, 1000);
      return;
    }

    processingRef.current = true;
    abortedRef.current = false;

    const cfg = settingsRef.current;
    const originalMaster = cfg.masterVolumePct;
    const shouldPauseMusic = Boolean(
      cfg.pauseMusicDuringAnnouncement || cfg.duckingVolumePct === 0
    );
    const duckedPct = shouldPauseMusic
      ? 0
      : Math.round((originalMaster * cfg.duckingVolumePct) / 100);
    const originalLinear = originalMaster / 100;
    const duckedLinear = shouldPauseMusic
      ? 0
      : Math.max(0.01, (originalMaster * cfg.duckingVolumePct) / 10000);

    pausedForAnnouncementRef.current = {
      spotify: false,
      demo: false,
      usedWebApi: false,
      apiDeviceId: null,
    };
    let usedSpotifyWebApiVolume = false;
    let spotifyApiOriginalVolumePct = originalMaster;
    let spotifyApiDeviceId: string | null = null;
    let musicDuckingApplied = false;

    const lockHeartbeat = window.setInterval(renewCrossTabLock, 15_000);

    try {
      while (queueRef.current.length > 0 && !abortedRef.current) {
        const nextItem = queueRef.current.shift()!;
        syncQueueState();

        const { announcement, mode } = nextItem;
        activeAnnouncementRef.current = announcement;
        setActiveAnnouncement(announcement);

        // Update lastTriggeredAt immediately so scheduler won't re-fire it
        const triggeredTime = Date.now();
        setAnnouncements((prev) =>
          prev.map((item) =>
            item.id === announcement.id ? { ...item, lastTriggeredAt: triggeredTime } : item
          )
        );

        // 1. Duck or pause music ONLY ONCE for the entire standby sequence
        if (!musicDuckingApplied) {
          musicDuckingApplied = true;
          setDuckingPhase('ducking_down');
          setEffectiveVolumePct(duckedPct);
          audioEngine.rampDemoVolume(duckedLinear, cfg.duckFadeMs);

          if (cfg.demoMode) {
            if (shouldPauseMusic && demoPlayingRef.current) {
              pausedForAnnouncementRef.current.demo = true;
              setDemoPlaying(false);
              audioEngine.stopDemoMusic();
            }
          } else {
            const player = spotifyPlayerRef.current;
            const token = await getValidAccessToken().catch(() => '');
            const sdkState = player ? await player.getCurrentState().catch(() => null) : null;

            if (sdkState) {
              await rampSpotifyVolume(player, originalLinear, duckedLinear, cfg.duckFadeMs);

              if (shouldPauseMusic && !sdkState.paused) {
                pausedForAnnouncementRef.current.spotify = true;
                try {
                  await player!.pause();
                } catch {
                  if (token) {
                    await pauseSpotifyWebApi(token, spotifyDeviceIdRef.current);
                    pausedForAnnouncementRef.current.usedWebApi = true;
                    pausedForAnnouncementRef.current.apiDeviceId = spotifyDeviceIdRef.current;
                  }
                }
              }
            } else if (token) {
              const apiState = await fetchActivePlaybackState(token).catch(() => null);
              if (apiState?.is_playing) {
                spotifyApiDeviceId = apiState.device?.id ?? null;
                if (typeof apiState.device?.volume_percent === 'number') {
                  spotifyApiOriginalVolumePct = apiState.device.volume_percent;
                }
                if (shouldPauseMusic) {
                  const paused = await pauseSpotifyWebApi(token, spotifyApiDeviceId);
                  if (paused) {
                    pausedForAnnouncementRef.current.spotify = true;
                    pausedForAnnouncementRef.current.usedWebApi = true;
                    pausedForAnnouncementRef.current.apiDeviceId = spotifyApiDeviceId;
                  }
                } else {
                  const targetApiVol = Math.round(
                    (spotifyApiOriginalVolumePct * cfg.duckingVolumePct) / 100
                  );
                  usedSpotifyWebApiVolume = await setSpotifyWebApiVolume(
                    token,
                    targetApiVol,
                    spotifyApiDeviceId
                  );
                }
              }
            } else if (player) {
              await rampSpotifyVolume(player, originalLinear, duckedLinear, cfg.duckFadeMs);
              if (shouldPauseMusic) {
                await player.pause().catch(() => undefined);
              }
            }
          }
        }

        if (abortedRef.current) break;

        try {
          // 2. Optional reception chime before each announcement
          if (settingsRef.current.chimeEnabled) {
            setDuckingPhase('chime');
            await audioEngine.playReceptionChime(settingsRef.current.chimeVolumePct);
          }

          if (abortedRef.current) break;

          // 3. Play library MP3, uploaded audio, or speak pt-BR TTS
          audioEngine.markPreviewAudio(false);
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
        }

        // Clean breathing gap before playing the next standby announcement
        if (queueRef.current.length > 0 && !abortedRef.current) {
          await new Promise<void>((resolve) => window.setTimeout(resolve, 1200));
        }
      }
    } finally {
      window.clearInterval(lockHeartbeat);

      // 4. Smoothly restore music back to master level (and resume if we paused it)
      setDuckingPhase('restoring');
      const restoreTarget = settingsRef.current.masterVolumePct;
      const restoreLinear = restoreTarget / 100;
      setEffectiveVolumePct(restoreTarget);

      if (pausedForAnnouncementRef.current.demo && settingsRef.current.demoMode) {
        setDemoPlaying(true);
      }
      audioEngine.rampDemoVolume(restoreLinear, cfg.duckFadeMs + 150);

      if (!settingsRef.current.demoMode) {
        const player = spotifyPlayerRef.current;
        if (pausedForAnnouncementRef.current.spotify) {
          if (pausedForAnnouncementRef.current.usedWebApi) {
            const token = await getValidAccessToken().catch(() => '');
            if (token) {
              await resumeSpotifyWebApi(
                token,
                pausedForAnnouncementRef.current.apiDeviceId
              ).catch(() => undefined);
            }
          } else if (player) {
            await player.resume().catch(async () => {
              const token = await getValidAccessToken().catch(() => '');
              if (token) {
                await resumeSpotifyWebApi(token, spotifyDeviceIdRef.current).catch(() => undefined);
              }
            });
          }
        }

        if (usedSpotifyWebApiVolume) {
          const token = await getValidAccessToken().catch(() => '');
          if (token) {
            await setSpotifyWebApiVolume(
              token,
              spotifyApiOriginalVolumePct,
              spotifyApiDeviceId
            ).catch(() => undefined);
          }
        } else {
          await rampSpotifyVolume(
            player,
            duckedLinear,
            restoreLinear,
            cfg.duckFadeMs + 150
          );
        }
      }

      pausedForAnnouncementRef.current = {
        spotify: false,
        demo: false,
        usedWebApi: false,
        apiDeviceId: null,
      };
      activeAnnouncementRef.current = null;
      setActiveAnnouncement(null);
      setDuckingPhase('idle');
      processingRef.current = false;
      abortedRef.current = false;
      syncQueueState();
      releaseCrossTabLock();

      // Safety check: if a new announcement arrived right during restoration
      if (queueRef.current.length > 0) {
        void processQueue();
      }
    }
  }, [
    acquireCrossTabLock,
    renewCrossTabLock,
    releaseCrossTabLock,
    syncQueueState,
    appendLog,
    setAnnouncements,
    getValidAccessToken,
  ]);

  const triggerAnnouncement = useCallback(
    (announcement: Announcement, mode: 'auto' | 'manual' = 'manual') => {
      // Never queue the same announcement that is already playing or already in standby
      const isPlayingSame = activeAnnouncementRef.current?.id === announcement.id;
      const alreadyQueued = queueRef.current.some(
        (q) => q.announcement.id === announcement.id
      );
      if (isPlayingSame || alreadyQueued) return;

      queueRef.current.push({ announcement, mode });
      syncQueueState();
      void processQueue();
    },
    [processQueue, syncQueueState]
  );

  const stopActiveAnnouncement = useCallback(() => {
    abortedRef.current = true;
    queueRef.current = [];
    syncQueueState();
    audioEngine.stopActiveAnnouncementAudio();
  }, [syncQueueState]);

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

    const player = spotifyPlayerRef.current;
    const token = await getValidAccessToken().catch(() => '');

    try {
      if (player) {
        await player.activateElement().catch(() => undefined);
        const liveState = await player.getCurrentState().catch(() => null);
        if (liveState) {
          if (!liveState.paused) {
            await player.pause();
            setSpotifyState((prev) => (prev ? { ...prev, paused: true } : prev));
          } else {
            await player.resume();
            setSpotifyState((prev) => (prev ? { ...prev, paused: false } : prev));
          }
          setSpotifyError(null);
          return;
        }
      }

      // Fallback via Spotify Web API when SDK is not the active device
      if (token) {
        const apiState = await fetchActivePlaybackState(token).catch(() => null);
        if (apiState?.is_playing) {
          const ok = await pauseSpotifyWebApi(token, apiState.device?.id ?? null);
          if (ok) {
            setSpotifyState((prev) => (prev ? { ...prev, paused: true } : prev));
            setSpotifyError(null);
            return;
          }
        } else {
          const ok = await resumeSpotifyWebApi(token, spotifyDeviceIdRef.current);
          if (ok) {
            setSpotifyState((prev) => (prev ? { ...prev, paused: false } : prev));
            setSpotifyError(null);
            return;
          }
        }
      }

      setSpotifyError('Nenhum dispositivo Spotify ativo encontrado. Dê Play uma vez no Spotify.');
    } catch {
      if (token) {
        const apiState = await fetchActivePlaybackState(token).catch(() => null);
        if (apiState?.is_playing) {
          await pauseSpotifyWebApi(token, apiState.device?.id ?? null);
        } else {
          await resumeSpotifyWebApi(token, spotifyDeviceIdRef.current);
        }
      }
    }
  }, [settings.demoMode, getValidAccessToken]);

  const nextTrack = useCallback(async () => {
    if (settings.demoMode) {
      setDemoTrackIdx((idx) => (idx + 1) % DEMO_TRACKS.length);
      setDemoPositionMs(0);
      return;
    }
    const player = spotifyPlayerRef.current;
    const liveState = player ? await player.getCurrentState().catch(() => null) : null;
    if (player && liveState) {
      await player.nextTrack().catch(() => undefined);
      return;
    }
    const token = await getValidAccessToken().catch(() => '');
    if (token) {
      await nextTrackWebApi(token);
    }
  }, [settings.demoMode, getValidAccessToken]);

  const prevTrack = useCallback(async () => {
    if (settings.demoMode) {
      setDemoTrackIdx((idx) => (idx - 1 + DEMO_TRACKS.length) % DEMO_TRACKS.length);
      setDemoPositionMs(0);
      return;
    }
    const player = spotifyPlayerRef.current;
    const liveState = player ? await player.getCurrentState().catch(() => null) : null;
    if (player && liveState) {
      await player.previousTrack().catch(() => undefined);
      return;
    }
    const token = await getValidAccessToken().catch(() => '');
    if (token) {
      await previousTrackWebApi(token);
    }
  }, [settings.demoMode, getValidAccessToken]);

  const seekTrack = useCallback(
    async (positionMs: number) => {
      if (settings.demoMode) {
        setDemoPositionMs(positionMs);
        return;
      }
      const player = spotifyPlayerRef.current;
      const liveState = player ? await player.getCurrentState().catch(() => null) : null;
      if (player && liveState) {
        await player.seek(positionMs).catch(() => undefined);
        return;
      }
      const token = await getValidAccessToken().catch(() => '');
      if (token) {
        await seekTrackWebApi(token, positionMs);
      }
    },
    [settings.demoMode, getValidAccessToken]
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
    // Ducking & standby queue status
    activeAnnouncement,
    queuedAnnouncements,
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
