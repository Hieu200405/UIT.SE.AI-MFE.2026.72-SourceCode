/** Browser-side Web Speech entry point owned by the Facade. */
export function speakVietnamese(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const speech = globalThis.speechSynthesis;
    if (!speech || typeof SpeechSynthesisUtterance === 'undefined') {
      reject(new Error('Vietnamese speech playback is unavailable'));
      return;
    }
    const voice = speech.getVoices().find(candidate => candidate.lang.toLowerCase().startsWith('vi'));
    if (!voice) {
      reject(new Error('Vietnamese voice is unavailable'));
      return;
    }
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = voice;
    utterance.lang = voice.lang;
    utterance.rate = 0.82;
    utterance.onend = () => resolve();
    utterance.onerror = () => reject(new Error('Vietnamese speech playback failed'));
    speech.cancel();
    speech.speak(utterance);
  });
}

export function stopSpeech(): void {
  globalThis.speechSynthesis?.cancel();
}

export function loadSpeechVoices(): void {
  globalThis.speechSynthesis?.getVoices();
}
