<template>
  <div class="nf">
    <div class="nf-card">
      <div class="nf-code">404</div>
      <h1 class="nf-title">页面不存在</h1>
      <p class="nf-desc">您访问的页面不存在或已被移除，请检查地址后重试。</p>
      <button class="nf-btn" @click="goHome">返回首页</button>
    </div>
  </div>
</template>

<script setup>
import { useRouter } from 'vue-router'

const router = useRouter()
// 返回首页：/ 会自动重定向到默认首页（/home）
function goHome() {
  router.push('/')
}
</script>

<style scoped>
/* 独立 404 页：整体铺满视口居中，不依赖主布局（浅色主题） */
.nf {
  height: calc(100vh / var(--app-font-zoom, 1));
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  padding: 24px;
  box-sizing: border-box;
}
.nf-card {
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  border-radius: var(--radius-xl);
  box-shadow: var(--shadow-lg);
  padding: 52px 60px;
  text-align: center;
  max-width: 480px;
  width: 100%;
}
.nf-code {
  font-size: 76px;
  font-weight: 800;
  line-height: 1;
  letter-spacing: -2px;
  background: var(--accent-grad);
  -webkit-background-clip: text;
  background-clip: text;
  color: transparent;
  margin-bottom: 18px;
}
.nf-title {
  margin: 0 0 10px;
  font-size: 20px;
  font-weight: 700;
  color: var(--text);
}
.nf-desc {
  margin: 0 0 28px;
  font-size: 14px;
  color: var(--muted);
  line-height: 1.75;
}
.nf-btn {
  height: 42px;
  padding: 0 32px;
  border: 1px solid transparent;
  border-radius: var(--radius-md);
  background: var(--accent-grad);
  color: var(--on-accent);
  font-size: 14px;
  font-weight: 600;
  font-family: inherit;
  letter-spacing: 2px;
  cursor: pointer;
  box-shadow: 0 4px 14px -4px var(--primary-glow);
  transition: filter var(--dur) var(--ease-out), box-shadow var(--dur) var(--ease-out);
}
.nf-btn:hover {
  filter: brightness(1.06);
  box-shadow: 0 8px 22px -6px var(--primary-glow);
}
</style>
