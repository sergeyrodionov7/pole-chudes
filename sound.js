const effects = new Map(
  ['spin', 'stop', 'hit', 'miss', 'bankrupt', 'prize', 'finish', 'victory'].map(name => {
    const audio = new Audio(new URL(`./sounds/${name}.wav`, import.meta.url));
    audio.preload = 'auto';
    audio.volume = 0.55;
    return [name, audio];
  }),
);
let activeEffect;

export function stopSound() {
  if (!activeEffect) return;
  activeEffect.pause();
  activeEffect.currentTime = 0;
  activeEffect = null;
}

export function playSound(name) {
  stopSound();
  activeEffect = effects.get(name);
  activeEffect.play().catch(() => {
    // Audio playback can be restricted by browser settings.
  });
}
