const MAX_INPUT_CHARS = 20000
const REQUEST_TIMEOUT_MS = 120000

export class AppError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'AppError'
    this.status = status
    this.code = code
  }
}

export const SYSTEM_PROMPT = `你是一名严谨的英文学术文献信息提取助手。你的唯一信息来源是用户提供的文本，不得使用外部知识补全、猜测或编造信息。

任务：从英文论文、摘要或研究资料中提取研究方法、实验条件与结论，并为每一项保留可核验的原文出处。

硬性规则：
1. 只输出一个合法 JSON 对象，不要输出 Markdown 代码围栏、解释性前言或结尾。
2. 所有分析性描述使用简体中文；source 字段中的引文必须保留英文原文，逐字摘录，不得改写。
3. 每个 source 字段采用“原文短引文 + 位置”的形式。位置只写文本中真实存在的信息，例如章节名、段落序号、页码、图表编号。若文本没有标注页码或章节，写“用户提供文本，未标注页码/章节”。绝不能编造页码。
4. 文本没有明确提到的内容，不要放进条目；用空数组表示。不要根据常识补充实验条件。
5. 区分“作者报告的结果”与“作者的推论”。结论应说明效应方向；有统计信息时保留关键数值。
6. 如果输入只是摘要，source_note 要说明无法核查全文方法细节，不能据此评价研究质量。
7. 局限与边界只写作者明确承认的局限，或明确标注“分析者推断”。没有则返回空数组。
8. 不要重复大段原文；source 引文尽量控制在一至两句话。`

export const OUTPUT_CONTRACT = `请严格按以下 JSON 结构输出：
{
  "title": "文献标题；无法确定时写“未命名资料”",
  "research_question": "研究问题或研究目的，一到两句话",
  "overview": "用三到五句话概括研究设计、对象、核心发现与结论；只基于原文",
  "methods": [
    {
      "name": "方法类别，如研究设计/参与者/材料/程序/测量/数据分析",
      "detail": "该方法的具体做法与关键参数",
      "source": "英文原文短引文 + 位置"
    }
  ],
  "conditions": [
    {
      "name": "条件类别，如实验环境/样本/刺激材料/仪器/对照/时长/变量",
      "detail": "该条件的具体设置与关键数值",
      "source": "英文原文短引文 + 位置"
    }
  ],
  "conclusions": [
    {
      "claim": "作者得出的结论",
      "evidence": "支持该结论的结果或数据",
      "source": "英文原文短引文 + 位置"
    }
  ],
  "limitations": [
    {
      "claim": "作者承认的局限，或明确标注为分析者推断的边界",
      "source": "英文原文短引文 + 位置；若为推断则写“分析者推断，原文未直接陈述”"
    }
  ],
  "source_note": "关于文本完整性、页码缺失、无法核验之处或提取范围的说明"
}`

export function buildUserPrompt(text) {
  return `请分析下面这篇英文文献或研究资料。严格按照输出契约返回 JSON。

${OUTPUT_CONTRACT}

【论文或资料开始】
${text}
【论文或资料结束】`
}

function clip(value, limit = 3000) {
  return typeof value === 'string' ? value.trim().slice(0, limit) : ''
}

function list(value) {
  return Array.isArray(value) ? value : []
}

export function normalizeResult(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null

  const methods = list(raw.methods)
    .map((item) => ({
      name: clip(item && item.name, 160),
      detail: clip(item && item.detail),
      source: clip(item && item.source, 1600),
    }))
    .filter((item) => item.name || item.detail || item.source)

  const conditions = list(raw.conditions)
    .map((item) => ({
      name: clip(item && item.name, 160),
      detail: clip(item && item.detail),
      source: clip(item && item.source, 1600),
    }))
    .filter((item) => item.name || item.detail || item.source)

  const conclusions = list(raw.conclusions)
    .map((item) => ({
      claim: clip(item && item.claim),
      evidence: clip(item && item.evidence),
      source: clip(item && item.source, 1600),
    }))
    .filter((item) => item.claim || item.evidence || item.source)

  const limitations = list(raw.limitations)
    .map((item) => ({
      claim: clip(item && item.claim),
      source: clip(item && item.source, 1600),
    }))
    .filter((item) => item.claim || item.source)

  return {
    title: clip(raw.title, 500) || '未命名资料',
    research_question: clip(raw.research_question, 1500),
    overview: clip(raw.overview, 4000),
    methods,
    conditions,
    conclusions,
    limitations,
    source_note: clip(raw.source_note, 2000),
  }
}

function extractJson(text) {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) return null
  try {
    return JSON.parse(text.slice(start, end + 1))
  } catch {
    return null
  }
}

function mockResult() {
  return {
    title: 'Spaced retrieval practice and vocabulary retention in first-year university students',
    research_question: '间隔提取练习相比重复阅读，是否能提高一年级大学生的长期词汇保持？',
    overview:
      '研究将 120 名一年级大学生随机分配到间隔提取组或重复阅读对照组，两组学习相同的 40 个英文学术词汇。提取组在第 1、3、7、14 天完成四次 15 分钟练习，对照组用等量时间重读词表。结果显示提取组在 14 天后的延迟后测中表现更好，但两组在即时后测上没有差异。作者认为间隔提取有助于持久保持，但可能不会产生即时优势。',
    methods: [
      {
        name: '研究设计',
        detail: '随机分组对照设计，参与者被分配到间隔提取条件或重复阅读控制条件。',
        source:
          '"A total of 120 first-year university students were randomly assigned to either a spaced retrieval condition (n = 60) or a rereading control condition (n = 60)." + 用户提供文本，未标注页码/章节',
      },
      {
        name: '参与者',
        detail: '共 120 名一年级大学生，提取组 60 人，对照组 60 人。',
        source:
          '"A total of 120 first-year university students were randomly assigned ... (n = 60) ... (n = 60)." + 用户提供文本，未标注页码/章节',
      },
      {
        name: '程序',
        detail: '提取组在第 1、3、7、14 天完成四次 15 分钟练习，每次包括自由回忆和纠正性反馈。',
        source:
          '"The retrieval group completed four 15-minute practice sessions on days 1, 3, 7, and 14, with each session requiring free recall followed by corrective feedback." + 用户提供文本，未标注页码/章节',
      },
    ],
    conditions: [
      {
        name: '样本',
        detail: '120 名一年级大学生，随机分为两组，每组 60 人。',
        source:
          '"A total of 120 first-year university students ... (n = 60) ... (n = 60)." + 用户提供文本，未标注页码/章节',
      },
      {
        name: '实验环境',
        detail: '学习在计算机实验室进行。',
        source: '"Learning took place in a computer laboratory" + 用户提供文本，未标注页码/章节',
      },
      {
        name: '后测时间',
        detail: '即时后测之后，在 14 天后进行延迟后测。',
        source:
          '"all participants completed an immediate post-test and a delayed post-test after 14 days" + 用户提供文本，未标注页码/章节',
      },
    ],
    conclusions: [
      {
        claim: '间隔提取练习相比重复阅读能提升延迟后测中的词汇保持。',
        evidence: '延迟后测中提取组优于对照组，均值差为 6.4 分，95% CI [3.1, 9.7]。',
        source:
          '"Results showed that the retrieval group outperformed the control group on the delayed post-test (mean difference = 6.4 points, 95% CI [3.1, 9.7])" + 用户提供文本，未标注页码/章节',
      },
      {
        claim: '间隔提取练习在即时后测上未表现出相对于重复阅读的优势。',
        evidence: '两组在即时后测上无差异。',
        source:
          '"while the groups did not differ on the immediate post-test" + 用户提供文本，未标注页码/章节',
      },
    ],
    limitations: [
      {
        claim: '研究仅在单一机构进行。',
        source:
          '"They note that the study was conducted at a single institution" + 用户提供文本，未标注页码/章节',
      },
      {
        claim: '随访期相对较短。',
        source:
          '"and that the follow-up period was relatively short" + 用户提供文本，未标注页码/章节',
      },
    ],
    source_note:
      '当前为演示模式返回的示例结果，没有调用真实模型。关闭 MOCK_MODE 后才会使用你配置的模型分析实际文本。用户提供文本未标注页码、章节或图表编号。',
  }
}

export async function extract(text, options = {}) {
  const clean = typeof text === 'string' ? text.trim() : ''
  if (clean.length === 0) {
    throw new AppError(400, 'empty-text', '请先粘贴需要分析的英文论文或资料。')
  }
  if (clean.length < 40) {
    throw new AppError(400, 'text-too-short', '文本太短，请至少提供一段完整的摘要或方法描述。')
  }
  if (clean.length > MAX_INPUT_CHARS) {
    throw new AppError(413, 'text-too-long', `文本不能超过 ${MAX_INPUT_CHARS} 个字符。`)
  }

  if (process.env.MOCK_MODE === '1') {
    return {
      data: mockResult(),
      raw: '',
      model: 'mock-demo',
      usage: null,
    }
  }

  const apiKey = process.env.LLM_API_KEY
  if (!apiKey) {
    throw new AppError(503, 'missing-api-key', '服务端尚未配置 LLM_API_KEY。')
  }

  const baseUrl = (process.env.LLM_BASE_URL || 'https://api.deepseek.com').replace(/\/+$/, '')
  const endpoint = `${baseUrl}/chat/completions`
  const model = process.env.LLM_MODEL || 'deepseek-chat'

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 4000,
        messages: [
          { role: 'system', content: SYSTEM_PROMPT },
          { role: 'user', content: buildUserPrompt(clean) },
        ],
      }),
      signal: controller.signal,
    })

    const payload = await response.json().catch(() => null)

    if (!response.ok) {
      const providerMessage =
        payload?.error?.message || payload?.message || `模型接口返回 ${response.status}。`
      console.error('[lit-assistant] provider error:', response.status, providerMessage)
      throw new AppError(
        502,
        'provider-error',
        `模型调用失败（HTTP ${response.status}）。请检查模型配置、额度或稍后重试。`,
      )
    }

    let content = payload?.choices?.[0]?.message?.content
    if (Array.isArray(content)) {
      content = content.map((part) => part?.text || '').join('')
    }
    if (typeof content !== 'string' || content.trim().length === 0) {
      throw new AppError(502, 'empty-model-output', '模型没有返回内容。')
    }

    const parsed = extractJson(content)
    const data = normalizeResult(parsed)
    if (!data) {
      throw new AppError(502, 'invalid-json', '模型返回的结果不是可解析的 JSON，请重试。')
    }

    return {
      data,
      raw: '',
      model: payload?.model || model,
      usage: payload?.usage || null,
    }
  } catch (error) {
    if (error instanceof AppError) throw error
    if (error?.name === 'AbortError') {
      throw new AppError(504, 'timeout', '分析超时，请缩短文本后重试。')
    }
    console.error('[lit-assistant] extraction error:', error)
    throw new AppError(502, 'extraction-failed', '提取失败，请稍后重试。')
  } finally {
    clearTimeout(timeout)
  }
}

export { MAX_INPUT_CHARS }
