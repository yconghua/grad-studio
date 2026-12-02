<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2 class="page-title">系统简介</h2>
        <p class="page-sub">超级管理员视角的系统简介</p>
      </div>
    </div>

    <div v-if="loading" class="panel"><div class="empty">加载中…</div></div>
    <template v-else-if="info">
      <SystemIntroView
        :name="info.name"
        :version="info.version"
        :sections="info.sections || {}"
        editable
        @edit="editVisible = true"
      />
    </template>
    <div v-else class="panel"><div class="empty">暂无系统简介信息</div></div>

    <SystemIntroEditDialog
      v-model:visible="editVisible"
      :sections="info && info.sections ? info.sections : {}"
      @saved="refreshAll"
    />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { getIntroduction } from '../../api'
import { useAutoRefresh } from '../../composables/useAutoRefresh'
import SystemIntroView from '../../components/system/SystemIntroView.vue'
import SystemIntroEditDialog from '../../components/system/SystemIntroEditDialog.vue'

// 超级管理员独立页面：系统简介（可编辑结构化内容）
const info = ref(null)
const loading = ref(true)
const editVisible = ref(false)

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
