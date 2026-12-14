package expo.modules.bibleaudioclipbounds

import android.os.Handler
import android.os.Looper
import androidx.media3.exoplayer.PlayerMessage
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.ExoPlayer
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.sharedobjects.SharedRef
import java.util.concurrent.CountDownLatch

private const val END_EARLY_MS = 10L

@OptIn(UnstableApi::class)
class BibleAudioClipBoundsModule : Module() {
  private val clipEnds = HashMap<ExoPlayer, PlayerMessage>()

  override fun definition() = ModuleDefinition {
    Name("BibleAudioClipBounds")

    Function("setClipEnd") { player: SharedRef<ExoPlayer>, endSeconds: Double ->
      val exoPlayer = player.ref
      runOnPlayerThread(exoPlayer) {
        cancelClipEnd(exoPlayer)
        val endPositionMs = (endSeconds * 1000.0).toLong() - END_EARLY_MS
        if (endPositionMs <= 0L) {
          return@runOnPlayerThread
        }
        val message = exoPlayer
          .createMessage { _, _ ->
            clipEnds.remove(exoPlayer)
            // isPlaying is false while buffering. playWhenReady is still true.
            if (exoPlayer.playWhenReady) {
              exoPlayer.pause()
            }
          }
          .setPosition(endPositionMs)
          .setLooper(exoPlayer.applicationLooper)
          .send()
        clipEnds[exoPlayer] = message
      }
    }

    Function("clearClipEnd") { player: SharedRef<ExoPlayer> ->
      val exoPlayer = player.ref
      runOnPlayerThread(exoPlayer) {
        cancelClipEnd(exoPlayer)
      }
    }
  }

  private fun cancelClipEnd(exoPlayer: ExoPlayer) {
    clipEnds.remove(exoPlayer)?.cancel()
  }

  // Expo Function runs on the JS thread. Media3 checks the player thread inside createMessage.
  private fun runOnPlayerThread(exoPlayer: ExoPlayer, action: () -> Unit) {
    val looper = exoPlayer.applicationLooper
    if (Looper.myLooper() == looper) {
      action()
      return
    }
    val done = CountDownLatch(1)
    var error: Throwable? = null
    val posted = Handler(looper).post {
      try {
        action()
      } catch (thrown: Throwable) {
        error = thrown
      } finally {
        done.countDown()
      }
    }
    if (!posted) {
      throw IllegalStateException("bible audio clip end: player thread is gone")
    }
    done.await()
    val thrown = error
    if (thrown != null) {
      throw thrown
    }
  }
}
