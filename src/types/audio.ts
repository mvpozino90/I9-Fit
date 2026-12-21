export type ScheduleType = 'interval' | 'fixed';

export type AudioSourceType = 'tts' | 'file' | 'library';

export type WeekdayIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Dom, 1 = Seg ... 6 = Sab

export interface LibraryAudioItem {
  id: string;
  title: string;
  category: string;
  voiceLabel: 'Voz Masculina' | 'Voz Feminina';
  url: string;
  transcript: string;
}

export interface Announcement {
  id: string;
  title: string;
  enabled: boolean;
  scheduleType: ScheduleType;
  /** Interval in minutes (used when scheduleType === 'interval') */
  intervalMinutes: number;
  /** Fixed time in HH:MM 24h format (used when scheduleType === 'fixed') */
  fixedTime: string;
  /** Active days of week (0-6) for fixed time schedules */
  daysOfWeek: WeekdayIndex[];
  sourceType: AudioSourceType;
  /** Text to speak when sourceType === 'tts' */
  ttsText: string;
  /** Preferred SpeechSynthesisVoice voiceURI */
  ttsVoiceURI: string;
  /** Speech rate (0.7 to 1.4) */
  ttsRate: number;
  /** Speech pitch (0.7 to 1.4) */
  ttsPitch: number;
  /** IndexedDB file ID when sourceType === 'file' */
  audioFileId?: string;
  /** Built-in library MP3 URL when sourceType === 'library' */
  libraryAudioUrl?: string;
  /** Original filename or library title for display */
  audioFileName?: string;
  /** Timestamp (ms) of last automated or manual trigger */
  lastTriggeredAt?: number;
  /** Timestamp (ms) when interval timer was anchored/created */
  createdAt: number;
}

export interface AudioSettings {
  /** Target music volume percentage during ducking (e.g. 15 = 15% of current master volume) */
  duckingVolumePct: number;
  /** Pause music completely during announcements and resume afterwards */
  pauseMusicDuringAnnouncement?: boolean;
  /** Smooth fade duration in ms */
  duckFadeMs: number;
  /** Play reception chime before announcements */
  chimeEnabled: boolean;
  /** Chime volume (0 to 100) */
  chimeVolumePct: number;
  /** Master music volume (0 to 100) */
  masterVolumePct: number;
  /** Global pause for all automatic announcements */
  globalPaused: boolean;
  /** Use demo ambient player instead of Spotify */
  demoMode: boolean;
}

export interface AnnouncementLog {
  id: string;
  announcementId: string;
  title: string;
  triggeredAt: number;
  triggerMode: 'auto' | 'manual';
  sourceType: AudioSourceType;
  status: 'completed' | 'error';
  detail?: string;
}

export interface PlayerTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  coverUrl: string;
  bpm?: number;
}

export interface SpotifyConfig {
  clientId: string;
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

export type SpotifyConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'ready'
  | 'error';
