<template>
  <div v-if="visible" class="modal-mask" @click.self="$emit('close')">
    <div class="modal chat-start-dialog">
      <div class="modal-hero">
        <div class="hero-main">
          <div class="hero-kicker">即时通讯</div>
          <h3 class="hero-title">发起聊天</h3>
          <div class="meta-chips">
            <span class="chip primary">全平台启用用户</span>
            <span class="chip">不限课题组</span>
            <span class="chip">不含自己与已禁用账号</span>
          </div>
        </div>
        <button type="button" class="modal-close" @click="$emit('close')">×</button>
      </div>

      <div class="modal-body">
        <div class="mode-tabs">
          <button type="button" :class="{ on: mode === 'single' }" @click="switchMode('single')">单聊</button>
          <button type="button" :class="{ on: mode === 'group' }" @click="switchMode('group')">群聊</button>
        </div>

        <div v-if="mode === 'group'" class="group-title-row">
          <label class="group-title-label">群名称</label>
          <input
            v-model="groupTitle"
            type="text"
            class="input"
            maxlength="60"
            :placeholder="groupBuildMode === 'preset' ? '不填则按所选范围自动生成' : '不填则自动生成，如「张三的群聊」'"
          />
        </div>

        <div v-if="mode === 'group'" class="build-tabs">
          <button type="button" :class="{ on: groupBuildMode === 'manual' }" @click="switchBuildMode('manual')">手动选择</button>
          <button type="button" :class="{ on: groupBuildMode === 'preset' }" @click="switchBuildMode('preset')">快捷建群</button>
        </div>

        <!-- 手动选择 / 单聊 -->
        <template v-if="mode === 'single' || groupBuildMode === 'manual'">
          <div class="toolbar search-row">
            <input
              v-model="keyword"
              type="text"
              class="input"
              placeholder="搜索昵称 / 用户名"
              @keydown.enter="search(1)"
            />
            <button type="button" class="btn btn-primary" @click="search(1)">搜索</button>
          </div>

          <div v-if="mode === 'group' && selectedUsers.length" class="selected-bar">
            <div class="selected-head">
              <span>已选 <b>{{ selectedUsers.length }}</b> 人，群聊共 <b>{{ selectedUsers.length + 1 }}</b> 人（含你）</span>
              <button type="button" class="link-btn" @click="clearSelected">清空</button>
            </div>
            <div class="selected-chips">
              <span v-for="u in selectedUsers" :key="u.id" class="selected-chip">
                {{ displayName(u) }}
                <button type="button" class="chip-remove" @click="toggleSelect(u)">×</button>
              </span>
            </div>
          </div>

          <div v-if="loading" class="empty">加载中…</div>
          <div v-else-if="!users.length" class="empty">没有可发起聊天的用户</div>
          <ul v-else class="user-options">
            <li
              v-for="u in users"
              :key="u.id"
              class="user-option"
              :class="{ selected: mode === 'group' && isSelected(u.id) }"
              @click="onPick(u)"
            >
              <span class="uo-avatar">{{ displayName(u).slice(0, 1).toUpperCase() }}</span>
              <span class="uo-main">
                <span class="uo-name">{{ displayName(u) }}</span>
                <span class="uo-sub">@{{ u.username }} · {{ roleText(u.role) }}</span>
              </span>
              <span v-if="mode === 'group'" class="select-mark" :class="{ on: isSelected(u.id) }">
                {{ isSelected(u.id) ? '✓' : '' }}
              </span>
            </li>
          </ul>

          <div v-if="totalPages > 1" class="pager">
            <span>第 {{ page }} / {{ totalPages }} 页</span>
            <button type="button" class="btn btn-sm" :disabled="page <= 1" @click="search(page - 1)">上一页</button>
            <button type="button" class="btn btn-sm" :disabled="page >= totalPages" @click="search(page + 1)">下一页</button>
          </div>
        </template>

        <!-- 快捷建群 -->
        <template v-if="mode === 'group' && groupBuildMode === 'preset'">
          <div v-if="presetLoading" class="empty">加载可建群范围…</div>
          <div v-else-if="presetError" class="empty">{{ presetError }}</div>
          <template v-else>
            <div v-if="presetGroups.length > 1" class="scope-row">
              <label class="scope-label">课题组</label>
              <select v-model="selectedGroupId" class="input scope-select" @change="onPresetGroupChange">
                <option v-for="g in presetGroups" :key="g.id" :value="g.id">{{ g.name }}</option>
              </select>
            </div>
            <div v-else-if="presetGroups.length === 1" class="scope-note">
              当前范围：{{ presetGroups[0].name }}
            </div>

            <div v-if="!presets.length" class="empty">当前角色暂无可用快捷建群范围</div>
            <div v-else class="preset-grid">
              <button
                v-for="p in presets"
                :key="p.key"
                type="button"
                class="preset-card"
                :class="{ selected: selectedPresetKey === p.key, disabled: !p.enabled }"
                :disabled="!p.enabled"
                @click="selectPreset(p)"
              >
                <span class="preset-head">
                  <span class="preset-label">{{ p.label }}</span>
                  <span class="preset-count">{{ p.count }} 人</span>
                </span>
                <span class="preset-samples">
                  {{ sampleText(p) }}
                </span>
                <span v-if="!p.enabled" class="preset-reason">{{ p.disabledReason }}</span>
              </button>
            </div>

            <div v-if="selectedPreset" class="preset-summary">
              <div class="summary-title">已选：{{ selectedPreset.label }}</div>
              <div class="summary-meta">
                群聊共 <b>{{ selectedPreset.count + 1 }}</b> 人（含你）
                <span v-if="selectedPreset.sampleNames.length"> · 示例：{{ selectedPreset.sampleNames.join('、') }}</span>
              </div>
            </div>
          </template>
        </template>
      </div>

      <div class="modal-foot">
        <span class="foot-hint">{{ footHint }}</span>
        <button type="button" class="btn" @click="$emit('close')">取消</button>
        <button
          v-if="mode === 'group'"
          type="button"
          class="btn btn-primary"
          :disabled="!canCreateGroup || creating"
          @click="onCreateGroup"
        >{{ createLabel }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import {
  openOrCreateChat,
  createGroupChat,
  createGroupFromPreset,
  getChatUserOptions,
  getChatGroupPresets
} from '../../api/chat'
import { ROLE_SUPER_ADMIN, ROLE_GROUP_ADMIN, ROLE_MENTOR } from '../../config/constants'
import { dialogAlert, dialogConfirm } from '../../composables/useDialog'

// 发起会话弹窗：单聊点击即创建；群聊支持手动多选或按角色 / 课题组快捷建群
const props = defineProps({
  visible: { type: Boolean, default: false }
})
const emit = defineEmits(['close', 'select'])

const mode = ref('single')
const groupBuildMode = ref('manual')
const keyword = ref('')
const groupTitle = ref('')
const users = ref([])
const page = ref(1)
const totalPages = ref(1)
const loading = ref(false)
const creating = ref(false)
const selectedUsers = ref([])

// 快捷建群：范围由主进程按当前登录用户权限返回，前端不提交成员 ID
const presets = ref([])
const presetGroups = ref([])
const selectedGroupId = ref(null)
const selectedPresetKey = ref('')
const presetLoading = ref(false)
const presetError = ref('')

const selectedIds = computed(() => new Set(selectedUsers.value.map((u) => Number(u.id))))
const selectedPreset = computed(
  () => presets.value.find((p) => p.key === selectedPresetKey.value) || null
)
const canCreateGroup = computed(() => {
  if (mode.value !== 'group') return false
  if (groupBuildMode.value === 'manual') return selectedUsers.value.length >= 2
  return !!(selectedPreset.value && selectedPreset.value.enabled && selectedPreset.value.count >= 2)
})
const createLabel = computed(() => {
  if (creating.value) return '创建中…'
  if (groupBuildMode.value === 'manual') {
    return `创建群聊（${selectedUsers.value.length + 1}人）`
  }
  if (!selectedPreset.value) return '创建群聊'
  return `创建群聊（${selectedPreset.value.count + 1}人）`
})
const footHint = computed(() => {
  if (mode.value === 'single') return '点击用户即可发起私聊'
  if (groupBuildMode.value === 'manual') return '选择 2 位及以上成员即可创建群聊'
  if (!selectedPreset.value) return '选择一个快捷范围，人数由系统自动计算'
  return `将创建「${groupTitle.value.trim() || selectedPreset.value.titleHint}」，共 ${selectedPreset.value.count + 1} 人`
})

const ROLE_TEXT = {
  [ROLE_SUPER_ADMIN]: '超管',
  [ROLE_GROUP_ADMIN]: '组管',
  [ROLE_MENTOR]: '导师'
}

function roleText(role) {
  return ROLE_TEXT[role] || '学生'
}
function displayName(u) {
  return u.real_name || u.realName || u.username || '用户 #' + u.id
}
function isSelected(id) {
  return selectedIds.value.has(Number(id))
}
function sampleText(p) {
  const names = p.sampleNames || []
  if (!names.length) return '暂无成员'
  const more = p.count > names.length ? ` 等 ${p.count} 人` : ''
  return names.join('、') + more
}

async function search(p = 1) {
  loading.value = true
  try {
    const res = await getChatUserOptions(keyword.value.trim(), p)
    if (res && res.success) {
      const d = res.data || {}
      users.value = d.list || []
      page.value = Number(d.page) || 1
      totalPages.value = Number(d.totalPages) || 1
    } else {
      dialogAlert((res && res.message) || '加载用户失败')
    }
  } catch (e) {
    dialogAlert('加载用户失败')
  } finally {
    loading.value = false
  }
}

async function loadGroupPresets(groupId) {
  presetLoading.value = true
  presetError.value = ''
  try {
    const res = await getChatGroupPresets(groupId)
    if (res && res.success) {
      const d = res.data || {}
      presetGroups.value = d.groups || []
      const requested = Number(groupId)
      const hasRequested = requested && presetGroups.value.some((g) => Number(g.id) === requested)
      selectedGroupId.value = hasRequested ? requested : (d.defaultGroupId == null ? null : Number(d.defaultGroupId))
      presets.value = d.presets || []
    } else {
      presetError.value = (res && res.message) || '加载快捷建群范围失败'
      presets.value = []
      presetGroups.value = []
    }
  } catch (e) {
    presetError.value = '加载快捷建群范围失败'
    presets.value = []
    presetGroups.value = []
  } finally {
    presetLoading.value = false
  }
}

async function onPresetGroupChange() {
  selectedPresetKey.value = ''
  groupTitle.value = ''
  await loadGroupPresets(selectedGroupId.value)
}

function switchMode(next) {
  if (mode.value === next) return
  mode.value = next
  if (next === 'single') {
    selectedUsers.value = []
    groupTitle.value = ''
    groupBuildMode.value = 'manual'
    selectedPresetKey.value = ''
  }
}

function switchBuildMode(next) {
  if (groupBuildMode.value === next) return
  groupBuildMode.value = next
  selectedPresetKey.value = ''
  groupTitle.value = ''
  if (next === 'preset' && !presets.value.length) loadGroupPresets(selectedGroupId.value)
}

function onPick(u) {
  if (mode.value === 'group') {
    toggleSelect(u)
    return
  }
  start(u)
}

function toggleSelect(u) {
  const idx = selectedUsers.value.findIndex((x) => Number(x.id) === Number(u.id))
  if (idx >= 0) selectedUsers.value.splice(idx, 1)
  else selectedUsers.value.push(u)
}

function clearSelected() {
  selectedUsers.value = []
}

function selectPreset(p) {
  if (!p.enabled) return
  selectedPresetKey.value = p.key
  groupTitle.value = p.titleHint || ''
}

// 打开弹窗时重置并加载第一页
watch(
  () => props.visible,
  (v) => {
    if (v) {
      mode.value = 'single'
      groupBuildMode.value = 'manual'
      keyword.value = ''
      groupTitle.value = ''
      selectedUsers.value = []
      selectedPresetKey.value = ''
      presets.value = []
      presetGroups.value = []
      selectedGroupId.value = null
      presetError.value = ''
      creating.value = false
      search(1)
    }
  },
  { immediate: true }
)

async function start(u) {
  try {
    const res = await openOrCreateChat(u.id)
    if (res && res.success) {
      emit('select', res.data)
    } else {
      dialogAlert((res && res.message) || '发起聊天失败')
    }
  } catch (e) {
    dialogAlert((e && e.message) || '发起聊天失败')
  }
}

function onCreateGroup() {
  if (!canCreateGroup.value || creating.value) return
  if (groupBuildMode.value === 'manual') createGroup()
  else createPresetGroup()
}

async function createGroup() {
  if (creating.value || selectedUsers.value.length < 2) return
  creating.value = true
  try {
    const res = await createGroupChat(
      groupTitle.value.trim(),
      selectedUsers.value.map((u) => Number(u.id))
    )
    if (res && res.success) {
      emit('select', res.data)
    } else {
      dialogAlert((res && res.message) || '创建群聊失败')
    }
  } catch (e) {
    dialogAlert((e && e.message) || '创建群聊失败')
  } finally {
    creating.value = false
  }
}

async function createPresetGroup() {
  const preset = selectedPreset.value
  if (creating.value || !preset || !preset.enabled) return
  const title = groupTitle.value.trim() || preset.titleHint
  if (preset.count >= 20) {
    const ok = await dialogConfirm(
      `将创建「${title}」，群聊共 ${preset.count + 1} 人（含你）。确认创建？`,
      '确认创建群聊'
    )
    if (!ok) return
  }
  creating.value = true
  try {
    const res = await createGroupFromPreset(preset.key, groupTitle.value.trim(), preset.groupId)
    if (res && res.success) {
      emit('select', res.data)
    } else {
      dialogAlert((res && res.message) || '创建群聊失败')
    }
  } catch (e) {
    dialogAlert((e && e.message) || '创建群聊失败')
  } finally {
    creating.value = false
  }
}
</script>

<style scoped>
.chat-start-dialog {
  width: 700px;
  max-width: 92vw;
}
.mode-tabs {
  display: inline-flex;
  gap: 4px;
  padding: 4px;
  margin-bottom: 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-card);
}
.mode-tabs button,
.build-tabs button {
  padding: 5px 18px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  cursor: pointer;
}
.mode-tabs button:hover,
.build-tabs button:hover {
  background: var(--bg-hover);
}
.mode-tabs button.on,
.build-tabs button.on {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
}
.build-tabs {
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  margin-bottom: 12px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-md);
  background: var(--bg-muted);
}
.build-tabs button {
  padding: 4px 14px;
  font-size: 12.5px;
}
.group-title-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}
.group-title-label {
  flex: 0 0 auto;
  font-size: 13px;
  color: var(--text-2);
}
.group-title-row .input {
  flex: 1;
  min-width: 0;
}
.search-row {
  margin-bottom: 10px;
}
.search-row .input {
  flex: 1;
  min-width: 0;
}
.selected-bar {
  margin-bottom: 10px;
  padding: 10px 12px;
  border: 1px solid var(--primary-softer);
  border-radius: var(--radius-md);
  background: var(--primary-softer);
}
.selected-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 12.5px;
  color: var(--text-2);
}
.selected-head b {
  color: var(--primary);
}
.link-btn {
  border: none;
  background: transparent;
  color: var(--primary);
  font-size: 12px;
  cursor: pointer;
  padding: 2px 4px;
}
.selected-chips {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  margin-top: 8px;
}
.selected-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 3px 8px;
  border-radius: var(--radius-full);
  background: var(--bg-card);
  border: 1px solid var(--border-light);
  font-size: 12px;
  color: var(--text);
}
.chip-remove {
  border: none;
  background: transparent;
  color: var(--text-3);
  cursor: pointer;
  font-size: 12px;
  line-height: 1;
  padding: 0;
}
.chip-remove:hover {
  color: var(--danger);
}
.user-options {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 300px;
  overflow-y: auto;
}
.user-option {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 8px;
  border-radius: var(--radius-md);
  cursor: pointer;
}
.user-option:hover {
  background: var(--bg-hover);
}
.user-option.selected {
  background: var(--primary-soft);
}
.uo-avatar {
  width: 34px;
  height: 34px;
  border-radius: var(--radius-full);
  background: var(--primary-soft);
  color: var(--primary);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
  flex-shrink: 0;
}
.uo-main {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.uo-name {
  font-size: 14px;
  color: var(--text);
}
.uo-sub {
  font-size: 12px;
  color: var(--muted);
  margin-top: 2px;
}
.select-mark {
  width: 20px;
  height: 20px;
  margin-left: auto;
  flex-shrink: 0;
  border: 1px solid var(--border-strong);
  border-radius: 50%;
  color: var(--on-accent);
  font-size: 12px;
  line-height: 20px;
  text-align: center;
  background: var(--bg-card);
}
.select-mark.on {
  border-color: var(--primary);
  background: var(--primary);
}
.foot-hint {
  margin-right: auto;
  font-size: 12px;
  color: var(--text-3);
}

/* 快捷建群 */
.scope-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}
.scope-label {
  flex: 0 0 auto;
  font-size: 13px;
  color: var(--text-2);
}
.scope-select {
  flex: 1;
  min-width: 0;
}
.scope-note {
  margin-bottom: 10px;
  padding: 7px 10px;
  border-radius: var(--radius-md);
  background: var(--bg-muted);
  color: var(--text-2);
  font-size: 12.5px;
}
.preset-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
}
.preset-card {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 5px;
  padding: 11px 12px;
  border: 1px solid var(--border);
  border-radius: var(--radius-md);
  background: var(--bg-card);
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.preset-card:hover:not(.disabled) {
  border-color: var(--primary);
  background: var(--primary-softer);
}
.preset-card.selected {
  border-color: var(--primary);
  background: var(--primary-soft);
  box-shadow: 0 0 0 1px var(--primary) inset;
}
.preset-card.disabled {
  cursor: not-allowed;
  opacity: 0.55;
}
.preset-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.preset-label {
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
}
.preset-count {
  font-size: 12px;
  color: var(--primary);
  background: var(--primary-soft);
  border-radius: var(--radius-full);
  padding: 1px 8px;
  flex-shrink: 0;
}
.preset-samples {
  font-size: 11.5px;
  color: var(--muted);
  line-height: 1.5;
  word-break: break-word;
}
.preset-reason {
  font-size: 11.5px;
  color: var(--warning);
}
.preset-summary {
  margin-top: 12px;
  padding: 10px 12px;
  border: 1px solid var(--primary-softer);
  border-radius: var(--radius-md);
  background: var(--primary-softer);
}
.summary-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}
.summary-meta {
  margin-top: 3px;
  font-size: 12px;
  color: var(--text-2);
}
.summary-meta b {
  color: var(--primary);
}
@media (max-width: 620px) {
  .preset-grid {
    grid-template-columns: 1fr;
  }
}
</style>
