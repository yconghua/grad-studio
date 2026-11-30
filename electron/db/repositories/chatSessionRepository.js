/**
 * 会话仓库（Repository Layer）—— 对应 `chat_session` 表
 *
 * 支持私聊（session_type=1）与群聊（session_type=2）：
 *   - 私聊 user_low / user_high 存小/大用户 ID，复合唯一索引保证同一用户对只有一个会话；
 *   - 群聊 user_low / user_high 为 NULL，群名称 / 群主 / 全员禁言状态记录在本表。
 *
 * 会话永久保留，本表不参与 BaseRepository 的 is_deleted 软删约定；
 * 所有成员都被删除时由 chatService 在事务内物理删除。
 */
const BaseRepository = require('./BaseRepository')

// 列名拼接（JOIN 后带 s. 前缀，避免 id 等列名歧义）
function cols(columns) {
  return columns.map((c) => `s.\`${c}\``).join(', ')
}

// 会话安全返回列
const SAFE_COLUMNS = [
  'id', 'session_type', 'title', 'owner_id', 'muted_all',
  'user_low', 'user_high', 'last_message_id', 'last_message_time', 'created_at', 'change_ts'
]

class ChatSessionRepository extends BaseRepository {
  constructor() {
    super('chat_session')
  }

  /**
   * 按主键查询会话
   * @param {number} id
   */
  async findById(id) {
    const sql = `SELECT ${cols(SAFE_COLUMNS)} FROM \`chat_session\` s WHERE s.id = ?`
    const [rows] = await this._execute(sql, [Number(id)], 'findById')
    return rows[0] || null
  }

  /**
   * 事务内锁定会话行（删除群 / 发送消息串行化用）
   * @param {number} id
   */
  async findByIdForUpdate(id) {
    const sql = `SELECT ${cols(SAFE_COLUMNS)} FROM \`chat_session\` s WHERE s.id = ? FOR UPDATE`
    const [rows] = await this._execute(sql, [Number(id)], 'findByIdForUpdate')
    return rows[0] || null
  }

  /**
   * 按用户对查询私聊会话（user_low < user_high）
   * @param {number} low
   * @param {number} high
   */
  async findByUserPair(low, high) {
    const sql =
      `SELECT ${cols(SAFE_COLUMNS)} FROM \`chat_session\` s
       WHERE s.session_type = 1 AND s.user_low = ? AND s.user_high = ?`
    const [rows] = await this._execute(sql, [Number(low), Number(high)], 'findByUserPair')
    return rows[0] || null
  }

  /**
   * 创建私聊会话（调用方须先保证 user_low < user_high）
   * @param {{ userLow: number, userHigh: number }} param
   * @returns {number} 会话 id
   */
  async create({ userLow, userHigh }) {
    return this._create({
      session_type: 1,
      user_low: Number(userLow),
      user_high: Number(userHigh)
    })
  }

  /**
   * 创建群聊会话
   * @param {{ title: string, ownerId: number }} param
   * @returns {number} 会话 id
   */
  async createGroup({ title, ownerId }) {
    return this._create({
      session_type: 2,
      title,
      owner_id: Number(ownerId),
      muted_all: 0,
      user_low: null,
      user_high: null
    })
  }

  // 插入（沿用 BaseRepository 的清洗与日志）
  async _create(data) {
    return super.create(data)
  }

  /**
   * 更新会话最后一条消息（发消息同一事务内调用）
   * @param {number} sessionId
   * @param {number} messageId
   * @param {string} time YYYY-MM-DD HH:mm:ss
   */
  async updateLastMessage(sessionId, messageId, time) {
    const sql = 'UPDATE `chat_session` SET last_message_id = ?, last_message_time = ? WHERE id = ?'
    const [result] = await this._execute(sql, [Number(messageId), time, Number(sessionId)], 'updateLastMessage')
    return result.affectedRows
  }

  /**
   * 更新群聊全员禁言状态
   * @param {number} sessionId
   * @param {boolean} muted
   */
  async updateMutedAll(sessionId, muted) {
    const sql = 'UPDATE `chat_session` SET muted_all = ? WHERE id = ? AND session_type = 2'
    const [result] = await this._execute(sql, [muted ? 1 : 0, Number(sessionId)], 'updateMutedAll')
    return result.affectedRows
  }

  /**
   * 移交群主（原群主被删除时，转给最早加入的剩余成员）
   * @param {number} sessionId
   * @param {number} newOwnerId
   */
  async transferOwner(sessionId, newOwnerId) {
    const sql = 'UPDATE `chat_session` SET owner_id = ? WHERE id = ? AND session_type = 2'
    const [result] = await this._execute(sql, [Number(newOwnerId), Number(sessionId)], 'transferOwner')
    return result.affectedRows
  }

  /**
   * 我的会话列表：会话 +（私聊）对方用户信息 + 未读数 + 群成员数。
   * 群聊 LEFT JOIN 对方成员时由 s.session_type = 1 条件跳过，不会产生多行重复。
   * 未读口径：id > 我的已读游标 且 非我发送 且 状态正常。
   * @param {number} userId
   */
  async listByUser(userId) {
    const uid = Number(userId)
    const sql =
      `SELECT ${cols(SAFE_COLUMNS)}, ` +
      'o.id AS peer_id, o.username AS peer_username, o.real_name AS peer_real_name, ' +
      'om.is_user_deleted AS peer_deleted, m.last_read_message_id AS my_last_read_id, ' +
      '(SELECT COUNT(*) FROM `chat_session_member` mm ' +
      '  WHERE mm.session_id = s.id AND mm.is_user_deleted = 0 AND mm.member_status = 1) AS member_count, ' +
      '(SELECT COUNT(*) FROM `chat_message` cm ' +
      '  WHERE cm.session_id = s.id AND cm.id > COALESCE(m.last_read_message_id, 0) ' +
      '    AND cm.sender_id != ? AND cm.status = 1 AND cm.message_type = 1) AS unread_count ' +
      'FROM `chat_session` s ' +
      'JOIN `chat_session_member` m ON m.session_id = s.id AND m.user_id = ? ' +
      'LEFT JOIN `chat_session_member` om ON om.session_id = s.id AND s.session_type = 1 AND om.user_id != ? ' +
      'LEFT JOIN `users` o ON o.id = om.user_id ' +
      'WHERE m.is_user_deleted = 0 AND m.member_status = 1 ' +
      'ORDER BY s.last_message_time DESC, s.id DESC'
    const [rows] = await this._execute(sql, [uid, uid, uid], 'listByUser')
    return rows
  }

  /**
   * 物理删除会话（所有成员都被删除时，事务内调用）
   * @param {number} sessionId
   */
  async deleteById(sessionId) {
    const sql = 'DELETE FROM `chat_session` WHERE id = ?'
    const [result] = await this._execute(sql, [Number(sessionId)], 'deleteById')
    return result.affectedRows
  }
}

// 导出单例
module.exports = new ChatSessionRepository()
