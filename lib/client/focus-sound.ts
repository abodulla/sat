// Broadcast only an opaque playback marker. No account details or preferences
// are copied between tabs. Later requests interrupt earlier playback.
const key = "sat-focus-sound";

export function silenceOtherPlayers() {
  window.dispatchEvent(new Event(key));
  try {
    localStorage.setItem(key, crypto.randomUUID());
  } catch {
    /* tab only */
  }
}

export function listenForSilence(stop: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === key || !event.key) stop();
  };
  window.addEventListener(key, stop);
  window.addEventListener("storage", storage);
  window.addEventListener("pagehide", stop);
  return () => {
    window.removeEventListener(key, stop);
    window.removeEventListener("storage", storage);
    window.removeEventListener("pagehide", stop);
  };
}
