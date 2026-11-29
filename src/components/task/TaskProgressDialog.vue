<template>
  <div class="modal-mask" @click.self="close">
    <div class="modal progress-dialog" role="dialog" aria-modal="true">
      <!-- 顶部信息条：明确"在给哪个任务写进展"，避免多个任务并行时分不清 -->
      <div class="progress-head">
        <div class="head-main">
          <div class="head-kicker">提交进展</div>
          <h3 class="head-title">{{ taskTitle }}</h3>
          <div class="head-meta">
            <span :class="statusClass">{{ statusText }}</span>
            <span v-if="priorityText" :class="priorityClass">优先级 {{ priorityText }}</span>
            <span v-if="dueText" class="meta-text">截止 {{ dueText }}</span>
            <span v-if="remainText" :class="['meta-text', { danger: remainDanger }]">{{ remainText }}</span>
          </div>
        </div>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>

      <div class="modal-body">
        <p v-if="stateTip" class="state-tip">{{ stateTip }}</p>

        <div class="editor" :class="{ 'is-focus': focused, 'is-error': !!errorMsg }">
          <div class="editor-label">
            <span>本次进展 <em>*</em></span>
            <span class="counter" :class="counterClass">{{ note.length }}/500</span>
          </div>
          <textarea
            ref="taRef"
            v-model="note"
            class="editor-input"
            maxlength="500"
            rows="5"
            placeholder="写清楚这次做了什么、卡在哪里、下一步打算怎么做，创建者一眼就能看懂"
            @focus="focused = true"
            @blur="focused = false"
            @input="errorMsg = ''"
            @keydown.ctrl.enter.prevent="submit"
            @keydown.meta.enter.prevent="submit"
            @keydown.esc.prevent="close"
          ></textarea>
          <div class="templates">
            <span class="tpl-label">快速模板</span>
            <button
              v-for="t in TEMPLATES"
              :key="t.key"
              type="button"
              class="tpl-chip"
              @click="applyTemplate(t)"
            >{{ t.label }}</button>
          </div>
        </div>

        <p v-if="errorMsg" class="error-line">{{ errorMsg }}</p>
        <p class="foot-hint">Ctrl + Enter 快速提交；提交后创建者会在通知中心收到进展提醒</p>
      </div>

      <div class="modal-foot">
        <button class="btn" type="button" @click="close">取消</button>
        <button class="btn btn-primary" type="button" :disabled="!canSubmit" @click="submit">
          {{ submitting ? '提交中…' : '提交进展' }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount, watch, nextTick } from 'vue'
import { submitTaskProgress } from '../../api/task'
import { refreshAfterWrite } from '../../composables/useGlobalRefresh'
import { taskStatusText, taskStatusTagClass, taskPriorityText, taskPriorityTagClass } from '../../utils/labels'
import { TASK_STATUS_TODO, TASK_STATUS_DOING } from '../../config/constants'

const props = defineProps({
  taskId: { type: [Number, String], required: true },
  // 任务详情对象（任务名 / 状态 / 优先级 / 截止时间），用于弹窗头部信息
  task: { type: Object, default: null }
})
const emit = defineEmits(['close', 'saved'])

const NOTE_MAX = 500
// 快速模板：只拼接文本，最终仍写入同一个 note 字段，不改后端契约
const TEMPLATES = [
  { key: 'progress', label: '进度说明', prefix: '【本次进展】' },
  { key: 'block', label: '遇到问题', prefix: '【遇到的问题】' },
  { key: 'next', label: '下一步计划', prefix: '【下一步计划】' },
  { key: 'help', label: '需要协助', prefix: '【需要协助】' }
]

const note = ref('')
const submitting = ref(false)
const submitted = ref(false)
const focused = ref(false)
const errorMsg = ref('')
const taRef = ref(null)

const draftKey = computed(() => `grad-studio:task-progress:${props.taskId}`)

const taskTitle = computed(() => (props.task && props.task.title) || '任务进展')
const statusText = computed(() => taskStatusText(props.task ? props.task.status : null))
const statusClass = computed(() => taskStatusTagClass(props.task ? props.task.status : null))
const priorityText = computed(() => (props.task && props.task.priority ? taskPriorityText(props.task.priority) : ''))
const priorityClass = computed(() => taskPriorityTagClass(props.task ? props.task.priority : null))
const dueText = computed(() => {
  const t = props.task && props.task.dueTime
  if (!t) return ''
  return String(t).slice(0, 16)
})

// 截止倒计时：过期后转为醒目的「已逾期 x」
const remainText = computed(() => {
  const t = props.task && props.task.dueTime
  if (!t) return ''
  const due = new Date(String(t).replace(' ', 'T'))
  if (Number.isNaN(due.getTime())) return ''
  const diff = due.getTime() - Date.now()
  return `${diff < 0 ? '已逾期 ' : '剩余 '}${humanDuration(Math.abs(diff))}`
})
const remainDanger = computed(() => {
  const t = props.task && props.task.dueTime
  if (!t) return false
  const due = new Date(String(t).replace(' ', 'T'))
  return !Number.isNaN(due.getTime()) && due.getTime() < Date.now()
})

// 状态相关的行为提示：待办状态下提交会触发自动转「进行中」
const stateTip = computed(() => {
  if (!props.task) return ''
  if (props.task.status === TASK_STATUS_TODO) return '提交后任务将从「待办」自动转为「进行中」'
  if (props.task.status === TASK_STATUS_DOING) return '进展会记入任务动态，并通知创建者'
  return ''
})

const canSubmit = computed(() => !submitting.value && note.value.trim().length > 0)
const counterClass = computed(() => {
  const len = note.value.length
  if (len >= NOTE_MAX) return 'full'
  if (len >= NOTE_MAX - 50) return 'warn'
  return ''
})

function humanDuration(ms) {
  const mins = Math.max(1, Math.round(ms / 60000))
  const days = Math.floor(mins / 1440)
  const hours = Math.floor((mins % 1440) / 60)
  const rest = mins % 60
  if (days > 0) return `${days} 天 ${hours} 小时`
  if (hours > 0) return `${hours} 小时 ${rest} 分钟`
  return `${rest} 分钟`
}

// 草稿按任务隔离，误关不丢进展内容
function loadDraft() {
  try {
    const v = localStorage.getItem(draftKey.value)
    if (v) note.value = String(v).slice(0, NOTE_MAX)
  } catch (e) {
    // 本地存储不可用时静默降级，不影响正常填写
  }
}
function saveDraft() {
  try {
    if (note.value) localStorage.setItem(draftKey.value, note.value)
    else localStorage.removeItem(draftKey.value)
  } catch (e) {
    // 同上：忽略写入异常
  }
}
function clearDraft() {
  try {
    localStorage.removeItem(draftKey.value)
  } catch (e) {
    // 忽略
  }
}

// 在光标后插入模板小标题，光标停在标题末尾，方便直接接着写
async function applyTemplate(t) {
  const ta = taRef.value
  const cur = note.value
  const hasPrefix = cur.includes(t.prefix)
  if (hasPrefix) {
    // 已存在同名小节：把光标移到该处，不重复插入
    const at = cur.indexOf(t.prefix) + t.prefix.length
    await nextTick()
    if (ta) {
      ta.focus()
      ta.setSelectionRange(at, at)
    }
    return
  }
  const lead = cur.trim() ? (cur.endsWith('\n') ? '\n' : '\n\n') : ''
  note.value = (cur + lead + t.prefix + '\n').slice(0, NOTE_MAX)
  await nextTick()
  if (ta) {
    ta.focus()
    ta.setSelectionRange(note.value.length, note.value.length)
    ta.scrollTop = ta.scrollHeight
  }
}

function close() {
  if (!submitted.value) saveDraft()
  emit('close')
}

async function submit() {
  if (!canSubmit.value) return
  const text = note.value.trim()
  if (!text) {
    errorMsg.value = '请填写本次进展'
    return
  }
  submitting.value = true
  errorMsg.value = ''
  try {
    const res = await submitTaskProgress(props.taskId, text)
    if (res && res.success) {
      submitted.value = true
      clearDraft()
      await refreshAfterWrite('进展已提交')
      emit('saved')
      emit('close')
      return
    }
    errorMsg.value = (res && res.message) || '提交失败，请重试'
  } catch (e) {
    errorMsg.value = '提交出现异常，请重试'
  } finally {
    submitting.value = false
  }
}

watch(note, () => {
  if (note.value.length > NOTE_MAX) note.value = note.value.slice(0, NOTE_MAX)
  saveDraft()
})

onMounted(() => {
  loadDraft()
  nextTick(() => {
    if (taRef.value) taRef.value.focus()
  })
})

onBeforeUnmount(() => {
  if (!submitted.value) saveDraft()
})
</script>

<style scoped>
.progress-dialog { width: 620px; max-width: calc(92vw / var(--app-font-zoom, 1)); }

/* 头部：浅色渐变 + 任务上下文 */
.progress-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px 14px;
  background: linear-gradient(180deg, var(--primary-soft) 0%, transparent 100%);
  border-bottom: 1px solid var(--border-light);
}
.head-main { min-width: 0; }
.head-kicker { font-size: 12px; color: var(--primary); letter-spacing: 0.08em; }
.head-title {
  margin: 4px 0 8px;
  font-size: 17px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--text);
  word-break: break-all;
}
.head-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; font-size: 12px; color: var(--text-3); }
.meta-text { white-space: nowrap; }
.meta-text.danger { color: var(--danger); font-weight: 600; }

/* 行为提示条 */
.state-tip {
  margin: 0 0 12px;
  padding: 8px 12px;
  border-radius: var(--radius-md);
  background: var(--primary-soft);
  color: var(--text-2);
  font-size: 12px;
  line-height: 1.6;
}

/* 编辑区：整块卡片化，聚焦时描边 + 光晕 */
.editor {
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  transition: border-color var(--transition-fast), box-shadow var(--transition-fast);
}
.editor.is-focus {
  border-color: var(--primary);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--primary) 12%, transparent);
}
.editor.is-error { border-color: var(--danger); }
.editor-label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 10px 14px 0;
  font-size: 12px;
  color: var(--text-2);
}
.editor-label em { color: var(--danger); font-style: normal; }
.counter { color: var(--muted); font-variant-numeric: tabular-nums; }
.counter.warn { color: var(--warning); }
.counter.full { color: var(--danger); }
.editor-input {
  width: 100%;
  min-height: 132px;
  padding: 8px 14px 6px;
  border: none;
  outline: none;
  resize: vertical;
  box-sizing: border-box;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  line-height: 1.75;
}
.editor-input::placeholder { color: var(--muted); }

/* 快速模板 */
.templates {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 8px 12px 12px;
  border-top: 1px dashed var(--border-light);
}
.tpl-label { font-size: 12px; color: var(--muted); }
.tpl-chip {
  height: 26px;
  padding: 0 10px;
  border: 1px solid var(--border);
  border-radius: var(--radius-full);
  background: var(--bg-muted);
  color: var(--text-2);
  font-size: 12px;
  cursor: pointer;
  transition: all var(--transition-fast);
}
.tpl-chip:hover { border-color: var(--primary); background: var(--primary-soft); color: var(--primary); }

.error-line { margin: 10px 0 0; font-size: 12px; color: var(--danger); }
.foot-hint { margin: 10px 0 0; font-size: 12px; color: var(--muted); line-height: 1.6; }
</style>
