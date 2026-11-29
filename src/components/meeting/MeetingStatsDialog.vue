<template>
  <!-- 会议统计弹窗（超管 / 组管会议页共用，纯只读展示） -->
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal">
      <div class="modal-hero">
        <div class="hero-main">
          <div class="hero-kicker">数据统计</div>
          <h3 class="hero-title">会议统计</h3>
          <div class="meta-chips">
            <span class="chip primary">统计范围 · {{ scopeText }}</span>
            <span class="chip">仅统计已发布会议</span>
          </div>
        </div>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div class="tile-row">
          <div class="stat-tile"><div class="num">{{ stats.total }}</div><div class="label">会议总数</div></div>
          <div class="stat-tile"><div class="num">{{ stats.monthTotal }}</div><div class="label">本月会议数</div></div>
          <div class="stat-tile"><div class="num">{{ stats.audience }}</div><div class="label">应参与人数 · {{ audienceHint }}</div></div>
          <div class="stat-tile"><div class="num">{{ rateText }}</div><div class="label">参与率</div></div>
        </div>

        <div class="meter-head"><span>参与率</span><b>{{ rateText }}</b></div>
        <div class="meter"><i :style="{ width: rateWidth }"></i></div>

        <div class="section-head"><span>最近一次会议</span></div>
        <div class="latest-card">
          <div class="latest-title">{{ stats.latestTitle || '暂无已发布会议' }}</div>
          <div class="latest-meta">{{ stats.latestTitle ? stats.latestTime : '发布会议后可查看最近一次组会信息' }}</div>
        </div>

        <div class="info-strip" style="margin-top: 12px">
          参与率 = 已参会人数 / 应参与人数（{{ audienceHint }}），按已发布会议统计
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { getMeetingStats } from '../../api'
import { useAutoRefresh } from '../../composables/useAutoRefresh'

// 会议统计弹窗（超管 / 组管会议页共用，纯只读展示）：
// 打开后由本组件按 groupId 自拉数据，并订阅全局刷新，弹窗打开期间统计实时更新
const props = defineProps({
  visible: { type: Boolean, default: false },
  groupId: { type: [Number, String], default: '' },
  scopeText: { type: String, default: '全平台' },
  audienceHint: { type: String, default: '本组启用导师+学生' }
})
const emit = defineEmits(['update:visible'])

const stats = ref({ total: 0, monthTotal: 0, latestTime: null, latestTitle: null, audience: 0, participationRate: 0 })

// 展示层派生：参与率既用于指标块，也用于进度条宽度，不改动原始 stats 字段
const ratePct = computed(() => Number(stats.value.participationRate || 0) * 100)
const rateText = computed(() => `${ratePct.value.toFixed(2)}%`)
const rateWidth = computed(() => `${Math.min(100, Math.max(0, ratePct.value))}%`)

async function load() {
  const res = await getMeetingStats(props.groupId)
  if (res && res.success) stats.value = res.data || {}
}

watch(
  () => props.visible,
  (v) => {
    if (v) load()
  }
)
useAutoRefresh(load)

function close() {
  emit('update:visible', false)
}
</script>

<style scoped>
.latest-card {
  padding: 12px 14px;
  border: 1px solid var(--border-light);
  border-left: 3px solid var(--primary);
  border-radius: var(--radius-md);
  background: var(--bg-card);
  box-shadow: var(--shadow-xs);
}
.latest-title {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
  word-break: break-word;
}
.latest-meta {
  margin-top: 5px;
  font-size: 12px;
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}
</style>
