package expo.modules.bibleaudioclipbounds

import android.os.Looper
import androidx.media3.exoplayer.PlayerMessage
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.sharedobjects.SharedRef

private const val END_EARLY_MS = 10L

@OptIn(UnstableApi::class)
class BibleAudioClipBoundsModule : Module() {
  private val clipEnds = HashMap<ExoPlayer, PlayerMessage>()

  override fun definition() = ModuleDefinition {
    Name("BibleAudioClipBounds")

    Function("setClipEnd") { player: SharedRef<ExoPlayer>, endSeconds: Double ->
      val exoPlayer = player.ref
      cancelClipEnd(exoPlayer)
      val endPositionMs = (endSeconds * 1000.0).toLong() - END_EARLY_MS
      if (endPositionMs <= 0L) {
        return@Function
      }
      val message = exoPlayer
        .createMessage { _, _ ->
          clipEnds.remove(exoPlayer)
          if (exoPlayer.isPlaying) {
            exoPlayer.pause()
          }
        }
        .setPosition(endPositionMs)
        .setLooper(Looper.getMainLooper())
        .send()
      clipEnds[exoPlayer] = message
    }

    Function("clearClipEnd") { player: SharedRef<ExoPlayer> ->
      cancelClipEnd(player.ref)
    }
  }

  private fun cancelClipEnd(exoPlayer: ExoPlayer) {
    clipEnds.remove(exoPlayer)?.cancel()
  }
}
