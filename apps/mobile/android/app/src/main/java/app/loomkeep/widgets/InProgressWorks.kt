package app.loomkeep.widgets

import android.content.Context
import androidx.annotation.StringRes
import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.glance.GlanceModifier
import androidx.glance.LocalContext
import androidx.glance.layout.Box
import androidx.glance.layout.Column
import androidx.glance.layout.Spacer
import androidx.glance.layout.fillMaxSize
import androidx.glance.layout.fillMaxWidth
import androidx.glance.layout.height
import app.loomkeep.R

/**
 * The domain an « En cours » widget shows, chosen in WidgetStyleActivity when
 * it is placed. Unset on those placed when it only had shows.
 */
val DOMAIN_KEY = stringPreferencesKey("domain")

enum class InProgressDomain(
    @param:StringRes val label: Int,
    @param:StringRes val title: Int,
    @param:StringRes val empty: Int,
    @param:StringRes val off: Int = R.string.widget_in_progress_off,
) {
    MEDIA(R.string.widget_shows, R.string.widget_to_watch_name, R.string.widget_to_watch_empty, R.string.widget_media_off),
    GAMES(R.string.widget_search_games, R.string.widget_in_progress_games, R.string.widget_in_progress_games_empty),
    BOOKS(R.string.widget_search_books, R.string.widget_in_progress_books, R.string.widget_in_progress_books_empty),
    PODCASTS(R.string.widget_podcasts, R.string.widget_in_progress_podcasts, R.string.widget_in_progress_podcasts_empty),
    ;

    companion object {
        /** The ones the account has on; all of them while that isn't known, or none is. */
        fun offered(feed: WidgetFeed?): List<InProgressDomain> =
            entries.filterNot { feed?.allOff(it.name) == true }.ifEmpty { entries }
    }
}

private val WidgetWork.percent: Int?
    get() = pageCount?.takeIf { it > 0 }?.let { (count * 100 / it).coerceIn(0, 100) }

/** "12 h 30", "p. 120" or "3 ep."; a game never timed has a dash. */
private fun WidgetWork.progress(context: Context): String = when (domain) {
    "GAMES" -> if (count > 0) durationLabel(count) else "–"
    "BOOKS" -> context.getString(R.string.widget_page, count)
    else -> context.getString(R.string.widget_episodes_short, count)
}

/** The line under the title of a ticket. */
private fun WidgetWork.detail(context: Context): String = when (domain) {
    "GAMES" -> context.getString(R.string.widget_game)
    "BOOKS" -> pageCount?.let { context.getString(R.string.widget_page_of, count, it) } ?: context.getString(R.string.widget_book)
    else -> latestEpisodeTitle.orEmpty()
}

private fun Map<String, Poster>.of(work: WidgetWork) = work.coverUrl?.let { this[it] }

@Composable
internal fun WorkBands(@StringRes title: Int, works: List<WidgetWork>, posters: Map<String, Poster>, cells: Cells) {
    val context = LocalContext.current
    val (cols, rows) = posterGrid(cells)

    if (cells.single) {
        WorkBand(works.first(), posters, GlanceModifier.fillMaxSize(), big = true)
        return
    }

    Column(modifier = GlanceModifier.fillMaxSize()) {
        WidgetHeader(context.getString(title), null, STYLE_POSTERS)
        Spacer(GlanceModifier.height(4.dp))
        Box(modifier = GlanceModifier.fillMaxWidth().defaultWeight()) {
            BandGrid(works.take(cols * rows), cols, rows) { work, modifier ->
                WorkBand(work, posters, modifier, big = false)
            }
        }
    }
}

@Composable
private fun WorkBand(work: WidgetWork, posters: Map<String, Poster>, modifier: GlanceModifier, big: Boolean) {
    val context = LocalContext.current
    BandTile(
        modifier = modifier,
        poster = posters.of(work),
        title = work.title,
        meta = listOfNotNull(work.progress(context), work.percent?.let { "$it %" }).joinToString(", "),
        metaLive = false,
        open = openApp(context, work.path),
        action = null,
        actionLabel = null,
        checked = false,
        big = big,
    )
}

@Composable
internal fun WorkTickets(@StringRes title: Int, works: List<WidgetWork>, posters: Map<String, Poster>, cells: Cells) {
    val context = LocalContext.current

    if (cells.single) {
        val work = works.first()
        SingleTicket(
            poster = posters.of(work),
            title = work.title,
            sub = work.detail(context),
            stubBig = work.percent?.let { "$it %" } ?: work.progress(context),
            stubSmall = context.getString(title),
            open = openApp(context, work.path),
            action = null,
            actionLabel = null,
            checked = false,
        )
        return
    }

    val stripHeight = if (cells.rows == 2) 42.dp else 50.dp
    Column(modifier = GlanceModifier.fillMaxSize()) {
        WidgetHeader(context.getString(title), null, STYLE_LIST)
        works.take(ticketCount(stripHeight)).forEach { work ->
            Spacer(GlanceModifier.height(4.dp))
            TicketStrip(
                height = stripHeight,
                stubWidth = if (cells.cols >= 4) 78.dp else 66.dp,
                stubTop = work.progress(context),
                stubBottom = work.percent?.let { "$it %" }.orEmpty(),
                stubLive = false,
                poster = posters.of(work),
                title = work.title,
                sub = work.detail(context),
                open = openApp(context, work.path),
                action = null,
                actionLabel = null,
                checked = false,
            )
        }
    }
}
