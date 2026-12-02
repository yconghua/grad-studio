/**
 * 系统服务（Service Layer）—— 系统信息 / 数据库信息 / 系统参数 / 公共系统接口
 *
 * 覆盖：
 *   - 超级管理员「系统配置」：系统信息、数据库信息、系统参数增删改查；
 *   - 公共接口（所有角色）：系统简介。
 * 检查更新由 updaterService 负责（electron-updater 自动更新）。
 * 系统参数 config_type 实际生效：string 原样存取；number / boolean / json 按类型校验并归一存储。
 */
const os = require('node:os')
const { app } = require('electron')
const { getActiveConfig, acquireConn } = require('../db/connection')
const systemConfigRepository = require('../db/repositories/systemConfigRepository')
const securityPolicyService = require('./securityPolicyService')
const ApiError = require('./apiError')
const appPkg = require('../../package.json')

// 应用启动时间戳：模块加载时机 ≈ 主进程启动
const STARTED_AT = Date.now()
const DEFAULT_APP_NAME = '千兆中心'

// 默认主题：light / dark / system（system_configs 参数缺失或值非法时回退）
const DEFAULT_THEME = 'system'
const VALID_THEMES = ['light', 'dark', 'system']

// 全局默认字号：0.9 / 1 / 1.125 / 1.25（system_configs 参数缺失或值非法时回退 1）
const DEFAULT_FONT_SCALE = 1
const VALID_FONT_SCALES = [0.9, 1, 1.125, 1.25]

// 管理员联系方式默认值（system_configs 未配置时使用）
const DEFAULT_ADMIN_CONTACT_EMAIL = '12312341234@qq.com'
const DEFAULT_ADMIN_CONTACT_NOTE = '工作日 9:00–18:00 回复'

// 系统简介默认内容：数据库未配置 system.intro_sections 时展示
const DEFAULT_INTRO_SECTIONS = {
  positioning:
    '面向高校课题组的协作与管理平台，围绕成员、周报、会议、任务、成果与学术记录，提供从日常协作到过程留痕的一体化支持。',
  features: [
    { title: '用户与课题组', desc: '按角色管理用户、课题组与师生关系，支持批量导入与账号状态控制。' },
    { title: '周报管理', desc: '学生按周提交，导师批阅评分，课题组管理员查看提交率、未交名单并一键催办。' },
    { title: '会议记录', desc: '发起会议、记录参会人与纪要，按课题组归档检索。' },
    { title: '任务协作', desc: '任务分配、进展提交与验收，逾期与待验收自动提醒。' },
    { title: '科研成果', desc: '论文、专利、项目等成果登记、审核与统计。' },
    { title: '学术记录', desc: '学术活动、讲座与学业节点记录，形成个人与课题组档案。' },
    { title: '工具箱', desc: '期刊查询、学术模板等常用工具集中入口。' },
    { title: '消息通知', desc: '站内通知、待办提醒与桌面通知，重要事项不遗漏。' }
  ],
  roles: [
    { role: '超级管理员', scope: '系统配置、用户与课题组管理、数据备份、日志诊断' },
    { role: '课题组管理员', scope: '本组成员、师生关系、周报统计、会议与公告管理' },
    { role: '导师', scope: '名下学生周报批阅、任务验收、成果与学术记录审核' },
    { role: '学生', scope: '提交周报、接收任务与会议通知、登记成果与学术记录' }
  ],
  tips: [
    '首次登录请按提示修改初始密码。',
    '周报请在每周截止时间前提交，逾期会计入未交统计。',
    '会议结束后及时补全纪要，便于后续检索。',
    '重要数据建议由超级管理员定期导出备份。'
  ],
  support: {
    email: DEFAULT_ADMIN_CONTACT_EMAIL,
    note: DEFAULT_ADMIN_CONTACT_NOTE
  }
}

function cloneIntroSections() {
  return JSON.parse(JSON.stringify(DEFAULT_INTRO_SECTIONS))
}

// 合并数据库配置与默认结构：字段缺失、类型不符时逐项回退
function normalizeIntroSections(raw) {
  const fallback = cloneIntroSections()
  let parsed = null
  if (raw) {
    try {
      parsed = JSON.parse(String(raw))
    } catch (e) {
      parsed = null
    }
  }
  if (!parsed || typeof parsed !== 'object') return fallback

  const out = fallback
  if (typeof parsed.positioning === 'string' && parsed.positioning.trim()) {
    out.positioning = parsed.positioning.trim()
  }
  if (Array.isArray(parsed.features)) {
    const features = parsed.features
      .map((item) => ({
        title: String((item && item.title) || '').trim(),
        desc: String((item && item.desc) || '').trim()
      }))
      .filter((item) => item.title)
    if (features.length) out.features = features
  }
  if (Array.isArray(parsed.roles)) {
    const roles = parsed.roles
      .map((item) => ({
        role: String((item && item.role) || '').trim(),
        scope: String((item && item.scope) || '').trim()
      }))
      .filter((item) => item.role)
    if (roles.length) out.roles = roles
  }
  if (Array.isArray(parsed.tips)) {
    const tips = parsed.tips.map((t) => String(t || '').trim()).filter(Boolean)
    if (tips.length) out.tips = tips
  }
  if (parsed.support && typeof parsed.support === 'object') {
    const email = String(parsed.support.email || '').trim()
    const note = String(parsed.support.note || '').trim()
    if (email) out.support.email = email
    if (note) out.support.note = note
  }
  return out
}

// 本地时间格式化（YYYY-MM-DD HH:mm:ss）
function formatDate(ts) {
  const d = new Date(ts)
  const pad2 = (n) => String(n).padStart(2, '0')
  return (
    `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())} ` +
    `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
  )
}

// 系统参数类型：已实际支持
const PARAM_TYPES = ['string', 'number', 'boolean', 'json']

// 按类型校验并归一参数值 → 存储字符串；非法抛 400
function normalizeParamValue(type, raw) {
  const value = raw == null ? '' : String(raw).trim()
  if (type === 'number') {
    if (value === '') throw new ApiError('参数值不能为空', 400)
    const n = Number(value)
    if (!Number.isFinite(n)) throw new ApiError('参数值必须是数字', 400)
    return String(n)
  }
  if (type === 'boolean') {
    if (value === 'true' || value === '1') return 'true'
    if (value === 'false' || value === '0') return 'false'
    throw new ApiError('参数值必须是 true 或 false', 400)
  }
  if (type === 'json') {
    if (value === '') throw new ApiError('参数值不能为空', 400)
    try {
      JSON.parse(value)
    } catch (e) {
      throw new ApiError('参数值必须是合法的 JSON', 400)
    }
    return value
  }
  return value
}

// 安全策略参数被系统参数表直接改动时，让策略缓存异步重载
function refreshSecurityPolicyIfNeeded(key) {
  if (String(key || '').startsWith('security.')) securityPolicyService.invalidate()
}

// 行转 DTO（字段名转驼峰）
function toParamDto(row) {
  if (!row) return null
  return {
    id: row.id,
    configKey: row.config_key,
    configValue: row.config_value,
    configType: row.config_type || 'string',
    description: row.description || '',
    createdAt: row.created_at,
    changeTs: row.change_ts
  }
}

/**
 * 系统信息（超级管理员「系统配置」块 1）
 */
async function getInfo() {
  let name = DEFAULT_APP_NAME
  try {
    const row = await systemConfigRepository.findByKey('system.name')
    if (row && row.config_value && String(row.config_value).trim()) name = String(row.config_value).trim()
  } catch (e) {
    // 数据库未连接 / 表不存在时回退默认名
  }
  return {
    name,
    programName: (appPkg.build && appPkg.build.productName) || appPkg.name,
    version: appPkg.version,
    environment: app.isPackaged ? 'production' : 'development',
    serverTime: formatDate(Date.now()),
    startedAt: formatDate(STARTED_AT),
    platform: `${os.type()} ${os.release()}`,
    nodeVersion: process.versions.node,
    electronVersion: process.versions.electron
  }
}

/**
 * 数据库信息（超级管理员「系统配置」块 2）：类型 / 版本 / 连接状态 / 表数量 / 当前连接数
 */
async function getDatabaseInfo() {
  const config = getActiveConfig()
  const meta = {
    database: config && config.database ? config.database : null,
    host: config && config.host ? config.host : null
  }
  if (!config) {
    return { type: 'MySQL', connected: false, version: '', tableCount: 0, activeConnections: 0, ...meta }
  }
  let acquired = null
  try {
    // acquireConn 返回 { conn, release }，须先解构出连接再执行查询
    acquired = await acquireConn()
    const { conn } = acquired
    const [verRows] = await conn.execute('SELECT VERSION() AS v')
    const [tblRows] = await conn.execute(
      'SELECT COUNT(*) AS c FROM information_schema.tables WHERE table_schema = DATABASE()'
    )
    const [procRows] = await conn.execute(
      "SELECT COUNT(*) AS c FROM information_schema.processlist WHERE user NOT IN ('event_scheduler')"
    )
    return {
      type: 'MySQL',
      connected: true,
      version: verRows[0].v,
      tableCount: Number(tblRows[0].c) || 0,
      activeConnections: Number(procRows[0].c) || 0,
      ...meta
    }
  } catch (err) {
    return { type: 'MySQL', connected: false, version: '', tableCount: 0, activeConnections: 0, error: err.message, ...meta }
  } finally {
    if (acquired && acquired.release) acquired.release()
  }
}

/**
 * 系统参数分页列表（超级管理员「系统配置」块 3）
 */
async function listParams({ page, keyword, sortField, sortOrder } = {}) {
  const result = await systemConfigRepository.pagedList({ page, keyword, sortField, sortOrder })
  return {
    list: result.list.map(toParamDto),
    total: result.total,
    page: result.page,
    pageSize: result.pageSize,
    totalPages: result.totalPages
  }
}

/**
 * 新增系统参数：参数键唯一，参数值按所选类型校验并归一
 */
async function createParam({ configKey, configValue, configType, description } = {}) {
  if (!configKey || !String(configKey).trim()) throw new ApiError('请输入参数键', 400)
  const key = String(configKey).trim()
  if (key.length > 100) throw new ApiError('参数键不能超过 100 个字符', 400)
  if (description !== undefined && description !== null && String(description).trim().length > 255) {
    throw new ApiError('参数描述不能超过 255 个字符', 400)
  }
  const exists = await systemConfigRepository.findByKey(key)
  if (exists) throw new ApiError('参数键已存在', 400)
  const type = configType && String(configType).trim() ? String(configType).trim() : 'string'
  if (!PARAM_TYPES.includes(type)) throw new ApiError('参数类型不合法', 400)
  const id = await systemConfigRepository.create({
    config_key: key,
    config_value: normalizeParamValue(type, configValue),
    config_type: type,
    description: description && String(description).trim() ? String(description).trim() : null
  })
  refreshSecurityPolicyIfNeeded(key)
  const row = await systemConfigRepository.findById(id)
  return toParamDto(row)
}

/**
 * 编辑系统参数：参数键唯一（排除自身）；code 类型字段默认保持原值
 */
async function updateParam(id, { configKey, configValue, configType, description } = {}) {
  const idNum = Number(id)
  const row = await systemConfigRepository.findById(idNum)
  if (!row) throw new ApiError('系统参数不存在', 404)

  const data = {}
  if (configKey !== undefined) {
    if (!String(configKey).trim()) throw new ApiError('请输入参数键', 400)
    const key = String(configKey).trim()
    if (key.length > 100) throw new ApiError('参数键不能超过 100 个字符', 400)
    const exists = await systemConfigRepository.findByKey(key)
    if (exists && exists.id !== idNum) throw new ApiError('参数键已存在', 400)
    data.config_key = key
  }
  let finalType = row.config_type || 'string'
  if (configType !== undefined && String(configType).trim()) {
    finalType = String(configType).trim()
    if (!PARAM_TYPES.includes(finalType)) throw new ApiError('参数类型不合法', 400)
    data.config_type = finalType
  }
  if (configValue !== undefined) data.config_value = normalizeParamValue(finalType, configValue)
  if (description !== undefined) {
    const desc = String(description).trim()
    if (desc.length > 255) throw new ApiError('参数描述不能超过 255 个字符', 400)
    data.description = desc || null
  }

  await systemConfigRepository.updateById(idNum, data)
  refreshSecurityPolicyIfNeeded(data.config_key || row.config_key)
  const updated = await systemConfigRepository.findById(idNum)
  return toParamDto(updated)
}

/**
 * 删除系统参数（物理删除）
 */
async function deleteParam(id) {
  const row = await systemConfigRepository.findById(Number(id))
  if (!row) throw new ApiError('系统参数不存在', 404)
  await systemConfigRepository.deleteById(Number(id))
  refreshSecurityPolicyIfNeeded(row.config_key)
  return true
}

/**
 * 系统简介（所有角色）：返回系统名称、版本、简介、默认主题、全局默认字号、
 * 管理员联系方式与结构化简介内容。
 */
async function getIntroduction() {
  let name = DEFAULT_APP_NAME
  let introduction = ''
  let defaultTheme = DEFAULT_THEME
  let fontScale = DEFAULT_FONT_SCALE
  let contactEmail = DEFAULT_ADMIN_CONTACT_EMAIL
  let contactNote = DEFAULT_ADMIN_CONTACT_NOTE
  let sections = cloneIntroSections()
  let hasStoredSections = false
  try {
    const [nameRow, introRow, themeRow, fontRow, sectionsRow, contactRow, contactNoteRow] = await Promise.all([
      systemConfigRepository.findByKey('system.name'),
      systemConfigRepository.findByKey('system.introduction'),
      systemConfigRepository.findByKey('system.theme'),
      systemConfigRepository.findByKey('system.font_scale'),
      systemConfigRepository.findByKey('system.intro_sections'),
      systemConfigRepository.findByKey('system.admin_contact_email'),
      systemConfigRepository.findByKey('system.admin_contact_note')
    ])
    if (nameRow && nameRow.config_value && String(nameRow.config_value).trim()) {
      name = String(nameRow.config_value).trim()
    }
    if (introRow && introRow.config_value) introduction = String(introRow.config_value)
    if (themeRow && VALID_THEMES.includes(String(themeRow.config_value))) {
      defaultTheme = String(themeRow.config_value)
    }
    if (fontRow && VALID_FONT_SCALES.includes(Number(fontRow.config_value))) {
      fontScale = Number(fontRow.config_value)
    }
    if (sectionsRow && sectionsRow.config_value) {
      sections = normalizeIntroSections(sectionsRow.config_value)
      hasStoredSections = true
    }
    if (contactRow && contactRow.config_value != null) {
      contactEmail = String(contactRow.config_value).trim() || DEFAULT_ADMIN_CONTACT_EMAIL
    }
    if (contactNoteRow && contactNoteRow.config_value != null) {
      contactNote = String(contactNoteRow.config_value).trim()
    }
  } catch (e) {
    // 数据库未连接 / 表不存在时回退默认值
  }
  // 未配置结构化简介时，沿用旧 system.introduction，避免历史简介内容丢失
  if (!hasStoredSections && introduction && introduction.trim()) {
    sections.positioning = introduction.trim()
  }
  sections.support.email = contactEmail || DEFAULT_ADMIN_CONTACT_EMAIL
  sections.support.note = contactNote
  return {
    name,
    version: appPkg.version,
    introduction,
    defaultTheme,
    fontScale,
    adminContactEmail: contactEmail,
    adminContactNote: contactNote,
    sections
  }
}

module.exports = {
  getInfo,
  getDatabaseInfo,
  listParams,
  createParam,
  updateParam,
  deleteParam,
  getIntroduction
}
