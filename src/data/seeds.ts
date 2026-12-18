import { Announcement, AudioSettings, PlayerTrack } from '../types/audio';

export const STORAGE_KEYS = {
  ANNOUNCEMENTS: 'i9fit_bangu_announcements_v1',
  SETTINGS: 'i9fit_bangu_settings_v1',
  LOGS: 'i9fit_bangu_logs_v1',
  SPOTIFY: 'i9fit_bangu_spotify_v1',
} as const;

export const DEFAULT_SETTINGS: AudioSettings = {
  duckingVolumePct: 15,
  duckFadeMs: 450,
  chimeEnabled: true,
  chimeVolumePct: 65,
  masterVolumePct: 75,
  globalPaused: false,
  demoMode: true,
};

export function createSeedAnnouncements(now: number = Date.now()): Announcement[] {
  return [
    {
      id: 'seed-guardar-pesos',
      title: 'Guardar os pesos',
      enabled: true,
      scheduleType: 'interval',
      intervalMinutes: 45,
      fixedTime: '09:00',
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      sourceType: 'tts',
      ttsText:
        'Atenção, alunos i9FIT Bangu! Ao finalizar sua série, lembre-se de guardar os halteres e anilhas no lugar correto. A organização do espaço garante um treino melhor e mais seguro para todos.',
      ttsVoiceURI: '',
      ttsRate: 1.0,
      ttsPitch: 1.0,
      createdAt: now,
    },
    {
      id: 'seed-desmontar-maquinas',
      title: 'Desmontar as máquinas',
      enabled: true,
      scheduleType: 'interval',
      intervalMinutes: 60,
      fixedTime: '12:00',
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      sourceType: 'tts',
      ttsText:
        'Aviso i9FIT Bangu: ao terminar seu exercício em aparelhos com anilhas, lembre-se de retirar os pesos e deixar a máquina pronta para o próximo aluno. Obrigado pela colaboração!',
      ttsVoiceURI: '',
      ttsRate: 1.0,
      ttsPitch: 1.0,
      createdAt: now,
    },
    {
      id: 'seed-acessorios',
      title: 'Organizar acessórios',
      enabled: true,
      scheduleType: 'interval',
      intervalMinutes: 90,
      fixedTime: '18:00',
      daysOfWeek: [1, 2, 3, 4, 5, 6],
      sourceType: 'tts',
      ttsText:
        'Pessoal, após utilizar barras, colchonetes, elásticos, puxadores ou cordas, devolva os acessórios aos seus respectivos suportes. Contamos com você!',
      ttsVoiceURI: '',
      ttsRate: 1.0,
      ttsPitch: 1.0,
      createdAt: now,
    },
  ];
}

export const DEMO_TRACKS: PlayerTrack[] = [
  {
    id: 'demo-1',
    title: 'Power Warmup Session',
    artist: 'i9FIT Sound Lab',
    album: 'Treino Funcional & Musculação',
    durationMs: 214000,
    coverUrl: '/src/assets/images/album_power_warmup_1797597905367.jpg',
    bpm: 118,
  },
  {
    id: 'demo-2',
    title: 'Bangu Cardio Flow',
    artist: 'i9FIT Sound Lab',
    album: 'Alta Intensidade Mix',
    durationMs: 196000,
    coverUrl: '/src/assets/images/album_cardio_flow_1797597905520.jpg',
    bpm: 124,
  },
  {
    id: 'demo-3',
    title: 'Heavy Iron Groove',
    artist: 'i9FIT Sound Lab',
    album: 'Área de Peso Livre',
    durationMs: 238000,
    coverUrl: '/src/assets/images/album_heavy_iron_1797597905799.jpg',
    bpm: 112,
  },
];

export const WEEKDAY_LABELS: { index: 0 | 1 | 2 | 3 | 4 | 5 | 6; short: string; full: string }[] = [
  { index: 0, short: 'Dom', full: 'Domingo' },
  { index: 1, short: 'Seg', full: 'Segunda-feira' },
  { index: 2, short: 'Ter', full: 'Terça-feira' },
  { index: 3, short: 'Qua', full: 'Quarta-feira' },
  { index: 4, short: 'Qui', full: 'Quinta-feira' },
  { index: 5, short: 'Sex', full: 'Sexta-feira' },
  { index: 6, short: 'Sáb', full: 'Sábado' },
];
