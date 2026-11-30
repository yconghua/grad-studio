<template>
  <article
    class="notice-card"
    :class="{ 'is-unread': !notice.read, 'is-read': notice.read, 'is-top': notice.isTop, 'is-hit': highlight }"
    :data-notice-id="notice.id"
    tabindex="0"
    @click="emit('open', notice.id)"
    @keydown.enter.self.prevent="emit('open', notice.id)"
  >
    <div class="card-head">
      <div class="title-line">
        <PushpinFilled v-if="notice.isTop" class="pin-icon" />
        <h3 class="card-title" :title="notice.title || '无标题公告'">{{ notice.title || '无标题公告' }}</h3>
      </div>
      <span class="state-pill" :class="notice.read ? 'is-read' : 'is-unread'">
        <span class="state-dot"></span>
        {{ notice.read ? '已读' : '未读' }}
      </span>
    </div>

    <div class="meta-line">
      <span class="publisher-avatar">{{ publisherInitial }}</span>
      <span class="publisher-name">{{ notice.publisherName || '未知发布人' }}</span>
      <span class="meta-sep">·</span>
      <span class="publish-time">{{ notice.publishTime || '发布时间未知' }}</span>
    </div>

    <p v-if="previewText" class="card-preview">{{ previewText }}</p>
    <p v-else class="card-preview is-empty">暂无内容摘要</p>

    <div class="card-foot">
      <span class="read-more">阅读全文<span class="arrow">→</span></span>
      <button
        v-if="!notice.read"
        type="button"
        class="btn btn-sm read-btn"
        :disabled="reading"
        @click.stop="emit('read', notice)"
      >{{ reading ? '标记中…' : '标记已读' }}</button>
      <span v-else class="read-done">已读</span>
    </div>
  </article>
</template>

<script setup>
import { computed } from 'vue'
import { PushpinFilled } from '@ant-design/icons-vue'

const props = defineProps({
  notice: { type: Object, required: true },
  reading: { type: Boolean, default: false },
  highlight: { type: Boolean, default: false }
})

const emit = defineEmits(['open', 'read'])

// 列表只展示纯文本摘要，避免在卡片内渲染整篇 Markdown
const previewText = computed(() => toPlainText(props.notice.content))
const publisherInitial = computed(() => {
  const name = String(props.notice.publisherName || '').trim()
  return name ? name.charAt(0) : '?'
})

function toPlainText(raw) {
  return String(raw || '')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^[#>*\-\s]+/gm, '')
    .replace(/[*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}
</script>

<style scoped>
.notice-card {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 9px;
  width: 100%;
  min-width: 0;
  padding: 16px 18px 13px 20px;
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-card);
  cursor: pointer;
  overflow: hidden;
  transition: transform var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
}
.notice-card::before {
  content: '';
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 4px;
  background: var(--border-strong);
  transition: background var(--dur) var(--ease-out);
}
.notice-card.is-unread::before {
  background: var(--primary);
}
.notice-card.is-top::before {
  background: var(--warning);
}
.notice-card.is-top {
  background: linear-gradient(180deg, color-mix(in srgb, var(--warning) 7%, var(--bg-card)), var(--bg-card) 96px);
}
.notice-card:hover {
  transform: translateY(-1px);
  border-color: color-mix(in srgb, var(--primary) 32%, var(--border));
  box-shadow: var(--shadow-md);
}
.notice-card:focus-visible {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}
.notice-card.is-hit {
  outline: 2px solid var(--primary);
  outline-offset: 2px;
}

.card-head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}
.title-line {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  flex: 1 1 auto;
  min-width: 0;
}
.pin-icon {
  flex: 0 0 auto;
  margin-top: 3px;
  font-size: 13px;
  color: var(--warning);
}
.card-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--text);
  display: -webkit-box;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.state-pill {
  flex: 0 0 auto;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-top: 2px;
  padding: 2px 9px;
  border-radius: var(--radius-full);
  font-size: 12px;
  line-height: 18px;
  font-weight: 500;
  white-space: nowrap;
}
.state-pill.is-unread {
  color: var(--primary);
  background: var(--primary-soft);
}
.state-pill.is-read {
  color: var(--text-3);
  background: var(--gray-soft);
}
.state-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}

.meta-line {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  font-size: 12.5px;
  color: var(--text-2);
}
.publisher-avatar {
  flex: 0 0 auto;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 12px;
  font-weight: 600;
}
.publisher-name {
  max-width: 140px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text-2-strong);
}
.meta-sep {
  color: var(--text-3);
}
.publish-time {
  color: var(--text-3);
  white-space: nowrap;
}

.card-preview {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: var(--text-2);
  display: -webkit-box;
  -webkit-line-clamp: 3;
  -webkit-box-orient: vertical;
  overflow: hidden;
  word-break: break-word;
}
.card-preview.is-empty {
  color: var(--text-3);
}

.card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 2px;
}
.read-more {
  font-size: 13px;
  color: var(--primary);
  font-weight: 500;
}
.read-more .arrow {
  margin-left: 4px;
}
.read-btn {
  min-width: 84px;
}
.read-done {
  font-size: 13px;
  color: var(--success);
}

@media (prefers-reduced-motion: reduce) {
  .notice-card {
    transition: none;
  }
}
</style>
