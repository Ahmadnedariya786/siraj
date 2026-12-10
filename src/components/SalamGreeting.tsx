import { useEffect, useRef } from 'react';
import { platformCapabilities } from '@/lib/platform-capabilities';
import { markStartupStep, completeStartupStep } from '@/lib/startup-breadcrumb';
import { subscribeP3NetworkIdle } from '@/lib/boot-scheduler';

const GREETING_ENABLED_KEY = 'greetingEnabled';
const LEGACY_GREETING_ENABLED_KEY = 'salam-greeting-enabled';
const GREETING_PLAYED_KEY = 'salam-greeting-played-session';

export const isSalamGreetingEnabled = (): boolean => {
  try {
    const currentValue = localStorage.getItem(GREETING_ENABLED_KEY);
    if (currentValue !== null) return currentValue !== 'false';
    return localStorage.getItem(LEGACY_GREETING_ENABLED_KEY) !== 'false';
  } catch {
    return true;
  }
};

export const setSalamGreetingEnabled = (enabled: boolean): void => {
  try {
    localStorage.setItem(GREETING_ENABLED_KEY, enabled ? 'true' : 'false');
    localStorage.removeItem(LEGACY_GREETING_ENABLED_KEY);
  } catch {
    // silent fallback - intentional, see stability hardening notes
  }
};

interface SalamGreetingProps {
  splashActive?: boolean;
}

export const SalamGreeting = ({ splashActive = false }: SalamGreetingProps) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const hasPlayedRef = useRef(false);
  const handleInteractionRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    try {
      const isEnabled = isSalamGreetingEnabled();
      const sessionKey = sessionStorage.getItem(GREETING_PLAYED_KEY);

      if (!isEnabled || sessionKey || hasPlayedRef.current) {
        return;
      }

      const isNative = platformCapabilities.isNativeAndroid;

      const playGreeting = () => {
        markStartupStep('greeting-audio-init');
        try {
          if (hasPlayedRef.current) {
            completeStartupStep('greeting-audio-init');
            return;
          }
          if (sessionStorage.getItem(GREETING_PLAYED_KEY)) {
            completeStartupStep('greeting-audio-init');
            return;
          }

          if (!audioRef.current) {
            audioRef.current = new Audio('/audio/salam-greeting.mp3');
            audioRef.current.volume = 0.7;
          }

          hasPlayedRef.current = true;
          sessionStorage.setItem(GREETING_PLAYED_KEY, 'true');

          const playPromise = audioRef.current.play();
          if (playPromise !== undefined) {
            playPromise
              .then(() => {
                completeStartupStep('greeting-audio-init');
              })
              .catch((error) => {
                completeStartupStep('greeting-audio-init');
                console.warn('Greeting audio playback fallback:', error);
              });
          } else {
            completeStartupStep('greeting-audio-init');
          }
        } catch (err) {
          completeStartupStep('greeting-audio-init');
          console.warn('Greeting audio error, falling back silently:', err);
        }
      };

      // Native platform: defer greeting audio warm-up strictly to P3 network-idle (>= 2200ms, never in first 2s)
      if (isNative) {
        if (splashActive) return;

        let timer: number | null = null;
        const unsubscribeP3 = subscribeP3NetworkIdle(() => {
          timer = window.setTimeout(() => {
            playGreeting();
          }, 80);
        });

        return () => {
          unsubscribeP3();
          if (timer !== null) window.clearTimeout(timer);
          if (audioRef.current) {
            try {
              audioRef.current.pause();
            } catch {
              // silent fallback - intentional, see stability hardening notes
            }
            audioRef.current = null;
          }
        };
      }

      // Web platform: gesture-gated
      const handleInteraction = () => {
        playGreeting();
        if (handleInteractionRef.current) {
          document.removeEventListener('click', handleInteraction);
          document.removeEventListener('touchstart', handleInteraction);
          handleInteractionRef.current = null;
        }
      };
      handleInteractionRef.current = handleInteraction;

      document.addEventListener('click', handleInteraction, { once: true, passive: true });
      document.addEventListener('touchstart', handleInteraction, { once: true, passive: true });

      return () => {
        if (handleInteractionRef.current) {
          document.removeEventListener('click', handleInteractionRef.current);
          document.removeEventListener('touchstart', handleInteractionRef.current);
          handleInteractionRef.current = null;
        }
        if (audioRef.current) {
          try {
            audioRef.current.pause();
          } catch {
            // silent fallback - intentional, see stability hardening notes
          }
          audioRef.current = null;
        }
      };
    } catch (e) {
      console.warn('SalamGreeting initialization error:', e);
    }
  }, [splashActive]);

  return null;
};
