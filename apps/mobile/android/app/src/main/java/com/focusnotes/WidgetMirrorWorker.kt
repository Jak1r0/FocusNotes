package com.focusnotes

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.TimeUnit

/**
 * 周期任务：原生层直接读取 RN 的 AsyncStorage 数据库，把最新数据镜像到
 * 小部件专用的 SharedPreferences，再刷新所有桌面部件。
 * 这样即使应用处于后台，部件也能按 15 分钟粒度更新。
 */
class WidgetMirrorWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result {
        return try {
            val dbFile = applicationContext.getDatabasePath(ASYNC_STORAGE_DB)
            if (!dbFile.exists()) return Result.success()

            val database = android.database.sqlite.SQLiteDatabase.openDatabase(
                dbFile.path, null, android.database.sqlite.SQLiteDatabase.OPEN_READONLY,
            )
            val rawTodos: String?
            val rawExtras: String?
            try {
                rawTodos = database.query(ASYNC_TABLE, arrayOf("value"), "key=?", arrayOf(KEY_TODOS), null, null, null)
                    .use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null }
                rawExtras = database.query(ASYNC_TABLE, arrayOf("value"), "key=?", arrayOf(KEY_EXTRAS), null, null, null)
                    .use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null }
            } finally {
                database.close()
            }

            val extras = try { JSONObject(rawExtras ?: "{}") } catch (_: Exception) { JSONObject() }
            val todos = mirrorTodos(rawTodos)
            val habits = mirrorHabits(extras.optJSONArray("habits"), extras.optJSONObject("habitLogs"))
            val prefs = extras.optJSONObject("preferences")?.optJSONObject("widget")?.toString() ?: "{}"
            FocusNotesWidgetProvider.updateAll(applicationContext, todos.toString(), habits.toString(), prefs)
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        private const val ASYNC_STORAGE_DB = "RKStorage"
        private const val ASYNC_TABLE = "catalystLocalStorage"
        private const val KEY_TODOS = "focusnotes.todos.v1"
        private const val KEY_EXTRAS = "focusnotes.extras.v1"
        private const val WORK_NAME = "focusnotes-widget-mirror"

        fun enqueue(context: Context) {
            val request = PeriodicWorkRequestBuilder<WidgetMirrorWorker>(15, TimeUnit.MINUTES)
                .setConstraints(Constraints.Builder().setRequiresBatteryNotLow(true).build())
                .setBackoffCriteria(BackoffPolicy.LINEAR, 15, TimeUnit.MINUTES)
                .build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME, ExistingPeriodicWorkPolicy.KEEP, request,
            )
        }

        private fun mirrorTodos(raw: String?): JSONArray {
            val source = try { JSONArray(raw ?: "[]") } catch (_: Exception) { JSONArray() }
            val result = JSONArray()
            for (index in 0 until source.length()) {
                val todo = source.optJSONObject(index) ?: continue
                if (todo.optBoolean("completed") || todo.optBoolean("deleted")) continue
                val tags = todo.optJSONArray("tags")
                if (tags != null) {
                    var isAnniversary = false
                    for (i in 0 until tags.length()) {
                        if (tags.optString(i).trim() == "纪念日") { isAnniversary = true; break }
                    }
                    if (isAnniversary) continue
                }
                result.put(JSONObject().apply {
                    put("id", todo.optString("id"))
                    put("title", todo.optString("title"))
                    put("dueAt", todo.optString("dueAt", ""))
                    put("color", todo.optString("color", "#8e8d93"))
                    put("tags", todo.optJSONArray("tags") ?: JSONArray())
                })
            }
            return result
        }

        private fun mirrorHabits(source: JSONArray?, logs: JSONObject?): JSONArray {
            val result = JSONArray()
            if (source == null) return result
            val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
            for (index in 0 until minOf(source.length(), 3)) {
                val habit = source.optJSONObject(index) ?: continue
                if (habit.optBoolean("archived")) continue
                val id = habit.optString("id")
                val goal = Math.max(1, habit.optInt("goal", 1))
                val dayLogs = logs?.optJSONObject(id)?.opt(today)
                val count = when (dayLogs) {
                    is Number -> dayLogs.toInt()
                    is JSONArray -> dayLogs.length()
                    else -> 0
                }
                result.put(JSONObject().apply {
                    put("name", habit.optString("name", "习惯"))
                    put("emoji", habit.optString("emoji", "🌱"))
                    put("color", habit.optString("color", "#30d158"))
                    put("streak", habit.optInt("streak", 0))
                    put("done", count >= goal)
                    put("scheduled", true)
                })
            }
            return result
        }
    }
}
