# PixForge

一个本地运行的 AI 文生图工作台。前端是现代化的 React Web 界面，后端用 FastAPI 负责请求转发、任务队列、实时进度与历史记录。默认对接 OpenAI 兼容的图像生成接口，也预留了 ComfyUI 接入路径，无需内置模型即可跑通完整流程。

## 特性

- **文生图**：输入提示词与负面提示词，选择形状（正方形 / 竖图 / 横图），一键生成
- **提示词优化**：配置一个独立的文本模型，把简单描述自动改写成正向 / 反向提示词（生图接口与文本模型接口互不依赖）
- **实时进度**：WebSocket 推送排队、生成中、完成、失败状态，画布用蒙版动效呈现生成过程
- **历史画廊**：自动保存每张图的提示词、参数与图片，支持下载、复制提示词、删除、放大查看
- **画布操作**：生成后可关闭主图重新生成，选中状态本地持久化，刷新不会自动打开旧图
- **双主题**：默认白天模式，白天 / 黑夜两套配色，玻璃拟态卡片与 Framer Motion 动画
- **本地配置**：接口地址、API Key、模型名保存在本地 JSON 文件，修改后立即生效，无需重启
- **高级参数默认折叠**：普通用户只看到最常用的输入项，进阶用户可展开

## 界面预览

![image-20261207162737595](D:\Study\Project\CanvasLab\PixForge\assets\image-20261207162737595.png)

![image-20261207162815461](D:\Study\Project\CanvasLab\PixForge\assets\image-20261207162815461.png)

## 技术栈

| 层 | 技术 |
| --- | --- |
| 前端 | React 19 + TypeScript + Vite 6 + TailwindCSS 3 + shadcn/ui 风格组件 + Framer Motion |
| 后端 | FastAPI 0.115 + Pydantic 2 + Uvicorn + httpx |
| 实时通信 | WebSocket |
| 存储 | 本地 JSON（配置）+ SQLite（历史记录）+ 本地文件系统（图片） |
| 推理接口 | OpenAI 兼容 `/images/generations`、`/chat/completions`；预留 ComfyUI HTTP + WebSocket |

## 目录结构

```
PixForge/
├── frontend/                          # React 19 + Vite 前端
│   ├── src/
│   │   ├── components/
│   │   │   ├── ui/                    # 基础组件（button/input/dialog/tooltip…）
│   │   │   ├── layout/                # 顶部导航、设置弹窗（生图 + 文本模型双配置）
│   │   │   ├── sidebar/ControlPanel.tsx   # 左侧创作面板（提示词、优化按钮、形状）
│   │   │   ├── canvas/CanvasPreview.tsx   # 中间画布与生成蒙版动效
│   │   │   └── gallery/HistoryGallery.tsx # 右侧历史画廊
│   │   ├── hooks/useWebSocket.ts      # 自动重连的 WebSocket Hook
│   │   ├── lib/api.ts                 # 后端 API 封装
│   │   ├── store/useAppStore.tsx      # 全局状态（Context）
│   │   └── types.ts                   # 类型定义与常量
│   └── vite.config.ts                 # /api 与 /ws 代理到 FastAPI
├── backend/                           # FastAPI 后端
│   ├── app/
│   │   ├── config.py                  # 默认配置项
│   │   ├── database.py                # SQLite 建表与读写
│   │   ├── models.py                  # Pydantic Schemas
│   │   ├── main.py                    # 应用入口
│   │   ├── routers/
│   │   │   ├── config.py              # GET / PUT /api/config
│   │   │   ├── generate.py            # POST /api/generate
│   │   │   ├── history.py             # 历史记录
│   │   │   ├── models.py              # 模型列表
│   │   │   ├── prompt.py              # POST /api/prompt/optimize
│   │   │   └── system.py              # 状态接口 + WS /ws
│   │   └── services/
│   │       ├── config_store.py        # 本地 JSON 配置读写与动态生效
│   │       ├── openai_client.py       # OpenAI 兼容图像生成 + 图片落盘
│   │       ├── chat_client.py         # OpenAI 兼容 chat 客户端（提示词优化）
│   │       ├── task_queue.py          # 异步任务队列与进度广播
│   │       ├── comfyui_client.py      # ComfyUI 客户端（接口预留）
│   │       ├── mock_generator.py      # 本地占位图生成
│   │       └── ws_manager.py          # WebSocket 连接管理
│   ├── data/                          # 本地数据（不入库）
│   │   ├── config.json                # 应用配置（首次运行自动生成）
│   │   ├── pixforge.db                # SQLite 历史记录
│   │   └── outputs/                   # 生成的图片
│   ├── diagnose_size.py               # 接口尺寸参数诊断脚本
│   ├── requirements.txt
│   └── run.py
└── README.md
```

## 快速开始

### 环境要求

- Python 3.10+
- Node.js 18+

### 1. 启动后端

```bash
cd backend
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS / Linux
source .venv/bin/activate

pip install -r requirements.txt
python run.py
```

后端默认运行在 <http://127.0.0.1:8000>，接口文档见 <http://127.0.0.1:8000/docs>。

### 2. 启动前端

```bash
cd frontend
npm install
npm run dev
```

浏览器打开 <http://127.0.0.1:5173>。Vite 会把 `/api` 与 `/ws` 代理到后端。

### 3. 配置接口

点击右上角「设置」，分两个独立区块填写：

**图像生成**

| 字段 | 说明 |
| --- | --- |
| 接口地址 | OpenAI 兼容接口根地址，例如 `https://your-domain.com/v1` |
| API Key | 调用密钥，以 `Bearer` 方式发送 |
| 模型 | 图像生成模型名 |

**提示词优化**（可选，与生图接口可以是不同服务）

| 字段 | 说明 |
| --- | --- |
| 接口地址 | 兼容 `/chat/completions` 的接口根地址 |
| API Key | 该接口自己的密钥 |
| 文本模型 | 用于改写提示词的 chat 模型名 |

只需填接口地址即可开始生图；文本模型用于「优化提示词」按钮，二者互不影响。配置保存在 `backend/data/config.json`，修改后立即生效，无需重启。

### 4. 开始使用

1. 在左侧输入提示词，点击「开始生成」。
2. 画布显示生成蒙版动效，右侧画廊实时出现任务记录。
3. 生成完成后，主图右上角可关闭图片，方便重新生成。
4. 想让模型帮忙润色提示词，点击提示词标签右侧的「优化提示词」，返回的正向 / 反向提示词会自动回填。

## API 接口

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/api/status` | 服务状态与当前模式 |
| GET | `/api/config` | 读取配置 |
| PUT | `/api/config` | 局部更新配置 |
| GET | `/api/models` | 模型列表 |
| POST | `/api/generate` | 提交生成任务 |
| POST | `/api/generate/{id}/cancel` | 取消任务 |
| POST | `/api/prompt/optimize` | 优化提示词（需配置文本模型） |
| GET | `/api/history` | 历史记录 |
| DELETE | `/api/history/{id}` | 删除记录 |
| WS | `/ws` | 任务进度推送 |

接口约定：

- 图像生成：`POST {base_url}/images/generations`，请求头 `Authorization: Bearer {api_key}`，body 含 `model`、`prompt`、`n`、`size`。
- 提示词优化：`POST {text_base_url}/chat/completions`，要求模型返回 `positive_prompt` 与 `negative_prompt` 两个字段的 JSON。
- 尺寸：形状选项映射为接口支持的标准尺寸（正方形 `1024x1024`、竖图 `1024x1536`、横图 `1536x1024`）。部分中转接口可能忽略 `size`，可用 `backend/diagnose_size.py` 自测。

## 数据存储与隐私

- 配置：`backend/data/config.json`（含接口地址与 API Key）
- 历史：`backend/data/pixforge.db`（SQLite）
- 图片：`backend/data/outputs/`

以上本地数据均已在 `.gitignore` 中排除，**不会提交到仓库**。仓库中只保留一个 `backend/data/.gitkeep` 占位文件。请不要把填写了真实密钥的 `config.json` 手动加入版本控制。

## 说明

- `steps`、`cfg`、`seed` 等参数保留在数据结构中，但当前 OpenAI 兼容图像接口不使用，界面已不再展示前两项。
- 未配置任何接口地址时，后端回退到本地 Mock 占位图模式，方便离线体验界面。
- ComfyUI 客户端代码已保留，后续如需接入本地 ComfyUI，可在 `task_queue.py` 中切换推理分支。

## 许可

MIT
