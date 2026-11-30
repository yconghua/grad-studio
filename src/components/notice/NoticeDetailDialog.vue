<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal notice-detail-modal">
      <div class="modal-hero notice-hero">
        <div class="hero-main">
          <div class="hero-kicker">课题组公告</div>
          <h3 class="hero-title">{{ title }}</h3>
          <div class="notice-meta">
            <span class="publisher-avatar">{{ publisherInitial }}</span>
            <span class="publisher-name">{{ publisherName }}</span>
            <span class="meta-sep">·</span>
            <span class="publish-time">{{ publishTime || '发布时间未知' }}</span>
          </div>
          <div class="meta-chips">
            <span v-if="notice && notice.isTop" class="chip chip-top">
              <PushpinFilled class="chip-icon" />置顶
            </span>
            <span v-if="statusLabel" class="chip" :class="statusChipClass">{{ statusLabel }}</span>
            <span v-if="showGroup && groupName" class="chip">{{ groupName }}</span>
            <span v-if="readLabel" class="chip" :class="readChipClass">{{ readLabel }}</span>
          </div>
        </div>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>

      <div class="modal-body">
        <div v-if="notice" class="notice-doc">
          <NoticeContent v-if="notice.content" :content="notice.content" />
          <div v-else class="empty">暂无正文内容</div>
        </div>
        <div v-else class="empty">公告不存在或已被删除</div>
      </div>

      <div class="modal-foot">
        <div class="foot-actions">
          <slot name="actions"></slot>
        </div>
        <button type="button" class="btn" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { PushpinFilled } from '@ant-design/icons-vue'
import NoticeContent from './NoticeContent.vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  notice: { type: Object, default: null },
  readState: { type: String, default: '' },
  showGroup: { type: Boolean, default: false }
})

const emit = defineEmits(['update:visible'])

const title = computed(() => (props.notice && props.notice.title) || '公告详情')
const publisherName = computed(() => (props.notice && props.notice.publisherName) || '未知发布人')
const publisherInitial = computed(() => {
  const name = String(publisherName.value || '').trim()
  return name ? name.charAt(0) : '?'
})
const publishTime = computed(() => (props.notice && props.notice.publishTime) || '')
const groupName = computed(() => (props.notice && props.notice.groupName) || '')
const statusLabel = computed(() => {
  if (!props.notice || props.notice.status === undefined || props.notice.status === null) return ''
  return Number(props.notice.status) === 2 ? '已下架' : '已发布'
})
const statusChipClass = computed(() => (Number(props.notice && props.notice.status) === 2 ? 'chip-muted' : 'chip-success'))
const readLabel = computed(() => (props.readState === 'read' ? '已读' : props.readState === 'unread' ? '未读' : ''))
const readChipClass = computed(() => (props.readState === 'unread' ? 'chip-unread' : 'chip-muted'))

function close() {
  emit('update:visible', false)
}
</script>

<style scoped>
.modal.notice-detail-modal {
  width: 860px;
}
.notice-hero {
  padding-bottom: 16px;
}
.notice-meta {
  display: flex;
  align-items: center;
  gap: 7px;
  margin-top: 9px;
  font-size: 12.5px;
  color: var(--text-2);
}
.publisher-avatar {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  color: var(--primary);
  font-size: 12px;
  font-weight: 600;
}
.publisher-name {
  color: var(--text-2-strong);
  font-weight: 500;
}
.meta-sep {
  color: var(--text-3);
}
.publish-time {
  color: var(--text-3);
}
.chip-top {
  border-color: transparent;
  background: var(--warning-soft);
  color: var(--warning);
}
.chip-icon {
  font-size: 12px;
}
.chip-success {
  border-color: transparent;
  background: var(--success-soft);
  color: var(--success);
}
.chip-unread {
  border-color: transparent;
  background: var(--primary-soft);
  color: var(--primary);
}
.chip-muted {
  border-color: transparent;
  background: var(--gray-soft);
  color: var(--text-3);
}
.notice-doc {
  padding: 20px 24px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  box-shadow: var(--shadow-card);
}
.notice-doc :deep(.notice-content) {
  font-size: 14.5px;
  line-height: 1.85;
  color: var(--text);
}
.notice-doc :deep(.notice-content p) {
  margin: 0 0 12px;
}
.notice-doc :deep(.notice-content h1),
.notice-doc :deep(.notice-content h2),
.notice-doc :deep(.notice-content h3),
.notice-doc :deep(.notice-content h4) {
  margin: 20px 0 10px;
  font-weight: 600;
}
.notice-doc :deep(.notice-content blockquote) {
  margin: 12px 0;
  padding: 6px 14px;
  border-left: 3px solid var(--primary);
  background: var(--primary-softer);
  color: var(--text-2);
}
.foot-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-right: auto;
}
</style>
