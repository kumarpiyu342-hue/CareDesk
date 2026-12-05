let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    void sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainPeak: number
) {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

/**
 * Plays a crisp 2-tone reception clinic bell ("Ghanti") via Web Audio API.
 * Works 100% offline with zero external audio assets.
 */
export function playReceptionBell(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    // Two-note pleasant chime (E5 -> G#5 -> B5)
    playTone(ctx, 659.25, 0, 0.45, 0.28);
    playTone(ctx, 1318.5, 0, 0.35, 0.08);
    playTone(ctx, 830.61, 0.22, 0.55, 0.26);
    playTone(ctx, 987.77, 0.44, 0.75, 0.22);
  } catch {
    // Audio playback blocked or unavailable
  }
}

/**
 * Soft single chime when a new patient enters the Doctor Waiting Queue.
 */
export function playNewPatientArrivalBell(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    playTone(ctx, 783.99, 0, 0.38, 0.2);
    playTone(ctx, 1046.5, 0.14, 0.48, 0.18);
  } catch {
    // Audio playback blocked or unavailable
  }
}

export function ringClinicGhanti(options?: {
  tokenNumber?: number;
  patientName?: string;
  doctorName?: string;
  speak?: boolean;
}): void {
  playReceptionBell();

  if (
    options?.speak !== false &&
    options?.tokenNumber !== undefined &&
    options?.patientName &&
    typeof window !== 'undefined' &&
    'speechSynthesis' in window
  ) {
    try {
      window.speechSynthesis.cancel();
      const roomText = options.doctorName
        ? `please proceed to ${options.doctorName}'s consultation room.`
        : 'please proceed to the doctor cabin.';
      const utterance = new SpeechSynthesisUtterance(
        `Token number ${options.tokenNumber}, ${options.patientName}, ${roomText}`
      );
      utterance.rate = 0.94;
      setTimeout(() => {
        window.speechSynthesis.speak(utterance);
      }, 450);
    } catch {
      // Speech synthesis unsupported
    }
  }
}
