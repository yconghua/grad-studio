<template>
  <div class="page">
    <div class="page-head">
      <div>
        <h2 class="page-title">{{ title }}</h2>
        <p class="page-sub">{{ subtitle }}</p>
      </div>
      <div v-if="user" class="page-actions">
        <button type="button" class="btn" @click="editVisible = true">修改资料</button>
        <button type="button" class="btn" @click="pwdVisible = true">修改密码</button>
      </div>
    </div>

    <div class="panel" v-if="!user">
      <div class="empty">加载中…</div>
    </div>

    <template v-else>
      <div class="panel profile-hero">
        <div class="profile-hero__avatar">
          <img v-if="user.avatar" :src="avatarUrl(user.avatar)" alt="头像" />
          <span v-else>{{ avatarInitial }}</span>
        </div>
        <div class="profile-hero__main">
          <div class="profile-hero__line">
            <h3 class="profile-hero__name">{{ user.realName || user.username }}</h3>
            <span class="role-badge" :class="roleClass">{{ roleText(user.role) }}</span>
            <span v-if="user.mustChangePassword" class="pwd-flag">待修改初始密码</span>
          </div>
          <div class="profile-hero__meta">
            <span>{{ user.username }}</span>
            <template v-if="user.userNo">
              <i class="meta-sep"></i>
              <span>{{ userNoLabel }} {{ user.userNo }}</span>
            </template>
          </div>
          <div v-if="user.groupId || user.mentorId" class="profile-hero__tags">
            <span v-if="user.groupName || user.groupId" class="hero-tag">{{ user.groupName || ('课题组 #' + user.groupId) }}</span>
            <span v-if="user.mentorId" class="hero-tag">导师 {{ mentorLabel }}</span>
          </div>
        </div>
        <div v-if="academicSpan !== '-'" class="profile-hero__aside">
          <span class="hero-aside__label">学业周期</span>
          <b class="hero-aside__value">{{ academicSpan }}</b>
        </div>
      </div>

      <div class="profile-grid">
        <section class="panel profile-card">
          <div class="profile-card__head">
            <h3>账号信息</h3>
            <span class="card-hint">由管理员维护</span>
          </div>
          <div class="profile-fields">
            <div class="profile-field">
              <span class="field-label">用户名</span>
              <span class="field-value">{{ user.username || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">角色</span>
              <span class="field-value">{{ roleText(user.role) || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">{{ userNoLabel }}</span>
              <span class="field-value">{{ user.userNo || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">所属课题组</span>
              <span class="field-value">{{ user.groupName || (user.groupId ? ('课题组 #' + user.groupId) : '-') }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">导师</span>
              <span class="field-value">{{ mentorLabel }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">备注</span>
              <span class="field-value">{{ user.remark || '-' }}</span>
            </div>
          </div>
        </section>

        <section class="panel profile-card">
          <div class="profile-card__head">
            <h3>基本资料</h3>
            <span class="card-hint">可通过「修改资料」更新</span>
          </div>
          <div class="profile-fields">
            <div class="profile-field">
              <span class="field-label">真实姓名</span>
              <span class="field-value">{{ user.realName || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">性别</span>
              <span class="field-value">{{ genderText }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">手机号</span>
              <span class="field-value">{{ user.phone || '-' }}</span>
            </div>
            <div class="profile-field is-wide">
              <span class="field-label">邮箱</span>
              <span class="field-value">{{ user.email || '-' }}</span>
            </div>
          </div>
        </section>

        <section class="panel profile-card is-wide">
          <div class="profile-card__head">
            <h3>学业资料</h3>
            <span class="card-hint">学生阶段信息，可随时补充</span>
          </div>
          <div class="profile-fields is-compact">
            <div class="profile-field">
              <span class="field-label">学历</span>
              <span class="field-value">{{ user.education || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">学位</span>
              <span class="field-value">{{ user.degree || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">日制</span>
              <span class="field-value">{{ user.studyType || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">年级</span>
              <span class="field-value">{{ user.gradeYear || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">专业</span>
              <span class="field-value">{{ user.major || '-' }}</span>
            </div>
            <div class="profile-field is-wide">
              <span class="field-label">研究方向</span>
              <span class="field-value">{{ user.researchField || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">入学年份</span>
              <span class="field-value">{{ user.enrollYear || '-' }}</span>
            </div>
            <div class="profile-field">
              <span class="field-label">毕业年份</span>
              <span class="field-value">{{ user.graduateYear || '-' }}</span>
            </div>
          </div>
        </section>

        <section class="panel profile-card is-wide">
          <div class="profile-card__head">
            <h3>安全设置</h3>
            <span class="card-hint">建议定期更换密码</span>
          </div>
          <div class="security-row">
            <div class="security-main">
              <span class="security-dot" :class="{ 'is-warn': user.mustChangePassword }"></span>
              <div>
                <b>登录密码</b>
                <p>{{ user.mustChangePassword ? '当前仍为初始密码，建议立即修改' : '已设置，账号可正常登录' }}</p>
              </div>
            </div>
            <span class="security-pill" :class="{ 'is-warn': user.mustChangePassword }">
              {{ user.mustChangePassword ? '待修改' : '已设置' }}
            </span>
          </div>
        </section>
      </div>
    </template>

    <ProfileEditDialog v-model:open="editVisible" :user="user" @saved="onProfileSaved" />
    <PasswordChangeDialog v-model:open="pwdVisible" :username="(user && user.username) || ''" @changed="onPasswordChanged" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import ProfileEditDialog from './ProfileEditDialog.vue'
import PasswordChangeDialog from './PasswordChangeDialog.vue'
import { getCurrentUser } from '../../api'
import { dialogAlert } from '../../composables/useDialog'
import { refreshAfterWrite } from '../../composables/useGlobalRefresh'
import { useAutoRefresh } from '../../composables/useAutoRefresh'
import { useSession } from '../../composables/useSession'
import { roleText } from '../../utils/labels'
import { avatarUrl } from '../../utils/avatar'

// 个人资料页（各角色复用）：整页只读展示，修改入口统一为两个弹窗
//   - 「修改资料」：基本资料 + 学业资料（ProfileEditDialog）
//   - 「修改密码」：原密码校验 + 强度校验（PasswordChangeDialog，成功后强制重登）
defineProps({
  title: { type: String, default: '个人资料' },
  subtitle: { type: String, default: '' }
})

const { setSession, clearSession } = useSession()
const router = useRouter()

const user = ref(null)
const editVisible = ref(false)
const pwdVisible = ref(false)

// 导师展示：优先「姓名（账号）」，无姓名时显示账号，兜底导师 #id
const mentorLabel = computed(() => {
  if (!user.value || !user.value.mentorId) return '-'
  const name = user.value.mentorRealName
  const acc = user.value.mentorUsername
  if (name) return `${name}（${acc || ''}）`
  return acc || ('导师 #' + user.value.mentorId)
})
// 学号/工号标签随角色：学生=学号，导师/管理员=工号
const userNoLabel = computed(() => (user.value && user.value.role === 'student' ? '学号' : '工号'))
const GENDER_TEXT = { 0: '未知', 1: '男', 2: '女' }
const genderText = computed(() => {
  if (!user.value) return '-'
  const g = Number(user.value.gender) || 0
  return GENDER_TEXT[g] || '未知'
})

const avatarInitial = computed(() => {
  const name = (user.value && (user.value.realName || user.value.username)) || ''
  return name.trim().slice(0, 1).toUpperCase() || '?'
})

const ROLE_CLASS = {
  student: 'role-student',
  mentor: 'role-mentor',
  group_admin: 'role-group',
  super_admin: 'role-super'
}
const roleClass = computed(() => {
  const role = user.value && user.value.role
  return ROLE_CLASS[role] || 'role-default'
})

const academicSpan = computed(() => {
  if (!user.value) return '-'
  const enroll = user.value.enrollYear
  const graduate = user.value.graduateYear
  if (enroll && graduate) return `${enroll} – ${graduate}`
  if (enroll) return `${enroll} 入学`
  if (graduate) return `${graduate} 毕业`
  return '-'
})

async function load() {
  const res = await getCurrentUser()
  if (!res || !res.success) {
    dialogAlert((res && res.message) || '加载个人资料失败')
    return
  }
  user.value = res.data
}

// 资料保存成功：后端返回完整最新资料，回填页面 + 同步本地会话 + 全局刷新
async function onProfileSaved(dto) {
  if (!dto) {
    load()
    return
  }
  user.value = dto
  setSession(dto)
  await refreshAfterWrite('保存成功')
}

// 密码修改成功：清除本地会话并回登录页，强制用新密码重新登录
function onPasswordChanged() {
  clearSession()
  router.replace('/login')
  dialogAlert('密码已修改，请使用新密码重新登录')
}

onMounted(load)
// 数据变动（本页写操作或外部改动）后后台静默重拉，保持资料最新
useAutoRefresh(load)
</script>

<style scoped>
.page-head {
  gap: 12px;
  flex-wrap: wrap;
}
.page-actions {
  display: flex;
  align-items: center;
  gap: 8px;
}
.profile-hero {
  position: relative;
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 22px 24px;
  margin-bottom: 16px;
  overflow: hidden;
  background: linear-gradient(135deg, var(--primary-softer), var(--bg-card) 58%);
}
.profile-hero::after {
  content: '';
  position: absolute;
  right: -70px;
  top: -110px;
  width: 260px;
  height: 260px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--primary-soft), transparent 68%);
  pointer-events: none;
}
.profile-hero__avatar {
  position: relative;
  z-index: 1;
  width: 76px;
  height: 76px;
  flex-shrink: 0;
  border-radius: 22px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(135deg, var(--primary), var(--role-mentor));
  color: var(--on-accent);
  font-size: 30px;
  font-weight: 600;
  box-shadow: 0 8px 20px -8px var(--primary-glow);
}
.profile-hero__avatar img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.profile-hero__main {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
}
.profile-hero__line {
  display: flex;
  align-items: center;
  gap: 9px;
  flex-wrap: wrap;
}
.profile-hero__name {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.3;
  color: var(--text);
  word-break: break-word;
}
.role-badge {
  --role-color: var(--text-3);
  padding: 2px 9px;
  border-radius: var(--radius-full);
  border: 1px solid color-mix(in srgb, var(--role-color) 24%, transparent);
  background: color-mix(in srgb, var(--role-color) 11%, var(--bg-card));
  color: var(--role-color);
  font-size: 11.5px;
  font-weight: 500;
  line-height: 1.6;
}
.role-student { --role-color: var(--role-student); }
.role-mentor { --role-color: var(--role-mentor); }
.role-group { --role-color: var(--role-group); }
.role-super { --role-color: var(--role-super); }
.pwd-flag {
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: var(--warning-soft);
  color: var(--warning);
  font-size: 11.5px;
}
.profile-hero__meta {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-wrap: wrap;
  margin-top: 4px;
  font-size: 12.5px;
  color: var(--text-3);
}
.meta-sep {
  width: 1px;
  height: 10px;
  background: var(--border-strong);
}
.profile-hero__tags {
  display: flex;
  gap: 7px;
  flex-wrap: wrap;
  margin-top: 9px;
}
.hero-tag {
  padding: 3px 9px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-light);
  background: color-mix(in srgb, var(--bg-card) 82%, transparent);
  color: var(--text-2);
  font-size: 12px;
}
.profile-hero__aside {
  position: relative;
  z-index: 1;
  flex-shrink: 0;
  padding-left: 20px;
  border-left: 1px solid var(--border-light);
  text-align: right;
}
.hero-aside__label {
  display: block;
  margin-bottom: 3px;
  font-size: 11.5px;
  color: var(--text-3);
}
.hero-aside__value {
  font-size: 15px;
  font-weight: 600;
  color: var(--text);
  font-variant-numeric: tabular-nums;
}
.profile-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: stretch;
}
.profile-card {
  margin-bottom: 0;
  padding: 17px 19px 18px;
}
.profile-card.is-wide {
  grid-column: 1 / -1;
}
.profile-card__head {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
  padding-bottom: 10px;
  border-bottom: 1px solid var(--border-light);
}
.profile-card__head h3 {
  margin: 0;
  font-size: 14.5px;
  font-weight: 600;
  color: var(--text);
}
.card-hint {
  margin-left: auto;
  font-size: 11.5px;
  color: var(--text-3);
  white-space: nowrap;
}
.profile-fields {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px 18px;
}
.profile-fields.is-compact {
  grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  gap: 14px 22px;
}
.profile-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}
.profile-field.is-wide {
  grid-column: 1 / -1;
}
.field-label {
  font-size: 11.5px;
  line-height: 1.5;
  color: var(--text-3);
}
.field-value {
  font-size: 13.5px;
  font-weight: 500;
  line-height: 1.65;
  color: var(--text);
  word-break: break-word;
}
.security-row {
  display: flex;
  align-items: center;
  gap: 14px;
  flex-wrap: wrap;
}
.security-main {
  display: flex;
  align-items: center;
  gap: 11px;
  flex: 1;
  min-width: 0;
}
.security-dot {
  width: 9px;
  height: 9px;
  flex-shrink: 0;
  border-radius: 50%;
  background: var(--success);
  box-shadow: 0 0 0 4px var(--success-soft);
}
.security-dot.is-warn {
  background: var(--warning);
  box-shadow: 0 0 0 4px var(--warning-soft);
}
.security-main b {
  display: block;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--text);
}
.security-main p {
  margin: 3px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--text-3);
}
.security-pill {
  padding: 3px 10px;
  border-radius: var(--radius-full);
  background: var(--success-soft);
  color: var(--success);
  font-size: 12px;
  font-weight: 500;
  white-space: nowrap;
}
.security-pill.is-warn {
  background: var(--warning-soft);
  color: var(--warning);
}

@media (max-width: 1000px) {
  .profile-grid {
    grid-template-columns: minmax(0, 1fr);
  }
  .profile-card.is-wide {
    grid-column: auto;
  }
}

@media (max-width: 760px) {
  .profile-hero {
    flex-wrap: wrap;
    padding: 18px;
  }
  .profile-hero__aside {
    width: 100%;
    margin-left: 0;
    padding: 12px 0 0;
    border-left: none;
    border-top: 1px solid var(--border-light);
    display: flex;
    align-items: baseline;
    gap: 8px;
    text-align: left;
  }
  .profile-fields,
  .profile-fields.is-compact {
    grid-template-columns: minmax(0, 1fr);
  }
  .profile-field.is-wide {
    grid-column: auto;
  }
  .card-hint {
    display: none;
  }
}
</style>
