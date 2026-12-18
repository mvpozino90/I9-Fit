import React, { useState, useEffect } from 'react';
import { Check, Copy, ExternalLink, Unplug, X } from 'lucide-react';
import { getDefaultRedirectUri } from '../services/spotifyService';

interface SpotifySetupModalProps {
  isOpen: boolean;
  initialClientId: string;
  isConnected: boolean;
  onClose: () => void;
  onConnect: (clientId: string) => Promise<void>;
  onDisconnect: () => void;
}

export const SpotifySetupModal: React.FC<SpotifySetupModalProps> = ({
  isOpen,
  initialClientId,
  isConnected,
  onClose,
  onConnect,
  onDisconnect,
}) => {
  const [clientId, setClientId] = useState(initialClientId);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);

  const redirectUri = getDefaultRedirectUri();

  useEffect(() => {
    if (isOpen) {
      setClientId(initialClientId);
      setError(null);
    }
  }, [isOpen, initialClientId]);

  if (!isOpen) return null;

  const handleCopyUri = async () => {
    try {
      await navigator.clipboard.writeText(redirectUri);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback ignored
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId.trim()) {
      setError('Cole o Client ID do seu aplicativo criado no Spotify for Developers.');
      return;
    }
    setError(null);
    setConnecting(true);
    try {
      await onConnect(clientId.trim());
    } catch (err) {
      setError((err as Error).message);
      setConnecting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-spotify-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-2xl bg-[#121212] border border-white/15 p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-white/10">
          <h2
            id="modal-spotify-title"
            className="font-display text-2xl font-bold tracking-wide text-white"
          >
            Integração Spotify Web Playback SDK
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configuração Spotify"
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-5 flex flex-col gap-5">
          {/* Instructions Box */}
          <div className="rounded-xl bg-[#0A0A0A] border border-white/10 p-4 flex flex-col gap-2.5 text-xs text-zinc-300 leading-relaxed">
            <p className="font-semibold text-white text-sm">
              Passo a passo no Spotify for Developers:
            </p>
            <ol className="list-decimal list-inside space-y-1.5 text-zinc-300">
              <li>
                Acesse{' '}
                <a
                  href="https://developer.spotify.com/dashboard"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[#FACC15] hover:underline inline-flex items-center gap-1"
                >
                  developer.spotify.com/dashboard
                  <ExternalLink className="w-3 h-3" />
                </a>{' '}
                e clique em <strong>Create app</strong>.
              </li>
              <li>
                Preencha o nome do app (ex: <em>i9FIT Bangu</em>) e a descrição. Em{' '}
                <strong>APIs used</strong> (se aparecer), selecione <strong>Web Playback SDK</strong> e{' '}
                <strong>Web API</strong> — caso seu painel não exiba essas caixas, não é necessário marcar nada, pois o SDK já funciona automaticamente pelas permissões de login.
              </li>
              <li>
                Em <strong>Redirect URIs</strong>, adicione exatamente o endereço abaixo e salve (ou acesse{' '}
                <strong>Settings</strong> após criar o app):
              </li>
            </ol>

            <div className="mt-1 flex items-center gap-2 rounded-lg bg-[#161616] border border-white/10 px-3 py-2">
              <code className="text-xs font-mono text-[#FACC15] truncate flex-1">
                {redirectUri}
              </code>
              <button
                type="button"
                onClick={handleCopyUri}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-xs font-semibold text-white shrink-0 cursor-pointer"
              >
                {copied ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#FACC15]" />
                    <span>Copiado</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copiar URI</span>
                  </>
                )}
              </button>
            </div>

            <p className="text-[11px] text-zinc-400 pt-1">
              Importante: o Web Playback SDK do Spotify exige uma conta{' '}
              <strong className="text-zinc-200">Spotify Premium</strong> ativa para reproduzir áudio no navegador da recepção.
            </p>
          </div>

          {error && (
            <div className="rounded-lg bg-red-500/15 border border-red-500/40 px-4 py-3 text-sm text-red-300">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="spotify-client-id" className="text-sm font-semibold text-zinc-200">
                Spotify Client ID
              </label>
              <input
                id="spotify-client-id"
                type="text"
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                placeholder="Ex: 8f9c2a1b3d4e5f6a7b8c9d0e1f2a3b4c"
                className="w-full rounded-lg bg-[#0A0A0A] border border-white/15 px-4 py-2.5 text-sm font-mono text-white placeholder-zinc-600 focus:outline-none focus:border-[#FACC15]"
              />
            </div>

            <div className="flex items-center justify-between gap-3 pt-3 border-t border-white/10">
              {isConnected ? (
                <button
                  type="button"
                  onClick={() => {
                    onDisconnect();
                    onClose();
                  }}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-sm font-semibold text-red-300 cursor-pointer"
                >
                  <Unplug className="w-4 h-4" />
                  <span>Desconectar Spotify</span>
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-sm font-semibold text-zinc-300 cursor-pointer"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={connecting}
                  className="px-5 py-2.5 rounded-lg bg-[#FACC15] hover:bg-[#FFD000] text-sm font-bold text-[#0A0A0A] cursor-pointer disabled:opacity-50"
                >
                  {connecting
                    ? 'Redirecionando...'
                    : isConnected
                      ? 'Reconectar Spotify'
                      : 'Conectar ao Spotify'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
