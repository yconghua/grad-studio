<template>
  <div class="panel">
    <p class="panel-title">欢迎使用</p>
    <div class="desc-list">
      <div v-for="f in fields" :key="f.label" class="row">
        <span class="k">{{ f.label }}</span>
        <span class="v">{{ f.value }}</span>
      </div>
    </div>
  </div>
</template>

<script setup>
// 工作台「欢迎使用」共享面板：字段由页面以 [{ label, value }] 配置，加内容只需增行
defineProps({
  fields: { type: Array, default: () => [] }
})
</script>

<style scoped>
/* 工作台顶部欢迎区：淡主色渐变 + 右上角光斑，作为进入系统的第一视觉落点 */
.panel {
  position: relative;
  overflow: hidden;
  background: linear-gradient(120deg, var(--bg-card) 0%, var(--bg-card) 46%, var(--primary-soft) 100%);
  border-color: color-mix(in srgb, var(--primary) 14%, var(--border));
}
.panel::after {
  content: '';
  position: absolute;
  right: -36px;
  top: -64px;
  width: 220px;
  height: 220px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--primary-glow) 0%, transparent 70%);
  pointer-events: none;
}
.panel-title,
.desc-list {
  position: relative;
  z-index: 1;
}
</style>
