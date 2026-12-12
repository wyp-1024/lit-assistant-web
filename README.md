# 英文文献与知识助手 · 网页版

输入英文论文、摘要或研究资料，提取：

- 研究方法
- 实验条件
- 主要结论
- 局限与边界
- 每条内容对应的英文原文出处

这是一个**可以直接部署到公网的完整网页项目**，包含前端页面和一个 Node.js 后端。后端负责保管 API Key 并调用模型，前端不会暴露密钥。

---

## 1. 项目结构

```text
lit-assistant-web/
├─ index.html          页面结构
├─ styles.css          页面样式
├─ app.js              前端交互
├─ server.js           本地/服务器入口
├─ lib/
│  └─ extract.js       校验文本、调用模型、解析 JSON
├─ api/
│  └─ extract.js       Vercel Serverless 版本接口
├─ favicon.svg         网站图标
├─ .env.example        环境变量示例
├─ .gitignore
└─ package.json
```

没有数据库，没有前端框架，没有第三方 npm 依赖。只需要 Node.js 20 以上。

---

## 2. 本机预览

### 2.1 先看界面，不调用模型

在项目目录打开终端：

```powershell
Copy-Item .env.example .env
```

把 `.env` 里的：

```env
MOCK_MODE=0
```

改成：

```env
MOCK_MODE=1
```

然后启动：

```powershell
npm start
```

浏览器打开：

```text
http://localhost:3000
```

点击“试用示例”，再点“提取研究要点”，会看到一份演示结果。  
这一步不需要 API Key，适合先确认页面是否正常。

### 2.2 接入真实模型

打开 `.env`：

```env
LLM_API_KEY=sk-你的密钥
LLM_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-chat
MOCK_MODE=0
```

重新启动：

```powershell
npm start
```

现在粘贴真实论文，就会调用模型。

> 如果使用其他 OpenAI 兼容服务，把 `LLM_BASE_URL` 和 `LLM_MODEL` 换成对应值即可。

---

## 3. 获取 API Key

以 DeepSeek 为例：

1. 打开 DeepSeek 开放平台；
2. 注册/登录；
3. 进入 API Keys 页面；
4. 创建一个 Key；
5. 复制到 `.env` 的 `LLM_API_KEY`；
6. 确认账户有可用额度。

**不要把 Key 写进 `index.html`、`app.js`，也不要把 `.env` 上传到 GitHub。**

---

## 4. 部署到公网：推荐 Render

Render 适合这个项目，因为它可以直接运行一个长期存在的 Node 服务，不受 Vercel Serverless 短超时的影响。

### 第一步：上传到 GitHub

1. 注册/登录 GitHub；
2. 新建一个仓库，例如 `lit-assistant-web`；
3. 选择 Public 或 Private 都可以；
4. 把本项目所有文件上传到仓库根目录；
5. **不要上传 `.env`**。

如果使用命令行：

```powershell
git init
git add .
git commit -m "first commit"
git branch -M main
git remote add origin https://github.com/你的用户名/lit-assistant-web.git
git push -u origin main
```

### 第二步：在 Render 创建 Web Service

1. 打开 <https://render.com> 并登录；
2. 点击 **New +** → **Web Service**；
3. 连接 GitHub，选择刚才的仓库；
4. 填写：

| 项目 | 值 |
|---|---|
| Name | `lit-assistant-web` |
| Region | 选离你近的 |
| Branch | `main` |
| Runtime | `Node` |
| Build Command | `npm install` |
| Start Command | `npm start` |
| Plan | `Free` |

### 第三步：配置环境变量

在 Render 的 **Environment** 里添加：

```text
LLM_API_KEY=sk-你的密钥
LLM_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-chat
MOCK_MODE=0
```

保存后点击 **Create Web Service**。

### 第四步：等待部署

Render 会自动：

```text
安装依赖 → 启动 server.js → 分配一个 https://xxx.onrender.com 地址
```

打开这个地址，就是公网可访问的网页。

> Render 免费实例在一段时间无访问后会休眠。再次打开时，第一次加载可能需要几十秒，这是正常现象。

### 第五步：以后更新

修改代码后：

```powershell
git add .
git commit -m "update"
git push
```

Render 会自动重新部署。

---

## 5. 备选：部署到 Vercel

Vercel 的优点是部署快、免费额度方便；缺点是 Serverless 函数有执行时间限制，长论文可能超时。

1. 把代码推送到 GitHub；
2. 打开 <https://vercel.com>；
3. **Add New** → **Project**；
4. 导入仓库；
5. Framework Preset 选 **Other**；
6. 在 Environment Variables 里添加：
   - `LLM_API_KEY`
   - `LLM_BASE_URL`
   - `LLM_MODEL`
   - `MOCK_MODE=0`
7. 点击 Deploy。

Vercel 会自动使用 `api/extract.js` 作为后端接口。  
如果提取长文本时经常超时，建议改用 Render。

---

## 6. 环境变量说明

| 变量 | 必填 | 说明 |
|---|---|---|
| `LLM_API_KEY` | 是 | 模型服务商的 API Key |
| `LLM_BASE_URL` | 否 | 默认 `https://api.deepseek.com` |
| `LLM_MODEL` | 否 | 默认 `deepseek-chat` |
| `MOCK_MODE` | 否 | `1` 为演示模式，不调用模型 |
| `PORT` | 否 | 本地默认 3000，Render 会自动提供 |

---

## 7. 想改哪里？

### 改标题和文案

打开 `index.html`，搜索“英文文献与知识助手”。

### 改颜色

打开 `styles.css`，修改最上面的：

```css
:root {
  --brand: #176b78;
  --bg: #f4f7f8;
}
```

### 改提示词

打开 `lib/extract.js`，修改 `SYSTEM_PROMPT`。

这是决定提取质量的核心。不要删除这些规则：

- 只依据输入文本；
- 每条内容必须有 source；
- source 必须包含英文原文和位置；
- 没有页码时明确标注；
- 不允许编造页码；
- 没有的信息用空数组。

### 改输入长度上限

同时修改两个地方：

- `lib/extract.js` 里的 `MAX_INPUT_CHARS`；
- `index.html` 里 textarea 的 `maxlength`。

### 改示例文本

打开 `app.js`，修改 `SAMPLE_TEXT`。

---

## 8. 安全提醒

这是一个公开演示项目，默认没有登录系统。上线前请注意：

1. 给模型账户设置消费上限；
2. 不要把 `.env` 提交到 GitHub；
3. 当前后端有简单的内存限流（每个 IP 每分钟 8 次），但重启会清空；
4. 如果要长期公开运营，建议增加：
   - 登录或访问码；
   - 验证码；
   - 更可靠的 Redis 限流；
   - 请求日志和费用监控；
   - 隐私政策和使用条款。

论文文本会发送给你配置的模型服务商。页面不会把文本存入数据库，但服务商可能会按其政策处理请求。

---

## 9. 常见问题

### 页面能打开，但提示“服务端尚未配置 LLM_API_KEY”

检查部署平台的环境变量，确认变量名拼写正确，并重新部署。

### 提示“模型调用失败（HTTP 401/402/429）”

- 401：Key 错误或失效；
- 402：账户余额不足；
- 429：请求太频繁或额度受限。

### 一直转圈或超时

- 文本太长，先缩短到几千字；
- Render 免费实例休眠后首次请求较慢；
- 模型服务本身响应慢。

### 部署后页面 404

确认 `index.html` 在仓库根目录，而不是在某个子文件夹里。

### 中文乱码

所有文件保存为 UTF-8 编码。

---

## 10. 这个项目还能怎么升级

- 支持上传 `.txt` / `.md`；
- 支持 PDF 解析和页码定位；
- 长论文自动分段提取再合并；
- 保存历史记录；
- 增加“针对论文继续提问”；
- 导出 Word / Markdown；
- 增加登录和用量统计。

---

如果只做课程演示，当前版本已经足够：一个公网链接、一个输入框、一份带原文出处的结构化结果。
