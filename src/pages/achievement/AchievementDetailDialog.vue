<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal lg">
      <div class="modal-hero">
        <div class="hero-main">
          <div class="hero-kicker">成果详情</div>
          <h3 class="hero-title">{{ row.title }}</h3>
          <div class="meta-chips">
            <span class="chip primary">{{ row.typeLabel }}</span>
            <span class="chip" :class="statusChipClass">{{ statusLabel }}</span>
            <span class="chip">学生 · {{ row.user.realName || row.user.username }}</span>
            <span v-if="row.user.userNo" class="chip time">学号 · {{ row.user.userNo }}</span>
          </div>
        </div>
        <button class="modal-close" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div class="progress-card">
          <div class="progress-copy">
            <span class="progress-label">时间进度</span>
            <strong class="progress-value">{{ stagePercent }}</strong>
            <span class="progress-sub">{{ stageDone }} / {{ timeline.length || 0 }} 个节点已确认</span>
          </div>
          <div class="meter"><i :style="{ width: stagePercent }"></i></div>
        </div>

        <div class="section-head"><span>成果信息</span></div>
        <div class="kv-grid">
          <div class="kv-item">
            <div class="k">发表载体</div>
            <div class="v v-strong">{{ row.venue || '—' }}</div>
          </div>
          <div class="kv-item">
            <div class="k">级别</div>
            <div class="v v-strong">{{ row.level || '—' }}</div>
          </div>
          <div class="kv-item">
            <div class="k">发表 / 授权日期</div>
            <div class="v">{{ row.publishDate || '—' }}</div>
          </div>
          <div class="kv-item">
            <div class="k">第一作者</div>
            <div class="v">{{ row.isFirst ? '是' : '否' }}</div>
          </div>
        </div>

        <div class="section-head"><span>作者与归属</span></div>
        <div class="kv-grid">
          <div class="kv-item is-block">
            <div class="k">作者</div>
            <div class="v">{{ row.authors || '—' }}</div>
          </div>
          <div class="kv-item">
            <div class="k">学生</div>
            <div class="v">{{ row.user.realName || row.user.username }}</div>
          </div>
          <div class="kv-item">
            <div class="k">学号</div>
            <div class="v">{{ row.user.userNo || '—' }}</div>
          </div>
        </div>

        <div class="section-head"><span>附件</span></div>
        <div class="attachment-card">
          <div v-if="!attachments.length" class="attach-empty">
            <PaperClipOutlined class="attach-empty-icon" />
            <span>暂无附件</span>
          </div>
          <div v-for="a in attachments" :key="a.id" class="attach-item">
            <PaperClipOutlined class="attach-icon" />
            <span class="attach-name" :title="a.file_name">{{ a.file_name }}</span>
            <span class="attach-size">{{ sizeText(a.file_size) }}</span>
            <button type="button" class="btn btn-sm" @click="onDownload(a)">下载</button>
          </div>
        </div>

        <div class="section-head"><span>成果说明</span></div>
        <div class="desc-card" :class="{ 'is-empty': !row.description }">{{ row.description || '未填写成果说明' }}</div>

        <div v-if="row.rejectReason" class="reject-card">
          <div class="reject-title">退回意见</div>
          <p class="reject-text">{{ row.rejectReason }}</p>
        </div>

        <div class="section-head section-head--split">
          <span>节点记录</span>
          <span class="section-sub">{{ stageDone }} / {{ timeline.length || 0 }} 个节点已确认</span>
        </div>
        <div class="stage-box">
          <div v-if="stageLoading" class="stage-empty">加载中…</div>
          <template v-else>
            <div v-for="(s, i) in timeline" :key="s.nodeKey" class="stage-row" :class="{ 'stage-row--done': s.record && s.record.status === 'confirmed' }">
              <div class="stage-row__main">
                <span class="stage-idx">{{ i + 1 }}</span>
                <span class="stage-name">{{ s.nodeName }}</span>
                <span :class="stageTagClass(s)">{{ stageStatusLabel(s) }}</span>
                <span class="stage-date">{{ s.record ? (s.record.happenDate || '待填写日期') : '' }}</span>
              </div>
              <div v-if="s.record && (s.record.remark || s.record.rejectReason)" class="stage-note">
                <span v-if="s.record.remark">备注：{{ s.record.remark }}</span>
                <span v-if="s.record.rejectReason" style="color: var(--danger)">退回意见：{{ s.record.rejectReason }}</span>
              </div>
              <div v-if="s.record && s.record.reviewedBy" class="stage-meta">审核：导师 · {{ s.record.reviewedAt || '' }}</div>
              <div class="stage-actions">
                <template v-if="mode === 'student' && row.status !== 'confirmed'">
                  <button v-if="!s.record" class="btn btn-sm btn-primary" @click="openRecord(s)">填写</button>
                  <template v-else-if="s.record.status === 'pending'">
                    <button class="btn btn-sm" @click="openRecord(s)">修改</button>
                    <button class="btn btn-sm btn-primary" :disabled="stageActing" @click="submitNode(s)">提交</button>
                  </template>
                  <span v-else-if="s.record.status === 'submitted'" class="stage-hint">待导师确认</span>
                </template>
                <template v-else-if="mode === 'mentor'">
                  <template v-if="s.record && s.record.status === 'submitted'">
                    <button class="btn btn-sm btn-primary" :disabled="stageActing" @click="confirmNode(s)">确认</button>
                    <button class="btn btn-sm" :disabled="stageActing" @click="openNodeReturn(s)">退回</button>
                  </template>
                  <button v-else-if="s.record && s.record.status === 'confirmed'" class="btn btn-sm" :disabled="stageActing" @click="openNodeReturn(s)">退回</button>
                </template>
              </div>
            </div>
            <div v-if="!timeline.length" class="stage-empty">该成果类型暂未配置进度节点</div>
          </template>
        </div>
      </div>
      <div class="modal-foot">
        <button class="btn" @click="close">关闭</button>
        <template v-if="mode === 'mentor'">
          <button class="btn" @click="openCreate">新增成果</button>
          <button v-if="row.status === 'submitted' || row.status === 'confirmed'" class="btn" :disabled="acting" @click="openReturn">退回</button>
          <button v-if="row.status === 'submitted'" class="btn btn-primary" :disabled="acting" @click="confirm">确认</button>
        </template>
        <template v-else-if="mode === 'super-admin'">
          <button class="btn" @click="openCreate">新增成果</button>
          <button class="btn btn-danger" :disabled="acting" @click="remove">删除</button>
        </template>
        <template v-else-if="mode === 'student'">
          <button v-if="row.status !== 'confirmed'" class="btn" @click="openEdit">编辑</button>
          <button v-if="row.status === 'pending'" class="btn btn-primary" :disabled="acting" @click="submit">提交</button>
          <button class="btn btn-danger" :disabled="acting" @click="remove">删除</button>
        </template>
      </div>
    </div>
  </div>

  <!-- 退回意见弹窗 -->
  <div v-if="returnVisible" class="modal-mask" @click.self="returnVisible = false">
    <div class="modal sm">
      <div class="modal-head">
        <h3>退回「{{ row.title }}」</h3>
        <button class="modal-close" @click="returnVisible = false">×</button>
      </div>
      <div class="modal-body">
        <textarea v-model="returnReason" class="textarea" rows="4" placeholder="请填写退回意见（必填）"></textarea>
      </div>
      <div class="modal-foot">
        <button class="btn" @click="returnVisible = false">取消</button>
        <button class="btn btn-primary" :disabled="!returnReason.trim() || acting" @click="doReturn">
          {{ acting ? '退回中…' : '确认退回' }}
        </button>
      </div>
    </div>
  </div>

  <!-- 节点退回意见弹窗 -->
  <div v-if="nodeReturnVisible" class="modal-mask" @click.self="nodeReturnVisible = false">
    <div class="modal sm">
      <div class="modal-head">
        <h3>退回节点「{{ nodeReturnTarget ? nodeReturnTarget.nodeName : '' }}」</h3>
        <button class="modal-close" @click="nodeReturnVisible = false">×</button>
      </div>
      <div class="modal-body">
        <textarea v-model="nodeReturnReason" class="textarea" rows="4" placeholder="请填写退回意见（必填）"></textarea>
      </div>
      <div class="modal-foot">
        <button class="btn" @click="nodeReturnVisible = false">取消</button>
        <button class="btn btn-primary" :disabled="!nodeReturnReason.trim() || stageActing" @click="doNodeReturn">
          {{ stageActing ? '退回中…' : '确认退回' }}
        </button>
      </div>
    </div>
  </div>

  <!-- 编辑 / 代填新增成果弹窗（编辑传 row，新增不传） -->
  <AchievementEditDialog v-model:visible="editVisible" :row="editRow" :user-id="row && row.userId" @save="saveNew" />

  <!-- 节点时间填写弹窗 -->
  <AchievementStageRecordDialog
    v-model:visible="recordVisible"
    :achievement-id="row && row.id"
    :node-key="recordTarget ? recordTarget.nodeKey : ''"
    :node-name="recordTarget ? recordTarget.nodeName : ''"
    :record="recordTarget && recordTarget.record"
    @saved="loadStages"
  />
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { PaperClipOutlined } from '@ant-design/icons-vue'
import AchievementEditDialog from './AchievementEditDialog.vue'
import AchievementStageRecordDialog from './AchievementStageRecordDialog.vue'
import {
  confirmAchievement, returnAchievement, submitAchievement, removeAchievement, saveAchievement,
  listAchievementAttachments, downloadAchievementAttachment,
  getAchievementStageRecords, submitAchievementStageRecord, reviewAchievementStageRecord
} from '../../api'
import { dialogAlert, dialogConfirm } from '../../composables/useDialog'
import { refreshAfterWrite } from '../../composables/useGlobalRefresh'

const STATUS_LABELS = { pending: '待填写', submitted: '已提交待确认', confirmed: '已确认' }

const props = defineProps({
  visible: { type: Boolean, default: false },
  row: { type: Object, default: null },
  mode: { type: String, default: 'student' } // student / mentor / super-admin / group-admin
})
const emit = defineEmits(['update:visible', 'changed'])

const acting = ref(false)
const returnVisible = ref(false)
const returnReason = ref('')
const editVisible = ref(false)
const editRow = ref(null)
const attachments = ref([])

// 时间进度
const timeline = ref([])
const stageLoading = ref(false)
const stageActing = ref(false)
const recordVisible = ref(false)
const recordTarget = ref(null)
const nodeReturnVisible = ref(false)
const nodeReturnTarget = ref(null)
const nodeReturnReason = ref('')

const STAGE_STATUS_LABELS = { pending: '已填写待提交', submitted: '待导师确认', confirmed: '已确认' }
function stageStatusLabel(s) {
  if (!s.record) return '待填写'
  return STAGE_STATUS_LABELS[s.record.status] || s.record.status
}
function stageTagClass(s) {
  if (!s.record) return 'tag-off'
  return s.record.status === 'confirmed' ? 'tag-ok' : s.record.status === 'submitted' ? 'tag-warn' : 'tag-off'
}

async function loadStages() {
  if (!props.row || !props.row.id) return
  stageLoading.value = true
  try {
    const res = await getAchievementStageRecords(props.row.id)
    if (res && res.success) {
      timeline.value = (res.data && res.data.timeline) || []
    } else {
      dialogAlert((res && res.message) || '加载时间进度失败')
    }
  } finally {
    stageLoading.value = false
  }
}

function openRecord(s) {
  recordTarget.value = s
  recordVisible.value = true
}
async function submitNode(s) {
  const ok = await dialogConfirm(`提交节点「${s.nodeName}」的时间？提交后需导师确认`)
  if (!ok || !s.record) return
  stageActing.value = true
  try {
    const res = await submitAchievementStageRecord(s.record.id)
    if (res && res.success) {
      await refreshAfterWrite('节点已提交，待导师确认')
      loadStages()
      emit('changed')
    } else {
      dialogAlert((res && res.message) || '提交失败')
    }
  } finally {
    stageActing.value = false
  }
}
async function confirmNode(s) {
  const ok = await dialogConfirm(`确认节点「${s.nodeName}」？确认后该节点不可再修改`)
  if (!ok || !s.record) return
  stageActing.value = true
  try {
    const res = await reviewAchievementStageRecord({ recordId: s.record.id, action: 'confirm' })
    if (res && res.success) {
      await refreshAfterWrite('节点已确认')
      loadStages()
      emit('changed')
    } else {
      dialogAlert((res && res.message) || '操作失败')
    }
  } finally {
    stageActing.value = false
  }
}
function openNodeReturn(s) {
  nodeReturnTarget.value = s
  nodeReturnReason.value = ''
  nodeReturnVisible.value = true
}
async function doNodeReturn() {
  const s = nodeReturnTarget.value
  if (!s || !s.record) return
  stageActing.value = true
  try {
    const res = await reviewAchievementStageRecord({
      recordId: s.record.id,
      action: 'return',
      reason: nodeReturnReason.value.trim()
    })
    if (res && res.success) {
      nodeReturnVisible.value = false
      await refreshAfterWrite('节点已退回')
      loadStages()
      emit('changed')
    } else {
      dialogAlert((res && res.message) || '操作失败')
    }
  } finally {
    stageActing.value = false
  }
}

function sizeText(bytes) {
  const b = Number(bytes) || 0
  if (b >= 1024 * 1024) return (b / 1024 / 1024).toFixed(1) + 'MB'
  if (b >= 1024) return (b / 1024).toFixed(1) + 'KB'
  return b + 'B'
}

async function loadAttachments(achievementId) {
  try {
    const res = await listAchievementAttachments(achievementId)
    if (res && res.success) {
      attachments.value = (res.data && res.data.list) || []
    }
  } catch (e) {
    // 附件加载失败不打断详情展示
  }
}

async function onDownload(a) {
  try {
    const res = await downloadAchievementAttachment(a.id)
    if (res && res.success) {
      dialogAlert(`附件已保存：${a.file_name}`)
    } else if (!(res && res.canceled)) {
      dialogAlert((res && res.message) || '下载失败，请重试')
    }
  } catch (e) {
    dialogAlert('下载失败，请重试')
  }
}

const statusLabel = computed(() => STATUS_LABELS[props.row && props.row.status] || (props.row && props.row.status) || '')
// 状态芯片与进度条均由已有字段派生，只用于展示
const STATUS_CHIP = { pending: '', submitted: 'warning', confirmed: 'success' }
const statusChipClass = computed(() => STATUS_CHIP[props.row && props.row.status] || '')
const stageDone = computed(() => timeline.value.filter((s) => s.record && s.record.status === 'confirmed').length)
const stagePercent = computed(() => {
  const total = timeline.value.length
  if (!total) return '0%'
  return `${Math.round((stageDone.value / total) * 100)}%`
})

watch(
  () => props.visible,
  (v) => {
    if (v) {
      returnVisible.value = false
      editVisible.value = false
      attachments.value = []
      nodeReturnVisible.value = false
      timeline.value = []
      if (props.row && props.row.id) {
        loadAttachments(props.row.id)
        loadStages()
      }
    }
  }
)

function close() {
  emit('update:visible', false)
}

async function confirm() {
  const ok = await dialogConfirm(`确认成果「${props.row.title}」？`)
  if (!ok) return
  acting.value = true
  try {
    const res = await confirmAchievement(props.row.id)
    if (res && res.success) {
      await refreshAfterWrite('已确认')
      close()
      emit('changed')
    } else {
      dialogAlert((res && res.message) || '操作失败')
    }
  } finally {
    acting.value = false
  }
}

function openReturn() {
  returnReason.value = ''
  returnVisible.value = true
}
async function doReturn() {
  acting.value = true
  try {
    const res = await returnAchievement(props.row.id, returnReason.value.trim())
    if (res && res.success) {
      returnVisible.value = false
      await refreshAfterWrite('已退回')
      close()
      emit('changed')
    } else {
      dialogAlert((res && res.message) || '操作失败')
    }
  } finally {
    acting.value = false
  }
}

function openCreate() {
  editRow.value = null
  editVisible.value = true
}
async function saveNew(payload) {
  const res = await saveAchievement(payload)
  if (res && res.success) {
    editVisible.value = false
    await refreshAfterWrite('已保存')
    close()
    emit('changed')
  } else {
    dialogAlert((res && res.message) || '保存失败')
  }
}

function openEdit() {
  editRow.value = props.row
  editVisible.value = true
}
async function submit() {
  const ok = await dialogConfirm(`确认提交「${props.row.title}」？提交后需导师确认`)
  if (!ok) return
  acting.value = true
  try {
    const res = await submitAchievement(props.row.id)
    if (res && res.success) {
      await refreshAfterWrite('已提交，待导师确认')
      close()
      emit('changed')
    } else {
      dialogAlert((res && res.message) || '提交失败')
    }
  } finally {
    acting.value = false
  }
}

async function remove() {
  const ok = await dialogConfirm(`确认删除「${props.row.title}」？`)
  if (!ok) return
  acting.value = true
  try {
    const res = await removeAchievement(props.row.id)
    if (res && res.success) {
      await refreshAfterWrite('已删除')
      close()
      emit('changed')
    } else {
      dialogAlert((res && res.message) || '删除失败')
    }
  } finally {
    acting.value = false
  }
}
</script>

<style scoped>
.textarea {
  width: 100%;
  min-height: 90px;
  padding: 8px 10px;
  border: 1px solid var(--border, #e5e7eb);
  border-radius: var(--radius-sm, 6px);
  font-size: 14px;
  font-family: inherit;
  color: var(--text, #111827);
  resize: vertical;
  outline: none;
  box-sizing: border-box;
}
.progress-card {
  padding: 14px 16px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  background: var(--bg-muted);
}
.progress-copy {
  display: flex;
  align-items: baseline;
  gap: 9px;
  margin-bottom: 8px;
}
.progress-label {
  font-size: 12.5px;
  color: var(--text-2);
}
.progress-value {
  font-size: 18px;
  font-weight: 600;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.progress-sub {
  margin-left: auto;
  font-size: 12px;
  color: var(--text-3);
}
.kv-item .k {
  margin-bottom: 6px;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--text-2);
}
.kv-item .v {
  font-size: 14px;
  font-weight: 500;
  color: var(--text);
}
.kv-item .v.v-strong {
  font-size: 15px;
  font-weight: 600;
}
.attachment-card {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
  border: 1px dashed var(--border-strong);
  border-radius: var(--radius-lg);
  background: var(--bg-muted);
}
.attach-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 12px 0;
  font-size: 13px;
  color: var(--text-2);
}
.attach-empty-icon {
  font-size: 18px;
  color: var(--text-3);
}
.attach-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 4px 0;
  font-size: 13px;
}
.attach-icon {
  color: var(--primary);
}
.attach-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--text);
}
.attach-size {
  color: var(--text-3);
}
.desc-card {
  padding: 14px 16px;
  border: 1px solid var(--border-light);
  border-radius: var(--radius-lg);
  background: var(--bg-card);
  font-size: 14px;
  line-height: 1.8;
  color: var(--text);
  white-space: pre-wrap;
  word-break: break-word;
}
.desc-card.is-empty {
  color: var(--text-3);
}
.reject-card {
  margin-top: 14px;
  padding: 12px 14px;
  border: 1px solid color-mix(in srgb, var(--danger) 24%, var(--border-light));
  border-radius: var(--radius-lg);
  background: var(--danger-soft);
}
.reject-title {
  margin-bottom: 4px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--danger);
}
.reject-text {
  margin: 0;
  font-size: 13.5px;
  line-height: 1.7;
  color: var(--danger);
  white-space: pre-wrap;
}
.section-head--split .section-sub {
  font-size: 12px;
  font-weight: 400;
  color: var(--text-3);
}
.stage-box {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.stage-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 10px 12px;
  border: 1px solid var(--border-light);
  border-left: 3px solid var(--border-strong);
  border-radius: var(--radius-md);
  background: var(--bg-card);
}
.stage-row--done { border-left-color: var(--success); }
.stage-row__main { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.stage-idx {
  width: 20px; height: 20px; line-height: 20px; text-align: center;
  font-size: 11px; color: var(--text-2);
  background: var(--bg-muted); border-radius: 50%;
}
.stage-name { font-size: 13.5px; font-weight: 600; color: var(--text); }
.stage-date { font-size: 12px; color: var(--text-2); }
.stage-note { font-size: 12px; color: var(--text-2); display: flex; gap: 12px; flex-wrap: wrap; padding-left: 28px; }
.stage-meta { font-size: 11px; color: var(--text-3); padding-left: 28px; }
.stage-actions { margin-left: auto; display: flex; gap: 6px; align-items: center; }
.stage-hint { font-size: 12px; color: var(--warning); }
.stage-empty { font-size: 12.5px; color: var(--text-3); padding: 8px 0; }
.tag-ok { background: var(--success-soft); color: var(--success); font-size: 12px; padding: 1px 8px; border-radius: 10px; }
.tag-warn { background: var(--warning-soft); color: var(--warning); font-size: 12px; padding: 1px 8px; border-radius: 10px; }
.tag-off { background: var(--gray-soft); color: var(--text-3); font-size: 12px; padding: 1px 8px; border-radius: 10px; }
.btn-danger { color: var(--danger); border-color: #fecaca; }
</style>
