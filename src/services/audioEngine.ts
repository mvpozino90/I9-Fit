import { getAudioFileObjectUrl } from '../utils/audioStorage';

/**
 * Web Audio API + SpeechSynthesis engine for i9FIT Bangu Audio System.
 * Handles:
 * 1. Soft harmonic reception chime synthesis
 * 2. Demo ambient gym synth groove with smooth GainNode ducking
 * 3. Portuguese (pt-BR) Text-to-Speech playback with Chrome keepalive
 * 4. Uploaded MP3/WAV playback via IndexedDB object URLs
 */
class AudioEngine {
  private ctx: AudioContext | null = null;
  private demoMasterGain: GainNode | null = null;
  private demoLoopTimer: number | null = null;
  private demoPlaying = false;
  private demoStep = 0;
  private demoBpm = 118;
  private currentDemoVolume = 0.75;
  private activeAudioEl: HTMLAudioElement | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private ensureDemoGain(): GainNode {
    const ctx = this.ensureContext();
    if (!this.demoMasterGain) {
      this.demoMasterGain = ctx.createGain();
      this.demoMasterGain.gain.setValueAtTime(this.currentDemoVolume, ctx.currentTime);
      this.demoMasterGain.connect(ctx.destination);
    }
    return this.demoMasterGain;
  }

  public setDemoBpm(bpm: number): void {
    this.demoBpm = bpm || 118;
  }

  /**
   * Immediately or smoothly ramps the demo music gain node.
   */
  public rampDemoVolume(targetLinear: number, durationMs = 0): void {
    const clamped = Math.max(0, Math.min(1, targetLinear));
    this.currentDemoVolume = clamped;
    if (!this.ctx || !this.demoMasterGain) return;
    const now = this.ctx.currentTime;
    const gainParam = this.demoMasterGain.gain;
    gainParam.cancelScheduledValues(now);
    gainParam.setValueAtTime(gainParam.value, now);
    if (durationMs <= 16) {
      gainParam.setValueAtTime(clamped, now);
    } else {
      gainParam.linearRampToValueAtTime(clamped, now + durationMs / 1000);
    }
  }

  public startDemoMusic(volumeLinear: number, bpm = 118): void {
    this.demoBpm = bpm;
    this.currentDemoVolume = Math.max(0, Math.min(1, volumeLinear));
    const gain = this.ensureDemoGain();
    const ctx = this.ensureContext();
    gain.gain.setValueAtTime(this.currentDemoVolume, ctx.currentTime);

    if (this.demoPlaying) return;
    this.demoPlaying = true;
    this.demoStep = 0;

    const triggerStep = () => {
      if (!this.demoPlaying || !this.ctx || !this.demoMasterGain) return;
      const now = this.ctx.currentTime;
      const step = this.demoStep % 16;

      // Subtle warm house kick on beats 0, 4, 8, 12
      if (step % 4 === 0) {
        const osc = this.ctx.createOscillator();
        const kGain = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(115, now);
        osc.frequency.exponentialRampToValueAtTime(42, now + 0.14);
        kGain.gain.setValueAtTime(0.26, now);
        kGain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
        osc.connect(kGain);
        kGain.connect(this.demoMasterGain);
        osc.start(now);
        osc.stop(now + 0.24);
      }

      // Soft off-beat hi-hat tick on 2, 6, 10, 14
      if (step % 4 === 2) {
        const osc = this.ctx.createOscillator();
        const hGain = this.ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(4800, now);
        hGain.gain.setValueAtTime(0.035, now);
        hGain.gain.exponentialRampToValueAtTime(0.0005, now + 0.055);
        osc.connect(hGain);
        hGain.connect(this.demoMasterGain);
        osc.start(now);
        osc.stop(now + 0.06);
      }

      // Warm ambient workout synth chord every bar (step 0 and step 8)
      if (step === 0 || step === 8) {
        const chord = step === 0 ? [220, 261.63, 329.63] : [196, 246.94, 293.66];
        chord.forEach((freq) => {
          if (!this.ctx || !this.demoMasterGain) return;
          const osc = this.ctx.createOscillator();
          const padGain = this.ctx.createGain();
          const filter = this.ctx.createBiquadFilter();
          filter.type = 'lowpass';
          filter.frequency.setValueAtTime(680, now);

          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(freq, now);

          padGain.gain.setValueAtTime(0.001, now);
          padGain.gain.linearRampToValueAtTime(0.045, now + 0.18);
          padGain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

          osc.connect(filter);
          filter.connect(padGain);
          padGain.connect(this.demoMasterGain);
          osc.start(now);
          osc.stop(now + 1.0);
        });
      }

      this.demoStep = (this.demoStep + 1) % 16;
      const sixteenthMs = (60 / this.demoBpm / 4) * 1000;
      this.demoLoopTimer = window.setTimeout(triggerStep, sixteenthMs);
    };

    triggerStep();
  }

  public stopDemoMusic(): void {
    this.demoPlaying = false;
    if (this.demoLoopTimer !== null) {
      clearTimeout(this.demoLoopTimer);
      this.demoLoopTimer = null;
    }
  }

  /**
   * Plays a gentle 3-note harmonic reception chime before an announcement.
   */
  public playReceptionChime(volumePct: number): Promise<void> {
    return new Promise((resolve) => {
      try {
        const ctx = this.ensureContext();
        const now = ctx.currentTime;
        const level = Math.max(0.05, Math.min(1, volumePct / 100)) * 0.32;
        const notes = [659.25, 830.61, 987.77]; // E5, G#5, B5

        notes.forEach((freq, idx) => {
          const start = now + idx * 0.16;
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);

          gain.gain.setValueAtTime(0.0001, start);
          gain.gain.linearRampToValueAtTime(level, start + 0.025);
          gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.65);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(start);
          osc.stop(start + 0.68);
        });

        window.setTimeout(resolve, 750);
      } catch {
        resolve();
      }
    });
  }

  /**
   * Speaks Brazilian Portuguese text via Web Speech API.
   */
  public speakAnnouncement(params: {
    text: string;
    voiceURI?: string;
    rate?: number;
    pitch?: number;
  }): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!('speechSynthesis' in window)) {
        reject(new Error('Navegador não suporta Web Speech API.'));
        return;
      }

      const cleanText = params.text.trim();
      if (!cleanText) {
        resolve();
        return;
      }

      // Guarantee no MP3/WAV audio overlaps with speech synthesis
      if (this.activeAudioEl) {
        this.activeAudioEl.onended = null;
        this.activeAudioEl.onerror = null;
        this.activeAudioEl.pause();
        this.activeAudioEl = null;
      }

      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore cancel errors
      }

      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'pt-BR';
      utterance.rate = params.rate ?? 1.0;
      utterance.pitch = params.pitch ?? 1.0;
      utterance.volume = 1.0;

      const voices = window.speechSynthesis.getVoices();
      const matchedVoice =
        (params.voiceURI && voices.find((v) => v.voiceURI === params.voiceURI)) ||
        voices.find((v) => v.lang.toLowerCase() === 'pt-br') ||
        voices.find((v) => v.lang.toLowerCase().startsWith('pt'));

      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }

      let settled = false;
      let keepAliveTimer: number | null = null;
      let safetyTimer: number | null = null;

      const cleanup = () => {
        if (keepAliveTimer !== null) clearInterval(keepAliveTimer);
        if (safetyTimer !== null) clearTimeout(safetyTimer);
      };

      utterance.onend = () => {
        if (settled) return;
        settled = true;
        cleanup();
        resolve();
      };

      utterance.onerror = (event) => {
        if (settled) return;
        settled = true;
        cleanup();
        // 'interrupted' or 'canceled' happens if user cancels manually
        if (event.error === 'canceled' || event.error === 'interrupted') {
          resolve();
        } else {
          reject(new Error(`Erro na síntese de voz: ${event.error}`));
        }
      };

      // Chrome pauses speechSynthesis after ~15s on long utterances unless nudged
      keepAliveTimer = window.setInterval(() => {
        if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
          window.speechSynthesis.pause();
          window.speechSynthesis.resume();
        }
      }, 9000);

      // Fallback safety timeout (60s max) so ducking never gets stuck
      safetyTimer = window.setTimeout(() => {
        if (!settled) {
          settled = true;
          cleanup();
          resolve();
        }
      }, 60000);

      window.speechSynthesis.speak(utterance);
    });
  }

  /**
   * Plays an audio file from a static URL (e.g. built-in library MP3).
   */
  public playAudioUrl(url: string): Promise<void> {
    return new Promise((resolve, reject) => {
      // Guarantee no speech synthesis overlaps with MP3/WAV audio
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      if (this.activeAudioEl) {
        this.activeAudioEl.onended = null;
        this.activeAudioEl.onerror = null;
        this.activeAudioEl.pause();
        this.activeAudioEl = null;
      }

      const audio = new Audio(url);
      this.activeAudioEl = audio;

      const cleanup = () => {
        if (this.activeAudioEl === audio) {
          this.activeAudioEl = null;
        }
      };

      audio.onended = () => {
        cleanup();
        resolve();
      };

      audio.onerror = () => {
        cleanup();
        reject(new Error('Falha ao reproduzir áudio da biblioteca.'));
      };

      audio.play().catch((err) => {
        cleanup();
        reject(err);
      });
    });
  }

  /**
   * Plays a stored MP3/WAV file from IndexedDB.
   */
  public async playUploadedAudio(fileId: string): Promise<void> {
    const url = await getAudioFileObjectUrl(fileId);
    if (!url) {
      throw new Error('Arquivo de áudio não encontrado no armazenamento local.');
    }

    return new Promise((resolve, reject) => {
      // Guarantee no speech synthesis overlaps with uploaded MP3/WAV audio
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
      if (this.activeAudioEl) {
        this.activeAudioEl.onended = null;
        this.activeAudioEl.onerror = null;
        this.activeAudioEl.pause();
        this.activeAudioEl = null;
      }

      const audio = new Audio(url);
      this.activeAudioEl = audio;

      const cleanup = () => {
        URL.revokeObjectURL(url);
        if (this.activeAudioEl === audio) {
          this.activeAudioEl = null;
        }
      };

      audio.onended = () => {
        cleanup();
        resolve();
      };

      audio.onerror = () => {
        cleanup();
        reject(new Error('Falha ao reproduzir arquivo de áudio MP3/WAV.'));
      };

      audio.play().catch((err) => {
        cleanup();
        reject(err);
      });
    });
  }

  private isPreviewActive = false;

  /**
   * Stops any currently active speech or HTML audio element.
   */
  public stopActiveAnnouncementAudio(): void {
    this.isPreviewActive = false;
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore cancel errors
      }
    }
    if (this.activeAudioEl) {
      this.activeAudioEl.onended = null;
      this.activeAudioEl.onerror = null;
      this.activeAudioEl.pause();
      this.activeAudioEl = null;
    }
  }

  /**
   * Stops audio ONLY if it was started by a modal preview (never cancels a live broadcast).
   */
  public stopPreviewAudio(): void {
    if (!this.isPreviewActive) return;
    this.stopActiveAnnouncementAudio();
  }

  public markPreviewAudio(isPreview: boolean): void {
    this.isPreviewActive = isPreview;
  }
}

export const audioEngine = new AudioEngine();
