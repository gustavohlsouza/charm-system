let context: AudioContext | null = null;
let enabled = true;
let volume = 65;
let vibration = false;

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
    const time = audio.currentTime;
    const notes = alert ? [660, 880] : [580];
    notes.forEach((frequency, index) => {
      const start = time + index * 0.13;
      const oscillator = audio.createOscillator();
      const gain = audio.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, Math.min(100, level) / 100 * 0.35), start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.12);
      oscillator.connect(gain).connect(audio.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.13);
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
