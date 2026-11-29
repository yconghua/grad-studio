<template>
  <!-- 全局代码内弹窗：替代 window.alert/confirm/prompt（系统弹窗） -->
  <div v-if="dialogState.visible" class="dialog-mask" @click.self="onCancel">
    <div class="dialog-box">
      <div class="dialog-head">
        <h4>{{ dialogState.title }}</h4>
        <button v-if="dialogState.type !== 'alert'" class="dialog-close" @click="onCancel" aria-label="关闭">×</button>
      </div>
      <div class="dialog-body">
        <p class="dialog-message">{{ dialogState.message }}</p>
        <input
          v-if="dialogState.type === 'prompt'"
          v-model="dialogState.inputValue"
          class="dialog-input"
          :placeholder="dialogState.placeholder"
          @keyup.enter="onOk"
        />
      </div>
      <div class="dialog-foot">
        <template v-if="dialogState.type === 'alert'">
          <button class="dialog-btn primary" @click="onOk">确定</button>
        </template>
        <template v-else>
          <button class="dialog-btn" @click="onCancel">取消</button>
          <button class="dialog-btn primary" @click="onOk">确定</button>
        </template>
      </div>
    </div>
  </div>
</template>

<script setup>
import { dialogState, dialogClose } from '../../composables/useDialog'

// 确定：alert/confirm 返回 true，prompt 返回输入值
function onOk() {
  if (dialogState.type === 'prompt') {
    dialogClose(dialogState.inputValue ?? '')
  } else {
    dialogClose(true)
  }
}
// 取消：confirm 返回 false，prompt 返回 null
function onCancel() {
  dialogClose(dialogState.type === 'prompt' ? null : false)
}
</script>

<style scoped>
.dialog-mask {
  position: fixed;
  inset: 0;
  z-index: 2000; /* 高于所有业务弹窗（1000），全局提示永远置顶 */
  background: var(--mask);
  display: flex;
  align-items: center;
  justify-content: center;
  backdrop-filter: blur(2px);
  animation: dialog-mask-in 0.16s var(--ease-out);
}
.dialog-box {
  width: 380px;
  max-width: calc(92vw / var(--app-font-zoom, 1));
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-xl);
  display: flex;
  flex-direction: column;
  box-shadow: var(--shadow-lg);
  animation: dialog-pop-in 0.2s var(--ease-out);
  overflow: hidden;
}
.dialog-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 17px 20px;
  border-bottom: 1px solid var(--border-light);
}
.dialog-head h4 {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--text);
}
.dialog-close {
  width: 28px;
  height: 28px;
  border: none;
  border-radius: var(--radius-sm);
  background: var(--gray-soft);
  color: var(--text-3);
  font-size: 18px;
  line-height: 1;
  cursor: pointer;
  transition: background var(--dur) var(--ease-out), color var(--dur) var(--ease-out);
}
.dialog-close:hover {
  background: var(--bg-hover);
  color: var(--text);
}
.dialog-body {
  padding: 20px;
}
.dialog-message {
  margin: 0;
  font-size: 14px;
  line-height: 1.75;
  color: var(--text);
  word-break: break-word;
}
.dialog-input {
  width: 100%;
  min-height: 36px;
  margin-top: 12px;
  padding: 0 11px;
  font-size: 13px;
  font-family: inherit;
  color: var(--text);
  background: var(--bg-card);
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  outline: none;
  box-sizing: border-box;
  transition: border-color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
}
.dialog-input:focus {
  border-color: var(--primary);
  box-shadow: var(--focus-ring);
}
.dialog-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  padding: 14px 20px;
  border-top: 1px solid var(--border-light);
  background: var(--bg-muted);
}
.dialog-btn {
  height: 34px;
  padding: 0 18px;
  font-size: 13px;
  font-family: inherit;
  border: 1px solid var(--border-strong);
  border-radius: var(--radius-sm);
  background: var(--bg-card);
  color: var(--text-2);
  cursor: pointer;
  transition: background var(--dur) var(--ease-out), border-color var(--dur) var(--ease-out), color var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
}
.dialog-btn:hover {
  border-color: var(--border-hover);
  color: var(--text);
  background: var(--bg-hover);
}
.dialog-btn:focus-visible {
  outline: none;
  box-shadow: var(--focus-ring);
  border-color: var(--primary);
}
.dialog-btn.primary {
  border: 1px solid transparent;
  background: var(--accent-grad);
  color: var(--on-accent);
  font-weight: 600;
  box-shadow: 0 2px 6px -1px var(--primary-glow);
}
.dialog-btn.primary:hover {
  filter: brightness(1.05);
  color: var(--on-accent);
}
@keyframes dialog-mask-in {
  from { opacity: 0; }
  to { opacity: 1; }
}
@keyframes dialog-pop-in {
  from { opacity: 0; transform: translateY(6px) scale(0.985); }
  to { opacity: 1; transform: none; }
}
@media (prefers-reduced-motion: reduce) {
  .dialog-mask, .dialog-box { animation: none; }
}
</style>
