package io.github.xdgfx.everywhereiglow

import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.VibrationEffect.Composition
import android.os.VibratorManager
import android.view.HapticFeedbackConstants
import android.view.View

/** What the page's moments feel like. The names are `Feel` in src/trips.ts. */
class Touch(private val view: View) {
    private val vibrator = view.context.getSystemService(VibratorManager::class.java).defaultVibrator
    private val rich = vibrator.areAllPrimitivesSupported(
        Composition.PRIMITIVE_CLICK, Composition.PRIMITIVE_TICK, Composition.PRIMITIVE_THUD, Composition.PRIMITIVE_SLOW_RISE,
    )
    /** Makes it follow the phone's touch feedback setting. */
    private val asTouch = VibrationAttributes.createForUsage(VibrationAttributes.USAGE_TOUCH)

    /** A new one cuts short whatever is still going. */
    fun feel(what: String, strength: Float) {
        val pattern = if (rich) pattern(what, strength.coerceIn(0f, 1f)) else null
        if (pattern != null) vibrator.vibrate(pattern.compose(), asTouch) else tap(what)
    }

    private fun pattern(what: String, strength: Float): Composition? {
        val all = VibrationEffect.startComposition()
        return when (what) {
            "tick" -> all.addPrimitive(Composition.PRIMITIVE_CLICK, 0.3f + 0.7f * strength)
            // Cut short by the light, as it bursts.
            "gather" -> all.addPrimitive(Composition.PRIMITIVE_SLOW_RISE, strength)
            "light" -> all.addPrimitive(Composition.PRIMITIVE_THUD, strength)
            "burst" -> {
                all.addPrimitive(Composition.PRIMITIVE_THUD, strength)
                // Wings, getting further away. Over before the sticker lands.
                for (i in 0 until 7) all.addPrimitive(Composition.PRIMITIVE_TICK, (1f - 0.11f * i) * strength, 45 + 5 * i)
                all
            }
            "sticker" -> all.addPrimitive(Composition.PRIMITIVE_CLICK, 1f).addPrimitive(Composition.PRIMITIVE_CLICK, 0.6f, 50)
            "glint" -> all.addPrimitive(Composition.PRIMITIVE_TICK, 0.35f + 0.65f * strength)
            "lift" -> all.addPrimitive(Composition.PRIMITIVE_CLICK, 0.5f * strength)
            "land" -> all.addPrimitive(Composition.PRIMITIVE_THUD, 0.6f)
            else -> null
        }
    }

    /** Android's own taps, for phones that can't play patterns and for what needs no more. */
    private fun tap(what: String) {
        view.performHapticFeedback(
            when (what) {
                "tick", "glint", "lift" -> HapticFeedbackConstants.CLOCK_TICK
                "light", "burst" -> HapticFeedbackConstants.LONG_PRESS
                "sticker" -> HapticFeedbackConstants.CONFIRM
                "land" -> HapticFeedbackConstants.CONTEXT_CLICK
                "dark" -> HapticFeedbackConstants.REJECT
                else -> return
            }
        )
    }
}
