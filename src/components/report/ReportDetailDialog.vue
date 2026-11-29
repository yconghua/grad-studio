<template>
  <!-- 周报详情弹窗（组管周报页：内容 + 附件 + 评审信息） -->
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal view-modal">
      <div class="modal-hero">
        <div class="hero-main">
          <div class="hero-kicker">周报详情</div>
          <div class="hero-title">{{ note ? (note.student_name || '学生') : '加载中…' }}</div>
          <div v-if="note" class="meta-chips">
            <span class="chip time">{{ weekLabel(note.week_key) }}</span>
            <span class="chip" :class="statusChipClass">{{ statusText(note.status) }}</span>
            <span v-if="note.review_score" class="chip success">评分 {{ note.review_score }}/5</span>
          </div>
        </div>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div v-if="!note" class="attach-empty">加载中…</div>
        <template v-else>
          <div class="view-title">{{ note.title || '（无主题）' }}</div>
          <div class="section-head"><span>周报正文</span></div>
          <div class="view-content"><MarkdownPreview :content="note.content || '（无内容）'" /></div>
          <template v-if="note.status === 'reviewed' || note.status === 'returned'">
            <div class="section-head"><span>{{ note.status === 'reviewed' ? '导师评语' : '打回理由' }}</span></div>
            <div class="view-review" :class="{ 'is-returned': note.status === 'returned' }">
              <span v-if="note.review_score" class="score">评分 {{ note.review_score }}/5</span>
              <div class="view-comment">{{ note.review_comment || '（无）' }}</div>
            </div>
          </template>
          <div class="section-head"><span>附件</span><span class="tip">共 {{ attachments.length }} 个</span></div>
          <div class="view-attach">
            <div v-if="!attachments.length" class="attach-empty">无附件</div>
            <div v-else class="attach-list">
              <div v-for="a in attachments" :key="a.id" class="attach-item">
                <span class="attach-icon">📎</span>
                <span class="attach-name" :title="a.file_name">{{ a.file_name }}</span>
                <span class="attach-size">{{ sizeText(a.file_size) }}</span>
                <button type="button" class="btn btn-sm" @click="onDownload(a)">下载</button>
              </div>
            </div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { reportGet, reportListAttachments, reportDownloadAttachment } from '../../api'
import { REPORT_STATUS_DRAFT, REPORT_STATUS_SUBMITTED, REPORT_STATUS_RETURNED, REPORT_STATUS_REVIEWED } from '../../config/constants'
import { dialogAlert } from '../../composables/useDialog'
import MarkdownPreview from '../../components/common/MarkdownPreview.vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  noteId: { type: [Number, String], default: null }
})
const emit = defineEmits(['update:visible'])

const note = ref(null)
const attachments = ref([])

// 状态 → 标签配色（仅影响芯片外观，状态本身仍由接口返回）
const STATUS_CHIP = {
  [REPORT_STATUS_DRAFT]: '',
  [REPORT_STATUS_SUBMITTED]: 'primary',
  [REPORT_STATUS_RETURNED]: 'danger',
  [REPORT_STATUS_REVIEWED]: 'success'
}
const statusChipClass = computed(() => (note.value && STATUS_CHIP[note.value.status]) || '')

const STATUS_TEXT = {
  [REPORT_STATUS_DRAFT]: '草稿',
  [REPORT_STATUS_SUBMITTED]: '待批阅',
  [REPORT_STATUS_RETURNED]: '已打回',
  [REPORT_STATUS_REVIEWED]: '已批阅'
}
function statusText(s) {
  return STATUS_TEXT[s] || s
}
function weekLabel(key) {
  const m = /^(\d{4})-(\d{1,2})$/.exec(key || '')
  if (!m) return key
  const year = Number(m[1])
  const week = Number(m[2])
  const jan4 = new Date(year, 0, 4)
  const day = jan4.getDay() || 7
  const firstMonday = new Date(year, 0, 4 - (day - 1))
  firstMonday.setHours(0, 0, 0, 0)
  const monday = new Date(firstMonday.getTime() + (week - 1) * 7 * 86400000)
  const sunday = new Date(monday.getTime() + 6 * 86400000)
  const fmt = (x) => `${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
  return `${year}年第${week}周（${fmt(monday)}~${fmt(sunday)}）`
}
function sizeText(bytes) {
  const b = Number(bytes) || 0
  if (b >= 1024 * 1024) return (b / 1024 / 1024).toFixed(1) + 'MB'
  if (b >= 1024) return (b / 1024).toFixed(1) + 'KB'
  return b + 'B'
}

// 打开弹窗：按 noteId 加载周报详情与附件
watch(
  () => props.visible,
  async (v) => {
    if (!v) return
    note.value = null
    attachments.value = []
    try {
      const res = await reportGet(props.noteId)
      if (!res || !res.success || !res.data) {
        dialogAlert('加载周报失败')
        return
      }
      note.value = res.data
      const att = await reportListAttachments(props.noteId)
      if (att && att.success) attachments.value = (att.data && att.data.list) || []
    } catch (e) {
      dialogAlert('加载周报失败')
    }
  }
)

function close() {
  emit('update:visible', false)
}

async function onDownload(a) {
  try {
    const res = await reportDownloadAttachment(a.id)
    if (res && res.success) {
      dialogAlert(`附件已保存：${a.file_name}`)
    } else if (!(res && res.canceled)) {
      dialogAlert((res && res.message) || '下载失败，请重试')
    }
  } catch (e) {
    dialogAlert('下载失败，请重试')
  }
}
</script>

<style scoped>
.modal-mask {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.45);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 1000;
}
.modal {
  width: 640px;
  max-width: calc((100vw - 40px) / var(--app-font-zoom, 1));
  max-height: calc((100vh - 80px) / var(--app-font-zoom, 1));
  background: var(--bg-card);
  border-radius: var(--radius-lg);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.modal-close {
  flex-shrink: 0;
  border: none;
  background: transparent;
  font-size: 20px;
  color: var(--muted);
  cursor: pointer;
  line-height: 1;
}
.modal-body {
  flex: 1 1 auto;
  min-height: 0; /* 允许 flex 子项收缩，长内容时滚动而非撑爆弹窗 */
  overflow-y: auto;
  padding: 14px 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.view-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  padding: 8px 12px;
  background: var(--primary-soft);
  border-radius: var(--radius-md);
  border-left: 3px solid var(--primary);
}
.view-content {
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  padding: 10px 12px;
  min-height: 100px;
  max-height: calc(45vh / var(--app-font-zoom, 1)); /* 内容过长时自身滚动，避免盖住下方附件与评语 */
  overflow: auto;
}
.view-review {
  border: 1px solid var(--border-light);
  border-left: 3px solid var(--success);
  border-radius: var(--radius-md);
  padding: 10px 12px;
  font-size: 13px;
  background: var(--bg-card);
}
.view-review.is-returned { border-left-color: var(--danger); }
.view-review .score { color: var(--success); font-weight: 600; font-variant-numeric: tabular-nums; }
.view-comment { margin-top: 4px; color: var(--text-2); white-space: pre-wrap; word-break: break-word; line-height: 1.7; }
.view-attach { border: 1px solid var(--border-light); border-radius: var(--radius-md); padding: 8px 12px; }
.attach-empty { font-size: 12px; color: var(--muted); padding: 6px 0 2px; }
.attach-list { display: flex; flex-direction: column; gap: 4px; margin-top: 6px; }
.attach-item { display: flex; align-items: center; gap: 8px; font-size: 12px; }
.attach-icon { color: var(--text-2); }
.attach-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text);
}
.attach-size { color: var(--muted); }
</style>
