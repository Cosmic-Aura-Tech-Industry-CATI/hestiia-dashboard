let sharedAudioCtx: AudioContext | null = null;
let sharedAudioEl: HTMLAudioElement | null = null;
let listenersAttached = false;
let audioUnlocked = false;

// Continuous alarm state (loops every 6s until reviewed/muted across all tabs)
let alarmIntervalId: ReturnType<typeof setInterval> | null = null;
let alarmChannel: BroadcastChannel | null = null;
const ALARM_INTERVAL_MS = 6000;
const NOTIFICATION_AUDIO_SRC = '/sounds/notification.wav';
const ALARM_CHANNEL_NAME = 'hestiia_notification_alarm';

function getAlarmChannel(): BroadcastChannel | null {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') return null;
  if (!alarmChannel) {
    alarmChannel = new BroadcastChannel(ALARM_CHANNEL_NAME);
    alarmChannel.onmessage = (event) => {
      if (event.data?.type === 'STOP_ALARM') {
        stopContinuousAlarm(false);
        window.dispatchEvent(new Event('hestiia:alarm-stopped'));
      }
    };
  }
  return alarmChannel;
}

function getAudioElement(): HTMLAudioElement | null {
  if (typeof window === 'undefined') return null;
  if (!sharedAudioEl) {
    sharedAudioEl = new Audio(NOTIFICATION_AUDIO_SRC);
    sharedAudioEl.preload = 'auto';
    sharedAudioEl.volume = 0.95;
  }
  return sharedAudioEl;
}

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

function playFallbackTone(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const now = ctx.currentTime;
    const tones = [
      { freq: 880, start: 0, duration: 0.14 },
      { freq: 1174.66, start: 0.12, duration: 0.24 },
    ];

    for (const tone of tones) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(tone.freq, now + tone.start);

      gain.gain.setValueAtTime(0.001, now + tone.start);
      gain.gain.exponentialRampToValueAtTime(0.2, now + tone.start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, now + tone.start + tone.duration);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now + tone.start);
      osc.stop(now + tone.start + tone.duration + 0.02);
    }
  } catch {
    // Ignore audio playback errors
  }
}

export function isNotificationAudioUnlocked(): boolean {
  return audioUnlocked;
}

export function initNotificationAudioUnlock(): void {
  if (typeof window === 'undefined') return;
  getAlarmChannel();
  if (listenersAttached) return;
  listenersAttached = true;

  const unlock = () => {
    const ctx = getAudioContext();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    const audio = getAudioElement();
    if (audio && !audioUnlocked) {
      audioUnlocked = true;
      const prevMuted = audio.muted;
      audio.muted = true;
      audio
        .play()
        .then(() => {
          audio.pause();
          audio.currentTime = 0;
          audio.muted = prevMuted;
        })
        .catch(() => {
          audio.muted = prevMuted;
          audioUnlocked = false;
        });
    }
  };

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock, { passive: true });
}

export function playNotificationAlertSound(count = 1): void {
  const playCount = Math.max(1, Math.min(count, 3));

  for (let i = 0; i < playCount; i++) {
    const delayMs = i * 450;
    setTimeout(() => {
      try {
        const baseAudio = getAudioElement();
        if (baseAudio) {
          const instance = i === 0 ? baseAudio : (baseAudio.cloneNode(true) as HTMLAudioElement);
          instance.pause();
          instance.volume = baseAudio.volume;
          instance.currentTime = 0;
          instance.play().catch(() => {
            playFallbackTone();
          });
          return;
        }
      } catch {
        // Fall back to synthesized tone
      }
      playFallbackTone();
    }, delayMs);
  }
}

/**
 * Starts a continuous repeating alarm bell every 6 seconds until stopContinuousAlarm() is called.
 * Triggered automatically for unread online orders, table inquiries, and party inquiries.
 */
export function startContinuousAlarm(): void {
  if (typeof window === 'undefined') return;
  getAlarmChannel();
  if (alarmIntervalId !== null) return; // Already ringing

  playNotificationAlertSound(1);
  alarmIntervalId = setInterval(() => {
    playNotificationAlertSound(1);
  }, ALARM_INTERVAL_MS);
}

/**
 * Stops the continuous alarm bell and optionally broadcasts STOP_ALARM to other open dashboard tabs.
 */
export function stopContinuousAlarm(broadcastToTabs = true): void {
  if (alarmIntervalId !== null) {
    clearInterval(alarmIntervalId);
    alarmIntervalId = null;
  }
  if (broadcastToTabs) {
    try {
      getAlarmChannel()?.postMessage({ type: 'STOP_ALARM' });
    } catch {}
  }
}

export function isContinuousAlarmActive(): boolean {
  return alarmIntervalId !== null;
}
