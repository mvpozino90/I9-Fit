import { SpotifyConfig } from '../types/audio';

const SPOTIFY_SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-read-playback-state',
  'user-modify-playback-state',
].join(' ');

const PKCE_VERIFIER_KEY = 'i9fit_spotify_pkce_verifier';
const PKCE_CLIENT_ID_KEY = 'i9fit_spotify_pkce_client_id';
const PKCE_REDIRECT_KEY = 'i9fit_spotify_pkce_redirect';

export interface SpotifyPlayerInstance {
  connect: () => Promise<boolean>;
  disconnect: () => void;
  addListener: (event: string, cb: (data: unknown) => void) => boolean;
  removeListener: (event: string) => boolean;
  getCurrentState: () => Promise<SpotifyPlaybackState | null>;
  setName: (name: string) => Promise<void>;
  getVolume: () => Promise<number>;
  setVolume: (volume: number) => Promise<void>;
  pause: () => Promise<void>;
  resume: () => Promise<void>;
  togglePlay: () => Promise<void>;
  seek: (positionMs: number) => Promise<void>;
  previousTrack: () => Promise<void>;
  nextTrack: () => Promise<void>;
  activateElement: () => Promise<void>;
}

export interface SpotifyPlaybackState {
  paused: boolean;
  position: number;
  duration: number;
  track_window: {
    current_track: {
      id: string;
      name: string;
      duration_ms: number;
      artists: { name: string }[];
      album: {
        name: string;
        images: { url: string }[];
      };
    };
  };
}

declare global {
  interface Window {
    onSpotifyWebPlaybackSDKReady?: () => void;
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifyPlayerInstance;
    };
  }
}

export function getDefaultRedirectUri(): string {
  return `${window.location.origin}${window.location.pathname}`.replace(/\/+$/, '') || window.location.origin;
}

function generateRandomString(length: number): string {
  const possible = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  const values = window.crypto.getRandomValues(new Uint8Array(length));
  return Array.from(values)
    .map((x) => possible[x % possible.length])
    .join('');
}

async function sha256(plain: string): Promise<ArrayBuffer> {
  const encoder = new TextEncoder();
  const data = encoder.encode(plain);
  return window.crypto.subtle.digest('SHA-256', data);
}

function base64UrlEncode(input: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(input)))
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export async function startSpotifyPkceAuth(clientId: string, redirectUri: string): Promise<void> {
  const cleanClientId = clientId.trim();
  if (!cleanClientId) {
    throw new Error('Informe o Client ID do Spotify antes de conectar.');
  }

  const codeVerifier = generateRandomString(64);
  const hashed = await sha256(codeVerifier);
  const codeChallenge = base64UrlEncode(hashed);

  localStorage.setItem(PKCE_VERIFIER_KEY, codeVerifier);
  localStorage.setItem(PKCE_CLIENT_ID_KEY, cleanClientId);
  localStorage.setItem(PKCE_REDIRECT_KEY, redirectUri);

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: cleanClientId,
    scope: SPOTIFY_SCOPES,
    code_challenge_method: 'S256',
    code_challenge: codeChallenge,
    redirect_uri: redirectUri,
  });

  window.location.assign(`https://accounts.spotify.com/authorize?${params.toString()}`);
}

export async function handleSpotifyRedirectCallback(): Promise<SpotifyConfig | null> {
  const url = new URL(window.location.href);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');

  if (error) {
    url.searchParams.delete('error');
    window.history.replaceState({}, document.title, url.toString());
    throw new Error(`Autorização do Spotify recusada: ${error}`);
  }

  if (!code) return null;

  const codeVerifier = localStorage.getItem(PKCE_VERIFIER_KEY);
  const clientId = localStorage.getItem(PKCE_CLIENT_ID_KEY);
  const redirectUri = localStorage.getItem(PKCE_REDIRECT_KEY) || getDefaultRedirectUri();

  // Clean query params immediately
  url.searchParams.delete('code');
  url.searchParams.delete('state');
  window.history.replaceState({}, document.title, url.toString());

  if (!codeVerifier || !clientId) {
    throw new Error('Sessão PKCE expirada. Clique em Conectar Spotify novamente.');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
  });

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Falha ao trocar código Spotify (${response.status}): ${text}`);
  }

  const data = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  localStorage.removeItem(PKCE_VERIFIER_KEY);

  return {
    clientId,
    accessToken: data.access_token,
    refreshToken: data.refresh_token || '',
    expiresAt: Date.now() + data.expires_in * 1000 - 60_000,
  };
}

export async function refreshSpotifyAccessToken(config: SpotifyConfig): Promise<SpotifyConfig> {
  if (!config.refreshToken || !config.clientId) {
    throw new Error('Refresh token indisponível. Reconecte sua conta Spotify.');
  }

  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: config.refreshToken,
    client_id: config.clientId,
  });

  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!response.ok) {
    throw new Error('Sessão Spotify expirada. Reconecte sua conta.');
  }

  const data = (await response.json()) as {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  };

  return {
    clientId: config.clientId,
    accessToken: data.access_token,
    refreshToken: data.refresh_token || config.refreshToken,
    expiresAt: Date.now() + data.expires_in * 1000 - 60_000,
  };
}

let sdkLoadPromise: Promise<void> | null = null;

export function loadSpotifyWebPlaybackSdk(): Promise<void> {
  if (window.Spotify?.Player) {
    return Promise.resolve();
  }
  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById('spotify-player-sdk');
    if (!existing) {
      const script = document.createElement('script');
      script.id = 'spotify-player-sdk';
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      script.onerror = () => reject(new Error('Falha ao carregar Spotify Web Playback SDK.'));
      document.body.appendChild(script);
    }

    const prevCallback = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      if (prevCallback) prevCallback();
      resolve();
    };
  });

  return sdkLoadPromise;
}

export async function transferPlaybackToDevice(accessToken: string, deviceId: string): Promise<void> {
  if (!accessToken || !deviceId) return;
  await fetch('https://api.spotify.com/v1/me/player', {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      device_ids: [deviceId],
      play: false,
    }),
  });
}

export interface SpotifyWebApiPlaybackState {
  is_playing: boolean;
  progress_ms: number | null;
  device?: {
    id: string | null;
    name: string;
    volume_percent: number | null;
    is_active: boolean;
  };
  item?: {
    id: string;
    name: string;
    duration_ms: number;
    artists: { name: string }[];
    album: {
      name: string;
      images: { url: string }[];
    };
  } | null;
}

export async function fetchActivePlaybackState(
  accessToken: string
): Promise<SpotifyWebApiPlaybackState | null> {
  if (!accessToken) return null;
  const response = await fetch('https://api.spotify.com/v1/me/player', {
    method: 'GET',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (response.status === 204 || !response.ok) return null;
  return (await response.json()) as SpotifyWebApiPlaybackState;
}

export async function pauseSpotifyWebApi(
  accessToken: string,
  deviceId?: string | null
): Promise<boolean> {
  if (!accessToken) return false;
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  const response = await fetch(`https://api.spotify.com/v1/me/player/pause${query}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  // If device-specific pause failed (e.g. another device is active), retry without device_id
  if (!response.ok && deviceId && response.status !== 401 && response.status !== 403) {
    const fallbackRes = await fetch('https://api.spotify.com/v1/me/player/pause', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return fallbackRes.ok || fallbackRes.status === 204;
  }
  return response.ok || response.status === 204;
}

export async function resumeSpotifyWebApi(
  accessToken: string,
  deviceId?: string | null
): Promise<boolean> {
  if (!accessToken) return false;
  const query = deviceId ? `?device_id=${encodeURIComponent(deviceId)}` : '';
  const response = await fetch(`https://api.spotify.com/v1/me/player/play${query}`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok && deviceId && response.status !== 401 && response.status !== 403) {
    const fallbackRes = await fetch('https://api.spotify.com/v1/me/player/play', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return fallbackRes.ok || fallbackRes.status === 204;
  }
  return response.ok || response.status === 204;
}

export async function setSpotifyWebApiVolume(
  accessToken: string,
  volumePct: number,
  deviceId?: string | null
): Promise<boolean> {
  if (!accessToken) return false;
  const clamped = Math.max(0, Math.min(100, Math.round(volumePct)));
  const params = new URLSearchParams({ volume_percent: String(clamped) });
  if (deviceId) params.set('device_id', deviceId);
  const response = await fetch(
    `https://api.spotify.com/v1/me/player/volume?${params.toString()}`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  if (!response.ok && deviceId && response.status !== 401 && response.status !== 403) {
    const fallbackRes = await fetch(
      `https://api.spotify.com/v1/me/player/volume?volume_percent=${clamped}`,
      {
        method: 'PUT',
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );
    return fallbackRes.ok || fallbackRes.status === 204;
  }
  return response.ok || response.status === 204;
}

export async function nextTrackWebApi(accessToken: string): Promise<boolean> {
  if (!accessToken) return false;
  const response = await fetch('https://api.spotify.com/v1/me/player/next', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return response.ok || response.status === 204;
}

export async function previousTrackWebApi(accessToken: string): Promise<boolean> {
  if (!accessToken) return false;
  const response = await fetch('https://api.spotify.com/v1/me/player/previous', {
    method: 'POST',
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return response.ok || response.status === 204;
}

export async function seekTrackWebApi(
  accessToken: string,
  positionMs: number
): Promise<boolean> {
  if (!accessToken) return false;
  const clamped = Math.max(0, Math.round(positionMs));
  const response = await fetch(
    `https://api.spotify.com/v1/me/player/seek?position_ms=${clamped}`,
    {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  return response.ok || response.status === 204;
}

/**
 * Smoothly interpolates Spotify Web Playback SDK volume from `from` to `to` (0..1).
 * Uses setTimeout instead of requestAnimationFrame so fades ALWAYS finish even
 * when the reception browser tab is minimized or in the background.
 */
export function rampSpotifyVolume(
  player: SpotifyPlayerInstance | null,
  fromLinear: number,
  toLinear: number,
  durationMs: number
): Promise<void> {
  if (!player) return Promise.resolve();
  const startVal = Math.max(0, Math.min(1, fromLinear));
  const endVal = Math.max(0, Math.min(1, toLinear));

  if (durationMs <= 40 || Math.abs(startVal - endVal) < 0.005) {
    return player.setVolume(endVal).catch(() => undefined);
  }

  return new Promise((resolve) => {
    const startTime = Date.now();
    const stepMs = 45;

    const tick = () => {
      const elapsed = Date.now() - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const current = startVal + (endVal - startVal) * progress;

      void player.setVolume(current).catch(() => undefined);

      if (progress < 1) {
        window.setTimeout(tick, stepMs);
      } else {
        // Guarantee the final target volume is applied
        void player.setVolume(endVal).catch(() => undefined);
        resolve();
      }
    };

    tick();
  });
}
