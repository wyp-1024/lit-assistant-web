# 英文文献与知识助手（精简部署版）

这是适合“在 GitHub 网页手动上传”的精简版本：

- 所有文件都在根目录，没有子文件夹；
- 不需要上传 `api/`、`lib/`；
- 用 Render Free 方案部署；
- 默认是演示模式，不需要 API Key 就能打开。

## 文件说明

```text
index.html      页面
styles.css      样式
app.js          前端交互
server.js       服务器入口
extract.js      调用模型、解析 JSON
package.json    项目配置
render.yaml     Render 部署配置
```

## 上传到 GitHub

在 GitHub 仓库点击 **Add file → Upload files**，选择本文件夹里的所有文件上传，确保 `index.html` 和 `render.yaml` 在仓库最外层。

## 部署到 Render

1. 打开 https://render.com 并用 GitHub 登录；
2. New + → Blueprint；
3. 选择仓库；
4. Render 读取 `render.yaml`；
5. 点击 Apply。

部署完成后会得到 `https://xxx.onrender.com`。

## 开启真实模型

当前 `render.yaml` 里是：

```yaml
MOCK_MODE=1
```

所以返回的是演示结果。

在 Render 的 Environment 中添加：

```text
LLM_API_KEY=你的模型 API Key
```

然后把 `MOCK_MODE` 改成 `0`，保存并重新部署。

默认模型配置：

```text
LLM_BASE_URL=https://api.deepseek.com
LLM_MODEL=deepseek-chat
```
