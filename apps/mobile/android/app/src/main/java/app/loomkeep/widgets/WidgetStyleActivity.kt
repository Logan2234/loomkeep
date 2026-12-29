package app.loomkeep.widgets

import android.appwidget.AppWidgetManager
import android.content.Intent
import android.os.Bundle
import androidx.annotation.StringRes
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.datastore.preferences.core.Preferences
import androidx.glance.appwidget.GlanceAppWidget
import androidx.glance.appwidget.GlanceAppWidgetManager
import androidx.glance.appwidget.state.getAppWidgetState
import androidx.glance.appwidget.state.updateAppWidgetState
import androidx.glance.state.PreferencesGlanceStateDefinition
import app.loomkeep.R
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch

/**
 * A widget's settings (long press › settings, Android 12+): posters or list,
 * after the domain for « En cours ». That one also opens when it is placed;
 * so do the others before Android 12, since those releases can't skip it.
 */
class WidgetStyleActivity : AppCompatActivity() {
    private val scope = MainScope()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)

        val appWidgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()

        scope.launch {
            val glanceId = GlanceAppWidgetManager(this@WidgetStyleActivity).getGlanceIdBy(appWidgetId)
            val current = getAppWidgetState(this@WidgetStyleActivity, PreferencesGlanceStateDefinition, glanceId)

            if (widgetOf(appWidgetId) is ToWatchWidget) {
                askDomain(current) { domain -> askStyle(current) { style -> save(appWidgetId, style, domain) } }
            } else {
                askStyle(current) { style -> save(appWidgetId, style, null) }
            }
        }
    }

    private fun askDomain(current: Preferences, chosen: (String) -> Unit) {
        val domains = InProgressDomain.offered(WidgetStore.feed(this))
        ask(
            R.string.widget_domain_title,
            domains.map { getString(it.label) },
            domains.indexOfFirst { it.name == (current[DOMAIN_KEY] ?: InProgressDomain.MEDIA.name) },
        ) { chosen(domains[it].name) }
    }

    private fun askStyle(current: Preferences, chosen: (String) -> Unit) {
        val styles = listOf(STYLE_POSTERS, STYLE_LIST)
        ask(
            R.string.widget_style_title,
            listOf(getString(R.string.widget_style_posters), getString(R.string.widget_style_list)),
            styles.indexOf(current[STYLE_KEY] ?: STYLE_POSTERS),
        ) { chosen(styles[it]) }
    }

    private fun ask(@StringRes title: Int, choices: List<String>, current: Int, chosen: (Int) -> Unit) {
        AlertDialog.Builder(this)
            .setTitle(title)
            .setSingleChoiceItems(choices.toTypedArray(), current) { dialog, which ->
                dialog.dismiss()
                chosen(which)
            }
            .setOnCancelListener { finish() }
            .show()
    }

    private fun widgetOf(appWidgetId: Int): GlanceAppWidget {
        val provider = AppWidgetManager.getInstance(this).getAppWidgetInfo(appWidgetId)?.provider
        return HomeScreenWidgets.forReceiver(provider?.className.orEmpty())
    }

    private fun save(appWidgetId: Int, style: String, domain: String?) = scope.launch {
        val glanceId = GlanceAppWidgetManager(this@WidgetStyleActivity).getGlanceIdBy(appWidgetId)
        updateAppWidgetState(this@WidgetStyleActivity, glanceId) {
            it[STYLE_KEY] = style
            if (domain != null) it[DOMAIN_KEY] = domain
        }
        widgetOf(appWidgetId).update(this@WidgetStyleActivity, glanceId)
        setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, appWidgetId))
        finish()
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }
}
