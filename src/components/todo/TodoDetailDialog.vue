<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal todo-detail-modal">
      <div class="modal-hero todo-hero">
        <div class="hero-main">
          <div class="hero-kicker">待办详情</div>
          <h3 class="hero-title" :class="{ 'is-done': isDone }">{{ title }}</h3>
          <div class="meta-chips">
            <span class="chip" :class="isDone ? 'chip-success' : 'chip-muted'">{{ isDone ? '已完成' : '待办' }}</span>
            <span class="chip" :class="priorityChipClass">{{ priorityLabel }}</span>
            <span v-if="isOverdue" class="chip chip-danger">已逾期</span>
            <span v-if="todo && todo.allDay" class="chip">全天</span>
          </div>
        </div>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>

      <div class="modal-body">
        <div class="summary-card">
          <div class="summary-item">
            <span class="summary-label">结束时间</span>
            <strong class="summary-value" :class="{ 'is-danger': isOverdue }">{{ dueText }}</strong>
          </div>
          <div class="summary-divider"></div>
          <div class="summary-item">
            <span class="summary-label">来源</span>
            <button
              v-if="todo && todo.sourceType"
              type="button"
              class="source-link"
              @click="emit('source', todo)"
            >{{ sourceLabel }}</button>
            <strong v-else class="summary-value">手动新建</strong>
          </div>
        </div>

        <div class="detail-grid">
          <section class="detail-section">
            <h4 class="section-title">时间与提醒</h4>
            <div class="info-row"><span class="row-label">结束时间</span><span class="row-value">{{ dueText }}</span></div>
            <div class="info-row"><span class="row-label">全天</span><span class="row-value">{{ todo && todo.allDay ? '是' : '否' }}</span></div>
            <div class="info-row"><span class="row-label">提醒</span><span class="row-value">{{ remindText }}</span></div>
            <div class="info-row"><span class="row-label">创建时间</span><span class="row-value">{{ createdAt || '—' }}</span></div>
            <div class="info-row"><span class="row-label">完成时间</span><span class="row-value">{{ doneAt || '—' }}</span></div>
          </section>

          <section class="detail-section">
            <h4 class="section-title">分类与状态</h4>
            <div class="info-row"><span class="row-label">状态</span><span class="row-value">{{ isDone ? '已完成' : '待办' }}</span></div>
            <div class="info-row"><span class="row-label">紧急程度</span><span class="row-value">{{ priorityLabel }}</span></div>
            <div class="info-row"><span class="row-label">标签</span><span class="row-value">{{ (todo && todo.tag) || '—' }}</span></div>
            <div class="info-row"><span class="row-label">来源</span><span class="row-value">{{ sourceLabel }}</span></div>
          </section>
        </div>

        <div class="note-block">
          <h4 class="section-title">备注</h4>
          <p class="note-text" :class="{ 'is-empty': !(todo && todo.note) }">{{ (todo && todo.note) || '暂无备注' }}</p>
        </div>
      </div>

      <div class="modal-foot">
        <button type="button" class="btn" @click="close">关闭</button>
        <template v-if="hasActions">
          <button v-if="!isDone" type="button" class="btn" @click="emit('edit', todo)">编辑</button>
          <button type="button" class="btn" @click="emit('toggle', todo)">{{ isDone ? '取消完成' : '完成' }}</button>
          <button type="button" class="btn btn-danger" @click="emit('remove', todo)">删除</button>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  todo: { type: Object, default: null }
})

const emit = defineEmits(['update:visible', 'edit', 'toggle', 'remove', 'source'])

const PRIORITY_LABELS = { low: '低', medium: '中', high: '高' }
const REMIND_LABELS = { none: '不提醒', '1h': '提前 1 小时', '1d': '提前 1 天' }

const title = computed(() => (props.todo && props.todo.title) || '待办详情')
const isDone = computed(() => !!props.todo && props.todo.status === 'done')
const priorityLabel = computed(() => PRIORITY_LABELS[props.todo && props.todo.priority] || '中')
const priorityChipClass = computed(() => {
  const priority = props.todo && props.todo.priority
  return priority === 'high' ? 'chip-danger' : priority === 'low' ? 'chip-success' : 'chip-warning'
})
const dueText = computed(() => {
  const due = props.todo && props.todo.dueTime
  if (!due) return '未设置'
  return props.todo.allDay ? String(due).slice(0, 10) : due
})
const isOverdue = computed(() => {
  if (!props.todo || isDone.value || !props.todo.dueTime) return false
  const time = String(props.todo.dueTime).replace(' ', 'T')
  const date = new Date(time)
  return !Number.isNaN(date.getTime()) && date < new Date()
})
const createdAt = computed(() => (props.todo && props.todo.createdAt) || '')
const doneAt = computed(() => (props.todo && props.todo.doneAt) || '')
const remindText = computed(() => REMIND_LABELS[props.todo && props.todo.remind] || '不提醒')
const sourceLabel = computed(() => (props.todo && props.todo.sourceLabel) || '手动新建')
const hasActions = computed(() => !!(props.todo && props.todo.id && props.todo.title))

function close() {
  emit('update:visible', false)
}
</script>

<style scoped>
.modal.todo-detail-modal {
  width: 760px;
}
.hero-title.is-done {
  color: var(--text-2);
  text-decoration: line-through;
  text-decoration-color: var(--text-3);
}
.chip-success {
  border-color: transparent;
  background: var(--success-soft);
  color: var(--success);
}
.chip-warning {
  border-color: transparent;
  background: var(--warning-soft);
  color: var(--warning);
}
.chip-danger {
  border-color: transparent;
  background: var(--danger-soft);
  color: var(--danger);
}
.chip-muted {
  border-color: transparent;
  background: var(--gray-soft);
  color: var(--text-3);
}
.summary-card {
  display: flex;
  align-items: stretch;
  gap: 18px;
  padding: 14px 18px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  background: var(--bg-muted);
}
.summary-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
}
.summary-label {
  font-size: 12px;
  color: var(--text-3);
}
.summary-value {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  line-height: 1.4;
  word-break: break-word;
}
.summary-value.is-danger {
  color: var(--danger);
}
.summary-divider {
  width: 1px;
  background: var(--border-light);
}
.source-link {
  align-self: flex-start;
  padding: 1px 9px;
  border: none;
  border-radius: var(--radius-full);
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}
.source-link:hover {
  filter: brightness(0.95);
}
.detail-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
  margin-top: 14px;
}
.detail-section {
  padding: 14px 16px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
}
.section-title {
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}
.info-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 7px 0;
  border-bottom: 1px solid var(--border-light);
}
.info-row:last-child {
  border-bottom: none;
}
.row-label {
  flex: 0 0 76px;
  font-size: 12.5px;
  color: var(--text-2);
}
.row-value {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 13.5px;
  font-weight: 500;
  color: var(--text);
  word-break: break-word;
}
.note-block {
  margin-top: 14px;
  padding: 14px 16px;
  border: 1px solid var(--border-light);
  border-left: 3px solid var(--primary);
  border-radius: var(--radius-lg);
  background: var(--primary-softer);
}
.note-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}
.note-text.is-empty {
  color: var(--text-3);
}

@media (max-width: 720px) {
  .detail-grid {
    grid-template-columns: 1fr;
  }
  .summary-card {
    flex-direction: column;
    gap: 12px;
  }
  .summary-divider {
    width: 100%;
    height: 1px;
  }
}
</style>
