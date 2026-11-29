<template>
  <!-- 全屏"数据加载中"遮罩：切换账号等耗时流程期间禁止用户操作 -->
  <div v-if="isLoading" class="global-loading-mask">
    <div class="gl-spinner"></div>
    <div class="gl-text">正在加载数据，请稍候…</div>
  </div>
</template>

<script setup>
import { useGlobalLoading } from '../../composables/useGlobalLoading'

const { isLoading } = useGlobalLoading()
</script>

<style scoped>
.global-loading-mask {
  position: fixed;
  inset: 0;
  z-index: 9999;
  background: color-mix(in srgb, var(--bg-page) 74%, transparent);
  backdrop-filter: blur(3px);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 16px;
  cursor: wait;
}
.gl-spinner {
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 3px solid color-mix(in srgb, var(--primary) 18%, transparent);
  border-top-color: var(--primary);
  box-shadow: 0 0 0 6px var(--primary-softer);
  animation: gl-spin 0.9s linear infinite;
}
.gl-text {
  font-size: 13px;
  color: var(--text-2);
  letter-spacing: 0.2px;
}
@keyframes gl-spin {
  to {
    transform: rotate(360deg);
  }
}
@media (prefers-reduced-motion: reduce) {
  .gl-spinner { animation-duration: 2.4s; }
}
</style>
