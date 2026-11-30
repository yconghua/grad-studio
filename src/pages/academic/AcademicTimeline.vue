<template>
  <div class="ac-timeline">
    <div
      v-for="(n, idx) in nodes"
      :key="n.nodeKey"
      class="ac-node"
      :class="{ 'ac-node--done': n.record && n.record.status === 'confirmed', 'ac-node--current': idx === currentIndex }"
    >
      <div class="ac-node__rail">
        <span class="ac-node__dot" :class="dotClass(n)">{{ dotText(n, idx) }}</span>
        <span v-if="idx < nodes.length - 1" class="ac-node__line" :class="{ 'ac-node__line--done': n.record && n.record.status === 'confirmed' }"></span>
      </div>

      <div class="ac-node__body">
        <div class="ac-node__card">
          <div class="ac-node__head">
            <div class="ac-node__title-wrap">
              <span class="ac-node__name">{{ n.nodeName }}</span>
              <i v-if="n.required" class="ac-node__required" title="必填">*</i>
              <span v-if="idx === currentIndex" class="ac-node__current">当前节点</span>
            </div>
            <div class="ac-node__head-meta">
              <span v-if="n.planDate" class="ac-node__plan">计划 {{ n.planDate }}</span>
              <span class="ac-node__tag" :class="tagClass(n)">{{ tagText(n) }}</span>
            </div>
            <div class="ac-node__actions">
              <slot name="actions" :node="n" :idx="idx"></slot>
            </div>
          </div>

          <div v-if="n.record && n.record.happenDate" class="ac-node__detail">
            <div class="ac-node__meta">
              <span v-if="n.record.happenDate" class="ac-node__meta-item">
                <span class="meta-label">发生</span><b>{{ n.record.happenDate }}</b>
              </span>
              <span v-if="n.record.endDate" class="ac-node__meta-item">
                <span class="meta-label">结束</span><b>{{ n.record.endDate }}</b>
              </span>
              <span v-if="n.record.createdBy" class="ac-node__meta-item">
                <span class="meta-label">记录人</span><b>{{ n.record.createdByName || '本人' }}</b>
              </span>
            </div>
            <div v-if="n.record.content" class="ac-node__content">
              <span class="content-label">记录内容</span>
              <p>{{ n.record.content }}</p>
            </div>
            <div v-if="n.record.rejectReason" class="ac-node__reject">
              <span class="reject-label">退回意见</span>
              <p>{{ n.record.rejectReason }}</p>
            </div>
          </div>
          <div v-else class="ac-node__empty">
            <span class="empty-dot"></span>
            <span>尚未记录{{ n.required ? '（必填）' : '（选填）' }}</span>
          </div>
        </div>
      </div>
    </div>

    <div v-if="!nodes || nodes.length === 0" class="ac-empty">该培养类型暂无阶段节点</div>
  </div>
</template>

<script setup>
// 学业档案时间线（只读渲染组件）：节点状态标签 + 已填内容展示
// 操作按钮由父页面通过 #actions slot 提供（学生=编辑/提交，导师=确认/退回，管理端=只读）
import { computed } from 'vue'

const props = defineProps({
  nodes: { type: Array, default: () => [] }
})

const STATUS_TEXT = { pending: '待提交', submitted: '待确认', confirmed: '已确认' }
const STATUS_CLASS = { pending: 'tag-draft', submitted: 'tag-submitted', confirmed: 'tag-confirmed' }

const currentIndex = computed(() => {
  if (!props.nodes || !props.nodes.length) return -1
  return props.nodes.findIndex((n) => !n.record || n.record.status !== 'confirmed')
})

function dotClass(n) {
  if (n.record && n.record.status === 'confirmed') return 'dot-confirmed'
  if (n.record && n.record.status === 'submitted') return 'dot-submitted'
  if (n.record && n.record.happenDate) return 'dot-done'
  return 'dot-pending'
}
function dotText(n, idx) {
  return n.record && n.record.status === 'confirmed' ? '✓' : idx + 1
}
function tagText(n) {
  if (!n.record) return '待填写'
  return STATUS_TEXT[n.record.status] || '待填写'
}
function tagClass(n) {
  if (!n.record) return 'tag-pending'
  return STATUS_CLASS[n.record.status] || 'tag-pending'
}
</script>

<style scoped>
.ac-timeline {
  display: flex;
  flex-direction: column;
}
.ac-node {
  display: flex;
  gap: 14px;
}
.ac-node__rail {
  display: flex;
  flex-direction: column;
  align-items: center;
  width: 30px;
  flex-shrink: 0;
  padding-top: 4px;
}
.ac-node__dot {
  width: 28px;
  height: 28px;
  border-radius: 50%;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 12px;
  font-weight: 600;
  color: var(--on-accent);
  background: var(--text-3);
  flex-shrink: 0;
  z-index: 1;
}
.ac-node__dot.dot-confirmed {
  background: var(--success);
  box-shadow: 0 0 0 3px var(--success-soft);
}
.ac-node__dot.dot-submitted {
  background: var(--primary);
  box-shadow: 0 0 0 3px var(--primary-soft);
}
.ac-node__dot.dot-done {
  background: var(--role-mentor);
  box-shadow: 0 0 0 3px color-mix(in srgb, var(--role-mentor) 14%, transparent);
}
.ac-node__dot.dot-pending {
  background: var(--bg-card);
  color: var(--text-3);
  border: 1px solid var(--border-strong);
  box-shadow: 0 0 0 3px var(--gray-soft);
}
.ac-node__line {
  width: 2px;
  flex: 1;
  min-height: 18px;
  margin: 5px 0 3px;
  background: var(--border);
}
.ac-node__line--done {
  background: color-mix(in srgb, var(--success) 55%, var(--border));
}
.ac-node__body {
  flex: 1;
  min-width: 0;
  padding-bottom: 12px;
}
.ac-node__card {
  padding: 14px 16px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  transition: border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
}
.ac-node__card:hover {
  border-color: color-mix(in srgb, var(--primary) 22%, var(--border-light));
  box-shadow: var(--shadow-card);
}
.ac-node--current .ac-node__card {
  border-color: color-mix(in srgb, var(--primary) 42%, var(--border-light));
  box-shadow: 0 0 0 3px var(--primary-softer);
}
.ac-node__head {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}
.ac-node__title-wrap {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}
.ac-node__name {
  font-size: 15.5px;
  font-weight: 600;
  color: var(--text);
  word-break: break-word;
}
.ac-node__required {
  color: var(--danger);
  font-style: normal;
  font-weight: 600;
}
.ac-node__current {
  padding: 1px 7px;
  border-radius: var(--radius-full);
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 11px;
  font-weight: 500;
}
.ac-node__head-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.ac-node__plan {
  padding: 1px 8px;
  border-radius: var(--radius-full);
  background: var(--bg-muted);
  color: var(--text-2);
  font-size: 12px;
}
.ac-node__tag {
  padding: 1px 9px;
  border-radius: var(--radius-full);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.tag-pending { background: var(--gray-soft); color: var(--text-3); }
.tag-draft { background: var(--warning-soft); color: var(--warning); }
.tag-submitted { background: var(--primary-soft); color: var(--primary); }
.tag-confirmed { background: var(--success-soft); color: var(--success); }
.ac-node__actions {
  margin-left: auto;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.ac-node__detail {
  margin-top: 11px;
  padding-top: 11px;
  border-top: 1px dashed var(--border-light);
}
.ac-node__meta {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.ac-node__meta-item {
  display: inline-flex;
  align-items: baseline;
  gap: 5px;
  padding: 3px 9px;
  border-radius: var(--radius-full);
  background: var(--bg-muted);
  font-size: 12px;
  color: var(--text);
}
.meta-label {
  color: var(--text-3);
}
.ac-node__content {
  margin-top: 9px;
}
.content-label {
  display: block;
  margin-bottom: 3px;
  font-size: 12px;
  color: var(--text-3);
}
.ac-node__content p {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}
.ac-node__reject {
  margin-top: 9px;
  padding: 8px 11px;
  border: 1px solid color-mix(in srgb, var(--danger) 22%, var(--border-light));
  border-radius: var(--radius-md);
  background: var(--danger-soft);
}
.reject-label {
  display: block;
  margin-bottom: 3px;
  font-size: 12px;
  font-weight: 600;
  color: var(--danger);
}
.ac-node__reject p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--danger);
  white-space: pre-wrap;
}
.ac-node__empty {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 11px;
  padding: 10px 12px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg-muted);
  font-size: 12.5px;
  color: var(--text-3);
}
.empty-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: var(--text-3);
}
.ac-empty {
  text-align: center;
  color: var(--text-3);
  padding: 30px 0;
}

@media (max-width: 760px) {
  .ac-node__actions {
    margin-left: 0;
    width: 100%;
  }
  .ac-node__card {
    padding: 12px 13px;
  }
}
</style>
