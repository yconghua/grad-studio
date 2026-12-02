<template>
  <div class="intro-view">
    <div class="panel intro-hero">
      <div class="hero-main">
        <div class="hero-kicker">系统简介</div>
        <h3 class="hero-name">{{ name || '本系统' }}</h3>
        <p class="hero-desc">{{ sections.positioning }}</p>
        <div class="hero-meta">
          <span class="tag tag-blue">v{{ version || '-' }}</span>
          <span class="hero-meta-text">系统概览与使用说明</span>
        </div>
      </div>
      <div class="hero-actions">
        <button v-if="editable" type="button" class="btn" @click="$emit('edit')">编辑简介</button>
      </div>
    </div>

    <div class="panel">
      <p class="panel-title">核心功能</p>
      <div class="feature-grid">
        <div v-for="(item, idx) in features" :key="idx" class="feature-card">
          <div class="feature-title">{{ item.title }}</div>
          <div class="feature-desc">{{ item.desc }}</div>
        </div>
      </div>
    </div>

    <div class="panel">
      <p class="panel-title">角色与权限</p>
      <div class="tbl-wrap intro-table-wrap">
        <table class="tbl role-table">
          <thead>
            <tr>
              <th style="width: 180px">角色</th>
              <th>主要职责</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(item, idx) in roles" :key="idx">
              <td><span class="tag tag-blue">{{ item.role }}</span></td>
              <td>{{ item.scope }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="intro-bottom">
      <div class="panel">
        <p class="panel-title">使用提示</p>
        <ol class="tips-list">
          <li v-for="(tip, idx) in tips" :key="idx">{{ tip }}</li>
        </ol>
      </div>

      <div class="panel">
        <p class="panel-title">技术支持</p>
        <div class="support-list">
          <div class="support-row">
            <span class="support-k">管理员邮箱</span>
            <span class="support-v">{{ support.email || '-' }}</span>
          </div>
          <div class="support-row">
            <span class="support-k">联系说明</span>
            <span class="support-v">{{ support.note || '-' }}</span>
          </div>
          <div class="support-row">
            <span class="support-k">当前版本</span>
            <span class="support-v">v{{ version || '-' }}</span>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  name: { type: String, default: '' },
  version: { type: String, default: '' },
  sections: { type: Object, default: () => ({}) },
  editable: { type: Boolean, default: false }
})

defineEmits(['edit'])

const features = computed(() => (Array.isArray(props.sections.features) ? props.sections.features : []))
const roles = computed(() => (Array.isArray(props.sections.roles) ? props.sections.roles : []))
const tips = computed(() => (Array.isArray(props.sections.tips) ? props.sections.tips : []))
const support = computed(() => props.sections.support || {})
</script>

<style scoped>
.intro-view {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.intro-hero {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 20px;
}
.hero-main {
  min-width: 0;
}
.hero-kicker {
  font-size: 12px;
  letter-spacing: 1px;
  color: var(--primary);
  text-transform: uppercase;
}
.hero-name {
  margin: 6px 0 8px;
  font-size: 24px;
  line-height: 1.3;
  color: var(--text);
}
.hero-desc {
  margin: 0;
  max-width: 820px;
  font-size: 13.5px;
  line-height: 1.8;
  color: var(--text-2);
}
.hero-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
}
.hero-meta-text {
  font-size: 12px;
  color: var(--muted);
}
.hero-actions {
  flex: none;
}
.feature-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(230px, 1fr));
  gap: 12px;
  margin-top: 12px;
}
.feature-card {
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  background: var(--bg-muted);
  padding: 14px 16px;
}
.feature-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}
.feature-desc {
  margin-top: 6px;
  font-size: 12.5px;
  line-height: 1.7;
  color: var(--text-2);
}
.intro-table-wrap {
  margin-top: 12px;
}
.role-table th {
  width: auto;
}
.intro-bottom {
  display: grid;
  grid-template-columns: minmax(0, 1.2fr) minmax(0, 0.8fr);
  gap: 16px;
}
.tips-list {
  margin: 12px 0 0;
  padding-left: 20px;
  color: var(--text-2);
  font-size: 13px;
  line-height: 2;
}
.support-list {
  margin-top: 12px;
}
.support-row {
  display: flex;
  gap: 14px;
  padding: 9px 0;
  border-bottom: 1px dashed var(--border-light);
  font-size: 13px;
}
.support-row:last-child {
  border-bottom: none;
}
.support-k {
  flex: none;
  width: 82px;
  color: var(--muted);
}
.support-v {
  min-width: 0;
  color: var(--text);
  word-break: break-all;
}
@media (max-width: 900px) {
  .intro-bottom {
    grid-template-columns: minmax(0, 1fr);
  }
  .intro-hero {
    flex-direction: column;
  }
}
</style>
