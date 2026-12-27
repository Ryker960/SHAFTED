import * as THREE from "three";

export class SpatialAudio {
  private context?: AudioContext;
  private analyser?: AnalyserNode;
  private samples?: Uint8Array<ArrayBuffer>;
  private stream?: MediaStream;
  private muted = false;
  private readonly listenerPosition = new THREE.Vector3();
  private readonly forward = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  async enableMicrophone(camera: THREE.Camera): Promise<void> {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("Microphone input is not available in this browser.");
    }
    this.context ??= new AudioContext();
    await this.context.resume();
    this.stream ??= await navigator.mediaDevices.getUserMedia({ audio: true });
    this.analyser ??= this.context.createAnalyser();
    this.analyser.fftSize = 512;
    this.samples = new Uint8Array(this.analyser.fftSize);
    this.context.createMediaStreamSource(this.stream).connect(this.analyser);
    this.startMineHum();
    this.updateListener(camera);
  }

  setMicrophoneMuted(muted: boolean): void {
    this.muted = muted;
    this.stream?.getAudioTracks().forEach((track) => { track.enabled = !muted; });
  }

  isMicrophoneMuted(): boolean {
    return this.muted;
  }

  getMicVolume(): number {
    if (!this.analyser || !this.samples) return 0;
    this.analyser.getByteTimeDomainData(this.samples);
    let sum = 0;
    for (const sample of this.samples) {
      const normalized = (sample - 128) / 128;
      sum += normalized * normalized;
    }
    return Math.min(1, Math.sqrt(sum / this.samples.length) * 5);
  }

  updateListener(camera: THREE.Camera): void {
    if (!this.context) return;
    const listener = this.context.listener;
    camera.getWorldPosition(this.listenerPosition);
    camera.getWorldDirection(this.forward);
    const { x, y, z } = this.listenerPosition;
    const { x: fx, y: fy, z: fz } = this.forward;
    if ("positionX" in listener) {
      listener.positionX.value = x;
      listener.positionY.value = y;
      listener.positionZ.value = z;
      listener.forwardX.value = fx;
      listener.forwardY.value = fy;
      listener.forwardZ.value = fz;
      listener.upX.value = this.up.x;
      listener.upY.value = this.up.y;
      listener.upZ.value = this.up.z;
    }
  }

  dispose(): void {
    this.stream?.getTracks().forEach((track) => track.stop());
    void this.context?.close();
  }

  private startMineHum(): void {
    if (!this.context) return;
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const panner = this.context.createPanner();
    oscillator.type = "sine";
    oscillator.frequency.value = 47;
    gain.gain.value = 0.018;
    panner.panningModel = "HRTF";
    panner.distanceModel = "inverse";
    panner.refDistance = 2;
    panner.maxDistance = 20;
    panner.positionX.value = 1.8;
    panner.positionY.value = 1.5;
    panner.positionZ.value = -5;
    oscillator.connect(gain).connect(panner).connect(this.context.destination);
    oscillator.start();
  }
}
