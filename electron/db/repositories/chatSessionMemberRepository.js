/**
 * 会话成员仓库（Repository Layer）—— 对应 `chat_session_member` 表
 *
 * 说明：成员记录不硬删，用户删除时仅打标记（is_user_deleted=1）；
 * 所有成员都被删除时由 chatService 在事务内硬删成员记录。
 * 本表不参与 BaseRepository 的 is_deleted 软删约定，SQL 均自实现。
 */
const BaseRepository = require('./BaseRepository')

class ChatSessionMemberRepository extends BaseRepository {
  constructor() {
    super('chat_session_member')
  }

  /**
   * 按会话 + 用户查成员记录
   * @param {number} sessionId
   * @param {number} userId
   */
  async findBySessionAndUser(sessionId, userId) {
    const sql =
      'SELECT * FROM `chat_session_member` WHERE session_id = ? AND user_id = ?'
    const [rows] = await this._execute(sql, [Number(sessionId), Number(userId)], 'findBySessionAndUser')
    return rows[0] || null
  }

  /**
   * 查会话中对方的成员记录（会话仅两人，user_id != 当前用户即对方）
   * @param {number} sessionId
   * @param {number} userId
   */
  async getPeerMember(sessionId, userId) {
    const sql =
      'SELECT * FROM `chat_session_member` WHERE session_id = ? AND user_id != ? LIMIT 1'
    const [rows] = await this._execute(sql, [Number(sessionId), Number(userId)], 'getPeerMember')
    return rows[0] || null
  }

  /**
   * 创建成员记录
   * @param {{ sessionId: number, userId: number }} param
   * @returns {number} 成员记录 id
   */
  async create({ sessionId, userId }) {
    return super.create({ session_id: Number(sessionId), user_id: Number(userId) })
  }

  /**
   * 批量创建成员记录（群聊创建时一次写入）
   * @param {number} sessionId
   * @param {number[]} userIds
   * @returns {number}
   */
  async createMany(sessionId, userIds) {
    const ids = (userIds || []).map(Number)
    if (!ids.length) return 0
    const values = ids.map(() => '(?, ?)').join(', ')
    const params = []
    for (const uid of ids) params.push(Number(sessionId), uid)
    const sql =
      `INSERT INTO \`chat_session_member\` (session_id, user_id) VALUES ${values}`
    const [result] = await this._execute(sql, params, 'createMany')
    return result.affectedRows
  }

  /**
   * 更新已读游标（单调递增：仅当新游标更大才写入，防旧窗口回退覆盖）
   * @param {number} sessionId
   * @param {number} userId
   * @param {number} lastReadId
   * @param {string} time YYYY-MM-DD HH:mm:ss
   */
  async updateLastRead(sessionId, userId, lastReadId, time) {
    const sql =
      'UPDATE `chat_session_member` SET last_read_message_id = ?, last_read_time = ? ' +
      'WHERE session_id = ? AND user_id = ? AND (last_read_message_id IS NULL OR last_read_message_id < ?)'
    const [result] = await this._execute(
      sql,
      [Number(lastReadId), time, Number(sessionId), Number(userId), Number(lastReadId)],
      'updateLastRead'
    )
    return result.affectedRows
  }

  /**
   * 会话有效成员列表（群聊成员面板 / 所有者移交使用）
   * @param {number} sessionId
   */
  async listActiveMembers(sessionId) {
    const sql =
      'SELECT m.user_id, m.joined_at, u.username, u.real_name, u.role ' +
      'FROM `chat_session_member` m LEFT JOIN `users` u ON u.id = m.user_id ' +
      'WHERE m.session_id = ? AND m.member_status = 1 AND m.is_user_deleted = 0 ' +
      'ORDER BY m.joined_at ASC, m.id ASC'
    const [rows] = await this._execute(sql, [Number(sessionId)], 'listActiveMembers')
    return rows
  }

  /**
   * 会话有效成员数（判断群聊是否已无人）
   * @param {number} sessionId
   */
  async countActiveMembers(sessionId) {
    const sql =
      'SELECT COUNT(*) AS total FROM `chat_session_member` ' +
      'WHERE session_id = ? AND member_status = 1 AND is_user_deleted = 0'
    const [rows] = await this._execute(sql, [Number(sessionId)], 'countActiveMembers')
    return Number(rows[0] && rows[0].total) || 0
  }

  /**
   * 最早加入的有效成员（群主移交用；可排除被删除的原群主）
   * @param {number} sessionId
   * @param {number} excludeUserId
   */
  async findEarliestActiveMember(sessionId, excludeUserId) {
    const sql =
      'SELECT user_id FROM `chat_session_member` ' +
      'WHERE session_id = ? AND user_id != ? AND member_status = 1 AND is_user_deleted = 0 ' +
      'ORDER BY joined_at ASC, id ASC LIMIT 1'
    const [rows] = await this._execute(
      sql,
      [Number(sessionId), Number(excludeUserId)],
      'findEarliestActiveMember'
    )
    return rows[0] || null
  }

  /**
   * 标记某用户的全部成员记录为已删除（删除用户事务内调用）
   * @param {number} userId
   */
  async markUserDeleted(userId) {
    const sql =
      'UPDATE `chat_session_member` SET is_user_deleted = 1 WHERE user_id = ? AND is_user_deleted = 0'
    const [result] = await this._execute(sql, [Number(userId)], 'markUserDeleted')
    return result.affectedRows
  }

  /**
   * 某用户参与的会话列表（会话 + 我的已读游标），供轮询与删除判定
   * @param {number} userId
   */
  async listSessionsOfUser(userId) {
    const sql =
      'SELECT session_id, last_read_message_id FROM `chat_session_member` WHERE user_id = ?'
    const [rows] = await this._execute(sql, [Number(userId)], 'listSessionsOfUser')
    return rows
  }

  /**
   * 会话中已标记删除的成员数（历史兼容字段，群聊硬删改按有效成员数判定）
   * @param {number} sessionId
   */
  async countDeletedMembers(sessionId) {
    const sql =
      'SELECT COUNT(*) AS total FROM `chat_session_member` WHERE session_id = ? AND is_user_deleted = 1'
    const [rows] = await this._execute(sql, [Number(sessionId)], 'countDeletedMembers')
    return Number(rows[0] && rows[0].total) || 0
  }

  /**
   * 某用户参与的会话数（删除前影响提示用）
   * @param {number} userId
   */
  async countSessionsOfUser(userId) {
    const sql =
      'SELECT COUNT(*) AS total FROM `chat_session_member` WHERE user_id = ?'
    const [rows] = await this._execute(sql, [Number(userId)], 'countSessionsOfUser')
    return Number(rows[0] && rows[0].total) || 0
  }

  /**
   * 物理删除某会话的全部成员记录（会话硬删时，事务内调用）
   * @param {number} sessionId
   */
  async deleteBySessionId(sessionId) {
    const sql = 'DELETE FROM `chat_session_member` WHERE session_id = ?'
    const [result] = await this._execute(sql, [Number(sessionId)], 'deleteBySessionId')
    return result.affectedRows
  }
}

// 导出单例
module.exports = new ChatSessionMemberRepository()
