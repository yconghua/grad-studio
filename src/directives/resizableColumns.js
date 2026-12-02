/**
 * v-resizable-columns 通用指令：表头拖动调整列宽。
 *
 * 用法：
 *   <table v-resizable-columns class="tbl">...</table>
 *   可选配置：v-resizable-columns="{ min: 48, minByIndex: { 10: 184 }, shareKey: 'task-overview' }"
 *     - min: 全局最小列宽（默认 48）
 *     - minByIndex: 按列索引指定最小列宽（操作列、复选框列等）
 *     - shareKey: 同 key 的多张表格共享同一套列宽比例
 *
 * 列宽模型：
 *   - 每列宽度以占容器宽度的比例保存，渲染时按容器当前宽度换算成像素；
 *   - 拖动第 i 列时，增量从相邻列扣除（先右后左），各列扣到 min 即停，
 *     总宽恒等于容器宽度，表格不会撑出横向滚动条；
 *   - min 只参与计算，不写成 th 的 min-width，fixed 布局下内容超长省略号截断；
 *   - 初始宽度按表头与行内容估算后归一化到容器宽度；行数据异步渲染后只重测操作列；
 *   - 比例持久化到 localStorage（v2 格式），窗口尺寸变化时按比例重算。
 */

// 估算文本渲染宽度：中文/全角按 14px，ASCII/半角按 7px（12px 字号下约值）
function textWidth(str) {
  let w = 0
  for (const ch of String(str || '')) {
    w += ch.charCodeAt(0) > 255 ? 14 : 7
  }
  return w
}

// 单元格内可见文本：剔除按钮/输入框/链接等控件的文字，避免与控件宽度重复计数
function visibleTextOfCell(td) {
  const clone = td.cloneNode(true)
  clone.querySelectorAll('button, input, select, a, i, svg').forEach((n) => n.remove())
  return (clone.textContent || '').replace(/\s+/g, ' ').trim()
}

// 单元格内容宽度：文本取最宽行，控件按数量折算，二者取较大值
function cellContentWidth(td) {
  let cw = 0
  const btns = td.querySelectorAll('button')
  if (btns.length) cw += btns.length * 48 + (btns.length - 1) * 6
  const fields = td.querySelectorAll('input:not([type="checkbox"]):not([type="radio"]), select')
  if (fields.length) cw += fields.length * 110
  const checks = td.querySelectorAll('input[type="checkbox"], input[type="radio"]')
  if (checks.length) cw += checks.length * 26
  const lines = visibleTextOfCell(td).split('\n')
  const tw = lines.reduce((m, l) => Math.max(m, textWidth(l)), 0)
  return Math.max(cw, tw)
}

// 单列初始宽度：表头与各行内容取最大（内容不超过 limits[i] 上限），附加 padding/边框余量
function estimateColumnWidth(th, tds, limits) {
  let w = textWidth((th.textContent || '').trim())
  for (let i = 0; i < tds.length; i++) {
    let cw = cellContentWidth(tds[i])
    if (limits[i] != null) cw = Math.min(cw, limits[i])
    w = Math.max(w, cw)
  }
  return Math.max(60, w + 34)
}

// 读取单元格内容宽度上限（.ellipsis 等 max-width，内联或类样式取生效值），
// 随后用 !important 释放 max-width：列宽估算按上限收敛，渲染内容随列宽显示
function readLimitAndRelease(td) {
  const mw = parseFloat(getComputedStyle(td).maxWidth)
  td.style.setProperty('max-width', 'none', 'important')
  return Number.isFinite(mw) && mw > 0 ? mw : null
}

// 单元格左右 padding 之和（按钮组容器宽度不含 padding，需补回）
function tdPaddingX(td) {
  const cs = getComputedStyle(td)
  return (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0)
}

// 是否操作列：单元格含按钮组 .ops 或直接按钮（按钮需要完整显示）
function isOpsColumn(tds) {
  return tds.some((td) => td.querySelector('.ops') || td.querySelector('button'))
}

// 实测某列按钮组完整显示所需宽度：
// td / .ops 的 scrollWidth 在 overflow hidden 下仍返回内容完整宽（含被裁剪部分），
// 取所有行中的最大值并计入单元格左右 padding，保证操作列按钮不被截断
function opsColumnWidth(el, colIndex) {
  let maxW = 0
  el.querySelectorAll(':scope > tbody > tr').forEach((r) => {
    const td = r.children[colIndex]
    if (!td) return
    maxW = Math.max(maxW, td.scrollWidth)
    const ops = td.querySelector('.ops')
    if (ops) maxW = Math.max(maxW, ops.scrollWidth + tdPaddingX(td))
  })
  return maxW
}

// 表格存档 key：路由 + 页面内表格序号（渲染顺序在挂载时确定）
function tableKey(table) {
  const routePart = String(window.location.hash || window.location.pathname).replace(/[^\w\u4e00-\u9fa5-]/g, '_')
  const index = Array.prototype.indexOf.call(document.querySelectorAll('[data-rc-table]'), table)
  return `rc-cols-v2-${routePart}-${index}`
}

// 共享组：shareKey -> { tables, ratios, key }
const shareGroups = new Map()
function getShareGroup(key) {
  if (!shareGroups.has(key)) {
    shareGroups.set(key, { tables: new Set(), ratios: null, mapKey: key, key: `rc-cols-v2-shared-${key}` })
  }
  return shareGroups.get(key)
}

function toPositiveRatios(list, length) {
  if (!Array.isArray(list) || list.length !== length) return null
  const nums = list.map(Number)
  if (nums.some((n) => !Number.isFinite(n) || n <= 0)) return null
  const total = nums.reduce((a, b) => a + b, 0)
  if (total <= 0) return null
  return nums.map((n) => n / total)
}

function mounted(el, binding) {
  const config = binding.value || {}
  const minDefault = config.min != null ? Number(config.min) : 48
  const minByIndex = config.minByIndex || {}
  const ths = Array.from(el.querySelectorAll(':scope > thead > tr > th'))
  if (!ths.length) return

  el.setAttribute('data-rc-table', '')
  el.style.tableLayout = 'fixed'
  el.style.width = '100%'

  const share = config.shareKey ? getShareGroup(config.shareKey) : null
  el._rcShare = share
  if (share) share.tables.add(el)

  const count = ths.length
  const minArr = ths.map((_, i) => Number(minByIndex[i] != null ? minByIndex[i] : minDefault))
  let widths = new Array(count).fill(0)
  let ratios = new Array(count).fill(1 / count)
  let userAdjusted = false
  let initialized = false

  const wrap = el.parentElement || el
  // 以表格自身内容宽度为准（不含边框），列宽合计与之相等才不会撑出 1~2px 的横向滚动条
  const wrapWidth = () => Math.max(0, el.clientWidth || wrap.clientWidth || 0)

  // 列宽合计归一化到容器宽度；lockIndex 列保持目标值，只调整其余列
  function fit(list, W, lockIndex) {
    const total = list.reduce((a, b) => a + b, 0)
    if (Math.abs(total - W) >= 0.5) {
      if (total < W) {
        let poolTotal = 0
        for (let i = 0; i < count; i++) {
          if (i !== lockIndex) poolTotal += Math.max(list[i], 1)
        }
        if (poolTotal > 0) {
          const extra = W - total
          for (let i = 0; i < count; i++) {
            if (i === lockIndex) continue
            list[i] += extra * (Math.max(list[i], 1) / poolTotal)
          }
        }
      } else {
        let need = total - W
        for (let pass = 0; pass < 2 && need > 0.5; pass++) {
          let slackTotal = 0
          for (let i = 0; i < count; i++) {
            if (i === lockIndex) continue
            slackTotal += Math.max(0, list[i] - minArr[i])
          }
          if (slackTotal <= 0.5) break
          const take = Math.min(need, slackTotal)
          for (let i = 0; i < count; i++) {
            if (i === lockIndex) continue
            const slack = Math.max(0, list[i] - minArr[i])
            if (slack <= 0) continue
            list[i] = Math.max(minArr[i], list[i] - (take * slack) / slackTotal)
          }
          need = list.reduce((a, b) => a + b, 0) - W
        }
      }
    }
    return roundToPixels(list, W, lockIndex)
  }

  // 取整后补齐 1px 差额；差额优先分摊到非锁定列
  function roundToPixels(list, W, lockIndex) {
    const out = list.map((w) => Math.max(0, Math.floor(w)))
    // 目标总宽向下取整：避免小数宽度导致合计比表格可用宽度多出不到 1px 而触发滚动条
    let diff = Math.floor(W) - out.reduce((a, b) => a + b, 0)
    if (diff === 0) return out
    const step = diff > 0 ? 1 : -1
    let guard = 0
    while (diff !== 0 && guard < 2000) {
      let changed = false
      for (let i = 0; i < count && diff !== 0; i++) {
        if (i === lockIndex) continue
        if (step < 0 && out[i] <= minArr[i]) continue
        out[i] += step
        diff -= step
        changed = true
      }
      if (!changed) break
      guard++
    }
    return out
  }

  // 按当前行内容估算自然宽度；操作列以实测按钮宽度抬高下限
  function measureEstimates() {
    const rows = Array.from(el.querySelectorAll(':scope > tbody > tr'))
    return ths.map((th, i) => {
      const tds = rows.map((r) => r.children[i]).filter((td) => td)
      const limits = tds.map(readLimitAndRelease)
      let base = Math.max(estimateColumnWidth(th, tds, limits), minArr[i])
      if (tds.length && isOpsColumn(tds)) {
        const measured = opsColumnWidth(el, i)
        if (measured > minArr[i]) minArr[i] = measured
        base = Math.max(base, measured)
      }
      return base
    })
  }

  function paint() {
    ths.forEach((th, i) => {
      th.style.position = 'relative'
      th.style.width = `${widths[i]}px`
      th.style.minWidth = ''
    })
  }

  function saveRatios() {
    try {
      localStorage.setItem(key, JSON.stringify({ v: 2, ratios }))
    } catch (e) {
      // 隐私模式等写入失败时静默
    }
  }

  function syncShare() {
    if (!share) return
    share.ratios = ratios.slice()
    share.tables.forEach((t) => {
      if (t !== el && typeof t._rcApplyRatios === 'function') t._rcApplyRatios(ratios)
    })
  }

  function setWidths(next, W) {
    widths = next
    ratios = next.map((w) => w / W)
    paint()
  }

  // 按比例重算像素宽度；容器宽度变化时只走这里，不重新估算内容
  function recompute() {
    const W = wrapWidth()
    if (W <= 0) return false
    widths = fit(
      ratios.map((r) => r * W),
      W,
      -1
    )
    paint()
    return true
  }

  // 首次估算：内容宽度归一化到容器宽度
  function applyEstimate() {
    const W = wrapWidth()
    if (W <= 0) return false
    const natural = measureEstimates()
    const next = fit(natural, W, -1)
    setWidths(next, W)
    if (share) share.ratios = ratios.slice()
    return true
  }

  // 读取存档（v2 比例）；旧版像素数组直接忽略
  function readSaved(targetKey) {
    try {
      const raw = localStorage.getItem(targetKey)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      if (!parsed || parsed.v !== 2) return null
      return toPositiveRatios(parsed.ratios, count)
    } catch (e) {
      return null
    }
  }

  let key = share ? share.key : tableKey(el)
  // 清理同位置的旧版像素存档，避免与新格式混淆
  const legacyKey = key.replace('rc-cols-v2-', 'rc-cols-')
  if (legacyKey !== key) {
    try {
      localStorage.removeItem(legacyKey)
    } catch (e) {
      // 清理失败不影响主流程
    }
  }

  const saved = readSaved(key)
  if (saved) {
    ratios = saved
    userAdjusted = true
    recompute()
    if (share) share.ratios = ratios.slice()
  } else if (share && share.ratios) {
    ratios = share.ratios.slice()
    recompute()
  } else if (!applyEstimate() && share && !share.ratios) {
    // 容器暂不可见（宽度 0）：等 ResizeObserver 首次回调再估算
  }

  // 外部（共享组其他表格）同步比例
  el._rcApplyRatios = (next) => {
    if (!Array.isArray(next) || next.length !== count) return
    const safe = toPositiveRatios(next, count)
    if (!safe) return
    ratios = safe
    recompute()
  }

  // 清理 tbody 内所有 td 的 max-width 约束（翻页/搜索后新渲染的行会带回内联 max-width）
  function releaseTdLimits() {
    el.querySelectorAll(':scope > tbody > tr').forEach((r) =>
      r.querySelectorAll('td').forEach(readLimitAndRelease)
    )
  }

  // 行增删/翻页后重测操作列：按钮完整显示优先，抬高下限并重新分配其余列
  function refreshOpsWidth() {
    const W = wrapWidth()
    if (W <= 0) return
    let changed = false
    ths.forEach((th, i) => {
      const tds = Array.from(el.querySelectorAll(':scope > tbody > tr'))
        .map((r) => r.children[i])
        .filter((td) => td)
      if (!tds.length || !isOpsColumn(tds)) return
      const measured = opsColumnWidth(el, i)
      if (measured > minArr[i] + 0.5) {
        minArr[i] = measured
        changed = true
      }
      if (measured > widths[i] + 0.5) {
        widths[i] = measured
        changed = true
      }
    })
    if (!changed) return
    widths = fit(widths, W, -1)
    ratios = widths.map((w) => w / W)
    paint()
    saveRatios()
    syncShare()
  }

  // 监听 tbody：首轮行渲染后按行内容重估一次；此后只维护操作列与 max-width
  const tbody = el.querySelector('tbody')
  let observer = null
  if (tbody) {
    observer = new MutationObserver(() => {
      if (!tbody.querySelectorAll(':scope > tr').length) return
      if (initialized) {
        releaseTdLimits()
        refreshOpsWidth()
        return
      }
      initialized = true
      requestAnimationFrame(() => {
        if (!userAdjusted) {
          applyEstimate()
          if (share) share.ratios = ratios.slice()
        } else {
          releaseTdLimits()
          refreshOpsWidth()
        }
      })
    })
    observer.observe(tbody, { childList: true })
    el._rcObserver = observer
  }

  // 容器尺寸变化：按已保存比例重算像素宽度
  let resizeObserver = null
  if (typeof ResizeObserver !== 'undefined') {
    let lastWidth = wrapWidth()
    resizeObserver = new ResizeObserver(() => {
      const W = wrapWidth()
      if (W <= 0 || Math.abs(W - lastWidth) < 0.5) return
      lastWidth = W
      if (!recompute() && !applyEstimate()) return
    })
    resizeObserver.observe(wrap)
    el._rcResizeObserver = resizeObserver
  }

  function attachResizers() {
    ths.forEach((th, i) => {
      if (th.querySelector('.rc-resizer')) return
      const rz = document.createElement('span')
      rz.className = 'rc-resizer'
      th.appendChild(rz)
      rz.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return
        const W = wrapWidth()
        if (W <= 0) return
        e.preventDefault()
        e.stopPropagation()
        const startX = e.clientX
        const start = widths.slice()
        let othersMin = 0
        for (let j = 0; j < count; j++) {
          if (j !== i) othersMin += minArr[j]
        }
        const maxWidth = Math.max(minArr[i], W - othersMin)
        document.body.style.userSelect = 'none'
        document.body.style.cursor = 'col-resize'
        const onMove = (ev) => {
          const desired = Math.min(maxWidth, Math.max(minArr[i], start[i] + ev.clientX - startX))
          const next = start.slice()
          next[i] = desired
          widths = fit(next, W, i)
          ratios = widths.map((w) => w / W)
          userAdjusted = true
          paint()
          syncShare()
        }
        const onUp = () => {
          document.body.style.userSelect = ''
          document.body.style.cursor = ''
          window.removeEventListener('mousemove', onMove)
          window.removeEventListener('mouseup', onUp)
          if (userAdjusted) {
            saveRatios()
            syncShare()
          }
        }
        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseup', onUp)
      })
    })
  }

  attachResizers()
}

function unmounted(el) {
  if (el._rcObserver) {
    el._rcObserver.disconnect()
    el._rcObserver = null
  }
  if (el._rcResizeObserver) {
    el._rcResizeObserver.disconnect()
    el._rcResizeObserver = null
  }
  el._rcApplyRatios = null
  const share = el._rcShare
  if (share) {
    share.tables.delete(el)
    if (!share.tables.size) shareGroups.delete(share.mapKey)
  }
}

export default {
  mounted,
  unmounted
}
