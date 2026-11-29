<template>
  <div class="app-toast-wrap">
    <transition-group name="toast">
      <div v-for="t in toastState.list" :key="t.id" class="app-toast" :class="`toast-${t.type}`">
        <span class="toast-dot" />
        <span class="toast-text">{{ t.message }}</span>
      </div>
    </transition-group>
  </div>
</template>

<script setup>
import { toastState } from '../../composables/useToast'
</script>

<style scoped>
.app-toast-wrap {
  position: fixed;
  top: 60px;
  left: 50%;
  transform: translateX(-50%);
  z-index: 3000;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  pointer-events: none;
}
.app-toast {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 10px 18px;
  border-radius: var(--radius-lg);
  font-size: 13px;
  color: var(--text);
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  box-shadow: var(--shadow-pop);
}
.toast-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
  box-shadow: 0 0 0 3px color-mix(in srgb, currentColor 14%, transparent);
}
.toast-success .toast-dot { background: var(--success); color: var(--success); }
.toast-error .toast-dot { background: var(--danger); color: var(--danger); }
.toast-info .toast-dot { background: var(--primary); color: var(--primary); }
.toast-enter-active,
.toast-leave-active {
  transition: opacity 0.24s var(--ease-out), transform 0.24s var(--ease-out);
}
.toast-enter-from,
.toast-leave-to {
  opacity: 0;
  transform: translateY(-10px) scale(0.98);
}
</style>
