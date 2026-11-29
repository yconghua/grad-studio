<template>
  <!-- 公告已读统计弹窗（超管 / 组管公告页共用，纯只读展示） -->
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal">
      <div class="modal-hero">
        <div class="hero-main">
          <div class="hero-kicker">公告已读统计</div>
          <h3 class="hero-title">{{ stats.title || '未选择公告' }}</h3>
          <div class="meta-chips">
            <span class="chip primary">统计对象 · 本组导师 + 学生</span>
            <span class="chip time">应读 {{ stats.totalMembers }} 人</span>
          </div>
        </div>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div class="tile-row">
          <div class="stat-tile"><div class="num">{{ stats.totalMembers }}</div><div class="label">应读人数</div></div>
          <div class="stat-tile"><div class="num">{{ stats.readCount }}</div><div class="label">已读人数</div></div>
          <div class="stat-tile"><div class="num">{{ unreadCount }}</div><div class="label">未读人数</div></div>
          <div class="stat-tile"><div class="num">{{ readRateText }}</div><div class="label">已读率</div></div>
        </div>

        <div class="meter-head"><span>已读进度</span><b>{{ stats.readCount }} / {{ stats.totalMembers }} 人</b></div>
        <div class="meter"><i :style="{ width: readRateWidth }"></i></div>

        <div class="section-head">
          <span>已读明细</span>
          <span class="tip">共 {{ stats.list ? stats.list.length : 0 }} 条记录</span>
        </div>
        <div class="tbl-wrap" v-if="stats.list && stats.list.length">
          <table v-resizable-columns class="tbl">
            <thead>
              <tr><th>姓名</th><th>用户名</th><th>已读时间</th></tr>
            </thead>
            <tbody>
              <tr v-for="r in stats.list" :key="r.userId">
                <td>{{ r.realName || '-' }}</td>
                <td>{{ r.username }}</td>
                <td>{{ r.readAt }}</td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-else class="empty">暂无已读记录</div>
      </div>
      <div class="modal-foot">
        <button class="btn" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { getNoticeReadStats } from '../../api'
import { useAutoRefresh } from '../../composables/useAutoRefresh'

// 公告已读统计弹窗（超管 / 组管公告页共用，纯只读展示）：
// 打开后由本组件按 noticeId 自拉数据，并订阅全局刷新，弹窗打开期间已读变化实时更新
const props = defineProps({
  visible: { type: Boolean, default: false },
  noticeId: { type: [Number, String], default: null }
})
const emit = defineEmits(['update:visible'])

const stats = ref({ title: '', totalMembers: 0, readCount: 0, list: [] })

// 展示层派生：未读数与已读率仅由已有统计字段推导，不新增接口字段
const unreadCount = computed(() => Math.max(0, Number(stats.value.totalMembers || 0) - Number(stats.value.readCount || 0)))
const readRatePct = computed(() => {
  const total = Number(stats.value.totalMembers || 0)
  if (!total) return 0
  return (Number(stats.value.readCount || 0) / total) * 100
})
const readRateText = computed(() => `${readRatePct.value.toFixed(1)}%`)
const readRateWidth = computed(() => `${Math.min(100, Math.max(0, readRatePct.value))}%`)

async function load() {
  if (!props.noticeId) return
  const res = await getNoticeReadStats(props.noticeId)
  if (res && res.success) stats.value = res.data || { title: '', totalMembers: 0, readCount: 0, list: [] }
}

watch(
  () => [props.visible, props.noticeId],
  (v) => {
    if (v[0] && v[1]) load()
  }
)
useAutoRefresh(load)

function close() {
  emit('update:visible', false)
}
</script>
