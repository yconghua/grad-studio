<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal" :class="size">
      <div class="modal-hero">
        <div class="hero-main">
          <div class="hero-kicker">详细信息</div>
          <h3 class="hero-title">{{ title }}</h3>
          <div class="meta-chips">
            <span class="chip">只读详情</span>
            <span class="chip time">{{ fields.length }} 项</span>
          </div>
        </div>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div class="kv-grid">
          <div v-for="f in fields" :key="f.key" class="kv-item" :class="{ 'is-block': f.markdown }">
            <div class="k">{{ f.label }}</div>
            <div v-if="!f.markdown" class="v">{{ displayValue(f) }}</div>
            <div v-else class="v"><NoticeContent :content="row ? row[f.key] : ''" /></div>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <slot name="footer"></slot>
        <button class="btn" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import NoticeContent from '../notice/NoticeContent.vue'

// 通用行详情弹窗：由页面传入一行数据 + 字段映射配置，纯只读展示，不含任何操作按钮。
// fields: [{ key, label, render?, markdown? }]，render(value, row) 返回格式化后的展示文本；
// markdown: true 时该字段用 NoticeContent 渲染（公告全文等）。
// 空值统一显示 '-'；详情区 pre-wrap 展示，长文本（如公告全文）完整换行可见，
// 弹窗复用 .modal 的 max-height + 滚动容器，内容超长不会撑出屏幕。
const props = defineProps({
  visible: { type: Boolean, default: false },
  title: { type: String, default: '' },
  row: { type: Object, default: null },
  fields: { type: Array, default: () => [] },
  // 弹窗尺寸：sm(420px) / 默认 580px / lg(760px)，长文详情（如公告全文）传 'lg'
  size: { type: String, default: 'sm' }
})
const emit = defineEmits(['update:visible'])

const displayValue = computed(() => (f) => {
  const v = props.row ? props.row[f.key] : undefined
  const text = f.render ? f.render(v, props.row) : v
  return text === undefined || text === null || text === '' ? '-' : String(text)
})

function close() {
  emit('update:visible', false)
}
</script>

<style scoped>
/* 长文本（公告全文等）在卡片内自然换行，卡片高度随内容增长 */
.kv-item .v { white-space: pre-wrap; }
.is-block .v :deep(p) { margin: 0 0 8px; }
</style>
