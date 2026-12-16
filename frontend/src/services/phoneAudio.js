let audioContext = null;

let audioBuffer = null;

let loadingPromise = null;

let currentSource = null;

// ==========================================
// INITIALIZE AUDIO CONTEXT
// ==========================================

export async function initializePhoneAudio() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;

    if (!AudioContextClass) {
      throw new Error("Web Audio API is not supported.");
    }

    audioContext = new AudioContextClass();
  }

  // Resume during explicit user interaction.

  if (audioContext.state !== "running") {
    await audioContext.resume();
  }

  if (audioContext.state !== "running") {
    throw new Error("Browser audio is suspended.");
  }

  // Download and decode the MP3 only once.

  if (!audioBuffer) {
    if (!loadingPromise) {
      loadingPromise = (async () => {
        const response = await fetch("/audio/paudio.mp3");

        if (!response.ok) {
          throw new Error("paudio.mp3 file not found.");
        }

        const audioData = await response.arrayBuffer();

        audioBuffer = await audioContext.decodeAudioData(audioData);
      })().finally(() => {
        loadingPromise = null;
      });
    }

    await loadingPromise;
  }

  console.log("Phone warning audio initialized");

  return true;
}

// ==========================================
// PLAY PHONE WARNING
// ==========================================

export function playWarning() {
  if (!audioContext || !audioBuffer) {
    throw new Error("Warning audio is not initialized.");
  }

  if (audioContext.state !== "running") {
    throw new Error("Audio is suspended. Click Test audio.");
  }

  // Do not restart a warning that is
  // already playing.

  if (currentSource) {
    return false;
  }

  const source = audioContext.createBufferSource();

  const gain = audioContext.createGain();

  source.buffer = audioBuffer;

  gain.gain.value = 0.7;

  source.connect(gain);

  gain.connect(audioContext.destination);

  currentSource = source;

  source.onended = () => {
    if (currentSource === source) {
      currentSource = null;
    }

    source.disconnect();

    gain.disconnect();
  };

  try {
    source.start(0);

    console.log("PHONE WARNING AUDIO PLAYING");

    return true;
  } catch (err) {
    currentSource = null;

    source.disconnect();

    gain.disconnect();

    throw err;
  }
}

// ==========================================
// STOP WARNING AUDIO
// ==========================================

export function stopWarning() {
  const source = currentSource;

  currentSource = null;

  if (source) {
    try {
      source.stop();
    } catch {
      // Audio source has already stopped.
    }
  }
}
