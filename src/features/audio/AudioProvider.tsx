import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { AppState } from 'react-native';
import {
  createAudioPlayer,
  setAudioModeAsync,
  type AudioPlayer,
} from 'expo-audio';

import { BGM_SOURCE, SFX_SOURCES, type SfxName } from '@/assets/audio';
import { AUDIO_DEFAULTS, type AudioPrefs } from '@/types';
import { getAudioPrefs, saveAudioPrefs } from '@/database/repository';
import { ensureDbAsync } from '@/database/database';
import { setHapticsEnabled } from '@/features/feedback/haptics';
import {
  initCompanionVoiceEngine,
  setCompanionVoiceEnabled,
  setCompanionVoiceMuted,
} from '@/features/companions/sound/soundEngine';

/**
 * Audio controller for Kodumi.
 *
 * - One looping BGM player (bundled local WAV, no streaming).
 * - Lazily created, reused players per sound effect.
 * - Rapid taps are throttled per sound so effects never stack into noise.
 * - BGM pauses when the app moves to the background and resumes only when
 *   enabled when the app becomes active again.
 * - Preferences persist through the SQLite settings table.
 *
 * Default volumes: BGM 15%, SFX 60% (see AUDIO_DEFAULTS).
 */

interface AudioApi {
  prefs: AudioPrefs;
  ready: boolean;
  playSfx: (name: SfxName) => void;
  updatePrefs: (partial: Partial<AudioPrefs>) => void;
}

const AudioContext = createContext<AudioApi | null>(null);

const SFX_THROTTLE_MS = 70;

export function AudioProvider({ children }: { children: React.ReactNode }) {
  const [prefs, setPrefs] = useState<AudioPrefs>(AUDIO_DEFAULTS);
  const [ready, setReady] = useState(false);

  const bgmPlayer = useRef<AudioPlayer | null>(null);
  const sfxPlayers = useRef<Map<SfxName, AudioPlayer>>(new Map());
  const lastPlayed = useRef<Record<string, number>>({});
  const prefsRef = useRef<AudioPrefs>(AUDIO_DEFAULTS);

  const applyPrefs = useCallback((next: AudioPrefs) => {
    prefsRef.current = next;
    setPrefs(next);
    // Haptics ride the same persisted preference block (additive field).
    setHapticsEnabled(next.hapticsEnabled);
    // Mirror the prefs into the (non-React) companion voice engine. Both the
    // initial load and updatePrefs funnel through here. The engine bootstraps
    // itself idempotently; no audio resource is created outside gestures.
    initCompanionVoiceEngine();
    setCompanionVoiceEnabled(next.companionVoiceEnabled);
    setCompanionVoiceMuted(next.masterMuted);
  }, []);

  // Load persisted preferences once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          interruptionMode: 'mixWithOthers',
          allowsRecording: false,
        });
        // On web the SQLite worker may still be booting; await the open so
        // persisted prefs are honored from the very first launch.
        await ensureDbAsync();
        const stored = await getAudioPrefs();
        if (!cancelled) applyPrefs(stored);
      } catch {
        // Audio is a nice-to-have; keep silent defaults when it fails.
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyPrefs]);

  const ensureBgmPlayer = useCallback((): AudioPlayer | null => {
    try {
      if (!bgmPlayer.current) {
        const player = createAudioPlayer(BGM_SOURCE);
        player.loop = true;
        player.volume = AUDIO_DEFAULTS.bgmVolume;
        bgmPlayer.current = player;
      }
      return bgmPlayer.current;
    } catch {
      return null;
    }
  }, []);

  const ensureSfxPlayer = useCallback((name: SfxName): AudioPlayer | null => {
    try {
      let player = sfxPlayers.current.get(name);
      if (!player) {
        player = createAudioPlayer(SFX_SOURCES[name]);
        sfxPlayers.current.set(name, player);
      }
      return player;
    } catch {
      return null;
    }
  }, []);

  // Keep player volumes in sync with preferences.
  useEffect(() => {
    const bgm = bgmPlayer.current;
    if (bgm) {
      bgm.volume = prefs.bgmVolume;
      bgm.muted = prefs.masterMuted || !prefs.bgmEnabled;
    }
    for (const player of sfxPlayers.current.values()) {
      player.volume = prefs.sfxVolume;
      player.muted = prefs.masterMuted || !prefs.sfxEnabled;
    }
  }, [prefs]);

  // Start / stop BGM whenever enabled state changes.
  useEffect(() => {
    if (!ready) return;
    const bgm = ensureBgmPlayer();
    if (!bgm) return;
    const shouldPlay = prefs.bgmEnabled && !prefs.masterMuted;
    if (shouldPlay) {
      try {
        if (!bgm.playing) {
          if (bgm.currentTime > 0) bgm.seekTo(0);
          bgm.play();
        }
      } catch {
        // Playback may not be ready yet; the lifecycle listener will retry.
      }
    } else {
      try {
        bgm.pause();
      } catch {
        // Ignore.
      }
    }
  }, [prefs.bgmEnabled, prefs.masterMuted, ensureBgmPlayer, ready]);

  // App lifecycle: pause on background, resume on active (only when enabled).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      const bgm = bgmPlayer.current;
      if (!bgm) return;
      try {
        if (state === 'background' || state === 'inactive') {
          if (bgm.playing) bgm.pause();
        } else if (state === 'active') {
          const p = prefsRef.current;
          if (p.bgmEnabled && !p.masterMuted && !bgm.playing) {
            bgm.play();
          }
        }
      } catch {
        // Ignore lifecycle races.
      }
    });
    return () => sub.remove();
  }, []);

  // Cleanup on unmount.
  useEffect(() => {
    const bgm = bgmPlayer.current;
    const sfx = [...sfxPlayers.current.values()];
    return () => {
      try {
        bgm?.pause();
        bgm?.release();
        for (const player of sfx) player.release();
      } catch {
        // Ignore.
      }
    };
  }, []);

  const playSfx = useCallback(
    (name: SfxName) => {
      const p = prefsRef.current;
      if (p.masterMuted || !p.sfxEnabled) return;
      const now = Date.now();
      if (lastPlayed.current[name] && now - lastPlayed.current[name] < SFX_THROTTLE_MS) {
        return;
      }
      lastPlayed.current[name] = now;
      const player = ensureSfxPlayer(name);
      if (!player) return;
      try {
        player.seekTo(0);
        player.play();
      } catch {
        // Ignore playback races.
      }
    },
    [ensureSfxPlayer]
  );

  const updatePrefs = useCallback(
    (partial: Partial<AudioPrefs>) => {
      const next = { ...prefsRef.current, ...partial };
      applyPrefs(next);
      saveAudioPrefs(next).catch(() => {
        // Preferences persist best-effort.
      });
    },
    [applyPrefs]
  );

  const value = useMemo<AudioApi>(
    () => ({ prefs, ready, playSfx, updatePrefs }),
    [prefs, ready, playSfx, updatePrefs]
  );

  return <AudioContext.Provider value={value}>{children}</AudioContext.Provider>;
}

export function useAudio(): AudioApi {
  const ctx = useContext(AudioContext);
  if (!ctx) throw new Error('useAudio must be used inside AudioProvider');
  return ctx;
}

/** Convenience hook for button tap sounds. */
export function useTapSound() {
  const { playSfx } = useAudio();
  return useCallback(() => playSfx('tap'), [playSfx]);
}
