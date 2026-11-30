/**
 * 用户仓库（Repository Layer）—— 对应 `users` 表
 *
 * 继承 BaseRepository 获得通用 create / _execute；本表为物理删除，
 * findById / update / delete 需自行实现（不带 is_deleted 条件）。
 * 登录 / 改密 / 用户管理等业务查询在此以裸 SQL 表达。
 *
 * 安全约定：
 *   - 返回给上层（进而返回前端）的字段统一走 SAFE_COLUMNS（不含 password_hash）；
 *   - 写入字段统一走白名单，username / password_hash / role / status / must_change_password
 *     只能由服务层显式传入，前端夹带的非法列名一律被丢弃。
 */
const BaseRepository = require('./BaseRepository')
const { buildWhereClause, buildUpdateSet, buildOrderBy, normalizePage, buildPageMeta } = require('./queryHelpers')
const { ACCOUNT_STATUS_ENABLED } = require('../../../shared/constants')

// 用户表安全返回列（不含 password_hash）：列表 / 详情 / 登录回填共用
const SAFE_COLUMNS = [
  'id', 'username', 'real_name', 'role', 'status', 'email', 'phone',
  'gender', 'avatar', 'user_no', 'education', 'degree', 'study_type',
  'grade_year', 'major', 'research_field', 'enroll_year', 'graduate_year', 'remark',
  'group_id', 'mentor_id', 'must_change_password',
  'password_reset_at', 'created_at', 'change_ts'
]

// 用户列表排序白名单：语义字段名 → 可信 SQL 片段（列表 SQL 用 u. 前缀，与联表 SELECT 对齐）
const USER_SORT_MAP = {
  id: 'u.id',
  username: 'u.username',
  realName: 'u.real_name',
  userNo: 'u.user_no',
  role: 'u.role',
  degree: 'u.degree',
  status: 'u.status',
  groupId: 'g.name',
  mentorId: 'u.mentor_id',
  phone: 'u.phone',
  email: 'u.email',
  createdAt: 'u.created_at',
  changeTs: 'u.change_ts',
  passwordResetAt: 'u.password_reset_at'
}

// 成员管理列表排序白名单（带 u. / m. 前缀的联表场景）
const MEMBER_SORT_MAP = {
  id: 'u.id',
  username: 'u.username',
  realName: 'u.real_name',
  role: 'u.role',
  status: 'u.status',
  mentorName: 'COALESCE(m.real_name, m.username)',
  joinTime: 'u.created_at'
}

// 档案白名单：管理员「资料」Tab 可写字段（账号 / 密码 / 角色 / 状态由服务层显式处理）
const PROFILE_FIELDS = [
  'real_name', 'email', 'phone', 'gender', 'avatar',
  'user_no', 'education', 'degree', 'study_type', 'grade_year',
  'major', 'research_field', 'enroll_year', 'graduate_year', 'remark',
  'group_id', 'mentor_id'
]

// 列名拼接（反引号包裹，防与关键字冲突；prefix 给联表 SQL 加表别名前缀）
function cols(columns, prefix) {
  return columns.map((c) => (prefix ? `\`${prefix}\`.\`${c}\`` : `\`${c}\``)).join(', ')
}

// 从输入对象中提取白名单内的档案字段
// - undefined：跳过（未传，不写入）；空字符串 ''：跳过（视为「未填写」）
function pickProfile(data) {
  const out = {}
  for (const k of PROFILE_FIELDS) {
    const v = data ? data[k] : undefined
    if (v === undefined) continue
    if (typeof v === 'string' && v.trim() === '') continue
    out[k] = v
  }
  return out
}

class UserRepository extends BaseRepository {
  constructor() {
    super('users')
  }

  /**
   * 按主键查询（返回安全列）
   * @param {number} id
   * @returns {Object|null}
   */
  async findById(id) {
    const sql = `SELECT ${cols(SAFE_COLUMNS, 'u')}, g.name AS group_name FROM \`users\` u LEFT JOIN \`groups\` g ON g.id = u.\`group_id\` WHERE u.id = ?`
    const [rows] = await this._execute(sql, [id], 'findById')
    return rows[0] || null
  }

  /**
   * 按主键批量查询（群聊创建时校验成员是否存在 / 是否启用）
   * @param {number[]} ids
   * @returns {Object[]}
   */
  async findByIds(ids) {
    const list = (ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0)
    if (!list.length) return []
    const marks = list.map(() => '?').join(', ')
    const sql =
      `SELECT ${cols(SAFE_COLUMNS, 'u')}, g.name AS group_name FROM \`users\` u ` +
      `LEFT JOIN \`groups\` g ON g.id = u.\`group_id\` WHERE u.id IN (${marks})`
    const [rows] = await this._execute(sql, list, 'findByIds')
    return rows
  }

  /**
   * 按用户名查询（登录 / 改密 / 查重共用；username 列排序规则 utf8mb4_bin，区分大小写）
   * @param {string} username
   * @returns {Object|null} 含安全列 + password_hash（仅供服务层比对，不向上透传）
   */
  async findByUsername(username) {
    const sql = `SELECT ${cols([...SAFE_COLUMNS, 'password_hash'])} FROM \`users\` WHERE username = ?`
    const [rows] = await this._execute(sql, [username], 'findByUsername')
    return rows[0] || null
  }

  /**
   * 按角色统计用户数（超级管理员唯一性校验用）
   * @param {string} role
   * @returns {number}
   */
  async countByRole(role) {
    const sql = 'SELECT COUNT(*) AS total FROM `users` WHERE role = ?'
    const [rows] = await this._execute(sql, [role], 'countByRole')
    return Number(rows[0] && rows[0].total) || 0
  }

  /**
   * 用户分页列表：支持关键字（账号/真实姓名模糊）/ 角色 / 状态 / 课题组 / 导师过滤
   * @param {{ keyword?: string, role?: string, status?: number, groupId?: number, mentorId?: number, page?: number }} filters
   * @returns {{ list: Object[], total: number, page: number, pageSize: number, totalPages: number }}
   */
  async pagedList(filters = {}) {
    const conditions = []
    if (filters.role) conditions.push({ field: 'role', op: '=', value: filters.role })
    if (filters.roles && Array.isArray(filters.roles) && filters.roles.length) {
      conditions.push({ field: 'role', op: 'IN', value: filters.roles })
    }
    if (filters.status !== undefined && filters.status !== null && filters.status !== '') {
      conditions.push({ field: 'status', op: '=', value: Number(filters.status) })
    }
    if (filters.groupId) conditions.push({ field: 'group_id', op: '=', value: Number(filters.groupId) })
    if (filters.mentorId) conditions.push({ field: 'mentor_id', op: '=', value: Number(filters.mentorId) })
    if (filters.degree) conditions.push({ field: 'degree', op: 'LIKE', value: `%${String(filters.degree).trim()}%` })
    if (filters.unassigned) conditions.push({ field: 'group_id', op: 'IS NULL', value: true })
    // 联表场景统一加 u. 前缀：groups 表存在 id/status/created_at 等同名列，避免歧义
    const { clause, values } = buildWhereClause(conditions, 'u')

    // 关键字（账号/真实姓名/学号模糊）需与前缀条件 OR 连接：
    // 无前缀条件时以 WHERE 开头，有前缀条件时以 AND 衔接
    let keywordClause = ''
    let keywordValues = []
    if (filters.keyword && String(filters.keyword).trim()) {
      const kw = `%${String(filters.keyword).trim()}%`
      keywordClause = (clause ? ' AND ' : 'WHERE ') + '(u.username LIKE ? OR u.real_name LIKE ? OR u.user_no LIKE ?)'
      keywordValues = [kw, kw, kw]
    }

    const countSql = `SELECT COUNT(*) AS total FROM \`users\` u ${clause} ${keywordClause}`
    const [countRows] = await this._execute(countSql, [...values, ...keywordValues], 'pagedList.count')
    const total = Number(countRows[0] && countRows[0].total) || 0

    const { page, pageSize, limit, offset } = normalizePage(filters.page)
    // LIMIT/OFFSET 直接内联整数值（normalizePage 已做 parseInt 归一化）：
    // 部分 MySQL 版本对 prepared statement 的 LIMIT ? 占位符报
    // 「Incorrect arguments to mysqld_stmt_execute」，改用文本协议参数更稳妥。
    const sql =
      `SELECT ${cols(SAFE_COLUMNS, 'u')}, g.name AS group_name FROM \`users\` u LEFT JOIN \`groups\` g ON g.id = u.\`group_id\` ${clause} ${keywordClause} ${buildOrderBy(filters, USER_SORT_MAP, 'u.id ASC')} LIMIT ${limit} OFFSET ${offset}`
    const [rows] = await this._execute(sql, [...values, ...keywordValues], 'pagedList')
    return { list: rows, ...buildPageMeta(total, page, pageSize) }
  }

  /**
   * 快捷建群 / 群成员范围查询：启用用户按角色 / 课题组 / 导师过滤。
   * @param {{ role?: string, groupId?: number, mentorId?: number, excludeUserId?: number }} filters
   * @returns {{ clause: string, values: any[] }}
   */
  _buildChatScopeWhere({ role, groupId, mentorId, excludeUserId } = {}) {
    const conditions = [{ field: 'status', op: '=', value: ACCOUNT_STATUS_ENABLED }]
    if (role) conditions.push({ field: 'role', op: '=', value: role })
    if (groupId) conditions.push({ field: 'group_id', op: '=', value: Number(groupId) })
    if (mentorId) conditions.push({ field: 'mentor_id', op: '=', value: Number(mentorId) })
    if (excludeUserId) conditions.push({ field: 'id', op: '<>', value: Number(excludeUserId) })
    return buildWhereClause(conditions, 'u')
  }

  /**
   * 快捷建群可拉取成员（启用账号，排除指定用户）。
   * @param {{ role?: string, groupId?: number, mentorId?: number, excludeUserId?: number, limit?: number }} filters
   * @returns {Object[]} id / username / real_name / role
   */
  async listEnabledForChatScope(filters = {}) {
    const { clause, values } = this._buildChatScopeWhere(filters)
    const lmt = filters.limit ? Math.max(1, parseInt(filters.limit, 10) || 0) : 0
    const sql =
      'SELECT u.id, u.username, u.real_name, u.role FROM `users` u ' +
      `${clause} ORDER BY u.id ASC` +
      (lmt ? ` LIMIT ${lmt}` : '')
    const [rows] = await this._execute(sql, values, 'listEnabledForChatScope')
    return rows || []
  }

  /**
   * 快捷建群范围人数（启用账号，排除指定用户）。
   * @param {{ role?: string, groupId?: number, mentorId?: number, excludeUserId?: number }} filters
   * @returns {number}
   */
  async countEnabledForChatScope(filters = {}) {
    const { clause, values } = this._buildChatScopeWhere(filters)
    const sql = `SELECT COUNT(*) AS total FROM \`users\` u ${clause}`
    const [rows] = await this._execute(sql, values, 'countEnabledForChatScope')
    return Number(rows[0] && rows[0].total) || 0
  }

  /**
   * 新增用户（密码需调用方先 bcrypt 哈希后传入）
   * @param {{ username: string, passwordHash: string, role: string, status?: number, mustChangePassword?: number, ...profile }} param
   * @returns {number} 新用户 id
   */
  async createUser({ username, passwordHash, role, ...profile }) {
    const data = pickProfile(profile)
    data.username = username
    data.password_hash = passwordHash
    data.role = role
    if (profile.status !== undefined && profile.status !== '') data.status = Number(profile.status)
    if (profile.mustChangePassword !== undefined) data.must_change_password = Number(profile.mustChangePassword)
    else data.must_change_password = 1
    return this.create(data)
  }

  /**
   * 按主键增量更新：白名单档案字段 + 服务层显式传入的 role / status / password_hash / must_change_password / username
   * @param {number} id
   * @param {Object} data 字段->值 映射
   * @returns {number} 受影响行数
   */
  async updateById(id, data) {
    const clean = pickProfile(data)
    for (const k of ['username', 'role', 'status', 'password_hash', 'must_change_password', 'password_reset_at']) {
      if (data && data[k] !== undefined && data[k] !== '') clean[k] = data[k]
    }
    const { clause, values } = buildUpdateSet(clean)
    if (!clause) return 0
    const sql = `UPDATE \`users\` SET ${clause} WHERE id = ?`
    const [result] = await this._execute(sql, [...values, id], 'updateById')
    return result.affectedRows
  }

  /**
   * 清空某导师名下所有学生的导师绑定（导师被移除/删除时防孤儿）：
   * 全平台范围，含跨组脏绑定；返回受影响行数。
   * @param {number} mentorId
   * @returns {number}
   */
  async clearMentorBindings(mentorId) {
    const sql = 'UPDATE `users` SET `mentor_id` = NULL WHERE `mentor_id` = ?'
    const [result] = await this._execute(sql, [Number(mentorId)], 'clearMentorBindings')
    return result.affectedRows
  }

  /** 某导师名下学生数（导师移除/换组课题组前的约束校验；用户删除为物理删除，无需过滤软删） */
  async countByMentor(mentorId) {
    const sql = 'SELECT COUNT(*) AS total FROM `users` WHERE mentor_id = ?'
    const [rows] = await this._execute(sql, [Number(mentorId)], 'countByMentor')
    return Number(rows[0] && rows[0].total) || 0
  }

  /**
   * 清空某课题组下所有用户的组归属与导师绑定（删除课题组时清理残留，
   * 含停用成员；组管绑定同样归零）。返回受影响行数。
   * @param {number} groupId
   * @returns {number}
   */
  async clearGroupAssignments(groupId) {
    const sql = 'UPDATE `users` SET `group_id` = NULL, `mentor_id` = NULL WHERE `group_id` = ?'
    const [result] = await this._execute(sql, [Number(groupId)], 'clearGroupAssignments')
    return result.affectedRows
  }

  /**
   * 物理删除用户（需求约定：用户删除为物理删除）
   * @param {number} id
   * @returns {number} 受影响行数
   */
  async deleteById(id) {
    const sql = 'DELETE FROM `users` WHERE id = ?'
    const [result] = await this._execute(sql, [id], 'deleteById')
    return result.affectedRows
  }

  /**
   * 全部用户名（批量导入预览预检用）：仅超级管理员调用
   * @returns {Array<string>}
   */
  async findAllUsernames() {
    const [rows] = await this._execute('SELECT username FROM `users`', [], 'findAllUsernames')
    return (rows || []).map((r) => r.username)
  }

  /**
   * 全部学号/工号（批量导入预览预检用）：仅超级管理员调用
   * @returns {Array<string>}
   */
  async findAllUserNos() {
    const [rows] = await this._execute('SELECT user_no FROM `users` WHERE user_no IS NOT NULL AND user_no != ?', [''], 'findAllUserNos')
    return (rows || []).map((r) => r.user_no)
  }

  /**
   * 按学号/工号查用户（唯一性校验用）
   * @param {string} userNo
   * @param {number} [excludeId] 编辑时排除自身
   * @returns {Object|null}
   */
  async findByUserNo(userNo, excludeId) {
    const sql = `SELECT id, username, user_no FROM \`users\` WHERE user_no = ?${excludeId ? ' AND id != ?' : ''} LIMIT 1`
    const [rows] = await this._execute(sql, excludeId ? [userNo, Number(excludeId)] : [userNo], 'findByUserNo')
    return (rows && rows[0]) || null
  }

  /**
   * 导师名下学生列表（分页）：role=student 且 mentor_id=当前导师
   * @param {number} mentorId
   * @param {{ keyword?: string, page?: number }} filters
   */
  async pagedStudentsByMentor(mentorId, filters = {}) {
    return this._pagedByCondition(
      ['role = ?', 'mentor_id = ?', 'status = ?'],
      ['student', Number(mentorId), ACCOUNT_STATUS_ENABLED],
      filters,
      'pagedStudentsByMentor'
    )
  }

  /**
   * 导师名下学生列表（全量，供批量导出）：role=student 且 mentor_id=当前导师
   * @param {number} mentorId
   * @returns {Promise<Array>}
   */
  async listStudentsByMentor(mentorId) {
    const sql =
      'SELECT * FROM `users` WHERE role = ? AND mentor_id = ? AND status = ? ORDER BY id ASC'
    const [rows] = await this._execute(
      sql,
      ['student', Number(mentorId), ACCOUNT_STATUS_ENABLED],
      'listStudentsByMentor'
    )
    return rows
  }

  /**
   * 课题组内学生列表（分页）：role=student 且 group_id=当前课题组
   * @param {number} groupId
   * @param {{ keyword?: string, page?: number }} filters
   */
  async pagedStudentsByGroup(groupId, filters = {}) {
    return this._pagedByCondition(
      ['role = ?', 'group_id = ?', 'status = ?'],
      ['student', Number(groupId), ACCOUNT_STATUS_ENABLED],
      filters,
      'pagedStudentsByGroup'
    )
  }

  /**
   * 课题组内导师列表（轻量，供「指定导师」下拉选人）
   * @param {number} groupId
   * @returns {Array<{ id: number, username: string, real_name: string }>}
   */
  async listMentorsByGroup(groupId) {
    const sql =
      'SELECT `id`, `username`, `real_name` FROM `users` WHERE role = ? AND group_id = ? AND status = ? ORDER BY id ASC'
    const [rows] = await this._execute(sql, ['mentor', Number(groupId), ACCOUNT_STATUS_ENABLED], 'listMentorsByGroup')
    return rows
  }

  /**
   * 按课题组统计在组导师/学生数（课题组删除前校验用；
   * 组管理员的绑定归属由 groups.admin_user_id 表达，不计入成员数）
   * @param {number} groupId
   * @returns {number}
   */
  async countByGroup(groupId) {
    const sql =
      `SELECT COUNT(*) AS total FROM \`users\` WHERE group_id = ? AND role IN ('mentor', 'student') AND status = ?`
    const [rows] = await this._execute(sql, [Number(groupId), ACCOUNT_STATUS_ENABLED], 'countByGroup')
    return Number(rows[0] && rows[0].total) || 0
  }

  /**
   * 导师/学生当前有效课题组（公告可见范围用）：
   * 实时查询、不读会话缓存——换组/离组立即生效；
   * 仅「启用状态 + 导师/学生角色 + 已入组」才算有效成员，脏数据一律不可见。
   * @param {number} userId
   * @returns {{ group_id: number }|null}
   */
  async findActiveGroupOfUser(userId) {
    const sql =
      `SELECT \`group_id\` FROM \`users\` WHERE id = ? AND role IN ('mentor', 'student') AND status = ? AND \`group_id\` IS NOT NULL`
    const [rows] = await this._execute(sql, [Number(userId), ACCOUNT_STATUS_ENABLED], 'findActiveGroupOfUser')
    return rows[0] || null
  }

  /**
   * 公告应读基数：该组启用状态的导师/学生人数（已读统计 totalMembers 专用，独立口径）
   * @param {number} groupId
   * @returns {number}
   */
  async countAudienceByGroup(groupId) {
    const sql =
      `SELECT COUNT(*) AS total FROM \`users\` WHERE \`group_id\` = ? AND role IN ('mentor', 'student') AND status = ?`
    const [rows] = await this._execute(sql, [Number(groupId), ACCOUNT_STATUS_ENABLED], 'countAudienceByGroup')
    return Number(rows[0] && rows[0].total) || 0
  }

  /**
   * 全平台启用状态的导师/学生总数（组会统计参与率分母，超管不传组时用）
   * @returns {number}
   */
  async countAudienceAll() {
    const sql =
      `SELECT COUNT(*) AS total FROM \`users\` WHERE role IN ('mentor', 'student') AND status = ?`
    const [rows] = await this._execute(sql, [ACCOUNT_STATUS_ENABLED], 'countAudienceAll')
    return Number(rows[0] && rows[0].total) || 0
  }

  /**
   * 该组启用状态的导师/学生列表（组会参与人候选 / 批量校验集合用；
   * 组管、超管不作为可选参与人）
   * @param {number} groupId
   * @returns {Array<{ id: number, username: string, real_name: string, role: string }>}
   */
  async listEnabledAudienceByGroup(groupId) {
    const sql =
      `SELECT \`id\`, \`username\`, \`real_name\`, \`role\` FROM \`users\`
      WHERE \`group_id\` = ? AND role IN ('mentor', 'student') AND status = ?
      ORDER BY \`role\` ASC, \`real_name\` ASC, \`id\` ASC`
    const [rows] = await this._execute(sql, [Number(groupId), ACCOUNT_STATUS_ENABLED], 'listEnabledAudienceByGroup')
    return rows
  }

  /**
   * 导师名下启用学生 id 列表（任务模块：导师参与人范围校验 / 可见性判定用）
   * @param {number} mentorId
   * @returns {number[]}
   */
  async listEnabledStudentIdsByMentor(mentorId) {
    const sql = 'SELECT `id` FROM `users` WHERE role = ? AND mentor_id = ? AND status = ?'
    const [rows] = await this._execute(
      sql,
      ['student', Number(mentorId), ACCOUNT_STATUS_ENABLED],
      'listEnabledStudentIdsByMentor'
    )
    return rows.map((r) => Number(r.id))
  }

  /**
   * 导师名下启用学生列表（任务模块：导师创建/分配任务选人用）
   * @param {number} mentorId
   * @returns {Array<{ id: number, username: string, real_name: string }>}
   */
  async listEnabledStudentsByMentor(mentorId) {
    const sql =
      `SELECT \`id\`, \`username\`, \`real_name\` FROM \`users\`
      WHERE role = ? AND mentor_id = ? AND status = ?
      ORDER BY \`real_name\` ASC, \`id\` ASC`
    const [rows] = await this._execute(
      sql,
      ['student', Number(mentorId), ACCOUNT_STATUS_ENABLED],
      'listEnabledStudentsByMentor'
    )
    return rows
  }

  /**
   * 课题组内导师/学生成员分页（成员管理列表）：LEFT JOIN 取导师姓名。
   * 含停用成员（status=0 也展示，供「已停用」标签），启停过滤交给上层展示。
   * @param {number} groupId
   * @param {{ keyword?: string, role?: string, page?: number }} filters
   */
  async pagedGroupMembers(groupId, filters = {}) {
    const where = ['u.group_id = ?', "u.role IN ('mentor', 'student')"]
    const values = [Number(groupId)]
    if (filters.role) {
      where.push('u.role = ?')
      values.push(filters.role)
    }
    const whereSql = where.join(' AND ')

    let keywordClause = ''
    let keywordValues = []
    if (filters.keyword && String(filters.keyword).trim()) {
      const kw = `%${String(filters.keyword).trim()}%`
      keywordClause = ' AND (u.username LIKE ? OR u.real_name LIKE ?)'
      keywordValues = [kw, kw]
    }

    const countSql = `SELECT COUNT(*) AS total FROM \`users\` u WHERE ${whereSql}${keywordClause}`
    const [countRows] = await this._execute(countSql, [...values, ...keywordValues], 'pagedGroupMembers.count')
    const total = Number(countRows[0] && countRows[0].total) || 0

    const { page, pageSize, limit, offset } = normalizePage(filters.page)
    const sql =
      `SELECT u.id, u.username, u.real_name, u.role, u.status, u.email, u.phone, u.gender,
              u.group_id, u.mentor_id, u.created_at, COALESCE(m.real_name, m.username) AS mentor_name
       FROM \`users\` u
       LEFT JOIN \`users\` m ON m.id = u.mentor_id
       WHERE ${whereSql}${keywordClause}
       ${buildOrderBy(filters, MEMBER_SORT_MAP, 'u.id ASC')} LIMIT ${limit} OFFSET ${offset}`
    const [rows] = await this._execute(sql, [...values, ...keywordValues], 'pagedGroupMembers')
    return { list: rows, ...buildPageMeta(total, page, pageSize) }
  }

  /**
   * 移除成员时清理组会参与关系：删除该用户在本组全部会议中的参与记录
   * @param {number} userId
   * @param {number} groupId
   */
  async clearGroupMeetingParticipation(userId, groupId) {
    const sql =
      'DELETE FROM `group_meeting_participant` WHERE user_id = ? AND meeting_id IN (SELECT id FROM `group_meeting` WHERE group_id = ?)'
    const [result] = await this._execute(sql, [Number(userId), Number(groupId)], 'clearGroupMeetingParticipation')
    return result.affectedRows
  }

  /**
   * 课题组成员统计（详情页概况卡）：导师数 / 学生数 / 未指定导师学生数 / 最近加入时间
   * @param {number} groupId
   * @returns {{ mentorCount: number, studentCount: number, unassignedCount: number, latestJoin: string|null }}
   */
  async groupMemberStats(groupId) {
    const sql =
      `SELECT
         SUM(CASE WHEN role = 'mentor' THEN 1 ELSE 0 END) AS mentor_count,
         SUM(CASE WHEN role = 'student' THEN 1 ELSE 0 END) AS student_count,
         SUM(CASE WHEN role = 'student' AND mentor_id IS NULL THEN 1 ELSE 0 END) AS unassigned_count,
         MAX(created_at) AS latest_join
       FROM \`users\`
       WHERE group_id = ? AND role IN ('mentor', 'student') AND status = ?`
    const [rows] = await this._execute(sql, [Number(groupId), ACCOUNT_STATUS_ENABLED], 'groupMemberStats')
    const r = rows[0] || {}
    return {
      mentorCount: Number(r.mentor_count) || 0,
      studentCount: Number(r.student_count) || 0,
      unassignedCount: Number(r.unassigned_count) || 0,
      latestJoin: r.latest_join || null
    }
  }

  /**
   * 某课题组全部启用学生（学业档案统计用，不分页）
   * @param {number} groupId
   * @returns {Array}
   */
  async listAllStudentsOfGroup(groupId) {
    const sql =
      `SELECT \`id\`, \`username\`, \`real_name\`, \`user_no\`, \`degree\`, \`group_id\`, \`mentor_id\`
       FROM \`users\` WHERE role = ? AND group_id = ? AND status = ? ORDER BY id ASC`
    const [rows] = await this._execute(sql, ['student', Number(groupId), ACCOUNT_STATUS_ENABLED], 'listAllStudentsOfGroup')
    return rows
  }

  /**
   * 全部启用学生（学业档案全局统计用，超管范围=全部课题组）
   * @returns {Array}
   */
  async listAllStudents() {
    const sql =
      `SELECT \`id\`, \`username\`, \`real_name\`, \`user_no\`, \`degree\`, \`group_id\`, \`mentor_id\`
       FROM \`users\` WHERE role = ? AND status = ? ORDER BY id ASC`
    const [rows] = await this._execute(sql, ['student', ACCOUNT_STATUS_ENABLED], 'listAllStudents')
    return rows
  }

  /**
   * 通用条件分页（内部复用）：固定条件 + 可选关键字（账号/真实姓名）
   */
  async _pagedByCondition(condArr, condValues, filters, action) {
    const where = condArr.map((c) => c).join(' AND ')
    const baseValues = condValues.slice()

    let keywordClause = ''
    let keywordValues = []
    if (filters.keyword && String(filters.keyword).trim()) {
      const kw = `%${String(filters.keyword).trim()}%`
      keywordClause = ' AND (username LIKE ? OR real_name LIKE ?)'
      keywordValues = [kw, kw]
    }

    const countSql = `SELECT COUNT(*) AS total FROM \`users\` WHERE ${where}${keywordClause}`
    const [countRows] = await this._execute(countSql, [...baseValues, ...keywordValues], `${action}.count`)
    const total = Number(countRows[0] && countRows[0].total) || 0

    const { page, pageSize, limit, offset } = normalizePage(filters.page)
    // LIMIT/OFFSET 直接内联整数值（normalizePage 已做 parseInt 归一化），规避
    // prepared statement 对 LIMIT ? 占位符的支持问题（见 pagedList 注释）。
    const sql =
      `SELECT ${cols(SAFE_COLUMNS, 'u')} FROM \`users\` u WHERE ${where}${keywordClause} ${buildOrderBy(filters, USER_SORT_MAP, 'u.id ASC')} LIMIT ${limit} OFFSET ${offset}`
    const [rows] = await this._execute(sql, [...baseValues, ...keywordValues], action)
    return { list: rows, ...buildPageMeta(total, page, pageSize) }
  }
}

// 导出单例
module.exports = new UserRepository()
