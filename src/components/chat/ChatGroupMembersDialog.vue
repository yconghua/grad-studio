<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal sm group-members-dialog">
      <div class="modal-hero">
        <div class="hero-main">
          <div class="hero-kicker">群聊成员</div>
          <h3 class="hero-title">{{ session ? (session.title || '群聊') : '群聊' }}</h3>
          <div class="meta-chips">
            <span class="chip primary">共 {{ members.length }} 人</span>
            <span v-if="session && session.mutedAll" class="chip warning">全员禁言中</span>
          </div>
        </div>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div v-if="loading" class="empty">加载中…</div>
        <div v-else-if="errorMsg" class="empty">{{ errorMsg }}</div>
        <ul v-else class="member-list">
          <li v-for="m in members" :key="m.userId" class="member-item">
            <span class="member-avatar">{{ displayName(m).slice(0, 1).toUpperCase() }}</span>
            <span class="member-main">
              <span class="member-name">
                {{ displayName(m) }}
                <span v-if="m.isOwner" class="owner-tag">群主</span>
              </span>
              <span class="member-sub">@{{ m.username }} · {{ roleText(m.role) }}</span>
            </span>
          </li>
        </ul>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn" @click="close">关闭</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, watch } from 'vue'
import { getChatMembers } from '../../api/chat'
import { roleText } from '../../utils/labels'

const props = defineProps({
  visible: { type: Boolean, default: false },
  session: { type: Object, default: null }
})
const emit = defineEmits(['update:visible'])

const members = ref([])
const loading = ref(false)
const errorMsg = ref('')

function displayName(m) {
  return m.realName || m.username || '用户 #' + m.userId
}

function close() {
  emit('update:visible', false)
}

async function load() {
  members.value = []
  errorMsg.value = ''
  if (!props.session || !props.session.id) return
  loading.value = true
  try {
    const res = await getChatMembers(props.session.id)
    if (res && res.success) members.value = res.data || []
    else errorMsg.value = (res && res.message) || '加载成员失败'
  } catch (e) {
    errorMsg.value = '加载成员失败，请重试'
  } finally {
    loading.value = false
  }
}

watch(
  () => props.visible,
  (v) => {
    if (v) load()
  }
)
</script>

<style scoped>
.group-members-dialog {
  width: 460px;
  max-width: 92vw;
}
.member-list {
  list-style: none;
  margin: 0;
  padding: 0;
  max-height: 380px;
  overflow-y: auto;
}
.member-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 4px;
  border-bottom: 1px dashed var(--border-light);
}
.member-item:last-child {
  border-bottom: none;
}
.member-avatar {
  width: 34px;
  height: 34px;
  flex-shrink: 0;
  border-radius: var(--radius-full);
  background: var(--primary-soft);
  color: var(--primary);
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 600;
}
.member-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
}
.member-name {
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 14px;
  color: var(--text);
}
.owner-tag {
  padding: 0 6px;
  border-radius: var(--radius-sm);
  background: var(--warning-soft);
  color: var(--warning);
  font-size: 11px;
}
.member-sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--muted);
}
</style>
