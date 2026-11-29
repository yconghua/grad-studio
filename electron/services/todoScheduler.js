/**
 * 待办提醒调度器（Scheduler）—— 到点提醒扫描
 *
 * 职责（主进程内 setInterval 驱动）：
 *   待办设了提醒（提前 1 小时 / 提前 1 天）、尚未提醒过、未完成，且到达「截止时间 - 提前量」
 *   → 给归属人推一条通知；若到点时应用未运行，截止后 48 小时内补发一条（文案标注已逾期）。
 * 去重保证：todos.reminded_at 字段（listRemindable 查询条件已含，通知写入成功后 markReminded）。
 *
 * 扫描间隔取 60 秒：提醒提前量以分钟计，1 分钟的精度才能保证「提前 1 小时」真的落在截止前，
 * 而不是等到截止后才补发。
 *
 * 启动/停止：应用 ready 且数据库已配置时 start()；数据库连接切换后由 connectionService 重启；
 * 应用退出前 stop()。
 */
const { getActiveConfig } = require('../db/connection')
const todoRepository = require('../db/repositories/todoRepository')
const notificationService = require('./notificationService')

const SCAN_INTERVAL_MS = 60 * 1000 // 60 秒一轮

let timer = null
let scanning = false
// 通知类型被禁用等导致写入 0 条时，仅首次告警，避免每分钟刷日志
const warnedIds = new Set()

// MySQL DATETIME（Date 对象 / 字符串）统一格式化为 'YYYY-MM-DD HH:mm'
function fmtDue(v) {
  if (!v) return ''
  const d = v instanceof Date ? v : new Date(v)
  if (Number.isNaN(d.getTime())) return String(v).slice(0, 16)
  const pad2 = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

// 距截止的时长文案：返回 { overdue, text }
function distanceText(due, now) {
  const diff = due.getTime() - now.getTime()
  const absMin = Math.max(1, Math.round(Math.abs(diff) / 60000))
  const days = Math.floor(absMin / 1440)
  const hours = Math.floor((absMin % 1440) / 60)
  const mins = absMin % 60
  let text
  if (days > 0) text = `${days} 天 ${hours} 小时`
  else if (hours > 0) text = `${hours} 小时 ${mins} 分钟`
  else text = `${mins} 分钟`
  return { overdue: diff < 0, text }
}

async function scan() {
  if (scanning) return
  scanning = true
  try {
    const now = new Date()
    const rows = await todoRepository.listRemindable(now)
    let sent = 0
    for (const t of rows) {
      try {
        const id = Number(t.id)
        const due = t.due_time instanceof Date ? t.due_time : new Date(t.due_time)
        const hasDue = !Number.isNaN(due.getTime())
        const dist = hasDue ? distanceText(due, now) : null
        const title = String(t.title || '未命名待办')
        const dueText = hasDue ? fmtDue(due) : ''
        const heading = dist && dist.overdue ? `待办已截止：${title}` : `待办即将到期：${title}`
        const summary = hasDue
          ? dist.overdue
            ? `截止时间 ${dueText}，已逾期 ${dist.text}`
            : `截止时间 ${dueText}，还有 ${dist.text}`
          : ''

        const count = await notificationService.createForUsers({
          recipients: [Number(t.owner_id)],
          typeKey: 'todo_remind',
          title: heading,
          summary,
          bizType: 'todo',
          bizId: id,
          groupId: t.group_id == null ? null : Number(t.group_id)
        })
        if (count > 0) {
          await todoRepository.markReminded(id)
          warnedIds.delete(id)
          sent += 1
        } else if (!warnedIds.has(id)) {
          // 写入 0 条通常是通知类型被停用：不标记已提醒，类型恢复后仍可补发
          warnedIds.add(id)
          console.warn(`[todoScheduler] 通知未写入（类型被停用？）：todo#${id}`)
        }
      } catch (e) {
        console.error('[todoScheduler] 单条提醒失败:', e && e.message)
      }
    }
    if (sent > 0) console.log(`[todoScheduler] 待办提醒：本轮通知 ${sent} 条`)
  } catch (e) {
    console.error('[todoScheduler] 本轮扫描失败:', e && e.message)
  } finally {
    scanning = false
  }
}

function start() {
  stop()
  if (!getActiveConfig()) {
    console.log('[todoScheduler] 未配置数据库，待办提醒未启动')
    return
  }
  scan()
  timer = setInterval(scan, SCAN_INTERVAL_MS)
  console.log(`[todoScheduler] 待办提醒已启动（间隔 ${SCAN_INTERVAL_MS / 60000} 分钟）`)
}

function stop() {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
  warnedIds.clear()
}

module.exports = { start, stop }
