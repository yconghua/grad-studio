<template>
  <div v-if="visible" class="modal-mask" @click.self="close">
    <div class="modal intro-edit-dialog">
      <div class="modal-head">
        <h3>编辑系统简介</h3>
        <button type="button" class="modal-close" @click="close">×</button>
      </div>
      <div class="modal-body">
        <div class="field">
          <label>系统定位</label>
          <textarea v-model="form.positioning" rows="3" maxlength="500" placeholder="一句话说明系统面向谁、解决什么问题"></textarea>
        </div>

        <div class="edit-section">
          <div class="section-head">
            <span>核心功能</span>
            <button type="button" class="btn btn-sm" @click="addFeature">添加功能</button>
          </div>
          <div v-for="(item, idx) in form.features" :key="`f-${idx}`" class="edit-row">
            <input v-model.trim="item.title" class="input row-title" maxlength="30" placeholder="功能名称" />
            <input v-model.trim="item.desc" class="input" maxlength="120" placeholder="功能说明" />
            <button type="button" class="row-del" @click="removeFeature(idx)">删除</button>
          </div>
          <p v-if="!form.features.length" class="empty-line">至少保留一项核心功能</p>
        </div>

        <div class="edit-section">
          <div class="section-head">
            <span>角色与权限</span>
            <button type="button" class="btn btn-sm" @click="addRole">添加角色</button>
          </div>
          <div v-for="(item, idx) in form.roles" :key="`r-${idx}`" class="edit-row">
            <input v-model.trim="item.role" class="input row-title" maxlength="20" placeholder="角色名称" />
            <input v-model.trim="item.scope" class="input" maxlength="120" placeholder="主要职责" />
            <button type="button" class="row-del" @click="removeRole(idx)">删除</button>
          </div>
          <p v-if="!form.roles.length" class="empty-line">至少保留一项角色说明</p>
        </div>

        <div class="field">
          <label>使用提示</label>
          <textarea v-model="form.tipsText" rows="5" placeholder="每行一条提示"></textarea>
          <p class="hint">每行一条，保存时自动去除空行。</p>
        </div>

        <div class="edit-section">
          <div class="section-head"><span>技术支持</span></div>
          <div class="field">
            <label>管理员邮箱</label>
            <input v-model.trim="form.support.email" class="input" maxlength="100" placeholder="例如 admin@example.com" />
          </div>
          <div class="field">
            <label>联系说明</label>
            <input v-model.trim="form.support.note" class="input" maxlength="100" placeholder="例如 工作日 9:00–18:00 回复" />
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn" @click="close">取消</button>
        <button type="button" class="btn btn-primary" :disabled="saving" @click="save">{{ saving ? '保存中…' : '保存' }}</button>
      </div>
    </div>
  </div>
</template>

<script setup>
import { reactive, ref, watch } from 'vue'
import { listParams, createParam, updateParam } from '../../api'
import { dialogAlert } from '../../composables/useDialog'
import { refreshAfterWrite } from '../../composables/useGlobalRefresh'

const props = defineProps({
  visible: { type: Boolean, default: false },
  sections: { type: Object, default: () => ({}) }
})
const emit = defineEmits(['update:visible', 'saved'])

const INTRO_KEY = 'system.intro_sections'
const saving = ref(false)
let paramId = null

const form = reactive({
  positioning: '',
  features: [],
  roles: [],
  tipsText: '',
  support: { email: '', note: '' }
})

function resetForm() {
  const src = props.sections || {}
  form.positioning = src.positioning || ''
  form.features = Array.isArray(src.features) ? src.features.map((i) => ({ title: i.title || '', desc: i.desc || '' })) : []
  form.roles = Array.isArray(src.roles) ? src.roles.map((i) => ({ role: i.role || '', scope: i.scope || '' })) : []
  form.tipsText = Array.isArray(src.tips) ? src.tips.join('\n') : ''
  form.support = { email: (src.support && src.support.email) || '', note: (src.support && src.support.note) || '' }
}

async function loadParamId() {
  const res = await listParams({ page: 1, keyword: INTRO_KEY })
  if (res && res.success) {
    const found = ((res.data && res.data.list) || []).find((p) => p.configKey === INTRO_KEY)
    paramId = found ? found.id : null
  }
}

function addFeature() {
  form.features.push({ title: '', desc: '' })
}
function removeFeature(idx) {
  form.features.splice(idx, 1)
}
function addRole() {
  form.roles.push({ role: '', scope: '' })
}
function removeRole(idx) {
  form.roles.splice(idx, 1)
}

function close() {
  emit('update:visible', false)
}

function buildPayload() {
  return {
    positioning: String(form.positioning || '').trim(),
    features: form.features.map((i) => ({ title: String(i.title || '').trim(), desc: String(i.desc || '').trim() })).filter((i) => i.title),
    roles: form.roles.map((i) => ({ role: String(i.role || '').trim(), scope: String(i.scope || '').trim() })).filter((i) => i.role),
    tips: form.tipsText.split('\n').map((t) => t.trim()).filter(Boolean),
    support: { email: String(form.support.email || '').trim(), note: String(form.support.note || '').trim() }
  }
}

async function save() {
  if (saving.value) return
  const payload = buildPayload()
  if (!payload.positioning) return dialogAlert('请输入系统定位')
  if (!payload.features.length) return dialogAlert('至少保留一项核心功能')
  if (!payload.roles.length) return dialogAlert('至少保留一项角色说明')
  if (payload.support.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.support.email)) {
    return dialogAlert('请输入合法的管理员邮箱')
  }
  saving.value = true
  try {
    if (paramId == null) await loadParamId()
    const value = JSON.stringify(payload)
    let res
    if (paramId) {
      res = await updateParam(paramId, { configValue: value, configType: 'json' })
    } else {
      res = await createParam({
        configKey: INTRO_KEY,
        configValue: value,
        configType: 'json',
        description: '系统简介结构化内容（定位 / 功能 / 角色 / 提示 / 支持）'
      })
    }
    if (!res || !res.success) return dialogAlert((res && res.message) || '保存失败')
    paramId = res.data ? res.data.id : paramId
    await refreshAfterWrite('系统简介已更新')
    emit('saved')
    close()
  } finally {
    saving.value = false
  }
}

watch(
  () => props.visible,
  (v) => {
    if (v) {
      resetForm()
      loadParamId()
    }
  }
)
</script>

<style scoped>
.intro-edit-dialog {
  width: min(94vw, 860px);
}
.modal-body {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.edit-section {
  border-top: 1px solid var(--border-light);
  padding-top: 12px;
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
  font-size: 13px;
  font-weight: 600;
  color: var(--text);
}
.edit-row {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}
.edit-row .row-title {
  flex: none;
  width: 150px;
}
.edit-row .input {
  width: auto;
  flex: 1;
  min-width: 0;
}
.row-del {
  flex: none;
  padding: 0;
  border: none;
  background: none;
  color: var(--danger);
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
}
.row-del:hover {
  text-decoration: underline;
}
.empty-line {
  margin: 0;
  font-size: 12px;
  color: var(--muted);
}
</style>
