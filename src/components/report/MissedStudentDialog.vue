<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal missed-dialog">
      <div class="modal-head">
        <h3>本周未交名单<span v-if="weekLabel" class="head-sub">{{ weekLabel }}</span></h3>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div class="missed-toolbar">
          <input v-model.trim="keyword" class="input" placeholder="搜索姓名 / 账号 / 导师" />
          <span class="missed-total">共 {{ list.length }} 人未交</span>
        </div>
        <div class="missed-table-wrap">
          <table class="missed-table">
            <thead>
              <tr>
                <th>姓名</th>
                <th>账号</th>
                <th>导师</th>
                <th>状态</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="s in filteredList" :key="s.id">
                <td class="ellipsis" :title="s.realName || s.username">{{ s.realName || s.username }}</td>
                <td class="ellipsis" :title="s.username">{{ s.username }}</td>
                <td class="ellipsis" :title="s.mentorName">{{ s.mentorName || '-' }}</td>
                <td><span class="tag tag-orange">未交</span></td>
              </tr>
              <tr v-if="!filteredList.length">
                <td colspan="4"><div class="empty">没有匹配的未交学生</div></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn" type="button" @click="exportList">导出 CSV</button>
        <button class="btn" type="button" @click="close">关闭</button>
        <button class="btn btn-primary" type="button" :disabled="reminding || !list.length" @click="emit('remind')">
          {{ reminding ? '催办中…' : `催交全部（${list.length}）` }}
        </button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed } from 'vue'
import { exportCsv } from '../../utils/csvExport'

const props = defineProps({
  visible: { type: Boolean, default: false },
  list: { type: Array, default: () => [] },
  weekLabel: { type: String, default: '' },
  reminding: { type: Boolean, default: false }
})
const emit = defineEmits(['update:visible', 'remind'])

const keyword = ref('')

const filteredList = computed(() => {
  const kw = keyword.value.toLowerCase()
  if (!kw) return props.list
  return props.list.filter((s) =>
    [s.realName, s.username, s.mentorName].some((v) => String(v || '').toLowerCase().includes(kw))
  )
})

function close() {
  emit('update:visible', false)
}

function exportList() {
  const stamp = new Date()
  const pad2 = (n) => String(n).padStart(2, '0')
  const name =
    `未交周报名单_${stamp.getFullYear()}${pad2(stamp.getMonth() + 1)}${pad2(stamp.getDate())}` +
    `_${pad2(stamp.getHours())}${pad2(stamp.getMinutes())}${pad2(stamp.getSeconds())}.csv`
  const rows = filteredList.value.map((s) => ({ ...s, status: '未交' }))
  exportCsv(name, rows, [
    { key: 'realName', label: '姓名' },
    { key: 'username', label: '账号' },
    { key: 'mentorName', label: '导师' },
    { key: 'status', label: '状态' }
  ])
}
</script>

<style scoped>
.missed-dialog {
  width: min(92vw, 720px);
}
.head-sub {
  margin-left: 8px;
  font-size: 12px;
  font-weight: 400;
  color: var(--muted);
}
.missed-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 10px;
}
.missed-toolbar .input {
  width: 240px;
}
.missed-total {
  font-size: 12px;
  color: var(--muted);
}
.missed-table-wrap {
  max-height: 50vh;
  overflow-y: auto;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-sm);
}
.missed-table {
  width: 100%;
  table-layout: fixed;
  border-collapse: collapse;
  font-size: 13px;
}
.missed-table th,
.missed-table td {
  padding: 9px 12px;
  text-align: left;
  border-bottom: 1px solid var(--border-light);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.missed-table th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: var(--th-bg);
  color: var(--th-text);
  font-weight: 600;
  font-size: 12px;
}
.missed-table tr:last-child td {
  border-bottom: none;
}
</style>
