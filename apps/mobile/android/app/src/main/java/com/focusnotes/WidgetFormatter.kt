package com.focusnotes

import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/** 小部件展示文本的无 Android 依赖纯函数，便于本地 JVM 单测。 */
object WidgetFormatter {
    data class AnniversaryInput(
        val title: String,
        val dueAt: String,
        val tags: List<String>,
        val completed: Boolean = false,
        val deleted: Boolean = false,
    )

    data class CountdownRow(val title: String, val days: Long, val text: String)

    /** ISO UTC 时间转本地 MM月dd日 HH:mm；空值或非法值给兜底文案。 */
    fun formatDue(iso: String): String {
        if (iso.isBlank()) return "无截止时间"
        return try {
            val parser = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            val date = parser.parse(iso) ?: return "截止时间待确认"
            SimpleDateFormat("MM月dd日 HH:mm", Locale.CHINA).format(date)
        } catch (_: Exception) {
            "截止时间待确认"
        }
    }

    /** 距今天数：以本地日历日计算，0 表示今天。 */
    fun daysUntil(iso: String, nowMillis: Long): Long? {
        val millis = parseIso(iso) ?: return null
        val todayStart = localDayStart(nowMillis)
        val targetStart = localDayStart(millis)
        return Math.round((targetStart - todayStart).toDouble() / 86_400_000.0)
    }

    /** 倒数文案：今天 / N天后 / N天前。 */
    fun countdownText(days: Long): String = when {
        days == 0L -> "今天"
        days > 0L -> "${days}天后"
        else -> "${-days}天前"
    }

    /** 纪念日按截止日期升序排列，已过期的不进倒数，最多 limit 条。 */
    fun upcomingAnniversaries(
        items: List<AnniversaryInput>,
        nowMillis: Long,
        limit: Int = 2,
    ): List<CountdownRow> = items.asSequence()
        .filter { !it.deleted && !it.completed && it.tags.contains("纪念日") && it.dueAt.isNotBlank() }
        .mapNotNull { item ->
            val days = daysUntil(item.dueAt, nowMillis) ?: return@mapNotNull null
            if (days < 0) null else CountdownRow(item.title, days, countdownText(days))
        }
        .sortedBy { it.days }
        .take(limit.coerceAtLeast(0))
        .toList()

    private fun parseIso(iso: String): Long? = try {
        val parser = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        parser.parse(iso)?.time
    } catch (_: Exception) {
        null
    }

    private fun localDayStart(millis: Long): Long {
        val calendar = java.util.Calendar.getInstance(Locale.CHINA).apply {
            time = Date(millis)
            setOf(java.util.Calendar.HOUR_OF_DAY, 0)
            set(java.util.Calendar.MINUTE, 0)
            set(java.util.Calendar.SECOND, 0)
            set(java.util.Calendar.MILLISECOND, 0)
        }
        return calendar.timeInMillis
    }
}
