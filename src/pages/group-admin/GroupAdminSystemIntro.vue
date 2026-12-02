<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2 class="page-title">系统简介</h2>
        <p class="page-sub">课题组管理员视角的系统简介</p>
      </div>
    </div>

    <div v-if="loading" class="panel"><div class="empty">加载中…</div></div>
    <SystemIntroView
      v-else-if="info"
      :name="info.name"
      :version="info.version"
      :sections="info.sections || {}"
    />
    <div v-else class="panel"><div class="empty">暂无系统简介信息</div></div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { getIntroduction } from '../../api'
import { useAutoRefresh } from '../../composables/useAutoRefresh'
import SystemIntroView from '../../components/system/SystemIntroView.vue'

// 课题组管理员独立页面：系统简介
const info = ref(null)
const loading = ref(true)

async function refreshAll() {
  try {
    const res = await getIntroduction()
    if (res && res.success) info.value = res.data
  } finally {
    loading.value = false
  }
}

onMounted(refreshAll)
useAutoRefresh(refreshAll)
</script>
