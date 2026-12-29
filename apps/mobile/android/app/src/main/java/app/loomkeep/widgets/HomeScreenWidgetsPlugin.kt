package app.loomkeep.widgets

import android.content.Context
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.updateAll
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

object HomeScreenWidgets {
    /**
     * The parts of the feed each widget reads (`?include=`). « Sorties » asks
     * for albums apart: an instance only sends them to an app that draws them.
     */
    private val PARTS = mapOf(
        ToWatchWidget::class.java to listOf("toWatch"),
        InProgressWidget::class.java to listOf("inProgress"),
        ReleasesWidget::class.java to listOf("releases", "albumReleases"),
        ChronoWidget::class.java to listOf("timer"),
        StreakWidget::class.java to listOf("progression"),
        SearchWidget::class.java to listOf("added"),
    )

    /** What the placed widgets read: none placed, no reason to ask the instance. */
    suspend fun parts(context: Context): Set<String> {
        val manager = GlanceAppWidgetManager(context)
        return PARTS.filterKeys { manager.getGlanceIds(it).isNotEmpty() }.values.flatten().toSet()
    }

    suspend fun updateAll(context: Context) {
        ToWatchWidget().updateAll(context)
        InProgressWidget().updateAll(context)
        ReleasesWidget().updateAll(context)
        ChronoWidget().updateAll(context)
        StreakWidget().updateAll(context)
        SearchWidget().updateAll(context)
    }

    fun forReceiver(receiverClass: String): GlanceAppWidget = when (receiverClass) {
        InProgressWidgetReceiver::class.java.name -> InProgressWidget()
        ReleasesWidgetReceiver::class.java.name -> ReleasesWidget()
        ChronoWidgetReceiver::class.java.name -> ChronoWidget()
        StreakWidgetReceiver::class.java.name -> StreakWidget()
        SearchWidgetReceiver::class.java.name -> SearchWidget()
        else -> ToWatchWidget()
    }
}

/**
 * How the web hands the widgets their token (src/lib/native/home-screen-widgets.ts):
 * its presence also tells the web this APK has the widgets.
 */
@CapacitorPlugin(name = "HomeScreenWidgets")
class HomeScreenWidgetsPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    override fun load() {
        val context = context.applicationContext
        scope.launch { WidgetPreviews.publish(context) }
    }

    @PluginMethod
    fun connect(call: PluginCall) {
        val token = call.getString("token") ?: return call.reject("token is required")
        WidgetStore.connect(context, token, bridge.serverUrl)
        redraw(refetch = true)
        call.resolve()
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        WidgetStore.disconnect(context)
        redraw(refetch = false)
        call.resolve()
    }

    @PluginMethod
    fun refresh(call: PluginCall) {
        redraw(refetch = true)
        call.resolve()
    }

    private fun redraw(refetch: Boolean) {
        val context = context.applicationContext
        scope.launch {
            if (HomeScreenWidgets.parts(context).isEmpty()) return@launch
            WidgetRepository.refresh(context, force = refetch)
            // Starts a session for a widget that has none; a running one
            // already redraws from WidgetRepository.snapshot.
            HomeScreenWidgets.updateAll(context)
        }
    }

    override fun handleOnDestroy() {
        scope.cancel()
    }
}
