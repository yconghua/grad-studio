<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2 class="page-title">课题组设置</h2>
        <p class="page-sub">仅可查看与编辑当前管理员绑定的课题组（不能跨课题组操作）</p>
      </div>
    </div>

    <div class="panel">
      <div class="setting-grid">
        <section class="setting-col">
          <p class="panel-title">基本信息</p>
          <div class="field">
            <label>课题组名称</label>
            <input v-model.trim="form.name" class="input" placeholder="请输入课题组名称" maxlength="100" />
            <p class="hint">不超过 100 个字符</p>
          </div>
          <div class="field">
            <label>描述</label>
            <textarea v-model.trim="form.description" placeholder="请输入课题组描述（选填）" maxlength="500"></textarea>
            <p class="hint">不超过 500 个字符</p>
          </div>
        </section>

        <section class="setting-col">
          <p class="panel-title">归属信息</p>
          <div class="meta-list">
            <div class="meta-row">
              <span class="k">唯一标识号</span>
              <span class="v code">{{ form.code || '-' }}</span>
              <button v-if="form.code" type="button" class="copy-btn" @click="copyCode">复制</button>
            </div>
            <div class="meta-row">
              <span class="k">课题组管理员</span>
              <span class="v">{{ user ? user.realName || user.username : '-' }}</span>
            </div>
            <div class="meta-row">
              <span class="k">成员规模</span>
              <span class="v">导师 {{ memberCount.mentors }} 人 / 学生 {{ memberCount.students }} 人</span>
            </div>
            <div class="meta-row">
              <span class="k">创建时间</span>
              <span class="v">{{ fmtDate(groupCreatedAt) }}</span>
            </div>
          </div>
          <p class="meta-note">唯一标识号由超级管理员创建课题组时生成，管理员绑定由超级管理员指定，此处不可修改。</p>
        </section>
      </div>

      <div class="setting-actions">
        <button class="btn btn-primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存' }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import { getOwnGroup, updateOwnGroup, listMembers } from '../../api'
import { dialogAlert } from '../../composables/useDialog'
import { showToast } from '../../composables/useToast'
import { refreshAfterWrite } from '../../composables/useGlobalRefresh'
import { useAutoRefresh } from '../../composables/useAutoRefresh'
import { useSession } from '../../composables/useSession'

// 课题组管理员独立页面：本课题组设置（UUID 与管理员绑定不可修改）
const { getSessionUser } = useSession()
const user = getSessionUser()

const saving = ref(false)
const form = reactive({ name: '', description: '', code: '' })
const groupCreatedAt = ref('')
const memberCount = reactive({ mentors: 0, students: 0 })

function fmtDate(v) {
  return v ? String(v).slice(0, 10) : '-'
}

async function load() {
  const res = await getOwnGroup()
  if (!res || !res.success) {
    dialogAlert((res && res.message) || '加载课题组失败')
    return
  }
  form.name = res.data.name || ''
  form.description = res.data.description || ''
  form.code = res.data.code || ''
  groupCreatedAt.value = res.data.createdAt || ''
  await loadMemberCount()
}

// 成员规模：导师 / 学生各自分页查询取 total，不额外新增统计接口
async function loadMemberCount() {
  const [mentors, students] = await Promise.allSettled([
    listMembers({ page: 1, role: 'mentor' }),
    listMembers({ page: 1, role: 'student' })
  ])
  memberCount.mentors =
    mentors.status === 'fulfilled' && mentors.value && mentors.value.success
      ? Number((mentors.value.data || {}).total) || 0
      : 0
  memberCount.students =
    students.status === 'fulfilled' && students.value && students.value.success
      ? Number((students.value.data || {}).total) || 0
      : 0
}

async function copyCode() {
  try {
    await navigator.clipboard.writeText(form.code)
    showToast('标识号已复制')
  } catch (e) {
    dialogAlert(form.code, '课题组唯一标识号')
  }
}

async function save() {
  if (!form.name) return dialogAlert('请输入课题组名称')
  saving.value = true
  try {
    const res = await updateOwnGroup({ name: form.name, description: form.description })
    if (res && res.success) {
      await refreshAfterWrite('保存成功')
    } else {
      dialogAlert((res && res.message) || '保存失败')
    }
  } finally {
    saving.value = false
  }
}

onMounted(load)
// 数据变动（本页写操作或外部改动）后后台静默重拉，保持组设置最新
useAutoRefresh(load)
</script>

<style scoped>
/* 两栏自适应：宽屏左右分栏，窄屏自动折为单栏，不再固定面板宽度 */
.setting-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.15fr) minmax(0, 0.85fr);
  gap: 12px 32px;
  align-items: start;
}
.setting-col {
  min-width: 0;
}
.setting-col .field .input {
  max-width: 720px;
}
.setting-col textarea {
  min-height: 140px;
}
.meta-list {
  border-top: 1px solid var(--border-light);
}
.meta-row {
  display: flex;
  align-items: baseline;
  gap: 12px;
  padding: 11px 0;
  border-bottom: 1px dashed var(--border-light);
  font-size: 13px;
}
.meta-row .k {
  flex: none;
  width: 92px;
  color: var(--muted);
}
.meta-row .v {
  min-width: 0;
  color: var(--text);
  word-break: break-all;
}
.meta-row .v.code {
  font-family: monospace;
  font-size: 12.5px;
  color: var(--text-2);
}
.copy-btn {
  flex: none;
  padding: 0;
  border: none;
  background: none;
  color: var(--primary);
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
}
.copy-btn:hover {
  text-decoration: underline;
}
.meta-note {
  margin: 12px 0 0;
  font-size: 12px;
  line-height: 1.7;
  color: var(--muted);
}
/* 保存条固定在页面底部，长表单滚动时始终可点 */
.setting-actions {
  position: sticky;
  bottom: 0;
  z-index: 2;
  display: flex;
  justify-content: flex-end;
  margin-top: 6px;
  padding: 12px 0 0;
  border-top: 1px solid var(--border-light);
  background: var(--bg-card);
}
@media (max-width: 1100px) {
  .setting-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }
}
@media (max-width: 768px) {
  .setting-col .field .input {
    max-width: none;
  }
}
</style>
