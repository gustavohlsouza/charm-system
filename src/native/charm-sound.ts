let context: AudioContext | null = null;
let enabled = true;
let volume = 85;
let vibration = false;
let compressor: DynamicsCompressorNode | null = null;

export function setSoundPreferences(prefs: { sound: boolean; volume: number; vibration: boolean }) {
  enabled = prefs.sound;
  volume = prefs.volume;
  vibration = prefs.vibration;
}

export function unlockAudio() {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume().catch(() => undefined);
  } catch { /* Web Audio may be unavailable. */ }
}

export async function playCharmSound(alert = false, level = volume): Promise<boolean> {
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") await context.resume();
    if (context.state !== "running" || level <= 0) return false;
    const audio = context;
    const output = (compressor ??= audio.createDynamicsCompressor());
    compressor.threshold.value = -14;
    compressor.knee.value = 18;
    compressor.ratio.value = 5;
    compressor.attack.value = 0.004;
    compressor.release.value = 0.18;
    compressor.connect(audio.destination);
    const time = audio.currentTime;
    const notes = alert ? [659.25, 830.61, 987.77] : [587.33, 739.99];
    const peak = (Math.min(100, Math.max(0, level)) / 100) * (alert ? 0.68 : 0.48);
    notes.forEach((frequency, index) => {
      const start = time + index * (alert ? 0.105 : 0.075);
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak), start + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + (alert ? 0.21 : 0.13));
      oscillator.connect(gain).connect(output);
      oscillator.start(start);
      oscillator.stop(start + (alert ? 0.23 : 0.15));
      oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
    });
    return true;
  } catch { return false; }
}

export function installClickSounds() {
  const onPointer = () => unlockAudio();
  const onClick = (event: MouseEvent) => {
    const target = event.target;
    if (!(target instanceof Element) || !target.closest("button:not(:disabled), a, [role='button']")) return;
    if (enabled) void playCharmSound();
    if (vibration) navigator.vibrate?.(12);
  };
  document.addEventListener("pointerdown", onPointer, true);
  document.addEventListener("click", onClick, true);
  return () => {
    document.removeEventListener("pointerdown", onPointer, true);
    document.removeEventListener("click", onClick, true);
  };
}
