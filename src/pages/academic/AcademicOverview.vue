<template>
  <div class="ac-overview">
    <div class="overview-head">
      <div class="ac-ring" :style="{ '--pct': progress + '%' }">
        <div class="ac-ring__inner">
          <b>{{ progress }}%</b>
          <span>完成率</span>
        </div>
      </div>
      <div class="overview-identity">
        <span class="type-badge">{{ data.stageTypeLabel || '未设置' }}</span>
        <div class="group-name">{{ data.groupName || '未加入课题组' }}</div>
        <div class="node-count">{{ done }} / {{ total }} 个节点已确认</div>
      </div>
    </div>

    <div class="overview-legend">
      <span class="legend-item"><i class="legend-dot is-confirmed"></i>已确认 <b>{{ counts.confirmed }}</b></span>
      <span class="legend-item"><i class="legend-dot is-submitted"></i>待确认 <b>{{ counts.submitted }}</b></span>
      <span class="legend-item"><i class="legend-dot is-pending"></i>未完成 <b>{{ counts.pending }}</b></span>
      <span class="legend-item" :class="{ 'is-warn': overdueCount > 0 }"><i class="legend-dot is-overdue"></i>已逾期 <b>{{ overdueCount }}</b></span>
    </div>

    <div v-if="nextNode" class="next-node">
      <div class="next-node__head">
        <span class="next-label">下一步</span>
        <span class="next-status" :class="nextStatusClass">{{ nextStatusText }}</span>
      </div>
      <div class="next-node__name">{{ nextNode.nodeName }}</div>
      <div v-if="nextNode.planDate" class="next-node__plan">计划 {{ nextNode.planDate }}</div>
      <div v-else class="next-node__plan">尚未设置计划时间</div>
    </div>
    <div v-else-if="total > 0" class="next-node is-complete">
      <div class="next-node__head">
        <span class="next-label">培养进度</span>
        <span class="next-status is-success">已完成</span>
      </div>
      <div class="next-node__name">全部节点已确认</div>
      <div class="next-node__plan">档案已完整，可导出 Excel 存档</div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  data: { type: Object, required: true }
})

const nodes = computed(() => (props.data && props.data.nodes) || [])
const total = computed(() => Number(props.data && props.data.summary && props.data.summary.total) || nodes.value.length)
const done = computed(() => Number(props.data && props.data.summary && props.data.summary.done) || 0)
const progress = computed(() => (total.value ? Math.round((done.value / total.value) * 100) : 0))

const counts = computed(() => {
  const confirmed = nodes.value.filter((n) => n.record && n.record.status === 'confirmed').length
  const submitted = nodes.value.filter((n) => n.record && n.record.status === 'submitted').length
  return { confirmed, submitted, pending: Math.max(total.value - confirmed - submitted, 0) }
})

const todayStr = computed(() => {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
})

const overdueCount = computed(() => nodes.value.filter((n) => {
  if (!n.planDate || (n.record && n.record.status === 'confirmed')) return false
  return String(n.planDate).slice(0, 10) < todayStr.value
}).length)

const nextNode = computed(() => nodes.value.find((n) => !n.record || n.record.status !== 'confirmed') || null)

const nextStatusText = computed(() => {
  if (!nextNode.value || !nextNode.value.record) return '待填写'
  return nextNode.value.record.status === 'submitted' ? '待导师确认' : '待提交'
})
const nextStatusClass = computed(() => {
  if (!nextNode.value || !nextNode.value.record) return 'is-pending'
  return nextNode.value.record.status === 'submitted' ? 'is-submitted' : 'is-pending'
})
</script>

<style scoped>
.ac-overview {
  padding: 18px 18px 16px;
}
.overview-head {
  display: flex;
  align-items: center;
  gap: 16px;
}
.ac-ring {
  width: 92px;
  height: 92px;
  flex-shrink: 0;
  border-radius: 50%;
  background: conic-gradient(var(--primary) var(--pct), var(--bg-muted) 0);
  display: flex;
  align-items: center;
  justify-content: center;
}
.ac-ring__inner {
  width: 72px;
  height: 72px;
  border-radius: 50%;
  background: var(--bg-card);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
}
.ac-ring__inner b {
  font-size: 20px;
  font-weight: 600;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.ac-ring__inner span {
  font-size: 11px;
  color: var(--text-3);
}
.overview-identity {
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.type-badge {
  align-self: flex-start;
  padding: 2px 9px;
  border-radius: var(--radius-full);
  background: var(--primary-soft);
  color: var(--primary);
  font-size: 12px;
  font-weight: 500;
}
.group-name {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.node-count {
  font-size: 12px;
  color: var(--text-3);
}
.overview-legend {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border-light);
}
.legend-item {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--text-2);
  white-space: nowrap;
}
.legend-item b {
  margin-left: auto;
  font-size: 12.5px;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.legend-item.is-warn b,
.legend-item.is-warn {
  color: var(--danger);
}
.legend-dot {
  width: 7px;
  height: 7px;
  border-radius: 50%;
  flex-shrink: 0;
}
.legend-dot.is-confirmed { background: var(--success); }
.legend-dot.is-submitted { background: var(--primary); }
.legend-dot.is-pending { background: var(--text-3); }
.legend-dot.is-overdue { background: var(--danger); }
.next-node {
  margin-top: 16px;
  padding: 12px 13px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  background: var(--bg-muted);
}
.next-node.is-complete {
  background: var(--success-soft);
  border-color: color-mix(in srgb, var(--success) 18%, var(--border-light));
}
.next-node__head {
  display: flex;
  align-items: center;
  gap: 8px;
}
.next-label {
  font-size: 12px;
  color: var(--text-3);
}
.next-status {
  margin-left: auto;
  padding: 1px 8px;
  border-radius: var(--radius-full);
  font-size: 11.5px;
  font-weight: 500;
}
.next-status.is-pending { background: var(--gray-soft); color: var(--text-3); }
.next-status.is-submitted { background: var(--primary-soft); color: var(--primary); }
.next-status.is-success { background: var(--success-soft); color: var(--success); }
.next-node__name {
  margin-top: 6px;
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
  word-break: break-word;
}
.next-node__plan {
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-3);
}
</style>
