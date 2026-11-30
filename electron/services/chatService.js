/**
 * 聊天服务（Service Layer）—— 私聊 / 群聊 / 消息 / 已读 / 撤回 / 全员禁言 / 用户删除联动
 *
 * 权限模型（唯一可信来源：主进程会话 authService.getCurrentUser）：
 *   - 聊天为全平台功能，四类角色与未入组用户权限一致，无课题组限制；
 *   - 群聊仅群主可开启 / 解除全员禁言、解散群聊；禁言开启后群主仍可发言；
 *   - 身份与所有者一律由服务端会话 / 会话表判定，不信任前端传入的 userId / ownerId。
 *
 * 会话模型：
 *   - session_type=1 私聊：user_low / user_high 记录用户对，唯一索引保证只存在一个会话；
 *   - session_type=2 群聊：user_low / user_high 为 NULL，成员记录在 chat_session_member。
 *
 * 可靠接收：消息写入数据库即不丢失；发送方本地乐观插入 + clientMessageId 幂等；
 * 接收方靠 ChatPoller 实时推送 + 渲染层增量拉取兜底；已读游标单调递增。
 *
 * 事务约定：runTransaction 由 AsyncLocalStorage 实现，嵌套调用会另开独立事务；
 * markUserDeleted 不做事务，须由 userService 的删除事务包裹调用。
 */
const userRepository = require('../db/repositories/userRepository')
const groupRepository = require('../db/repositories/groupRepository')
const chatSessionRepository = require('../db/repositories/chatSessionRepository')
const chatSessionMemberRepository = require('../db/repositories/chatSessionMemberRepository')
const chatMessageRepository = require('../db/repositories/chatMessageRepository')
const authService = require('./authService')
const ApiError = require('./apiError')
const { runTransaction } = require('../db/connection')
const {
  ACCOUNT_STATUS_ENABLED,
  ROLE_SUPER_ADMIN,
  ROLE_GROUP_ADMIN,
  ROLE_MENTOR,
  ROLE_STUDENT
} = require('../../shared/constants')

// ===== 常量 =====
const SESSION_TYPE_DIRECT = 1
const SESSION_TYPE_GROUP = 2
const MSG_TYPE_USER = 1
const MSG_TYPE_SYSTEM = 2
const MSG_STATUS_NORMAL = 1
const MSG_STATUS_RECALLED = 2
const RECALL_WINDOW_SECONDS = 120
const CONTENT_MAX_LENGTH = 2000
const GROUP_TITLE_MAX = 60
const GROUP_MIN_INVITE = 2
const GROUP_STATUS_ENABLED = 1
const GROUP_CREATE_MAX = 3
const GROUP_CREATE_WINDOW_MS = 60 * 1000
const PRESET_SAMPLE_SIZE = 5
const RATE_LIMIT_MAX = 20
const RATE_LIMIT_WINDOW_MS = 1000

// 限频滑动窗口：userId -> 时间戳数组
const rateBuckets = new Map()
const groupCreateBuckets = new Map()

// 本地时间格式化（YYYY-MM-DD HH:mm:ss，DATETIME 列写入用）
function nowSql() {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
    `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  )
}

// 当前登录用户（401 兜底）
async function currentUser() {
  const me = await authService.getCurrentUser()
  if (!me) throw new ApiError('未登录，请重新登录', 401)
  return me
}

// 消息内容校验：非空、长度上限、拒绝明显代码片段（纯文本渲染，服务端第一道闸）
function assertContent(content) {
  const c = content === undefined || content === null ? '' : String(content).trim()
  if (!c) throw new ApiError('消息内容不能为空', 400)
  if (c.length > CONTENT_MAX_LENGTH) throw new ApiError(`消息内容不能超过 ${CONTENT_MAX_LENGTH} 个字符`, 400)
  if (/<script|<iframe|javascript:/i.test(c)) {
    throw new ApiError('消息内容包含不允许的代码片段', 400)
  }
  return c
}

// 会话级串行锁：删除群与发送消息互斥，避免删除瞬间写入孤儿消息
const sessionLocks = new Map()

async function withSessionLock(sessionId, task) {
  const key = Number(sessionId)
  const previous = sessionLocks.get(key) || Promise.resolve()
  let release
  const gate = new Promise((resolve) => { release = resolve })
  sessionLocks.set(key, gate)
  try {
    await previous
    return await task()
  } finally {
    release()
    if (sessionLocks.get(key) === gate) sessionLocks.delete(key)
  }
}

// 限频校验：滑动窗口内超过上限即拒绝（按用户全局，跨所有会话）
function assertRateLimit(userId) {
  const now = Date.now()
  const arr = (rateBuckets.get(userId) || []).filter((t) => now - t < RATE_LIMIT_WINDOW_MS)
  if (arr.length >= RATE_LIMIT_MAX) throw new ApiError('发送太快，请稍后再试', 400)
  arr.push(now)
  rateBuckets.set(userId, arr)
}

// 建群限频：滑动窗口内限制创建次数，避免误触或批量刷群
function assertGroupCreateRateLimit(userId) {
  const now = Date.now()
  const arr = (groupCreateBuckets.get(userId) || []).filter((t) => now - t < GROUP_CREATE_WINDOW_MS)
  if (arr.length >= GROUP_CREATE_MAX) throw new ApiError('创建群聊过于频繁，请稍后再试', 400)
  arr.push(now)
  groupCreateBuckets.set(userId, arr)
}

// ===== DTO =====

function toMessageDto(row) {
  if (!row) return null
  return {
    id: row.id,
    sessionId: row.session_id,
    senderId: row.sender_id,
    content: row.content,
    messageType: Number(row.message_type) || MSG_TYPE_USER,
    status: row.status,
    createdAt: row.created_at,
    recalledAt: row.recalled_at || null,
    senderDeleted: row.sender_deleted_mark === 1
  }
}

// 会话行转 DTO（listByUser 查询结果：私聊含对方信息，群聊含标题 / 群主 / 成员数）
function toSessionDto(row) {
  if (!row) return null
  const isGroup = Number(row.session_type) === SESSION_TYPE_GROUP
  return {
    id: row.id,
    sessionType: isGroup ? SESSION_TYPE_GROUP : SESSION_TYPE_DIRECT,
    title: row.title || '',
    ownerId: row.owner_id == null ? null : Number(row.owner_id),
    mutedAll: Number(row.muted_all) === 1,
    memberCount: row.member_count == null ? (isGroup ? 0 : 2) : Number(row.member_count),
    peerId: row.peer_id == null ? null : Number(row.peer_id),
    peerUsername: row.peer_username || '',
    peerRealName: row.peer_real_name || '',
    peerDeleted: Number(row.peer_deleted) === 1,
    lastMessageId: row.last_message_id == null ? null : Number(row.last_message_id),
    lastMessageTime: row.last_message_time || null,
    myLastReadId: row.my_last_read_id == null ? null : Number(row.my_last_read_id),
    unreadCount: Number(row.unread_count) || 0
  }
}

function toNewSessionDto(session, peer) {
  return {
    id: session.id,
    sessionType: SESSION_TYPE_DIRECT,
    title: '',
    ownerId: null,
    mutedAll: false,
    memberCount: 2,
    peerId: peer.id,
    peerUsername: peer.username,
    peerRealName: peer.real_name || '',
    peerDeleted: false,
    lastMessageId: null,
    lastMessageTime: null,
    myLastReadId: null,
    unreadCount: 0
  }
}

function toNewGroupDto(session, memberCount) {
  return {
    id: session.id,
    sessionType: SESSION_TYPE_GROUP,
    title: session.title || '',
    ownerId: session.owner_id == null ? null : Number(session.owner_id),
    mutedAll: Number(session.muted_all) === 1,
    memberCount,
    peerId: null,
    peerUsername: '',
    peerRealName: '',
    peerDeleted: false,
    lastMessageId: session.last_message_id == null ? null : Number(session.last_message_id),
    lastMessageTime: session.last_message_time || null,
    myLastReadId: null,
    unreadCount: 0
  }
}

// 会话访问校验：会话存在 + 我是有效成员
async function assertSessionAccess(me, sessionId) {
  const sid = Number(sessionId)
  if (!Number.isInteger(sid) || sid <= 0) throw new ApiError('会话不存在', 404)
  const session = await chatSessionRepository.findById(sid)
  if (!session) throw new ApiError('会话不存在', 404)
  const myMember = await chatSessionMemberRepository.findBySessionAndUser(sid, me.id)
  if (!myMember) throw new ApiError('无权限：你不是该会话的成员', 403)
  if (Number(myMember.member_status) !== 1) throw new ApiError('无权限：会话不可用', 403)
  if (Number(myMember.is_user_deleted) === 1) throw new ApiError('无权限：会话不可用', 403)
  return { session, myMember }
}

// 创建系统消息（群创建 / 全员禁言提示），返回消息行
async function createSystemMessage(sessionId, content, clientMessageId) {
  const mid = await chatMessageRepository.create({
    sessionId,
    senderId: 0,
    clientMessageId,
    content,
    status: MSG_STATUS_NORMAL,
    messageType: MSG_TYPE_SYSTEM
  })
  await chatSessionRepository.updateLastMessage(sessionId, mid, nowSql())
  return chatMessageRepository.findById(mid)
}

function ownerNameOf(user) {
  return (user && (user.real_name || user.realName || user.username)) || '用户'
}

// ===== 快捷建群范围 =====

// 当前用户可用的课题组列表：超管全平台，组管绑定组，学生所在组；导师不需要课题组选择
async function availableGroupsOf(me) {
  let rows = []
  if (me.role === ROLE_SUPER_ADMIN) {
    rows = await groupRepository.listAllEnabled()
  } else if (me.role === ROLE_GROUP_ADMIN) {
    const group = await groupRepository.findByAdminUserId(me.id)
    if (group) rows = [group]
  } else if (me.role === ROLE_STUDENT) {
    const ref = await userRepository.findActiveGroupOfUser(me.id)
    if (ref) {
      const group = await groupRepository.findById(ref.group_id)
      if (group) rows = [group]
    }
  }
  return (rows || []).filter((g) => Number(g.status) === GROUP_STATUS_ENABLED)
}

// 课题组选择：指定 groupId 时必须属于当前用户可用范围，否则拒绝；未指定取第一个
function pickPresetGroup(groups, groupId) {
  const id = Number(groupId)
  if (id) {
    const hit = (groups || []).find((g) => Number(g.id) === id)
    if (!hit) throw new ApiError('无权使用该课题组创建群聊', 403)
    return hit
  }
  return (groups || [])[0] || null
}

function toGroupOption(group) {
  if (!group) return null
  return { id: Number(group.id), name: group.name || '' }
}

// 当前角色 + 课题组下允许的快捷范围定义
function buildPresetDefs(me, group) {
  const defs = []
  if (me.role === ROLE_SUPER_ADMIN) {
    defs.push(
      { key: 'global_all', label: '全体成员', scope: 'global_all', titleHint: '全体成员群' },
      { key: 'global_mentor', label: '全体导师', scope: 'global_mentor', titleHint: '全体导师群' },
      { key: 'global_student', label: '全体学生', scope: 'global_student', titleHint: '全体学生群' },
      { key: 'global_group_admin', label: '全体组管', scope: 'global_group_admin', titleHint: '全体组管群' }
    )
  }
  if (group && (me.role === ROLE_SUPER_ADMIN || me.role === ROLE_GROUP_ADMIN)) {
    defs.push(
      { key: 'group_all', label: '全组', scope: 'group_all', titleHint: `${group.name}全体群` },
      { key: 'group_mentor', label: '组内导师', scope: 'group_mentor', titleHint: `${group.name}导师群` },
      { key: 'group_student', label: '组内学生', scope: 'group_student', titleHint: `${group.name}学生群` }
    )
  }
  if (group && me.role === ROLE_STUDENT) {
    defs.push({ key: 'group_classmates', label: '本组同学', scope: 'group_classmates', titleHint: `${group.name}同学群` })
  }
  if (me.role === ROLE_MENTOR) {
    defs.push({ key: 'mentor_students', label: '我的学生', scope: 'mentor_students', titleHint: `${ownerNameOf(me)}的学生群` })
  }
  return defs
}

function scopeFilters(scope, me, group) {
  switch (scope) {
    case 'global_all':
      return {}
    case 'global_mentor':
      return { role: ROLE_MENTOR }
    case 'global_student':
      return { role: ROLE_STUDENT }
    case 'global_group_admin':
      return { role: ROLE_GROUP_ADMIN }
    case 'group_all':
      return { groupId: group.id }
    case 'group_mentor':
      return { groupId: group.id, role: ROLE_MENTOR }
    case 'group_student':
      return { groupId: group.id, role: ROLE_STUDENT }
    case 'group_classmates':
      return { groupId: group.id, role: ROLE_STUDENT }
    case 'mentor_students':
      return { mentorId: me.id, role: ROLE_STUDENT }
    default:
      return null
  }
}

// 全组范围需要额外包含组管：组管绑定在 groups.admin_user_id，不在 users.group_id
async function extraGroupAdmin(me, group, scope) {
  if (scope !== 'group_all' || !group || !group.admin_user_id) return null
  if (Number(group.admin_user_id) === Number(me.id)) return null
  const admin = await userRepository.findById(Number(group.admin_user_id))
  if (!admin || Number(admin.status) !== ACCOUNT_STATUS_ENABLED) return null
  if (admin.group_id != null && Number(admin.group_id) === Number(group.id)) return null
  return admin
}

// 预设范围预览：人数 + 前几位成员姓名
async function previewScope(me, scope, group) {
  const filters = scopeFilters(scope, me, group)
  if (!filters) throw new ApiError('快捷建群范围不合法', 400)
  filters.excludeUserId = me.id
  const count = await userRepository.countEnabledForChatScope(filters)
  const sample = await userRepository.listEnabledForChatScope({ ...filters, limit: PRESET_SAMPLE_SIZE })
  const extra = await extraGroupAdmin(me, group, scope)
  let total = count
  const sampleNames = (sample || []).map(ownerNameOf)
  if (extra) {
    total += 1
    if (sampleNames.length < PRESET_SAMPLE_SIZE) sampleNames.push(ownerNameOf(extra))
  }
  return { count: total, sampleNames }
}

// 创建群聊时解析完整成员列表（服务端权威，不使用前端传入成员 ID）
async function resolveScopeMembers(me, scope, group) {
  const filters = scopeFilters(scope, me, group)
  if (!filters) throw new ApiError('快捷建群范围不合法', 400)
  filters.excludeUserId = me.id
  const members = await userRepository.listEnabledForChatScope(filters)
  const extra = await extraGroupAdmin(me, group, scope)
  if (extra && !members.some((u) => Number(u.id) === Number(extra.id))) members.push(extra)
  return members
}

function normalizeGroupTitle(title, fallback) {
  const raw = String(title == null ? '' : title).trim()
  if (raw.length > GROUP_TITLE_MAX) throw new ApiError(`群名称不能超过 ${GROUP_TITLE_MAX} 字`, 400)
  return raw || String(fallback || '').trim().slice(0, GROUP_TITLE_MAX)
}

// 快捷范围列表 + 可选课题组（供发起群聊弹窗展示）
async function getGroupPresets(groupId) {
  const me = await currentUser()
  const groups = await availableGroupsOf(me)
  const group = pickPresetGroup(groups, groupId)
  const defs = buildPresetDefs(me, group)
  const presets = await Promise.all(
    defs.map(async (def) => {
      const preview = await previewScope(me, def.scope, group)
      return {
        key: def.key,
        label: def.label,
        scope: def.scope,
        titleHint: def.titleHint,
        groupId: def.scope.startsWith('group_') && group ? Number(group.id) : null,
        count: preview.count,
        sampleNames: preview.sampleNames,
        enabled: preview.count >= GROUP_MIN_INVITE,
        disabledReason: preview.count >= GROUP_MIN_INVITE ? '' : '该范围不足 2 人，无法创建群聊'
      }
    })
  )
  return {
    groups: groups.map(toGroupOption).filter(Boolean),
    defaultGroupId: group ? Number(group.id) : null,
    presets
  }
}

// 基于快捷范围创建群聊：重新解析成员，不复用预览结果
async function createGroupFromPreset(presetKey, title, groupId) {
  const me = await currentUser()
  const groups = await availableGroupsOf(me)
  const group = pickPresetGroup(groups, groupId)
  const def = buildPresetDefs(me, group).find((d) => d.key === presetKey)
  if (!def) throw new ApiError('无权限使用该快捷建群范围', 403)
  const members = await resolveScopeMembers(me, def.scope, group)
  return persistGroup(me, title, members.map((u) => Number(u.id)), {
    skipValidation: true,
    fallbackTitle: def.titleHint
  })
}

// ===== 会话 =====

/**
 * 发起或打开私聊会话：目标用户必须存在且启用、不能和自己聊；
 * A 找 B 与 B 找 A 是同一个会话（user_low/user_high 复合唯一键兜底并发）。
 */
async function openOrCreateSession(targetUserId) {
  const me = await currentUser()
  const target = Number(targetUserId)
  if (!target || !Number.isInteger(target)) throw new ApiError('目标用户不存在', 404)
  if (target === me.id) throw new ApiError('不能和自己聊天', 400)

  const targetUser = await userRepository.findById(target)
  if (!targetUser) throw new ApiError('目标用户不存在', 404)
  if (targetUser.status !== ACCOUNT_STATUS_ENABLED) throw new ApiError('目标用户已禁用，无法发起聊天', 400)

  const [low, high] = target < me.id ? [target, me.id] : [me.id, target]
  let session = await chatSessionRepository.findByUserPair(low, high)
  if (session) return toNewSessionDto(session, targetUser)

  try {
    const sessionId = await runTransaction(async () => {
      const sid = await chatSessionRepository.create({ userLow: low, userHigh: high })
      await chatSessionMemberRepository.createMany(sid, [me.id, target])
      return sid
    })
    session = await chatSessionRepository.findById(sessionId)
  } catch (err) {
    // 并发双方同时发起：唯一索引冲突，重查既有会话
    if (err && err.code === 'ER_DUP_ENTRY') {
      session = await chatSessionRepository.findByUserPair(low, high)
    } else {
      throw err
    }
  }
  if (!session) throw new ApiError('会话创建失败，请稍后重试', 500)
  return toNewSessionDto(session, targetUser)
}

/**
 * 创建群聊：至少选择 2 位其他启用用户（群聊总人数 >= 3），全平台不限课题组。
 * 群名称可空，空时按「创建人姓名 + 的群聊」生成。
 */
async function createGroupSession(title, memberIds) {
  const me = await currentUser()
  if (!Array.isArray(memberIds)) throw new ApiError('请选择群聊成员', 400)
  return persistGroup(me, title, memberIds, { fallbackTitle: `${ownerNameOf(me)}的群聊` })
}

/**
 * 群聊落库：手动选择与快捷范围共用。
 * @param {Object} me 当前用户
 * @param {string} title 群名称（可空）
 * @param {number[]} memberIds 其他成员 ID
 * @param {{ skipValidation?: boolean, fallbackTitle?: string }} options
 */
async function persistGroup(me, title, memberIds, { skipValidation = false, fallbackTitle = '' } = {}) {
  const requested = [...new Set((memberIds || []).map(Number).filter((id) => Number.isInteger(id) && id > 0 && id !== Number(me.id)))]
  if (requested.length < GROUP_MIN_INVITE) throw new ApiError('群聊至少选择 2 位成员', 400)

  if (!skipValidation) {
    const users = await userRepository.findByIds(requested)
    if (users.length !== requested.length) throw new ApiError('部分成员不存在，请刷新后重试', 404)
    if (users.some((u) => Number(u.status) !== ACCOUNT_STATUS_ENABLED)) {
      throw new ApiError('所选成员包含已禁用账号，请重新选择', 400)
    }
  }

  const groupTitle = normalizeGroupTitle(title, fallbackTitle || `${ownerNameOf(me)}的群聊`)
  assertGroupCreateRateLimit(me.id)

  const sessionId = await runTransaction(async () => {
    const sid = await chatSessionRepository.createGroup({ title: groupTitle, ownerId: me.id })
    await chatSessionMemberRepository.createMany(sid, [me.id, ...requested])
    await createSystemMessage(
      sid,
      `${ownerNameOf(me)} 创建了群聊「${groupTitle}」（${requested.length + 1}人）`,
      `sys-group-create-${sid}`
    )
    return sid
  })

  const session = await chatSessionRepository.findById(sessionId)
  if (!session) throw new ApiError('群聊创建失败，请稍后重试', 500)
  return toNewGroupDto(session, requested.length + 1)
}

/**
 * 我的会话列表：按最后消息时间倒序，私聊含对方信息，群聊含标题 / 群主 / 成员数。
 */
async function listSessions() {
  const me = await currentUser()
  const rows = await chatSessionRepository.listByUser(me.id)
  return (rows || []).map(toSessionDto)
}

/**
 * 会话历史（打开会话用）：取 id < beforeId 的最近 limit 条，返回按 id 升序
 */
async function getHistory(sessionId, beforeId, limit) {
  const me = await currentUser()
  await assertSessionAccess(me, Number(sessionId))
  const before = beforeId ? Number(beforeId) : Number.MAX_SAFE_INTEGER
  const rows = await chatMessageRepository.pageHistory(Number(sessionId), before, limit)
  return (rows || []).reverse().map(toMessageDto)
}

/**
 * 增量拉取：取 id > afterId 的消息（事件推送后的兜底与首屏后的补拉）
 */
async function getIncrement(sessionId, afterId, limit) {
  const me = await currentUser()
  await assertSessionAccess(me, Number(sessionId))
  const after = Number(afterId) || 0
  const rows = await chatMessageRepository.increment(Number(sessionId), after, limit)
  return (rows || []).map(toMessageDto)
}

/**
 * 群聊成员列表（成员面板使用）：含群主标识；私聊也返回双方。
 */
async function listMembers(sessionId) {
  const me = await currentUser()
  const { session } = await assertSessionAccess(me, Number(sessionId))
  const rows = await chatSessionMemberRepository.listActiveMembers(Number(sessionId))
  return (rows || []).map((r) => ({
    userId: Number(r.user_id),
    username: r.username || '',
    realName: r.real_name || '',
    role: r.role || '',
    joinedAt: r.joined_at || null,
    isOwner: Number(session.owner_id) === Number(r.user_id)
  }))
}

// ===== 消息 =====

/**
 * 发送消息：
 *   1. 校验会话成员；私聊校验对方未删除；群聊校验全员禁言（群主除外）；
 *   2. 限频；3. 客户端消息 ID 幂等查重；4. 写消息 + 更新会话最后消息，同一事务。
 */
async function sendMessage(sessionId, clientMessageId, content) {
  const sid = Number(sessionId)
  return withSessionLock(sid, () => sendMessageLocked(sid, clientMessageId, content))
}

async function sendMessageLocked(sid, clientMessageId, content) {
  const me = await currentUser()
  if (!clientMessageId || typeof clientMessageId !== 'string' || clientMessageId.length > 64) {
    throw new ApiError('客户端消息ID不合法', 400)
  }
  const text = assertContent(content)
  assertRateLimit(me.id)

  const { session } = await assertSessionAccess(me, sid)
  if (Number(session.session_type) === SESSION_TYPE_GROUP) {
    if (Number(session.muted_all) === 1 && Number(session.owner_id) !== me.id) {
      throw new ApiError('群主已开启全员禁言，暂时无法发言', 403)
    }
  } else {
    const peerMember = await chatSessionMemberRepository.getPeerMember(sid, me.id)
    if (peerMember && Number(peerMember.is_user_deleted) === 1) {
      throw new ApiError('对方已删除，无法继续发送', 400)
    }
  }

  // 幂等：同一客户端消息 ID 已存在则直接返回原消息，不重复写入
  const existed = await chatMessageRepository.findByClientId(me.id, clientMessageId)
  if (existed) return toMessageDto(existed)

  const now = nowSql()
  const messageId = await runTransaction(async () => {
    const mid = await chatMessageRepository.create({
      sessionId: sid,
      senderId: me.id,
      clientMessageId,
      content: text,
      status: MSG_STATUS_NORMAL,
      messageType: MSG_TYPE_USER
    })
    await chatSessionRepository.updateLastMessage(sid, mid, now)
    return mid
  })
  return toMessageDto(await chatMessageRepository.findById(messageId))
}

/**
 * 撤回消息：只能撤回自己 2 分钟内的正常用户消息；
 * 时间窗口以数据库时钟判定（TIMESTAMPDIFF），避免主进程与 MySQL 时钟偏差。
 */
async function recallMessage(sessionId, messageId) {
  const me = await currentUser()
  const sid = Number(sessionId)
  await assertSessionAccess(me, sid)

  const msg = await chatMessageRepository.findById(Number(messageId))
  if (!msg || Number(msg.session_id) !== sid) throw new ApiError('消息不存在', 404)
  if (Number(msg.message_type) === MSG_TYPE_SYSTEM) throw new ApiError('系统消息不能撤回', 400)
  if (Number(msg.sender_id) !== me.id) throw new ApiError('无权限：只能撤回自己的消息', 403)
  if (Number(msg.status) === MSG_STATUS_RECALLED) throw new ApiError('消息已撤回，不能重复操作', 400)

  const age = await chatMessageRepository.ageSeconds(Number(messageId))
  if (age > RECALL_WINDOW_SECONDS) throw new ApiError('超过 2 分钟，无法撤回', 400)

  await chatMessageRepository.recall(Number(messageId))
  return toMessageDto(await chatMessageRepository.findById(Number(messageId)))
}

// ===== 群管理 =====

/**
 * 全员禁言开关：仅群主可操作；开启后群主仍可发言。
 * 状态变化写入系统消息，其他成员通过实时推送刷新会话状态。
 */
async function setMutedAll(sessionId, muted) {
  const sid = Number(sessionId)
  return withSessionLock(sid, () => setMutedAllLocked(sid, muted))
}

async function setMutedAllLocked(sid, muted) {
  const me = await currentUser()
  if (typeof muted !== 'boolean') throw new ApiError('禁言参数不合法', 400)
  const { session } = await assertSessionAccess(me, sid)
  if (Number(session.session_type) !== SESSION_TYPE_GROUP) throw new ApiError('仅群聊支持全员禁言', 400)
  if (Number(session.owner_id) !== me.id) throw new ApiError('无权限：仅群主可管理全员禁言', 403)
  if (Number(session.muted_all) === (muted ? 1 : 0)) {
    return { sessionId: sid, mutedAll: Number(session.muted_all) === 1 }
  }

  const message = await runTransaction(async () => {
    await chatSessionRepository.updateMutedAll(sid, muted)
    return createSystemMessage(
      sid,
      muted ? `${ownerNameOf(me)} 开启了全员禁言` : `${ownerNameOf(me)} 解除了全员禁言`,
      `sys-group-mute-${sid}-${Date.now()}`
    )
  })
  return {
    sessionId: sid,
    mutedAll: muted,
    message: toMessageDto(message)
  }
}

/**
 * 解散群聊：仅群主可操作，物理删除该群全部消息、成员与会话。
 * 与会话发送共用会话锁，避免删除过程中写入孤儿消息。
 */
async function deleteGroupSession(sessionId) {
  const me = await currentUser()
  const sid = Number(sessionId)
  if (!Number.isInteger(sid) || sid <= 0) throw new ApiError('会话不存在', 404)

  return withSessionLock(sid, async () => {
    await runTransaction(async () => {
      const session = await chatSessionRepository.findByIdForUpdate(sid)
      if (!session) throw new ApiError('会话不存在', 404)
      if (Number(session.session_type) !== SESSION_TYPE_GROUP) throw new ApiError('仅群聊支持解散', 400)
      if (Number(session.owner_id) !== Number(me.id)) throw new ApiError('无权限：仅群主可解散群聊', 403)

      await chatMessageRepository.deleteBySessionId(sid)
      await chatSessionMemberRepository.deleteBySessionId(sid)
      const removed = await chatSessionRepository.deleteById(sid)
      if (!removed) throw new ApiError('群聊解散失败，请稍后重试', 500)
    })
    return { sessionId: sid, deleted: true }
  })
}

// ===== 已读 / 未读 =====

/**
 * 标记已读：游标单调递增，服务端忽略小于当前已读游标的上报（防旧窗口回退）
 */
async function markRead(sessionId, lastReadId) {
  const me = await currentUser()
  const sid = Number(sessionId)
  const { myMember } = await assertSessionAccess(me, sid)
  const lastRead = Number(lastReadId)
  if (!lastRead || lastRead <= 0) throw new ApiError('参数不合法', 400)
  if (myMember.last_read_message_id && lastRead <= Number(myMember.last_read_message_id)) {
    return { lastReadId: Number(myMember.last_read_message_id) }
  }
  await chatSessionMemberRepository.updateLastRead(sid, me.id, lastRead, nowSql())
  return { lastReadId: lastRead }
}

/**
 * 总未读数（导航角标 / 聊天页徽标）
 */
async function unreadCount() {
  const me = await currentUser()
  const total = await chatMessageRepository.countUnreadForUser(me.id)
  return { unreadCount: total }
}

// ===== 选人 =====

/**
 * 全平台启用用户列表（发起新会话 / 群聊选人用）：排除自己，支持关键字搜索
 */
async function listChatCandidates({ keyword, page } = {}) {
  const me = await currentUser()
  const result = await userRepository.pagedList({ keyword, status: ACCOUNT_STATUS_ENABLED, page })
  return {
    list: (result.list || []).filter((u) => Number(u.id) !== me.id),
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    totalPages: result.totalPages
  }
}

// ===== 用户删除联动 =====

/**
 * 删除用户前的会话数（删除确认弹窗提示「N 个进行中的会话」用）
 * 权限闸门在 IPC 层（仅超管可调用）。
 */
async function countSessions(userId) {
  const count = await chatSessionMemberRepository.countSessionsOfUser(Number(userId))
  return { count }
}

/**
 * 删除用户时的聊天数据清理（须由 userService 的删除事务包裹调用，内部不开事务）：
 *   1. 标记该用户所有成员记录为已删除；
 *   2. 标记该用户发送的所有消息为发送人已删除；
 *   3. 逐会话判定：
 *      - 私聊 / 群聊有效成员为 0：硬删会话、成员、消息；
 *      - 群聊仍有成员且原群主被删除：群主移交最早加入的剩余成员。
 * 幂等可重入：标记带条件，重复执行无副作用。
 */
async function markUserDeleted(userId) {
  const uid = Number(userId)
  await chatSessionMemberRepository.markUserDeleted(uid)
  await chatMessageRepository.markSenderDeleted(uid)
  const sessions = await chatSessionMemberRepository.listSessionsOfUser(uid)
  for (const s of sessions || []) {
    const session = await chatSessionRepository.findById(s.session_id)
    if (!session) continue
    const activeCount = await chatSessionMemberRepository.countActiveMembers(s.session_id)
    if (activeCount === 0) {
      await chatMessageRepository.deleteBySessionId(s.session_id)
      await chatSessionMemberRepository.deleteBySessionId(s.session_id)
      await chatSessionRepository.deleteById(s.session_id)
      continue
    }
    if (Number(session.session_type) === SESSION_TYPE_GROUP && Number(session.owner_id) === uid) {
      const next = await chatSessionMemberRepository.findEarliestActiveMember(s.session_id, uid)
      if (next) await chatSessionRepository.transferOwner(s.session_id, next.user_id)
    }
  }
  return true
}

module.exports = {
  openOrCreateSession,
  createGroupSession,
  getGroupPresets,
  createGroupFromPreset,
  listSessions,
  getHistory,
  getIncrement,
  listMembers,
  sendMessage,
  recallMessage,
  setMutedAll,
  deleteGroupSession,
  markRead,
  unreadCount,
  listChatCandidates,
  countSessions,
  markUserDeleted
}
