import type { AudioTransport, BibleAudioClip, PlaybackSnapshot } from './bible-audio-types'

type InternalPlaybackEvent =
  | { kind: 'started' }
  | { kind: 'paused' }
  | { kind: 'resumed' }
  | { kind: 'completed' }
  | { kind: 'failed' }

export class BibleAudioPlayback {
  private readonly transport: AudioTransport
  private readonly listeners = new Set<() => void>()
  private current: PlaybackSnapshot = { status: 'idle' }
  private generation = 0
  // Per kind, so a later seek cannot hide a failed resume; a pause or new generation supersedes both.
  private actionSeq = { play: 0, seek: 0 }
  private activeOwnerId: string | null = null
  private activeScopeId: string | null = null
  private isPlaybackRequested = false
  private ready = false
  private hasStarted = false
  private nativeInterrupted = false
  private seeking = false
  private progress: number | null = null
  private positionSeconds = 0
  private pendingSeekSeconds: number | null = null
  private completedOwnerId: string | null = null
  private interrupted: { ownerId: string; positionSeconds: number } | null = null
  private rate = 1
  private clipStart = 0
  private clipEnd = 0
  private loadedClip: BibleAudioClip | null = null
  private onStarted: (() => void) | undefined
  private onStopped: (() => void) | undefined
  private onError: (() => void) | undefined

  constructor(transport: AudioTransport) {
    this.transport = transport
    transport.subscribe({
      onProgress: (positionSeconds) => {
        if (this.seeking) {
          return
        }
        if (this.nativeInterrupted && this.activeOwnerId !== null) {
          this.resumeFromPlayer(positionSeconds)
          return
        }
        if (this.hasStarted && this.isPlaybackRequested) {
          this.updateProgress(positionSeconds)
        }
      },
      onPaused: () => {
        if (!this.isPlaybackRequested || !this.hasStarted || this.seeking) {
          return
        }
        this.pauseFromPlayer()
      },
      onEnded: () => {
        if (!this.seeking) {
          this.completedOwnerId = this.activeOwnerId
          this.handle({ kind: 'completed' })
          this.endPlayback()
        }
      },
      onFailed: () => {
        this.failPlayback()
      },
    })
  }

  readonly subscribe = (onStoreChange: () => void): (() => void) => {
    this.listeners.add(onStoreChange)
    return () => {
      this.listeners.delete(onStoreChange)
    }
  }

  readonly getSnapshot = (): PlaybackSnapshot => this.current

  toggle(
    clip: BibleAudioClip,
    ownerId: string,
    scopeId: string,
    onStarted: (() => void) | undefined,
    onStopped: (() => void) | undefined,
    onError?: () => void,
  ): void {
    if (this.activeOwnerId === ownerId && this.isPlaybackRequested) {
      this.pause()
      return
    }

    this.nativeInterrupted = false
    this.interrupted = null
    if (this.activeOwnerId !== ownerId) {
      this.endPlayback()
      this.activeOwnerId = ownerId
      this.activeScopeId = scopeId
    }

    const resuming =
      this.ready && this.loadedClip !== null && sameClip(this.loadedClip, clip)
    this.onStarted = onStarted
    this.onStopped = onStopped
    this.onError = onError
    this.isPlaybackRequested = true
    this.clipStart = clip.startSeconds
    this.clipEnd = clip.endSeconds
    this.publish()
    this.schedulePlayback(clip, resuming)
  }

  stopOwner(ownerId: string): void {
    if (this.activeOwnerId === ownerId) {
      this.endPlayback()
    }
  }

  stopScope(scopeId: string): void {
    if (this.activeScopeId === scopeId) {
      this.endPlayback()
    }
  }

  /** Stops for backgrounding; the owner can recover its position with `takeInterruptedPosition`. */
  stopAll(): void {
    if (this.activeOwnerId === null) {
      return
    }
    this.interrupted = { ownerId: this.activeOwnerId, positionSeconds: this.positionSeconds }
    this.endPlayback()
  }

  isOwnerPlaying(ownerId: string): boolean {
    return this.activeOwnerId === ownerId && this.isPlaybackRequested
  }

  getOwnerPosition(ownerId: string): number | null {
    if (this.activeOwnerId !== ownerId) {
      return null
    }
    return this.positionSeconds
  }

  takeInterruptedPosition(ownerId: string): number | null {
    if (this.interrupted?.ownerId !== ownerId) {
      return null
    }
    const { positionSeconds } = this.interrupted
    this.interrupted = null
    return positionSeconds
  }

  getCompletedOwnerId(): string | null {
    return this.completedOwnerId
  }

  acknowledgeCompleted(ownerId: string): void {
    if (this.completedOwnerId === ownerId) {
      this.completedOwnerId = null
    }
  }

  /** Starts or resumes a clip for the Reader. `at` null resumes the active owner. */
  playOwned(
    clip: BibleAudioClip,
    ownerId: string,
    scopeId: string,
    at: number | null,
    rate: number,
  ): void {
    const sameOwner = this.activeOwnerId === ownerId
    this.interrupted = null
    if (!sameOwner) {
      this.endPlayback()
      this.activeOwnerId = ownerId
      this.activeScopeId = scopeId
    }
    if (this.completedOwnerId === ownerId) {
      this.completedOwnerId = null
    }
    this.rate = rate
    this.transport.setRate(rate)
    this.onStarted = undefined
    this.onStopped = undefined
    this.onError = undefined
    this.isPlaybackRequested = true
    this.clipStart = clip.startSeconds
    this.clipEnd = clip.endSeconds
    const loaded = this.ready && this.loadedClip !== null && sameClip(this.loadedClip, clip)
    if (at === null && sameOwner && loaded) {
      this.hasStarted = true
      this.publish()
      this.guardAction('play', this.transport.play())
      return
    }
    const start = at ?? clip.startSeconds
    this.positionSeconds = start
    this.publish()
    this.schedulePlayback(clip, false, start)
  }

  pauseOwned(ownerId: string): void {
    if (this.activeOwnerId !== ownerId) {
      return
    }
    this.pause()
  }

  seekOwned(ownerId: string, seconds: number): void {
    if (this.activeOwnerId !== ownerId) {
      return
    }
    this.positionSeconds = seconds
    const duration = this.clipEnd - this.clipStart
    if (duration > 0) {
      this.progress = Math.min(Math.max((seconds - this.clipStart) / duration, 0), 1)
    }
    this.publish()
    if (!this.ready) {
      // The clip is still loading; preparePlayback applies this once it lands.
      this.pendingSeekSeconds = seconds
      return
    }
    this.guardAction('seek', this.transport.seek(seconds))
  }

  /** Quick paths skip preparePlayback, so their native failures end playback here unless a newer request superseded them. */
  private guardAction(kind: 'play' | 'seek', task: Promise<void>): void {
    this.actionSeq[kind] += 1
    const seq = this.actionSeq[kind]
    const generation = this.generation
    task.catch(() => {
      if (seq === this.actionSeq[kind] && generation === this.generation) {
        this.failPlayback()
      }
    })
  }

  setOwnedRate(ownerId: string, rate: number): void {
    if (this.activeOwnerId !== ownerId) {
      return
    }
    this.rate = rate
    this.transport.setRate(rate)
  }

  private schedulePlayback(clip: BibleAudioClip, resuming: boolean, startSeconds = clip.startSeconds): void {
    this.generation += 1
    const generation = this.generation
    this.pendingSeekSeconds = null
    const needsLoad =
      !this.ready || this.loadedClip === null || !sameClip(this.loadedClip, clip)
    this.seeking = needsLoad
    void this.preparePlayback(clip, resuming, needsLoad, generation, startSeconds)
  }

  private async preparePlayback(
    clip: BibleAudioClip,
    resuming: boolean,
    needsLoad: boolean,
    generation: number,
    startSeconds: number,
  ): Promise<void> {
    try {
      if (needsLoad) {
        await this.transport.load(clip.url, startSeconds, clip.endSeconds)
        if (generation !== this.generation) {
          return
        }
        this.loadedClip = clip
      } else if (!resuming) {
        await this.transport.seek(startSeconds)
        if (generation !== this.generation) {
          return
        }
      }
      let startPosition = startSeconds
      while (this.pendingSeekSeconds !== null) {
        startPosition = this.pendingSeekSeconds
        this.pendingSeekSeconds = null
        await this.transport.seek(startPosition)
        if (generation !== this.generation) {
          return
        }
      }
      this.transport.setRate(this.rate)
      this.ready = true
      this.seeking = false
      if (!this.isPlaybackRequested) {
        return
      }
      await this.transport.play()
      if (generation !== this.generation || !this.isPlaybackRequested) {
        return
      }
      if (!this.hasStarted) {
        this.hasStarted = true
        this.handle({ kind: resuming ? 'resumed' : 'started' })
        if (!resuming) {
          this.updateProgress(startPosition)
        }
      }
    } catch {
      if (generation === this.generation) {
        this.failPlayback()
      }
    }
  }

  private failPlayback(): void {
    this.onError?.()
    this.handle({ kind: 'failed' })
    this.endPlayback()
  }

  private pause(): void {
    this.nativeInterrupted = false
    this.applyPause(true)
  }

  private pauseFromPlayer(): void {
    this.nativeInterrupted = true
    this.applyPause(false)
  }

  private resumeFromPlayer(positionSeconds: number): void {
    this.nativeInterrupted = false
    this.isPlaybackRequested = true
    this.hasStarted = true
    this.handle({ kind: 'resumed' })
    this.updateProgress(positionSeconds)
    this.publish()
  }

  private applyPause(pauseTransport: boolean): void {
    if (!this.ready) {
      this.endPlayback()
      return
    }
    this.isPlaybackRequested = false
    // A pause supersedes a resume or seek still in flight.
    this.actionSeq.play += 1
    this.actionSeq.seek += 1
    if (pauseTransport) {
      void this.transport.pause()
    }
    if (this.hasStarted) {
      this.hasStarted = false
      this.handle({ kind: 'paused' })
    }
    this.publish()
  }

  private endPlayback(): void {
    const didStop = this.hasStarted ? this.onStopped : undefined
    this.generation += 1
    void this.transport.unload()
    this.isPlaybackRequested = false
    this.ready = false
    this.hasStarted = false
    this.nativeInterrupted = false
    this.activeOwnerId = null
    this.activeScopeId = null
    this.progress = null
    this.pendingSeekSeconds = null
    this.loadedClip = null
    this.seeking = false
    // Rate belongs to the Reader session; `playOwned` passes it each time, and BibleCard never sets one.
    this.rate = 1
    this.onStarted = undefined
    this.onStopped = undefined
    this.onError = undefined
    this.publish()
    didStop?.()
  }

  private handle(event: InternalPlaybackEvent): void {
    switch (event.kind) {
      case 'started':
      case 'resumed':
        this.onStarted?.()
        break
      case 'paused':
        this.onStopped?.()
        break
      case 'completed':
      case 'failed':
        break
    }
  }

  private updateProgress(positionSeconds: number): void {
    const duration = this.clipEnd - this.clipStart
    if (!Number.isFinite(positionSeconds) || duration <= 0) {
      return
    }
    this.positionSeconds = positionSeconds
    const next = Math.min(Math.max((positionSeconds - this.clipStart) / duration, 0), 1)
    if (this.progress === next) {
      return
    }
    this.progress = next
    this.publish()
  }

  private buildSnapshot(): PlaybackSnapshot {
    if (this.activeOwnerId === null || this.activeScopeId === null) {
      return { status: 'idle' }
    }
    const progress = this.progress ?? 0
    if (this.isPlaybackRequested) {
      return {
        status: 'playing',
        ownerId: this.activeOwnerId,
        scopeId: this.activeScopeId,
        progress,
      }
    }
    return {
      status: 'paused',
      ownerId: this.activeOwnerId,
      scopeId: this.activeScopeId,
      progress,
    }
  }

  private publish(): void {
    const next = this.buildSnapshot()
    if (sameSnapshot(this.current, next)) {
      return
    }
    this.current = next
    for (const listener of this.listeners) {
      listener()
    }
  }
}

function sameClip(left: BibleAudioClip, right: BibleAudioClip): boolean {
  return (
    left.url === right.url &&
    left.startSeconds === right.startSeconds &&
    left.endSeconds === right.endSeconds
  )
}

function sameSnapshot(left: PlaybackSnapshot, right: PlaybackSnapshot): boolean {
  if (left.status === 'idle' && right.status === 'idle') {
    return true
  }
  if (left.status === 'idle' || right.status === 'idle') {
    return false
  }
  return (
    left.status === right.status &&
    left.ownerId === right.ownerId &&
    left.scopeId === right.scopeId &&
    left.progress === right.progress
  )
}
