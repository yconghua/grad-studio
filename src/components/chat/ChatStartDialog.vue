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
            placeholder="不填则自动生成，如「张三的群聊」"
          />
        </div>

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
      </div>

      <div class="modal-foot">
        <span class="foot-hint">
          {{ mode === 'group' ? '选择 2 位及以上成员即可创建群聊' : '点击用户即可发起私聊' }}
        </span>
        <button type="button" class="btn" @click="$emit('close')">取消</button>
        <button
          v-if="mode === 'group'"
          type="button"
          class="btn btn-primary"
          :disabled="selectedUsers.length < 2 || creating"
          @click="createGroup"
        >{{ creating ? '创建中…' : `创建群聊（${selectedUsers.length + 1}人）` }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { openOrCreateChat, createGroupChat, getChatUserOptions } from '../../api/chat'
import { ROLE_SUPER_ADMIN, ROLE_GROUP_ADMIN, ROLE_MENTOR } from '../../config/constants'
import { dialogAlert } from '../../composables/useDialog'

// 发起会话弹窗：单聊点击即创建；群聊支持跨页多选（至少 2 位其他成员，全平台不限课题组）
const props = defineProps({
  visible: { type: Boolean, default: false }
})
const emit = defineEmits(['close', 'select'])

const mode = ref('single')
const keyword = ref('')
const groupTitle = ref('')
const users = ref([])
const page = ref(1)
const totalPages = ref(1)
const loading = ref(false)
const creating = ref(false)
const selectedUsers = ref([])

const selectedIds = computed(() => new Set(selectedUsers.value.map((u) => Number(u.id))))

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

function switchMode(next) {
  if (mode.value === next) return
  mode.value = next
  if (next === 'single') {
    selectedUsers.value = []
    groupTitle.value = ''
  }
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

// 打开弹窗时重置并加载第一页
watch(
  () => props.visible,
  (v) => {
    if (v) {
      mode.value = 'single'
      keyword.value = ''
      groupTitle.value = ''
      selectedUsers.value = []
      creating.value = false
      search(1)
    }
  },
  { immediate: true }
)

async function start(u) {
  const res = await openOrCreateChat(u.id)
  if (res && res.success) {
    emit('select', res.data)
  } else {
    dialogAlert((res && res.message) || '发起聊天失败')
  }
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
  } finally {
    creating.value = false
  }
}
</script>

<style scoped>
.chat-start-dialog {
  width: 680px;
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
.mode-tabs button {
  padding: 5px 18px;
  border: none;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--text-2);
  font-size: 13px;
  cursor: pointer;
}
.mode-tabs button:hover {
  background: var(--bg-hover);
}
.mode-tabs button.on {
  background: var(--primary-soft);
  color: var(--primary);
  font-weight: 600;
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
</style>
