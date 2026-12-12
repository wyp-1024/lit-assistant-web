import { extract, AppError } from '../lib/extract.js'

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.setEncoding('utf8')
    req.on('data', (chunk) => {
      raw += chunk
      if (raw.length > 120000) {
        reject(new AppError(413, 'body-too-large', '请求内容过大。'))
      }
    })
    req.on('end', () => {
      try {
        resolve(raw.length === 0 ? {} : JSON.parse(raw))
      } catch {
        reject(new AppError(400, 'invalid-json', '请求体不是合法 JSON。'))
      }
    })
    req.on('error', reject)
  })
}

export default async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    res.statusCode = 405
    res.end(JSON.stringify({ ok: false, error: { code: 'method-not-allowed', message: '仅支持 POST 请求。' } }))
    return
  }

  try {
    const body =
      req.body !== undefined
        ? typeof req.body === 'string'
          ? JSON.parse(req.body)
          : req.body
        : await readBody(req)
    const text = typeof body?.text === 'string' ? body.text : ''
    const result = await extract(text)
    res.statusCode = 200
    res.end(JSON.stringify({ ok: true, data: result.data, model: result.model, usage: result.usage }))
  } catch (error) {
    if (error instanceof AppError) {
      res.statusCode = error.status
      res.end(JSON.stringify({ ok: false, error: { code: error.code, message: error.message } }))
      return
    }
    console.error('[lit-assistant] serverless error:', error)
    res.statusCode = 500
    res.end(JSON.stringify({ ok: false, error: { code: 'server-error', message: '服务器内部错误。' } }))
  }
}
