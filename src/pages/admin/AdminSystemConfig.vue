<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2 class="page-title">系统配置</h2>
        <p class="page-sub">系统信息、数据库信息与系统参数（超级管理员权限）</p>
      </div>
    </div>

    <!-- 块 1：系统信息 -->
    <div class="panel">
      <p class="panel-title">系统信息</p>
      <div class="desc-list">
        <div class="row"><span class="k">系统名称</span><span class="v">{{ info.name }}</span></div>
        <div class="row"><span class="k">程序名称</span><span class="v">{{ info.programName || '-' }}</span></div>
        <div class="row"><span class="k">版本号</span><span class="v">v{{ info.version }}</span></div>
        <div class="row"><span class="k">运行环境</span><span class="v">{{ info.environment }}</span></div>
        <div class="row"><span class="k">服务器时间</span><span class="v">{{ info.serverTime }}</span></div>
        <div class="row"><span class="k">启动时间</span><span class="v">{{ info.startedAt }}</span></div>
        <div class="row"><span class="k">操作系统</span><span class="v">{{ info.platform }}</span></div>
        <div class="row"><span class="k">运行环境版本</span><span class="v">Node {{ info.nodeVersion }} · Electron {{ info.electronVersion }}</span></div>
      </div>
    </div>

    <!-- 块 2：数据库信息 -->
    <div class="panel">
      <div style="display: flex; align-items: center; justify-content: space-between">
        <p class="panel-title" style="margin: 0">数据库信息</p>
        <button class="btn btn-sm" :disabled="dbExporting" @click="doExportDb">{{ dbExporting ? '导出中…' : '导出数据库备份' }}</button>
      </div>
      <div class="desc-list" style="margin-top: 12px">
        <div class="row"><span class="k">数据库类型</span><span class="v">{{ db.type }}</span></div>
        <div class="row"><span class="k">连接状态</span><span class="v">
          <span :class="db.connected ? 'tag tag-green' : 'tag tag-red'">{{ db.connected ? '已连接' : '未连接' }}</span>
          <span v-if="!db.connected && db.error" style="margin-left: 8px; color: var(--danger)">{{ db.error }}</span>
        </span></div>
        <div class="row"><span class="k">数据库</span><span class="v">{{ db.database || '-' }}</span></div>
        <div class="row"><span class="k">主机</span><span class="v">{{ db.host || '-' }}</span></div>
        <div class="row"><span class="k">数据库版本</span><span class="v">{{ db.version || '-' }}</span></div>
        <div class="row"><span class="k">表数量</span><span class="v">{{ db.tableCount }}</span></div>
        <div class="row"><span class="k">当前连接数</span><span class="v">{{ db.activeConnections }}</span></div>
      </div>
    </div>

    <!-- 块 3：程序操作 -->
    <div class="panel">
      <p class="panel-title">程序操作</p>
      <div class="toolbar" style="margin-top: 8px">
        <button class="btn" @click="doOpenDevConsole">打开控制台</button>
        <button class="btn" @click="doOpenAppFolder">打开程序所在文件夹目录</button>
        <button class="btn" @click="doOpenDataFolder">打开数据文件夹目录</button>
        <button class="btn" @click="doClearCache">清除缓存</button>
      </div>
      <p class="hint" style="margin-top: 10px">控制台为渲染层开发者工具；数据文件夹存放应用配置与上传附件等</p>
    </div>

    <!-- 块 4：外观（默认主题 + 全局默认字号） -->
    <div class="panel">
      <div style="display: flex; align-items: center; justify-content: space-between">
        <p class="panel-title" style="margin: 0">外观（默认主题）</p>
        <button class="btn btn-primary btn-sm" :disabled="themeSaving" @click="saveDefaultTheme">{{ themeSaving ? '保存中…' : '保存' }}</button>
      </div>
      <div class="field" style="margin-top: 12px; margin-bottom: 0">
        <label>新用户 / 无本地主题偏好的用户首次登录使用的主题</label>
        <select v-model="defaultTheme" class="select" style="max-width: 220px">
          <option value="light">亮色</option>
          <option value="dark">暗色</option>
          <option value="system">跟随系统</option>
        </select>
        <p class="hint">个人可在侧边栏底部主题切换器覆盖自己的偏好；本配置只作为首次登录兜底</p>
      </div>
    </div>

    <!-- 块 5：全局默认字号 -->
    <FontScalePanel mode="global" />

    <!-- 块 6：登录与安全 -->
    <div class="panel">
      <div style="display: flex; align-items: center; justify-content: space-between">
        <p class="panel-title" style="margin: 0">登录与安全</p>
        <button class="btn btn-primary btn-sm" :disabled="securitySaving" @click="saveSecurity">{{ securitySaving ? '保存中…' : '保存' }}</button>
      </div>
      <div class="sec-grid">
        <div class="field">
          <label>连续失败锁定次数</label>
          <input v-model.number="securityForm.maxFailures" type="number" class="input" min="3" max="20" />
        </div>
        <div class="field">
          <label>锁定时长（分钟）</label>
          <input v-model.number="securityForm.lockMinutes" type="number" class="input" min="1" max="60" />
        </div>
        <div class="field">
          <label>验证码触发次数</label>
          <input v-model.number="securityForm.captchaThreshold" type="number" class="input" min="1" max="10" />
        </div>
        <div class="field">
          <label>免密登录有效天数</label>
          <input v-model.number="securityForm.rememberDays" type="number" class="input" min="1" max="30" />
        </div>
      </div>
      <p class="hint" style="margin-top: 10px">修改后对下一次登录立即生效；已锁定账号仍按原锁定时间到期，已签发的免密票据按原到期时间失效。</p>
    </div>

    <!-- 块 7：管理员联系方式 -->
    <div class="panel">
      <div style="display: flex; align-items: center; justify-content: space-between">
        <p class="panel-title" style="margin: 0">管理员联系方式</p>
        <button class="btn btn-primary btn-sm" :disabled="contactSaving" @click="saveContact">{{ contactSaving ? '保存中…' : '保存' }}</button>
      </div>
      <div class="sec-grid">
        <div class="field">
          <label>管理员邮箱</label>
          <input v-model.trim="contactForm.email" class="input" placeholder="例如 admin@example.com" />
        </div>
        <div class="field">
          <label>联系说明</label>
          <input v-model.trim="contactForm.note" class="input" placeholder="例如 工作日 9:00–18:00 回复" maxlength="100" />
        </div>
      </div>
      <p class="hint" style="margin-top: 10px">登录页账号停用提示、忘记密码弹窗与系统简介「技术支持」共用该联系方式。</p>
    </div>

    <!-- 块 5：系统参数 -->
    <div class="panel">
      <div style="display: flex; align-items: center; justify-content: space-between">
        <p class="panel-title" style="margin: 0">系统参数</p>
        <button class="btn btn-primary btn-sm" @click="openCreate">新增系统参数</button>
      </div>

      <div class="toolbar" style="margin-top: 12px">
        <input v-model="keyword" class="input" style="width: 220px" placeholder="参数键 / 描述" @keyup.enter="search" />
        <button class="btn btn-primary" @click="search">查询</button>
        <button class="btn" @click="reset">重置</button>
      </div>

      <div class="tbl-wrap">
        <table v-resizable-columns v-sortable-columns="{ field: sortField, order: sortOrder, onSort }" class="tbl">
          <thead>
            <tr>
              <th data-sort="id">ID</th>
              <th data-sort="configKey">参数键</th>
              <th data-sort="configValue" style="width: 120px">参数值</th>
              <th data-sort="configType">类型</th>
              <th data-sort="description">描述</th>
              <th style="width: 130px">操作</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="p in params" :key="p.id" @click="openDetail(p, paramDetailFields, '系统参数详情')">
              <td>{{ p.id }}</td>
              <td class="ellipsis" style="font-family: var(--font-mono)">{{ p.configKey }}</td>
              <td class="ellipsis" style="max-width: 120px">{{ p.configValue || '-' }}</td>
              <td><span class="tag tag-blue">{{ p.configType }}</span></td>
              <td class="ellipsis">{{ p.description || '-' }}</td>
              <td>
                <div class="ops" @click.stop>
                  <button class="btn btn-sm" @click="openEdit(p)">编辑</button>
                  <button class="btn btn-sm btn-danger" @click="doDelete(p)">删除</button>
                </div>
              </td>
            </tr>
            <tr v-if="params.length === 0">
              <td colspan="6"><div class="empty">暂无系统参数</div></td>
            </tr>
          </tbody>
        </table>
        <div class="pager">
          <button class="btn btn-sm" :disabled="page <= 1" @click="page--; loadParams()">上一页</button>
          <span>第 {{ page }} / {{ totalPages || 1 }} 页</span>
          <button class="btn btn-sm" :disabled="page >= totalPages" @click="page++; loadParams()">下一页</button>
          <span>共 {{ total }} 条</span>
        </div>
      </div>
    </div>

    <!-- 块 6：登录日志（纯本地采集：局域网 IP + 主机名 + 网卡类型，不联网） -->
    <div class="panel">
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px">
        <p class="panel-title" style="margin: 0">登录日志</p>
        <div class="toolbar" style="margin: 0">
          <label style="display: inline-flex; align-items: center; gap: 6px">
            保留
            <input v-model.number="retainDays" type="number" class="input" style="width: 90px" min="1" max="3650" />
            天
            <button class="btn btn-sm" :disabled="retainSaving" @click="saveRetainDays">{{ retainSaving ? '保存中…' : '保存' }}</button>
          </label>
          <button class="btn btn-sm" @click="doExportLogs">导出 CSV</button>
        </div>
      </div>
      <p class="hint" style="margin-top: 6px">记录进入系统的每次登录（账号密码 / 扫码 / 免密恢复），成功与失败都记；IP 为局域网地址，默认保留 90 天、每日自动清理更早记录</p>

      <div class="toolbar" style="margin-top: 12px">
        <input v-model="logKeyword" class="input" style="width: 180px" placeholder="用户名 / IP / 地址" @keyup.enter="searchLogs" />
        <select v-model="logStatus" class="select" style="width: 110px" @change="searchLogs">
          <option value="">全部状态</option>
          <option :value="1">成功</option>
          <option :value="0">失败</option>
        </select>
        <select v-model="logType" class="select" style="width: 130px" @change="searchLogs">
          <option value="">全部方式</option>
          <option value="password">账号密码</option>
          <option value="scan">扫码</option>
          <option value="restore">免密恢复</option>
        </select>
        <input v-model="logDateFrom" type="date" class="input" style="width: 150px" />
        <span style="color: var(--text-3)">至</span>
        <input v-model="logDateTo" type="date" class="input" style="width: 150px" />
        <button class="btn btn-primary" @click="searchLogs">查询</button>
        <button class="btn" @click="resetLogs">重置</button>
      </div>

      <div class="tbl-wrap">
        <table v-resizable-columns v-sortable-columns="{ field: logSortField, order: logSortOrder, onSort: onLogSort }" class="tbl">
          <thead>
            <tr>
              <th data-sort="loginTime" style="width: 160px">登录时间</th>
              <th data-sort="username">用户名</th>
              <th data-sort="role">角色</th>
              <th data-sort="loginType">登录方式</th>
              <th data-sort="ip">IP</th>
              <th data-sort="address">地址</th>
              <th data-sort="status" style="width: 80px">状态</th>
              <th>失败原因</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="l in logs" :key="l.id" @click="openLogDetail(l)">
              <td>{{ l.loginTime || '-' }}</td>
              <td class="ellipsis" style="font-family: var(--font-mono)">{{ l.username }}</td>
              <td><span class="tag" :class="roleTagClass(l.role)">{{ roleLabel(l.role) }}</span></td>
              <td>{{ loginTypeLabel(l.loginType) }}</td>
              <td class="ellipsis" style="font-family: var(--font-mono)">{{ l.ip || '-' }}</td>
              <td class="ellipsis">{{ l.address || '-' }}</td>
              <td>
                <span class="tag" :class="l.status === 1 ? 'tag-green' : 'tag-red'">{{ l.status === 1 ? '成功' : '失败' }}</span>
              </td>
              <td class="ellipsis" style="max-width: 200px">{{ l.failReason || '-' }}</td>
            </tr>
            <tr v-if="logs.length === 0">
              <td colspan="8"><div class="empty">暂无登录日志</div></td>
            </tr>
          </tbody>
        </table>
        <div class="pager">
          <button class="btn btn-sm" :disabled="logPage <= 1" @click="logPage--; loadLoginLogs()">上一页</button>
          <span>第 {{ logPage }} / {{ logTotalPages || 1 }} 页</span>
          <button class="btn btn-sm" :disabled="logPage >= logTotalPages" @click="logPage++; loadLoginLogs()">下一页</button>
          <span>共 {{ logTotal }} 条</span>
        </div>
      </div>
    </div>

    <!-- 块 7：日志与诊断 -->
    <div class="panel">
      <div style="display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 8px">
        <p class="panel-title" style="margin: 0">日志与诊断</p>
        <div class="toolbar" style="margin: 0">
          <select v-model="logLevel" class="select" style="width: 120px" @change="loadLogs">
            <option value="all">全部日志</option>
            <option value="error">仅错误</option>
            <option value="warn">错误+警告</option>
          </select>
          <button class="btn btn-sm" @click="loadDiag">刷新</button>
        </div>
      </div>
      <div class="desc-list" style="margin-top: 12px">
        <div class="row"><span class="k">运行时长</span><span class="v">{{ diag.uptimeText || '-' }}</span></div>
        <div class="row"><span class="k">主进程内存</span><span class="v">{{ diag.memoryText || '-' }}</span></div>
        <div class="row"><span class="k">日志文件</span><span class="v">{{ diag.logFileText || '-' }}</span></div>
      </div>
      <div class="log-box">
        <div v-for="l in logLines" :key="l.idx" class="log-line" :class="{ 'log-err': l.level === 'ERROR' }">
          <span class="log-no">{{ l.idx }}</span>
          <span class="log-text">{{ l.text }}</span>
        </div>
        <div v-if="logLines.length === 0" class="empty">暂无日志</div>
      </div>
      <div class="toolbar" style="margin-top: 10px">
        <button class="btn btn-sm" @click="doExportLog">导出日志</button>
        <button class="btn btn-sm" @click="doOpenLogFolder">打开日志目录</button>
      </div>
      <p class="hint" style="margin-top: 8px">日志记录主进程运行信息（含 SQL 与连接参数），请勿外传；超过 5MB 自动轮转保留最近 3 份</p>
    </div>

    <!-- 新增 / 编辑系统参数弹窗 -->
    <AdminConfigFormDialog
      v-model:visible="showModal"
      :is-edit="isEdit"
      :edit-id="editId"
      :initial="form"
      @saved="onParamSaved"
    />
  </div>

  <!-- 系统参数行详情弹窗 -->
  <RowDetailDialog v-model:visible="detailVisible" :title="detailTitle" :row="detailRow" :fields="detailFields" />
</template>

<script setup>
import { ref, reactive, onMounted } from 'vue'
import RowDetailDialog from '../../components/common/RowDetailDialog.vue'
import AdminConfigFormDialog from '../../components/admin/AdminConfigFormDialog.vue'
import FontScalePanel from '../../components/common/FontScalePanel.vue'
import { getSystemInfo, getDatabaseInfo, getIntroduction, getSecurityPolicy, updateSecurityPolicy, listParams, createParam, updateParam, deleteParam, exportDb, openDevConsole, openAppFolder, openDataFolder, clearCache, getDiagInfo, getDiagLogs, exportDiagLog, openDiagFolder, listLoginLogs, exportLoginLogs, getLoginLogRetainDays, setLoginLogRetainDays } from '../../api'
import { dialogAlert, dialogConfirm } from '../../composables/useDialog'
import { refreshAfterWrite } from '../../composables/useGlobalRefresh'
import { useAutoRefresh } from '../../composables/useAutoRefresh'
import { useAppName } from '../../composables/useAppName'

// 超级管理员独立页面：系统配置（系统信息 / 数据库信息 / 系统参数 三块）
const { refreshAppName } = useAppName()

// ===== 登录日志 =====
const logKeyword = ref('')
const logStatus = ref('')
const logType = ref('')
const logDateFrom = ref('')
const logDateTo = ref('')
const logPage = ref(1)
const logSortField = ref('loginTime')
const logSortOrder = ref('desc')
const logs = ref([])
const logTotal = ref(0)
const logTotalPages = ref(1)
const retainDays = ref(90)
const retainSaving = ref(false)

// 角色标签与配色（与用户管理页口径一致）
const ROLE_LABELS = { super_admin: '超级管理员', group_admin: '课题组管理员', mentor: '导师', student: '学生' }
const ROLE_TAG_CLASS = { super_admin: 'tag-blue', group_admin: 'tag-orange', mentor: 'tag-blue', student: 'tag-green' }
function roleLabel(role) {
  return ROLE_LABELS[role] || role || '-'
}
function roleTagClass(role) {
  return ROLE_TAG_CLASS[role] || ''
}
const LOGIN_TYPE_LABELS = { password: '账号密码', scan: '扫码', restore: '免密恢复' }
function loginTypeLabel(type) {
  return LOGIN_TYPE_LABELS[type] || type || '-'
}

// 登录日志详情字段（点击行弹窗展示完整地址/失败原因）
const logDetailFields = [
  { key: 'loginTime', label: '登录时间' },
  { key: 'username', label: '用户名' },
  { key: 'role', label: '角色' },
  { key: 'loginType', label: '登录方式' },
  { key: 'ip', label: 'IP' },
  { key: 'address', label: '地址' },
  { key: 'status', label: '状态' },
  { key: 'failReason', label: '失败原因' }
]

async function loadLoginLogs() {
  const res = await listLoginLogs({
    page: logPage.value,
    keyword: logKeyword.value,
    status: logStatus.value === '' ? undefined : logStatus.value,
    loginType: logType.value || undefined,
    dateFrom: logDateFrom.value || undefined,
    dateTo: logDateTo.value || undefined,
    sortField: logSortField.value,
    sortOrder: logSortOrder.value
  })
  if (res && res.success) {
    logs.value = (res.data && res.data.list) || []
    logTotal.value = (res.data && res.data.total) || 0
    logTotalPages.value = (res.data && res.data.totalPages) || 1
  } else {
    dialogAlert((res && res.message) || '加载登录日志失败')
  }
}
function searchLogs() {
  logPage.value = 1
  loadLoginLogs()
}
function resetLogs() {
  logKeyword.value = ''
  logStatus.value = ''
  logType.value = ''
  logDateFrom.value = ''
  logDateTo.value = ''
  logPage.value = 1
  logSortField.value = 'loginTime'
  logSortOrder.value = 'desc'
  loadLoginLogs()
}
function onLogSort(field, order) {
  logSortField.value = field
  logSortOrder.value = order
  logPage.value = 1
  loadLoginLogs()
}
function openLogDetail(row) {
  const detailRow = {
    ...row,
    role: roleLabel(row.role),
    loginType: loginTypeLabel(row.loginType),
    status: row.status === 1 ? '成功' : '失败'
  }
  openDetail(detailRow, logDetailFields, '登录日志详情')
}

// 读取保留天数配置（缺失时后端兜底 90）
async function loadRetainDays() {
  const res = await getLoginLogRetainDays()
  if (res && res.success) retainDays.value = Number(res.data) || 90
}
async function saveRetainDays() {
  const d = Math.max(1, Math.min(3650, Number(retainDays.value) || 90))
  retainDays.value = d
  retainSaving.value = true
  try {
    const res = await setLoginLogRetainDays(d)
    if (res && res.success) dialogAlert('保留天数已保存，每日自动清理更早记录')
    else dialogAlert((res && res.message) || '保存失败')
  } finally {
    retainSaving.value = false
  }
}

// 导出登录日志 CSV（按当前筛选条件）
async function doExportLogs() {
  const res = await exportLoginLogs({
    keyword: logKeyword.value,
    status: logStatus.value === '' ? undefined : logStatus.value,
    loginType: logType.value || undefined,
    dateFrom: logDateFrom.value || undefined,
    dateTo: logDateTo.value || undefined
  })
  if (res && res.canceled) return
  if (res && res.success) dialogAlert('登录日志已导出')
  else dialogAlert((res && res.message) || '导出失败')
}

// ===== 日志与诊断 =====
const diag = ref({})
const logLevel = ref('all')
const logLines = ref([])

// 诊断概览：运行时长 / 内存 / 日志文件大小（打开面板即拉取）
async function loadDiag() {
  const res = await getDiagInfo()
  if (res && res.success) diag.value = res.data || {}
  loadLogs()
}

// 按级别筛选读取日志：最新 200 行倒序展示
async function loadLogs() {
  const res = await getDiagLogs({ level: logLevel.value, limit: 200 })
  if (res && res.success) {
    logLines.value = (res.data && res.data.lines) || []
  } else {
    dialogAlert((res && res.message) || '读取日志失败')
  }
}

// 导出日志到用户选择的位置
async function doExportLog() {
  const res = await exportDiagLog()
  if (res && res.canceled) return
  if (res && res.success) dialogAlert('日志已导出')
  else dialogAlert((res && res.message) || '导出失败')
}

// 打开日志目录
async function doOpenLogFolder() {
  const res = await openDiagFolder()
  if (!res || !res.success) dialogAlert((res && res.message) || '打开日志目录失败')
}
const info = ref({})
const db = ref({})
const dbExporting = ref(false)

const keyword = ref('')
const page = ref(1)
const sortField = ref('')
const sortOrder = ref('')
const params = ref([])
const total = ref(0)
const totalPages = ref(1)

const showModal = ref(false)
const isEdit = ref(false)
const editId = ref(null)
const form = reactive({ configKey: '', configValue: '', configType: 'string', description: '' })

// ===== 登录与安全 =====
const securityForm = reactive({ maxFailures: 5, lockMinutes: 5, captchaThreshold: 3, rememberDays: 7 })
const securitySaving = ref(false)

async function loadSecurity() {
  try {
    const res = await getSecurityPolicy()
    if (res && res.success && res.data) Object.assign(securityForm, res.data)
  } catch (e) {
    // 读取失败时保留默认值，避免系统配置页整体不可用
  }
}

async function saveSecurity() {
  if (securitySaving.value) return
  const values = {
    maxFailures: Number(securityForm.maxFailures),
    lockMinutes: Number(securityForm.lockMinutes),
    captchaThreshold: Number(securityForm.captchaThreshold),
    rememberDays: Number(securityForm.rememberDays)
  }
  if (values.maxFailures < 3 || values.maxFailures > 20) return dialogAlert('锁定失败次数需在 3–20 之间')
  if (values.lockMinutes < 1 || values.lockMinutes > 60) return dialogAlert('锁定时长需在 1–60 分钟之间')
  if (values.captchaThreshold < 1 || values.captchaThreshold > 10) return dialogAlert('验证码触发次数需在 1–10 之间')
  if (values.rememberDays < 1 || values.rememberDays > 30) return dialogAlert('免密天数需在 1–30 天之间')
  securitySaving.value = true
  try {
    const res = await updateSecurityPolicy(values)
    if (res && res.success) {
      Object.assign(securityForm, res.data || values)
      await refreshAfterWrite('登录安全策略已保存')
    } else {
      dialogAlert((res && res.message) || '保存失败')
    }
  } catch (e) {
    dialogAlert('保存失败，请重试')
  } finally {
    securitySaving.value = false
  }
}

// ===== 管理员联系方式 =====
const contactForm = reactive({ email: '', note: '' })
const contactSaving = ref(false)
let contactEmailId = null
let contactNoteId = null

async function loadContact() {
  try {
    const res = await getIntroduction()
    if (res && res.success && res.data) {
      contactForm.email = res.data.adminContactEmail || ''
      contactForm.note = res.data.adminContactNote || ''
    }
    const paramsRes = await listParams({ page: 1, keyword: 'system.admin_contact' })
    if (paramsRes && paramsRes.success) {
      const list = (paramsRes.data && paramsRes.data.list) || []
      const emailRow = list.find((p) => p.configKey === 'system.admin_contact_email')
      const noteRow = list.find((p) => p.configKey === 'system.admin_contact_note')
      contactEmailId = emailRow ? emailRow.id : null
      contactNoteId = noteRow ? noteRow.id : null
    }
  } catch (e) {
    // 读取失败时保留默认联系方式，保存仍可创建参数
  }
}

async function upsertContactParam(key, value, description, currentId) {
  if (currentId) {
    const res = await updateParam(currentId, { configValue: value })
    return res && res.success ? currentId : null
  }
  const res = await createParam({ configKey: key, configValue: value, configType: 'string', description })
  return res && res.success && res.data ? res.data.id : null
}

async function saveContact() {
  if (contactSaving.value) return
  const email = String(contactForm.email || '').trim()
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return dialogAlert('请输入合法的管理员邮箱')
  contactSaving.value = true
  try {
    const emailId = await upsertContactParam(
      'system.admin_contact_email',
      email,
      '管理员联系邮箱（登录页停用提示、忘记密码、系统简介技术支持共用）',
      contactEmailId
    )
    const noteId = await upsertContactParam(
      'system.admin_contact_note',
      String(contactForm.note || '').trim(),
      '管理员联系说明（如回复时间）',
      contactNoteId
    )
    if (!emailId || !noteId) {
      await loadContact()
      return dialogAlert('联系方式保存失败，请重试')
    }
    contactEmailId = emailId
    contactNoteId = noteId
    await refreshAfterWrite('管理员联系方式已保存')
  } catch (e) {
    dialogAlert('保存失败，请重试')
  } finally {
    contactSaving.value = false
  }
}

// ===== 默认主题（外观） =====
const defaultTheme = ref('system')
const themeSaving = ref(false)
let themeParamId = null

// 读取 system.theme 参数：以参数键精确检索（分页/关键字不影响定位），缺失时回退 system
async function loadDefaultTheme() {
  const res = await listParams({ page: 1, keyword: 'system.theme' })
  if (res && res.success) {
    const found = ((res.data && res.data.list) || []).find((p) => p.configKey === 'system.theme')
    if (found) {
      themeParamId = found.id
      defaultTheme.value = ['light', 'dark', 'system'].includes(found.configValue) ? found.configValue : 'system'
    }
  }
}

// 保存默认主题：参数已存在则编辑，否则新增（复用 system:params-*，超管鉴权已有）
async function saveDefaultTheme() {
  if (themeSaving.value) return
  themeSaving.value = true
  try {
    const value = defaultTheme.value
    let res
    if (themeParamId) {
      res = await updateParam(themeParamId, { configValue: value })
    } else {
      res = await createParam({
        configKey: 'system.theme',
        configValue: value,
        configType: 'string',
        description: '默认主题：light/dark/system（超管可配，无本地偏好的用户首次登录兜底）'
      })
    }
    if (res && res.success) {
      themeParamId = res.data ? res.data.id : themeParamId
      await refreshAfterWrite('默认主题已保存')
      loadParams()
    } else {
      dialogAlert((res && res.message) || '保存失败')
    }
  } finally {
    themeSaving.value = false
  }
}

// ===== 行详情 =====
const detailVisible = ref(false)
const detailRow = ref(null)
const detailFields = ref([])
const detailTitle = ref('')
// 系统参数详情字段：完整参数值在弹窗中查看（表格内单行省略）
const paramDetailFields = [
  { key: 'id', label: 'ID' },
  { key: 'configKey', label: '参数键' },
  { key: 'configValue', label: '参数值' },
  { key: 'configType', label: '类型' },
  { key: 'description', label: '描述' }
]
function openDetail(row, fields, title) {
  detailRow.value = row
  detailFields.value = fields
  detailTitle.value = title
  detailVisible.value = true
}

async function loadInfo() {
  const res = await getSystemInfo()
  if (res && res.success) info.value = res.data || {}
}
async function loadDb() {
  const res = await getDatabaseInfo()
  if (res && res.success) db.value = res.data || {}
}
async function loadParams() {
  const res = await listParams({ page: page.value, keyword: keyword.value, sortField: sortField.value, sortOrder: sortOrder.value })
  if (res && res.success) {
    params.value = (res.data && res.data.list) || []
    total.value = (res.data && res.data.total) || 0
    totalPages.value = (res.data && res.data.totalPages) || 1
  } else {
    dialogAlert((res && res.message) || '加载系统参数失败')
  }
}
function search() {
  page.value = 1
  loadParams()
}
function onSort(field, order) {
  sortField.value = field
  sortOrder.value = order
  page.value = 1
  loadParams()
}
function reset() {
  keyword.value = ''
  page.value = 1
  loadParams()
}

function openCreate() {
  isEdit.value = false
  editId.value = null
  Object.assign(form, { configKey: '', configValue: '', configType: 'string', description: '' })
  showModal.value = true
}
function openEdit(p) {
  isEdit.value = true
  editId.value = p.id
  Object.assign(form, {
    configKey: p.configKey,
    configValue: p.configValue || '',
    configType: p.configType || 'string',
    description: p.description || ''
  })
  showModal.value = true
}

// 保存成功：刷新参数列表并提示；顺带重读品牌信息（修改系统名称后顶栏/登录页即时生效）
async function onParamSaved() {
  await refreshAfterWrite(isEdit.value ? '保存成功' : '新增成功')
  refreshAppName()
  loadParams()
}

async function doDelete(p) {
  const ok = await dialogConfirm(`确定删除系统参数「${p.configKey}」吗？`)
  if (!ok) return
  const res = await deleteParam(p.id)
  if (res && res.success) {
    await refreshAfterWrite('删除成功')
  } else {
    dialogAlert((res && res.message) || '删除失败')
  }
}

async function doExportDb() {
  dbExporting.value = true
  try {
    const res = await exportDb()
    if (res && res.canceled) return
    if (res && res.success) dialogAlert('数据库备份导出成功')
    else dialogAlert((res && res.message) || '导出失败')
  } finally {
    dbExporting.value = false
  }
}

// 程序操作：打开控制台 / 程序目录 / 数据目录
async function doOpenDevConsole() {
  const res = await openDevConsole()
  if (!res || !res.success) dialogAlert((res && res.message) || '打开控制台失败')
}
async function doOpenAppFolder() {
  const res = await openAppFolder()
  if (!res || !res.success) dialogAlert((res && res.message) || '打开程序目录失败')
}
async function doOpenDataFolder() {
  const res = await openDataFolder()
  if (!res || !res.success) dialogAlert((res && res.message) || '打开数据目录失败')
}
// 清除缓存后全局刷新，让新资源生效
async function doClearCache() {
  const res = await clearCache()
  if (res && res.success) {
    await refreshAfterWrite('缓存清除成功')
  } else {
    dialogAlert((res && res.message) || '清除缓存失败')
  }
}

onMounted(() => {
  loadInfo()
  loadDb()
  loadParams()
  loadDefaultTheme()
  loadSecurity()
  loadContact()
  loadDiag()
  loadLoginLogs()
  loadRetainDays()
})
// 数据变动（本页写操作或外部改动）后后台静默重拉参数列表与系统信息
useAutoRefresh(() => {
  loadParams()
  loadInfo()
  loadDb()
})
</script>

<style scoped>
.sec-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 12px 20px;
  margin-top: 12px;
}
.sec-grid .field {
  margin: 0;
}

/* 日志查看区：等宽字体、暗底，错误行标红；高度固定内部滚动 */
.log-box {
  margin-top: 12px;
  height: 320px;
  overflow-y: auto;
  background: var(--bg-muted);
  border: 1px solid var(--border);
  border-radius: var(--radius-sm);
  padding: 8px 10px;
  font-family: var(--font-mono);
  font-size: 12px;
  line-height: 1.7;
}
.log-line {
  display: flex;
  gap: 10px;
  white-space: pre-wrap;
  word-break: break-all;
  color: var(--text-2);
}
.log-no {
  flex-shrink: 0;
  color: var(--text-3);
  user-select: none;
}
.log-text {
  min-width: 0;
}
.log-err {
  color: var(--danger);
}
</style>
