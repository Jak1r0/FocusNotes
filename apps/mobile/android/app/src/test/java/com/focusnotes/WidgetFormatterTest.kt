package com.focusnotes

import org.junit.Assert.assertEquals
import org.junit.Test
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

class WidgetFormatterTest {
    private fun isoAt(daysFromToday: Int, hour: Int = 12): String {
        val calendar = Calendar.getInstance(Locale.CHINA).apply {
            add(Calendar.DAY_OF_YEAR, daysFromToday)
            set(Calendar.HOUR_OF_DAY, hour)
            set(Calendar.MINUTE, 0)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val utc = Calendar.getInstance(TimeZone.getTimeZone("UTC")).apply { timeInMillis = calendar.timeInMillis }
        return String.format(
            Locale.US,
            "%04d-%02d-%02dT%02d:%02d:%02d.000Z",
            utc.get(Calendar.YEAR), utc.get(Calendar.MONTH) + 1, utc.get(Calendar.DAY_OF_MONTH),
            utc.get(Calendar.HOUR_OF_DAY), utc.get(Calendar.MINUTE), utc.get(Calendar.SECOND),
        )
    }

    private fun anniversary(title: String, days: Int, tags: List<String> = listOf("纪念日")) =
        WidgetFormatter.AnniversaryInput(title, isoAt(days), tags)

    @Test
    fun `倒数文案按今天天后天前显示`() {
        assertEquals("今天", WidgetFormatter.countdownText(0))
        assertEquals("3天后", WidgetFormatter.countdownText(3))
        assertEquals("2天前", WidgetFormatter.countdownText(-2))
    }

    @Test
    fun `纪念日按时间升序且过滤非纪念项和过期项`() {
        val now = System.currentTimeMillis()
        val rows = WidgetFormatter.upcomingAnniversaries(
            listOf(
                anniversary("结婚纪念日", 30),
                anniversary("生日", 2),
                anniversary("普通任务", 1, listOf("工作")),
                anniversary("过去的纪念日", -1),
                anniversary("已完成的纪念日", 3).copy(completed = true),
            ),
            now,
        )
        assertEquals(listOf("生日", "结婚纪念日"), rows.map { it.title })
        assertEquals(listOf("2天后", "30天后"), rows.map { it.text })
    }

    @Test
    fun `倒数最多返回指定条数`() {
        val rows = WidgetFormatter.upcomingAnniversaries(
            listOf(anniversary("A", 1), anniversary("B", 2), anniversary("C", 3)),
            System.currentTimeMillis(),
            2,
        )
        assertEquals(listOf("A", "B"), rows.map { it.title })
    }

    @Test
    fun `截止时间空值给兜底文案`() {
        assertEquals("无截止时间", WidgetFormatter.formatDue(""))
        assertEquals("截止时间待确认", WidgetFormatter.formatDue("not-a-date"))
    }
}
