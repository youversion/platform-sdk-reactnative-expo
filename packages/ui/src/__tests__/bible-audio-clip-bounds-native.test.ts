import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

import packageJson from '../../package.json'

const packageRoot = resolve(__dirname, '../..')

describe('bible audio clip bounds native module', () => {
  it('imports PlayerMessage from Media3 ExoPlayer', () => {
    const source = readFileSync(
      join(
        packageRoot,
        'android/src/main/java/expo/modules/bibleaudioclipbounds/BibleAudioClipBoundsModule.kt',
      ),
      'utf8',
    )
    expect(source).toContain('import androidx.media3.exoplayer.PlayerMessage')
    expect(source.includes('import androidx.media3.common.PlayerMessage')).toBe(false)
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
