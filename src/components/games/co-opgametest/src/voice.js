export class VoiceChat {
  constructor(room) {
    this.room = room;
    this.localStream = null;
    this.remoteAudio = null;
    this.muted = false;
    this.volume = Number(localStorage.getItem('wayfarer-volume') ?? 0.85);
    this.onStatus = () => {};
  }

  async enable() {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access requires HTTPS or localhost and a supported browser.');
    }
    if (this.localStream) return;
    this.localStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false
    });
    await this.room.room.addStream(this.localStream);
    this.onStatus('Microphone connected');
  }

  attachRemote(stream) {
    if (!this.remoteAudio) {
      this.remoteAudio = document.createElement('audio');
      this.remoteAudio.autoplay = true;
      this.remoteAudio.playsInline = true;
      this.remoteAudio.id = 'remote-voice-audio';
      document.body.append(this.remoteAudio);
    }
    this.remoteAudio.srcObject = stream;
    this.remoteAudio.volume = this.volume;
    this.remoteAudio.play().catch(() => this.onStatus('Tap the page once to enable incoming audio'));
  }

  toggleMute() {
    this.muted = !this.muted;
    this.localStream?.getAudioTracks().forEach((track) => { track.enabled = !this.muted; });
    return this.muted;
  }

  setVolume(value) {
    this.volume = Math.max(0, Math.min(1, Number(value)));
    localStorage.setItem('wayfarer-volume', String(this.volume));
    if (this.remoteAudio) this.remoteAudio.volume = this.volume;
  }

  async stop() {
    this.localStream?.getTracks().forEach((track) => track.stop());
    this.localStream = null;
    if (this.remoteAudio) {
      this.remoteAudio.pause();
      this.remoteAudio.srcObject = null;
      this.remoteAudio.remove();
      this.remoteAudio = null;
    }
  }
}
