import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import packageJson from '../../package.json'

const packageRoot = resolve(__dirname, '../..')

describe('bible audio clip bounds native module', () => {
  it('loads the native helper through the declared Expo peer', () => {
    const source = readFileSync(join(packageRoot, 'src/native/bible-audio-clip-bounds.ts'), 'utf8')
    expect(source).toContain("from 'expo'")
    expect(source.includes("from 'expo-modules-core'")).toBe(false)
  })

  it('imports PlayerMessage from Media3 ExoPlayer', () => {
    const source = androidModuleSource()
    expect(source).toContain('import androidx.media3.exoplayer.PlayerMessage')
    expect(source.includes('import androidx.media3.common.PlayerMessage')).toBe(false)
  })

  it('pauses a buffering player at the clip end', () => {
    const source = androidModuleSource()
    expect(source).toContain('exoPlayer.playWhenReady')
    expect(source.includes('if (exoPlayer.isPlaying)')).toBe(false)
  })

  it('sets up clip-end messages on the player application thread', () => {
    const source = androidModuleSource()
    expect(source).toContain('runOnPlayerThread')
    expect(source).toContain('exoPlayer.applicationLooper')
    expect(source).toContain('Handler(looper).post')
    expect(source).toContain('done.await()')
  })

  it('ships an iOS podspec that compiles the Swift module', () => {
    const iosDir = join(packageRoot, 'ios')
    const podspecs = readdirSync(iosDir).filter((name) => name.endsWith('.podspec'))
    expect(podspecs).toEqual(['BibleAudioClipBounds.podspec'])
    expect(packageJson.files).toContain('ios')

    const podspec = readFileSync(join(iosDir, podspecs[0] ?? ''), 'utf8')
    expect(podspec).toContain("s.name           = 'BibleAudioClipBounds'")
    expect(podspec).toContain("s.dependency 'ExpoModulesCore'")
    expect(podspec).toContain("s.source_files = '**/*.{h,m,swift}'")
    expect(readdirSync(iosDir)).toContain('BibleAudioClipBoundsModule.swift')
  })
})

function androidModuleSource(): string {
  return readFileSync(
    join(
      packageRoot,
      'android/src/main/java/expo/modules/bibleaudioclipbounds/BibleAudioClipBoundsModule.kt',
    ),
    'utf8',
  )
}
