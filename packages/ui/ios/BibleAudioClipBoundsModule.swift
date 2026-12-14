import AVFoundation
import ExpoModulesCore

public class BibleAudioClipBoundsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("BibleAudioClipBounds")

    Function("setClipEnd") { (player: SharedRef<AVPlayer>, endSeconds: Double) in
      let end = CMTime(seconds: endSeconds, preferredTimescale: 1000)
      player.ref.currentItem?.forwardPlaybackEndTime = end
    }

    Function("clearClipEnd") { (player: SharedRef<AVPlayer>) in
      player.ref.currentItem?.forwardPlaybackEndTime = .invalid
    }
  }
}
