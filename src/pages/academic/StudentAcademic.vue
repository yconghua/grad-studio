<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2 class="page-title">我的学业档案</h2>
        <p class="page-sub">按培养类型时间线记录个人学业节点，提交后由导师确认</p>
      </div>
      <div class="page-actions">
        <button class="btn" :disabled="!data" @click="exportDoc">导出Excel</button>
      </div>
    </div>

    <div v-if="!data" class="card card-loading">加载中…</div>

    <template v-else>
      <div class="ac-layout">
        <aside class="card ac-side">
          <AcademicOverview :data="data" />
        </aside>

        <section class="ac-main">
          <div class="ac-main__head">
            <span class="ac-main__title">培养时间线</span>
            <span class="ac-main__hint">共 {{ data.summary.total }} 个节点，按计划顺序推进</span>
          </div>
          <div class="card ac-timeline-card">
            <AcademicTimeline :nodes="data.nodes">
              <template #actions="{ node }">
                <button
                  v-if="!node.record || node.record.status !== 'confirmed'"
                  class="btn btn-sm"
                  @click="openEdit(node)"
                >{{ node.record ? '修改' : '填写' }}</button>
                <button
                  v-if="node.record && node.record.status === 'pending'"
                  class="btn btn-sm btn-primary"
                  @click="submit(node)"
                >提交</button>
              </template>
            </AcademicTimeline>
          </div>
        </section>
      </div>
    </template>

    <AcademicEditDialog v-model:visible="editVisible" :node="editNode" @save="saveRecord" />
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import AcademicTimeline from './AcademicTimeline.vue'
import AcademicOverview from './AcademicOverview.vue'
import AcademicEditDialog from './AcademicEditDialog.vue'
import { getAcademicRecords, saveAcademicRecord, submitAcademicRecord, exportAcademic } from '../../api'
import { dialogAlert, dialogConfirm } from '../../composables/useDialog'
import { refreshAfterWrite } from '../../composables/useGlobalRefresh'
import { useAutoRefresh } from '../../composables/useAutoRefresh'

const data = ref(null)
const editVisible = ref(false)
const editNode = ref(null)

async function load() {
  const res = await getAcademicRecords()
  if (res && res.success) {
    data.value = res.data
  } else {
    dialogAlert((res && res.message) || '加载失败')
  }
}

function openEdit(node) {
  editNode.value = node
  editVisible.value = true
}

async function saveRecord(payload) {
  const res = await saveAcademicRecord(payload)
  if (res && res.success) {
    editVisible.value = false
    await refreshAfterWrite('已保存，请提交待导师确认')
    load()
  } else {
    dialogAlert((res && res.message) || '保存失败')
  }
}

async function submit(node) {
  const ok = await dialogConfirm(`确认提交「${node.nodeName}」？提交后需导师确认`)
  if (!ok) return
  const res = await submitAcademicRecord(node.record.id)
  if (res && res.success) {
    await refreshAfterWrite('已提交，待导师确认')
    load()
  } else {
    dialogAlert((res && res.message) || '提交失败')
  }
}

async function exportDoc() {
  const res = await exportAcademic()
  const r = (res && res.data) || res
  if (!r) return
  if (r.success) {
    dialogAlert(r.filePath ? `导出成功：${r.filePath}` : (r.message || '导出成功'))
  } else if (!r.canceled) {
    dialogAlert((r && r.message) || '导出失败')
  }
}

onMounted(load)
useAutoRefresh(load)
</script>

<style scoped>
.page-actions { margin-left: auto; }
.ac-layout {
  display: grid;
  grid-template-columns: 300px minmax(0, 1fr);
  gap: 16px;
  align-items: start;
}
.ac-side {
  position: sticky;
  top: 0;
  padding: 0;
  overflow: hidden;
}
.ac-main {
  min-width: 0;
}
.ac-main__head {
  display: flex;
  align-items: baseline;
  gap: 10px;
  margin-bottom: 8px;
}
.ac-main__title {
  font-size: 14px;
  font-weight: 600;
  color: var(--text);
}
.ac-main__hint {
  font-size: 12px;
  color: var(--text-3);
}
.ac-timeline-card {
  padding: 16px 18px 4px;
}
.card-loading { padding: 30px; text-align: center; color: var(--text-3, #9aa0aa); }

@media (max-width: 1080px) {
  .ac-layout {
    grid-template-columns: minmax(0, 1fr);
  }
  .ac-side {
    position: static;
  }
}
</style>
