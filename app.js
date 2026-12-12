const MAX_CHARS = 20000

const SAMPLE_TEXT = `Title: Spaced retrieval practice and vocabulary retention in first-year university students

This study examined whether spaced retrieval practice improves long-term vocabulary retention compared with repeated reading. A total of 120 first-year university students were randomly assigned to either a spaced retrieval condition (n = 60) or a rereading control condition (n = 60). Both groups studied the same 40 English academic words. The retrieval group completed four 15-minute practice sessions on days 1, 3, 7, and 14, with each session requiring free recall followed by corrective feedback. The control group reread the same word list for an equal amount of time. Learning took place in a computer laboratory, and all participants completed an immediate post-test and a delayed post-test after 14 days. The delayed post-test measured productive recall.

Results showed that the retrieval group outperformed the control group on the delayed post-test (mean difference = 6.4 points, 95% CI [3.1, 9.7]), while the groups did not differ on the immediate post-test. The authors conclude that spaced retrieval supports durable retention but may not produce an immediate advantage. They note that the study was conducted at a single institution and that the follow-up period was relatively short.`

const state = {
  status: 'idle',
  data: null,
  error: null,
}

const input = document.querySelector('#paper-input')
const charCount = document.querySelector('#char-count')
const clearBtn = document.querySelector('#clear-btn')
const sampleBtn = document.querySelector('#sample-btn')
const extractBtn = document.querySelector('#extract-btn')
const extractLabel = document.querySelector('#extract-label')
const notice = document.querySelector('#notice')

const resultEmpty = document.querySelector('#result-empty')
const resultLoading = document.querySelector('#result-loading')
const resultError = document.querySelector('#result-error')
const resultContent = document.querySelector('#result-content')
const errorMessage = document.querySelector('#error-message')
const retryBtn = document.querySelector('#retry-btn')
const resultCount = document.querySelector('#result-count')
const copyBtn = document.querySelector('#copy-btn')
const copyLabel = document.querySelector('#copy-label')

let copyTimer = null

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}

function updateCount() {
  const length = input.value.length
  charCount.textContent = `${length} / ${MAX_CHARS} 字符`
  clearBtn.disabled = length === 0 || state.status === 'loading'
}

function showNotice(message) {
  notice.textContent = message
  notice.hidden = false
}

function hideNotice() {
  notice.hidden = true
  notice.textContent = ''
}

function hideAllResultStates() {
  resultEmpty.hidden = true
  resultLoading.hidden = true
  resultError.hidden = true
  resultContent.hidden = true
}

function showEmpty() {
  hideAllResultStates()
  resultEmpty.hidden = false
  resultCount.hidden = true
  copyBtn.hidden = true
}

function showLoading() {
  hideAllResultStates()
  resultLoading.hidden = false
  resultCount.hidden = true
  copyBtn.hidden = true
}

function showError(message) {
  hideAllResultStates()
  resultError.hidden = false
  errorMessage.textContent = message
  resultCount.hidden = true
  copyBtn.hidden = true
}

function setLoading(loading) {
  state.status = loading ? 'loading' : state.status === 'loading' ? 'idle' : state.status
  extractBtn.disabled = loading
  sampleBtn.disabled = loading
  input.disabled = loading
  clearBtn.disabled = loading || input.value.length === 0
  extractLabel.textContent = loading ? '正在阅读与提取…' : '提取研究要点'
  extractBtn.classList.toggle('is-loading', loading)
}

function sourceBlock(source) {
  if (!source) return ''
  return `<div class="source"><span class="source-label">原文出处</span><p>${escapeHtml(
    source,
  )}</p></div>`
}

function renderEntries(items, kind) {
  return items
    .map((item, index) => {
      const title = kind === 'conclusion' ? item.claim : item.name
      const body =
        kind === 'conclusion'
          ? item.evidence
            ? `<p class="entry-evidence">${escapeHtml(item.evidence)}</p>`
            : ''
          : item.detail
            ? `<p class="entry-detail">${escapeHtml(item.detail)}</p>`
            : ''
      return `<article class="entry">
        <div class="entry-head">
          <span class="entry-index">${String(index + 1).padStart(2, '0')}</span>
          <h5>${escapeHtml(title || '未命名要点')}</h5>
        </div>
        ${body}
        ${sourceBlock(item.source)}
      </article>`
    })
    .join('')
}

function renderSection(title, items, kind) {
  const count = items.length
  const content =
    count > 0
      ? renderEntries(items, kind)
      : '<p class="none">文中未明确提供这一部分。</p>'
  return `<section class="section">
    <div class="section-head">
      <h4>${escapeHtml(title)}</h4>
      ${count > 0 ? `<span class="count">${count} 项</span>` : ''}
    </div>
    ${content}
  </section>`
}

function renderResult(data) {
  const limitations = data.limitations?.length
    ? `<section class="section">
        <div class="section-head">
          <h4>局限与边界</h4>
          <span class="count">${data.limitations.length} 项</span>
        </div>
        ${data.limitations
          .map(
            (item) => `<article class="entry">
              <p class="entry-detail">${escapeHtml(item.claim)}</p>
              ${sourceBlock(item.source)}
            </article>`,
          )
          .join('')}
      </section>`
    : ''

  resultContent.innerHTML = `<div class="paper">
    <div class="paper-head">
      <div class="paper-kicker">EXTRACTION</div>
      <h3>${escapeHtml(data.title)}</h3>
    </div>
    ${
      data.research_question
        ? `<div class="question"><span>研究问题</span><p>${escapeHtml(
            data.research_question,
          )}</p></div>`
        : ''
    }
    ${
      data.overview
        ? `<div class="overview"><span>研究概览</span><p>${escapeHtml(
            data.overview,
          )}</p></div>`
        : ''
    }
    ${renderSection('研究方法', data.methods || [], 'method')}
    ${renderSection('实验条件', data.conditions || [], 'condition')}
    ${renderSection('主要结论', data.conclusions || [], 'conclusion')}
    ${limitations}
    ${
      data.source_note
        ? `<div class="note"><span>提取说明</span><p>${escapeHtml(
            data.source_note,
          )}</p></div>`
        : ''
    }
  </div>`

  hideAllResultStates()
  resultContent.hidden = false
  const conclusionCount = data.conclusions?.length || 0
  resultCount.textContent = `${conclusionCount} 条结论`
  resultCount.hidden = false
  copyBtn.hidden = false
  copyLabel.textContent = '复制结果'
}

function toPlainText(data) {
  const lines = [data.title || '未命名资料']
  if (data.research_question) lines.push(`研究问题：${data.research_question}`)
  if (data.overview) lines.push(`研究概览：${data.overview}`)

  const addList = (label, items, map) => {
    if (!items || items.length === 0) return
    lines.push('', label)
    items.forEach((item, index) => {
      lines.push(`${index + 1}. ${map(item)}`)
      if (item.source) lines.push(`   原文出处：${item.source}`)
    })
  }

  addList('研究方法', data.methods, (item) =>
    [item.name, item.detail].filter(Boolean).join(' — '),
  )
  addList('实验条件', data.conditions, (item) =>
    [item.name, item.detail].filter(Boolean).join(' — '),
  )
  addList('主要结论', data.conclusions, (item) =>
    [item.claim, item.evidence].filter(Boolean).join(' — '),
  )
  addList('局限与边界', data.limitations, (item) => item.claim)

  if (data.source_note) lines.push('', `提取说明：${data.source_note}`)
  return lines.join('\n')
}

function errorText(error) {
  const code = error?.code
  const messages = {
    'missing-api-key': '服务端尚未配置模型 API Key，请联系站点管理员。',
    'provider-error': '模型调用失败，请检查服务端模型配置、额度，或稍后重试。',
    'invalid-json': '模型返回的结果格式异常，请重试。',
    'empty-model-output': '模型没有返回内容，请重试。',
    'text-too-long': '文本过长，请控制在 20000 个字符以内。',
    'rate-limited': '请求过于频繁，请稍后再试。',
    timeout: '分析超时，请缩短文本后重试。',
    network: '无法连接服务器，请检查网络后重试。',
  }
  return messages[code] || error?.message || '提取失败，请稍后重试。'
}

async function submit() {
  if (state.status === 'loading') return
  hideNotice()
  const text = input.value.trim()

  if (text.length === 0) {
    showNotice('请先粘贴需要分析的英文论文或资料。')
    input.focus()
    return
  }
  if (text.length < 40) {
    showNotice('文本太短，请至少提供一段完整的摘要或方法描述。')
    input.focus()
    return
  }
  if (text.length > MAX_CHARS) {
    showNotice('文本过长，请控制在 20000 个字符以内。')
    return
  }

  setLoading(true)
  showLoading()

  try {
    const response = await fetch('/api/extract', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })

    const payload = await response.json().catch(() => null)

    if (!response.ok || !payload?.ok || !payload?.data) {
      const error = payload?.error || { code: 'network' }
      showError(errorText(error))
      return
    }

    state.data = payload.data
    state.error = null
    state.status = 'success'
    renderResult(payload.data)
  } catch {
    showError(errorText({ code: 'network' }))
  } finally {
    setLoading(false)
  }
}

function resetResult() {
  state.data = null
  state.error = null
  state.status = 'idle'
  showEmpty()
}

function clearAll() {
  input.value = ''
  updateCount()
  hideNotice()
  resetResult()
  input.focus()
}

function loadSample() {
  input.value = SAMPLE_TEXT
  updateCount()
  hideNotice()
  resetResult()
  input.focus()
}

async function copyResult() {
  if (!state.data) return
  const text = toPlainText(state.data)

  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text)
    } else {
      const area = document.createElement('textarea')
      area.value = text
      area.setAttribute('readonly', '')
      area.style.position = 'fixed'
      area.style.opacity = '0'
      document.body.appendChild(area)
      area.select()
      document.execCommand('copy')
      area.remove()
    }
    copyLabel.textContent = '已复制'
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copyLabel.textContent = '复制结果'
    }, 1800)
  } catch {
    copyLabel.textContent = '复制失败'
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copyLabel.textContent = '复制结果'
    }, 1800)
  }
}

input.addEventListener('input', () => {
  updateCount()
  hideNotice()
})

input.addEventListener('keydown', (event) => {
  if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
    event.preventDefault()
    submit()
  }
})

extractBtn.addEventListener('click', submit)
retryBtn.addEventListener('click', submit)
clearBtn.addEventListener('click', clearAll)
sampleBtn.addEventListener('click', loadSample)
copyBtn.addEventListener('click', copyResult)

updateCount()
showEmpty()
