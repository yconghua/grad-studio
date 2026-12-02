/**
 * 登录安全策略：登录锁定、验证码阈值、免密有效期的全局配置。
 *
 * 配置存 system_configs，参数缺失或非法时回退默认值；
 * 读取结果常驻内存，登录链路直接同步取值，避免每次登录都查库。
 */
const systemConfigRepository = require('../db/repositories/systemConfigRepository')
const ApiError = require('./apiError')

const DEFAULT_POLICY = Object.freeze({
  maxFailures: 5,
  lockMinutes: 5,
  captchaThreshold: 3,
  rememberDays: 7
})

const POLICY_KEYS = {
  maxFailures: 'security.login.max_failures',
  lockMinutes: 'security.login.lock_minutes',
  captchaThreshold: 'security.captcha.fail_threshold',
  rememberDays: 'security.remember.days'
}

const POLICY_META = {
  maxFailures: { min: 3, max: 20, description: '连续登录失败多少次锁定账号' },
  lockMinutes: { min: 1, max: 60, description: '账号锁定时长（分钟）' },
  captchaThreshold: { min: 1, max: 10, description: '连续失败多少次后要求图形验证码' },
  rememberDays: { min: 1, max: 30, description: '记住我 / 免密票据有效天数' }
}

let cached = { ...DEFAULT_POLICY }
let loaded = false
let loading = null

function clampInt(value, min, max, fallback) {
  const n = Number(value)
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, Math.round(n)))
}

function normalize(payload = {}) {
  return {
    maxFailures: clampInt(payload.maxFailures, 3, 20, DEFAULT_POLICY.maxFailures),
    lockMinutes: clampInt(payload.lockMinutes, 1, 60, DEFAULT_POLICY.lockMinutes),
    captchaThreshold: clampInt(payload.captchaThreshold, 1, 10, DEFAULT_POLICY.captchaThreshold),
    rememberDays: clampInt(payload.rememberDays, 1, 30, DEFAULT_POLICY.rememberDays)
  }
}

async function load() {
  try {
    const [maxRow, lockRow, captchaRow, rememberRow] = await Promise.all([
      systemConfigRepository.findByKey(POLICY_KEYS.maxFailures),
      systemConfigRepository.findByKey(POLICY_KEYS.lockMinutes),
      systemConfigRepository.findByKey(POLICY_KEYS.captchaThreshold),
      systemConfigRepository.findByKey(POLICY_KEYS.rememberDays)
    ])
    cached = normalize({
      maxFailures: maxRow && maxRow.config_value,
      lockMinutes: lockRow && lockRow.config_value,
      captchaThreshold: captchaRow && captchaRow.config_value,
      rememberDays: rememberRow && rememberRow.config_value
    })
    loaded = true
  } catch (err) {
    // 数据库未连接 / 表不存在时回退默认值，避免沿用上一个数据库的策略
    cached = { ...DEFAULT_POLICY }
  }
  return { ...cached }
}

async function ensureLoaded() {
  if (loaded) return { ...cached }
  if (!loading) {
    loading = load().finally(() => {
      loading = null
    })
  }
  await loading
  return { ...cached }
}

function getPolicy() {
  return { ...cached }
}

// 参数表被直接修改时清理缓存并异步重载，登录链路仍可继续用旧值直到新值就绪
function invalidate() {
  loaded = false
  load().catch(() => {})
}

async function upsertPolicy(key, value, description) {
  const row = await systemConfigRepository.findByKey(key)
  if (row) {
    await systemConfigRepository.updateById(row.id, { config_value: String(value) })
    return
  }
  await systemConfigRepository.create({
    config_key: key,
    config_value: String(value),
    config_type: 'number',
    description
  })
}

async function savePolicy(payload = {}) {
  if (!payload || typeof payload !== 'object') throw new ApiError('安全策略参数不合法', 400)
  const next = normalize({ ...cached, ...payload })
  const writes = Object.keys(POLICY_KEYS).map((field) =>
    upsertPolicy(POLICY_KEYS[field], next[field], POLICY_META[field].description)
  )
  await Promise.all(writes)
  cached = next
  loaded = true
  return { ...cached }
}

module.exports = {
  DEFAULT_POLICY,
  getPolicy,
  ensureLoaded,
  load,
  savePolicy,
  invalidate
}
