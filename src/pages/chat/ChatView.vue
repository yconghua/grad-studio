<template>
  <div class="chat-view">
    <!-- 左侧：会话列表 -->
    <aside class="chat-side">
      <div class="side-head">
        <span class="side-title">会话</span>
        <button type="button" class="btn btn-primary btn-sm" @click="showStart = true">发起聊天</button>
      </div>
      <div v-if="loadingSessions" class="empty">加载中…</div>
      <div v-else-if="!sessions.length" class="empty">还没有会话，发起一个吧</div>
      <ChatSessionList :sessions="sessions" :active-id="activeSessionId" @select="openSession" />
    </aside>

    <!-- 右侧：消息区 -->
    <section class="chat-panel">
      <template v-if="activeSession">
        <div class="chat-head">
          <span class="peer-name">{{ peerName }}</span>
          <span v-if="isGroupSession" class="group-meta">群聊 · {{ activeSession.memberCount || 0 }}人</span>
          <span v-if="isGroupSession && activeSession.mutedAll" class="mute-tip">
            {{ isOwner ? '已开启全员禁言' : '群主已开启全员禁言' }}
          </span>
          <span v-if="!isGroupSession && activeSession.peerDeleted" class="peer-deleted-tip">对方已删除，无法继续聊天</span>
          <div class="chat-head-actions">
            <button v-if="isGroupSession" type="button" class="btn btn-sm" @click="membersOpen = true">成员</button>
            <button
              v-if="isGroupSession && isOwner"
              type="button"
              class="btn btn-sm mute-btn"
              :class="{ 'is-muted': activeSession.mutedAll }"
              :disabled="muteBusy"
              @click="toggleMuteAll"
            >{{ activeSession.mutedAll ? '解除禁言' : '全员禁言' }}</button>
            <button
              v-if="isGroupSession && isOwner"
              type="button"
              class="btn btn-sm danger-btn"
              :disabled="deleteBusy"
              @click="dissolveGroup"
            >{{ deleteBusy ? '删除中…' : '解散群聊' }}</button>
          </div>
        </div>
        <ChatMessageList
          ref="msgListRef"
          :messages="messages"
          :my-user-id="myUserId"
          :has-more="hasMore"
          :loading-more="loadingMore"
          :sender-names="senderNames"
          @load-more="loadMore"
          @recall="recall"
        />
        <ChatInputBox
          :disabled="!canSend"
          :disabled-reason="disabledReason"
          @send="send"
        />
      </template>
      <div v-else class="chat-empty">
        <p class="chat-empty-text">选择左侧会话开始聊天，或发起新会话</p>
        <button type="button" class="btn btn-primary" @click="showStart = true">发起聊天</button>
      </div>
    </section>

    <ChatStartDialog :visible="showStart" @close="showStart = false" @select="onSessionCreated" />
    <ChatGroupMembersDialog
      v-model:visible="membersOpen"
      :session="activeSession"
    />
  </div>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import ChatSessionList from '../../components/chat/ChatSessionList.vue'
import ChatMessageList from '../../components/chat/ChatMessageList.vue'
import ChatInputBox from '../../components/chat/ChatInputBox.vue'
import ChatStartDialog from '../../components/chat/ChatStartDialog.vue'
import ChatGroupMembersDialog from '../../components/chat/ChatGroupMembersDialog.vue'
import {
  listChatSessions,
  getChatHistory,
  getChatIncrement,
  getChatMembers,
  sendChatMessage,
  markChatRead,
  recallChatMessage,
  setChatMutedAll,
  deleteGroupChat,
  onChatEvent
} from '../../api/chat'
import { useSession } from '../../composables/useSession'
import { dialogAlert, dialogPrompt } from '../../composables/useDialog'

// 聊天主页面：会话列表 + 消息区 + 发起会话弹窗
// 实时性：主进程 ChatPoller 每 2 秒检测共享库变化并推送 chat:event（事件驱动），
// 本页收到后增量拉取；另以 30 秒轮询 + 窗口聚焦补拉兜底（推送失败不丢消息）。
const HISTORY_LIMIT = 50

const { getSessionUser } = useSession()
const myUserId = Number((getSessionUser() || {}).id)

// ===== 会话列表 =====
const sessions = ref([])
const loadingSessions = ref(false)
const activeSessionId = ref(null)
const showStart = ref(false)

// ===== 当前会话消息 =====
const messages = ref([])
const hasMore = ref(false)
const loadingMore = ref(false)
const msgListRef = ref(null)

// 群聊消息展示发送人姓名：打开会话时一次性拉取成员，按 userId 建映射
const senderNames = ref({})

async function loadGroupSenderNames(sessionId) {
  try {
    const res = await getChatMembers(sessionId)
    if (activeSessionId.value !== sessionId) return
    if (res && res.success) {
      const map = {}
      for (const m of res.data || []) {
        map[Number(m.userId)] = m.realName || m.username || ''
      }
      senderNames.value = map
    }
  } catch (e) {
    if (activeSessionId.value === sessionId) senderNames.value = {}
  }
}

const activeSession = computed(() => sessions.value.find((s) => s.id === activeSessionId.value) || null)
const isGroupSession = computed(() => !!(activeSession.value && Number(activeSession.value.sessionType) === 2))
const isOwner = computed(
  () => !!(isGroupSession.value && activeSession.value && Number(activeSession.value.ownerId) === myUserId)
)
const peerName = computed(() => {
  if (!activeSession.value) return ''
  if (isGroupSession.value) return activeSession.value.title || '群聊'
  if (activeSession.value.peerDeleted) return '已删除用户'
  return activeSession.value.peerRealName || activeSession.value.peerUsername || '用户 #' + activeSession.value.peerId
})

// 发送权限：私聊看对方是否已删除；群聊看全员禁言（群主不受限）
const canSend = computed(() => {
  if (!activeSession.value) return false
  if (isGroupSession.value) {
    return !activeSession.value.mutedAll || isOwner.value
  }
  return !activeSession.value.peerDeleted
})
const disabledReason = computed(() => {
  if (!activeSession.value) return ''
  if (isGroupSession.value && activeSession.value.mutedAll && !isOwner.value) {
    return '群主已开启全员禁言，暂时无法发言'
  }
  if (!isGroupSession.value && activeSession.value.peerDeleted) return '对方已删除，无法继续聊天'
  return ''
})

// ===== 群管理 =====
const membersOpen = ref(false)
const muteBusy = ref(false)
const deleteBusy = ref(false)

async function toggleMuteAll() {
  if (!activeSession.value || muteBusy.value) return
  muteBusy.value = true
  try {
    const next = !activeSession.value.mutedAll
    const res = await setChatMutedAll(activeSession.value.id, next)
    if (res && res.success) {
      await loadSessions()
      await refreshAfterPush()
    } else {
      dialogAlert((res && res.message) || '操作失败')
    }
  } catch (e) {
    dialogAlert('操作失败，请重试')
  } finally {
    muteBusy.value = false
  }
}

// 群主解散群聊：高危确认后物理删除，所有成员失联
async function dissolveGroup() {
  if (!activeSession.value || !isOwner.value || deleteBusy.value) return
  const sid = Number(activeSession.value.id)
  const title = peerName.value || '该群聊'
  const input = await dialogPrompt(
    `将永久删除群聊「${title}」及全部聊天记录，所有成员都会被移出，且无法恢复。\n请输入「删除」确认。`,
    '',
    '解散群聊'
  )
  if (input === null) return
  if (String(input).trim() !== '删除') {
    await dialogAlert('输入不匹配，已取消解散')
    return
  }

  deleteBusy.value = true
  try {
    const res = await deleteGroupChat(sid)
    if (res && res.success) {
      removeSessionLocally(sid)
      await loadSessions()
    } else {
      await dialogAlert((res && res.message) || '解散群聊失败')
    }
  } catch (e) {
    await dialogAlert((e && e.message) || '解散群聊失败，请重试')
  } finally {
    deleteBusy.value = false
  }
}

// 本地移除会话，若正在查看则清空右侧消息区
function removeSessionLocally(sessionId) {
  const sid = Number(sessionId)
  sessions.value = (sessions.value || []).filter((s) => Number(s.id) !== sid)
  if (Number(activeSessionId.value) !== sid) return
  activeSessionId.value = null
  messages.value = []
  hasMore.value = false
  loadingMore.value = false
  senderNames.value = {}
  membersOpen.value = false
}

// ===== 会话列表 =====
async function loadSessions() {
  loadingSessions.value = true
  try {
    const res = await listChatSessions()
    if (res && res.success) {
      sessions.value = res.data || []
    }
  } catch (e) {
    // 拉取失败静默，等待下一轮
  } finally {
    loadingSessions.value = false
  }
}

// 当前会话已拉到的最晚服务端消息 id（增量锚点）
function lastServerId() {
  let max = 0
  for (const m of messages.value) {
    if (m.id && Number(m.id) > max) max = Number(m.id)
  }
  return max
}

// 打开会话：拉最近 50 条历史，滚动到底并上报已读
async function openSession(s) {
  const sid = s.id
  activeSessionId.value = sid
  messages.value = []
  hasMore.value = false
  senderNames.value = {}
  if (Number(s.sessionType) === 2) await loadGroupSenderNames(sid)
  if (activeSessionId.value !== sid) return
  const res = await getChatHistory(sid, 0, HISTORY_LIMIT)
  if (activeSessionId.value !== sid) return
  if (res && res.success) {
    const list = res.data || []
    messages.value = list
    hasMore.value = list.length >= HISTORY_LIMIT
  }
  await markReadUpTo(sid, lastServerId())
  // 本地立即清零当前会话未读（服务端 markRead 已生效，列表下次拉取同步）
  if (activeSession.value) activeSession.value.unreadCount = 0
  setTimeout(() => msgListRef.value && msgListRef.value.scrollToBottom(true), 0)
}

// 上拉加载更早：以当前最早一条服务端消息为锚点
async function loadMore() {
  const sessionId = activeSessionId.value
  if (!sessionId || loadingMore.value || !hasMore.value) return
  loadingMore.value = true
  try {
    const first = messages.value.find((m) => m.id)
    const beforeId = first ? Number(first.id) : Number.MAX_SAFE_INTEGER
    const res = await getChatHistory(sessionId, beforeId, HISTORY_LIMIT)
    if (res && res.success) {
      const list = res.data || []
      messages.value = [...list, ...messages.value]
      hasMore.value = list.length >= HISTORY_LIMIT
    }
  } finally {
    loadingMore.value = false
  }
}

// 已读上报：只上报最大服务端 id，主进程忽略回退
async function markReadUpTo(sessionId, lastId) {
  if (!sessionId || !lastId) return
  await markChatRead(sessionId, lastId)
}

// ===== 发送 / 重试 / 撤回 =====
function uuid() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID()
  return `m${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

function nowText() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

// 发送：乐观插入「发送中」，成功后替换为服务端消息；失败标红可重试（重试复用客户端消息 ID）
async function send(text) {
  const sessionId = activeSessionId.value
  if (!sessionId || !canSend.value) return
  const clientMessageId = uuid()
  messages.value.push({
    localKey: clientMessageId,
    sessionId,
    senderId: myUserId,
    content: text,
    status: 0,
    createdAt: nowText()
  })
  msgListRef.value && msgListRef.value.scrollToBottom(true)
  await doSend(sessionId, clientMessageId, text)
}

async function doSend(sessionId, clientMessageId, text) {
  const res = await sendChatMessage(sessionId, clientMessageId, text)
  const idx = messages.value.findIndex((m) => m.localKey === clientMessageId)
  if (idx < 0) return
  if (res && res.success) {
    const serverMsg = res.data
    messages.value.splice(idx, 1, { ...serverMsg, localKey: clientMessageId })
    await markReadUpTo(sessionId, lastServerId())
    loadSessions()
  } else {
    messages.value[idx].status = -1
    dialogAlert((res && res.message) || '发送失败，请重试')
  }
}

// 失败重试：复用同一个客户端消息 ID（服务端幂等，不会重复入库）
async function retry(m) {
  const idx = messages.value.findIndex((x) => x.localKey === m.localKey)
  if (idx >= 0) messages.value[idx].status = 0
  await doSend(m.sessionId || activeSessionId.value, m.localKey, m.content)
}

async function recall(m) {
  const sessionId = activeSessionId.value
  if (!sessionId || !m.id) return
  const res = await recallChatMessage(sessionId, m.id)
  if (res && res.success) {
    const idx = messages.value.findIndex((x) => x.id === m.id)
    if (idx >= 0) messages.value.splice(idx, 1, { ...res.data, localKey: messages.value[idx].localKey })
    loadSessions()
  } else {
    dialogAlert((res && res.message) || '撤回失败')
  }
}

// ===== 实时事件 + 兜底 =====
let unsubChatEvent = null
let fallbackTimer = null

// 事件驱动：ChatPoller 发现共享库变化即推送；
// 撤回事件对当前会话直接替换占位（撤回不改消息 id，增量拉取拿不到已拉区间的撤回）；
// 纯未读变化（已读清零等）只需刷新会话列表红点
function onChatPush(data) {
  if (!data) return
  if (data.type === 'session-removed') {
    const removedIds = (data.sessionIds || []).map(Number)
    const activeRemoved = removedIds.includes(Number(activeSessionId.value))
    if (activeRemoved) {
      removeSessionLocally(activeSessionId.value)
      loadSessions()
      dialogAlert('该群聊已被群主解散')
    } else {
      loadSessions()
    }
    return
  }
  if (data.type === 'recalled' && data.sessionId === activeSessionId.value) {
    const idx = messages.value.findIndex((m) => m.id === data.messageId)
    if (idx >= 0) {
      messages.value[idx] = { ...messages.value[idx], status: 2, content: '' }
    }
  }
  if (data.type === 'new-message' || data.type === 'recalled') {
    refreshAfterPush()
  } else if (data.type === 'unread-changed') {
    loadSessions()
  }
}

// 推送后刷新：重拉会话列表（未读/排序）+ 当前会话增量补拉 + 贴底自动已读
async function refreshAfterPush() {
  loadSessions()
  const sessionId = activeSessionId.value
  if (!sessionId) return
  const afterId = lastServerId()
  if (!afterId) return
  const res = await getChatIncrement(sessionId, afterId, 200)
  if (res && res.success) {
    const list = res.data || []
    if (list.length) {
      messages.value = [...messages.value, ...list]
      const atBottom = msgListRef.value ? msgListRef.value.isAtBottom() : true
      if (atBottom) {
        await markReadUpTo(sessionId, lastServerId())
        if (activeSession.value) activeSession.value.unreadCount = 0
      }
    }
  }
}

// 窗口聚焦立即补拉一次（离线恢复 / 应用恢复）
function onFocus() {
  refreshAfterPush()
}

// 新会话创建完成：加入列表并打开
async function onSessionCreated(session) {
  showStart.value = false
  await loadSessions()
  activeSessionId.value = Number(session.id)
  await openSession(session)
}

onMounted(() => {
  loadSessions()
  unsubChatEvent = onChatEvent(onChatPush)
  fallbackTimer = setInterval(refreshAfterPush, 30000)
  window.addEventListener('focus', onFocus)
})

onUnmounted(() => {
  if (unsubChatEvent) unsubChatEvent()
  if (fallbackTimer) clearInterval(fallbackTimer)
  window.removeEventListener('focus', onFocus)
})
</script>

<style scoped>
.chat-view {
  display: flex;
  height: 100%;
  min-height: 0;
}
.chat-side {
  width: 260px;
  flex-shrink: 0;
  background: var(--bg-card);
  border-right: 1px solid var(--border);
  display: flex;
  flex-direction: column;
}
.side-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border-light);
  flex-shrink: 0;
}
.side-title {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
}
.chat-panel {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: var(--bg-muted);
}
.chat-head {
  height: 52px;
  flex-shrink: 0;
  background: var(--bg-card);
  border-bottom: 1px solid var(--border);
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 0 18px;
}
.peer-name {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.group-meta {
  font-size: 12px;
  color: var(--muted);
  flex-shrink: 0;
}
.mute-tip {
  font-size: 12px;
  color: var(--warning);
  background: var(--warning-soft);
  border-radius: var(--radius-sm);
  padding: 2px 8px;
  flex-shrink: 0;
}
.chat-head-actions {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  flex-shrink: 0;
}
.mute-btn.is-muted {
  color: var(--warning);
  border-color: color-mix(in srgb, var(--warning) 35%, var(--border));
  background: var(--warning-soft);
}
.danger-btn {
  color: var(--danger);
  border-color: color-mix(in srgb, var(--danger) 30%, var(--border));
}
.danger-btn:hover:not(:disabled) {
  background: var(--danger-soft);
  border-color: var(--danger);
}
.peer-deleted-tip {
  font-size: 12px;
  color: var(--danger);
  background: var(--danger-soft);
  border-radius: 4px;
  padding: 2px 8px;
}
.chat-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  color: var(--muted);
}
.chat-empty-text {
  font-size: 14px;
  margin: 0;
}
</style>
