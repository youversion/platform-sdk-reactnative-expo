import type { AudioTransport, AudioTransportListener } from '../native/bible-audio-types'

export class FakeAudioTransport implements AudioTransport {
  loadCalls = 0
  playCalls = 0
  pauseCalls = 0
  unloadCalls = 0
  seekCalls = 0
  rate = 1
  url: string | null = null
  startSeconds = 0
  endSeconds = 0
  positionSeconds = 0
  loadGate: Promise<void> | null = null
  private loadEpoch = 0
  private listener: AudioTransportListener | null = null

  async load(url: string, startSeconds: number, endSeconds: number): Promise<void> {
    const epoch = ++this.loadEpoch
    this.loadCalls += 1
    if (this.loadGate !== null) {
      await this.loadGate
    }
    if (epoch !== this.loadEpoch) {
      return
    }
    this.url = url
    this.startSeconds = startSeconds
    this.endSeconds = endSeconds
    this.positionSeconds = startSeconds
  }

  async play(): Promise<void> {
    this.playCalls += 1
    this.listener?.onProgress(this.positionSeconds)
  }

  async pause(): Promise<void> {
    this.pauseCalls += 1
  }

  /** A pause that came from the player, not from `pause()`. */
  pauseFromPlayer(): void {
    this.listener?.onPaused()
  }

  async unload(): Promise<void> {
    this.loadEpoch += 1
    this.unloadCalls += 1
    this.url = null
  }

  async seek(seconds: number): Promise<void> {
    this.seekCalls += 1
    this.positionSeconds = seconds
    this.listener?.onProgress(seconds)
  }

  setRate(rate: number): void {
    this.rate = rate
  }

  subscribe(listener: AudioTransportListener): () => void {
    this.listener = listener
    return () => {
      if (this.listener === listener) {
        this.listener = null
      }
    }
  }

  setPosition(positionSeconds: number): void {
    this.positionSeconds = positionSeconds
    this.listener?.onProgress(positionSeconds)
  }

  end(): void {
    this.listener?.onEnded()
  }

  fail(): void {
    this.listener?.onFailed()
  }
}
