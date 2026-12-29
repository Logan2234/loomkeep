package app.loomkeep.widgets

import android.content.Context
import android.net.Uri
import java.time.Instant
import org.json.JSONArray
import org.json.JSONObject

/** A show in progress, as `GET /api/home-screen-widgets/feed` sends it. */
data class WidgetShow(
    val entryId: String,
    val title: String,
    val coverUrl: String?,
    val path: String,
    val episodeId: String,
    val seasonNumber: Int,
    val episodeNumber: Int,
    val watchedEpisodes: Int,
    val totalEpisodes: Int,
)

data class WidgetRelease(
    val kind: String,
    val title: String,
    val coverUrl: String?,
    val path: String,
    val seasonNumber: Int?,
    val episodeNumber: Int?,
    /** Epoch millis. */
    val airDate: Long,
    /** A game dated to a month only. */
    val monthOnly: Boolean,
)

/** The session timer, for « Chrono ». */
data class WidgetTimer(
    val domain: String,
    val entryId: String,
    val title: String,
    val coverUrl: String?,
    val path: String,
    val elapsedSeconds: Long,
    val paused: Boolean,
)

/** A game or book's latest session, which « Chrono » can start again. */
data class WidgetSession(
    val domain: String,
    val entryId: String,
    val title: String,
    val coverUrl: String?,
    val path: String,
    val durationMinutes: Int,
    /** Epoch millis. */
    val occurredAt: Long,
)

/** « Série et niveau ». */
data class WidgetProgression(
    val level: Int,
    val xpInLevel: Int,
    val xpToNext: Int,
    val streakDays: Int,
    val streakSecuredToday: Boolean,
    /** "YYYY-MM-DD" in the account's time zone. */
    val today: String,
    val activeDays: Set<String>,
)

/** Something just added to the library, for « Recherche ». */
data class WidgetAdded(val kind: String, val title: String, val coverUrl: String?, val path: String)

/** A game, a book or a podcast under way, for « En cours ». */
data class WidgetWork(
    val domain: String,
    val title: String,
    val coverUrl: String?,
    val path: String,
    /** Minutes played, current page, or episodes waiting. */
    val count: Int,
    val pageCount: Int? = null,
    val latestEpisodeTitle: String? = null,
)

// Every part but the first two is optional: an instance older than the app
// doesn't send them, and a part no placed widget reads comes back empty.
data class WidgetFeed(
    val toWatch: List<WidgetShow>,
    val releases: List<WidgetRelease>,
    val timer: WidgetTimer? = null,
    val sessions: List<WidgetSession> = emptyList(),
    val weekMinutes: Int = 0,
    val progression: WidgetProgression? = null,
    val added: List<WidgetAdded> = emptyList(),
    val inProgress: List<WidgetWork> = emptyList(),
    /** Null from an instance older than the app, which doesn't say. */
    val enabledDomains: Set<String>? = null,
) {
    /** Whether all of these domains are known to be off: the widget showing them has nothing to say. */
    fun allOff(vararg domains: String) = enabledDomains != null && domains.none { it in enabledDomains }

    companion object {
        fun parse(json: String): WidgetFeed {
            val root = JSONObject(json)
            return WidgetFeed(
                toWatch = root.getJSONArray("toWatch").objects().map { show ->
                    val next = show.getJSONObject("next")
                    WidgetShow(
                        entryId = show.getString("entryId"),
                        title = show.getString("title"),
                        coverUrl = show.optStringOrNull("coverUrl"),
                        path = show.getString("path"),
                        episodeId = next.getString("episodeId"),
                        seasonNumber = next.getInt("seasonNumber"),
                        episodeNumber = next.getInt("episodeNumber"),
                        watchedEpisodes = show.getInt("watchedEpisodes"),
                        totalEpisodes = show.getInt("totalEpisodes"),
                    )
                },
                releases = root.getJSONArray("releases").objects().map { release ->
                    WidgetRelease(
                        kind = release.getString("kind"),
                        title = release.getString("title"),
                        coverUrl = release.optStringOrNull("coverUrl"),
                        path = release.getString("path"),
                        seasonNumber = release.optIntOrNull("seasonNumber"),
                        episodeNumber = release.optIntOrNull("episodeNumber"),
                        airDate = parseIsoDate(release.getString("airDate")),
                        monthOnly = release.optString("releasePrecision") == "MONTH",
                    )
                },
                timer = root.optJSONObject("timer")?.let { timer ->
                    WidgetTimer(
                        domain = timer.getString("domain"),
                        entryId = timer.getString("entryId"),
                        title = timer.getString("title"),
                        coverUrl = timer.optStringOrNull("coverUrl"),
                        path = timer.getString("path"),
                        elapsedSeconds = timer.getLong("elapsedSeconds"),
                        paused = timer.getBoolean("paused"),
                    )
                },
                sessions = root.optJSONArray("sessions")?.objects().orEmpty().map { session ->
                    WidgetSession(
                        domain = session.getString("domain"),
                        entryId = session.getString("entryId"),
                        title = session.getString("title"),
                        coverUrl = session.optStringOrNull("coverUrl"),
                        path = session.getString("path"),
                        durationMinutes = session.getInt("durationMinutes"),
                        occurredAt = parseIsoDate(session.getString("occurredAt")),
                    )
                },
                weekMinutes = root.optInt("weekMinutes"),
                enabledDomains = root.optJSONArray("enabledDomains")?.let { domains ->
                    (0 until domains.length()).map(domains::getString).toSet()
                },
                progression = root.optJSONObject("progression")?.let { progression ->
                    val activeDays = progression.getJSONArray("activeDays")
                    WidgetProgression(
                        level = progression.getInt("level"),
                        xpInLevel = progression.getInt("xpInLevel"),
                        xpToNext = progression.getInt("xpToNext"),
                        streakDays = progression.getInt("streakDays"),
                        streakSecuredToday = progression.getBoolean("streakSecuredToday"),
                        today = progression.getString("today"),
                        activeDays = (0 until activeDays.length()).map(activeDays::getString).toSet(),
                    )
                },
                added = root.optJSONArray("added")?.objects().orEmpty().map { added ->
                    WidgetAdded(
                        kind = added.getString("kind"),
                        title = added.getString("title"),
                        coverUrl = added.optStringOrNull("coverUrl"),
                        path = added.getString("path"),
                    )
                },
                inProgress = root.optJSONArray("inProgress")?.objects().orEmpty().map { work ->
                    WidgetWork(
                        domain = work.getString("domain"),
                        title = work.getString("title"),
                        coverUrl = work.optStringOrNull("coverUrl"),
                        path = work.getString("path"),
                        count = work.getInt("count"),
                        pageCount = work.optIntOrNull("pageCount"),
                        latestEpisodeTitle = work.optStringOrNull("latestEpisodeTitle"),
                    )
                },
            )
        }
    }
}

private fun parseIsoDate(iso: String): Long = Instant.parse(iso).toEpochMilli()

private fun JSONArray.objects(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }

private fun JSONObject.optStringOrNull(key: String): String? =
    if (isNull(key)) null else optString(key).ifEmpty { null }

private fun JSONObject.optIntOrNull(key: String): Int? = if (isNull(key)) null else optInt(key)

/**
 * What the widgets keep on the device: the token and instance the app handed
 * them (HomeScreenWidgetsPlugin), and the last feed, drawn while offline.
 */
object WidgetStore {
    private const val PREFS = "home_screen_widgets"
    private const val TOKEN = "token"
    private const val ORIGIN = "origin"
    private const val FEED = "feed"
    private const val FEED_AT = "feed_at"
    private const val FEED_PARTS = "feed_parts"

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun connect(context: Context, token: String, serverUrl: String) {
        val server = Uri.parse(serverUrl)
        prefs(context).edit()
            .putString(TOKEN, token)
            .putString(ORIGIN, "${server.scheme}://${server.encodedAuthority}")
            .apply()
    }

    /** Signed out, in the app or because the session ended: the cached feed goes too. */
    fun disconnect(context: Context) {
        prefs(context).edit().clear().apply()
    }

    fun token(context: Context): String? = prefs(context).getString(TOKEN, null)

    fun origin(context: Context): String? = prefs(context).getString(ORIGIN, null)

    fun saveFeed(context: Context, json: String, parts: Set<String>) {
        prefs(context).edit()
            .putString(FEED, json)
            .putLong(FEED_AT, System.currentTimeMillis())
            .putStringSet(FEED_PARTS, parts)
            .apply()
    }

    /** What the cached feed was asked for: a widget placed since needs its own part. */
    fun feedParts(context: Context): Set<String> = prefs(context).getStringSet(FEED_PARTS, null).orEmpty()

    fun feed(context: Context): WidgetFeed? =
        prefs(context).getString(FEED, null)?.let { runCatching { WidgetFeed.parse(it) }.getOrNull() }

    fun feedAge(context: Context): Long =
        System.currentTimeMillis() - prefs(context).getLong(FEED_AT, 0)
}
