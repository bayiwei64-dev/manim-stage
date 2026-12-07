# Manim Studio

> **所见即源码（What You See Is Source Code）的本地优先 Manim 可视化动画工作台**  
> 让数学教师、学生与科普创作者无需背诵 Python API，也能用可视化积木 + 直观时间轴制作 3Blue1Brown 风格的数学与科学动画，并实时生成干净、规范、可独立运行的 Manim Community Edition `.py` 代码。

[![Schema Version](https://img.shields.io/badge/Scene%20IR-v1.0-38BDF8.svg)](schema/scene.v1.schema.json)
[![Manim CE](https://img.shields.io/badge/Manim%20CE-v0.18%2B%20%2F%20v0.22-FACC15.svg)](https://www.manim.community/)
[![License: MIT](https://img.shields.io/badge/License-MIT-83C167.svg)](LICENSE)

---

## 核心特性

- **所见即源码（Single Source of Truth）**：所有积木、布局与时间轴均以结构化 **Scene JSON IR** 存储，前端纯 TypeScript 引擎实时（`<5ms`）确定性编译出 PEP8 规范、零注释污染的标准 Manim CE `.py` 脚本。导出的 `.py` 脱离本工具后可直接 `manim -qh scene.py SceneName` 渲染出完全一致的视频。
- **8 大高频教学积木 + 9 种经典动画**（Registry Pattern 插件化注册）：
  - **公式文本**：`MathTex`（内置 20+ LaTeX 快捷片段与 0ms KaTeX 实时预览）、`Text`（原生中英文免 LaTeX）
  - **坐标函数**：`Axes`（二维坐标系）、`function_plot`（内置递归下降安全表达式解析器，支持 `sin/cos/exp/log/sqrt/pi/e`、`^` 幂运算与隐式乘法如 `2x`，彻底杜绝 `eval` 注入）
  - **基础几何**：`Circle`、`Rectangle` / `RoundedRectangle`
  - **高亮标注**：`Arrow`、`SurroundingRectangle`（自动延迟声明以精准贴合移动后的对象位置）
  - **时间轴动画**：`Write`、`Create`、`FadeIn`、`TransformMatchingTex`、`Indicate`、`Circumscribe`、`MoveTo`、`Shift`、`FadeOut` + `Wait` 停顿与并行轨道编排
- **面向非程序员的友好排错与环境体检（Env Doctor）**：
  - 启动自动检测 `Python`、`Manim CE`、`FFmpeg`、`LaTeX`、`dvisvgm` 及 Windows `MiKTeX` 自动装包配置，缺失依赖一键复制修复命令。
  - **无 LaTeX 优雅降级**：未安装 LaTeX 时，仍可完整使用文字、坐标系（自动安全关闭刻度数字）、函数曲线与几何积木。
  - **双向源码映射（Out-of-Band SourceMap）**：点击积木或时间轴步骤自动高亮对应 Python 代码行；渲染报错时自动解析 Manim/LaTeX 日志并一键定位到出错积木。
- **双层高速缓存与隔离渲染**：
  - L1 SHA-256 内容哈希成品缓存（重复预览 `<10ms` 命中）+ L2 持久化 Manim `media_dir` 局部缓存。
  - **Windows 中文路径免疫**：渲染工作目录强制隔离到纯 ASCII 路径，彻底规避 `pdflatex` / `dvisvgm` 在中文目录下崩溃的经典痛点。
  - 单飞抢占队列 + 完整子进程树清理，连续预览不卡死、不留孤儿进程。
- **多档画质导出与自由代码模式**：支持 `360p12 极速草稿` / `480p15 标清预览` / `720p30 高清` / `1080p60 全高清` MP4 导出、`.py` 下载、`.json` 工程保存导入，并支持显式解锁手改 Python 代码后直接渲染。

---

## 工作台布局一览

| 区域 | 核心功能 |
| :--- | :--- |
| **顶栏 (TopBar)** | 场景标题编辑、4 套内置教学模板切换、Undo/Redo、环境体检状态灯、4 档画质选择、渲染/取消（`Ctrl+Enter`）以及 MP4 / `.py` / `.json` 导入导出 |
| **左侧栏 (积木库 & 大纲)** | 4 分组 8 类 Manim 积木一键添加（无 LaTeX 时智能标注 `MathTex`）+ 场景对象大纲（复制、安全删除、诊断徽标） |
| **中央舞台 (预览 & 源码)** | 一键切换「视频预览」（含 0ms 2D Manim 坐标示意图叠加）与「实时 `.py` 源码」（CodeMirror 6 双向 `SourceMap` 行高亮 + 解锁自由编辑） |
| **右侧属性面板 (Inspector)** | 由 Registry 动态驱动的三标签属性编辑：内置 KaTeX 0ms 实时公式预览、安全表达式实时校验、3B1B 色板与三模式位置布局 |
| **底部时间轴 (Timeline)** | 横向分步卡片流，支持 `+ 并行动画` 组合、步骤排序、禁用跳过、`Wait` 停顿与预计总时长统计 |

---

## 系统架构

```mermaid
flowchart LR
    subgraph Frontend["前端工作台 (React + TypeScript + Vite + Tailwind)"]
        UI["四栏编辑器\n积木库 / 舞台 / 属性 / 时间轴"]
        Store["Zustand + Immer + Zundo\n(SceneDocument IR + 撤销/重做)"]
        Core["Pure TS Core Engine\nRegistry · Validator · Sanitizer · Compiler"]
        CodeView["CodeMirror 6 源码视图\n(Out-of-Band SourceMap 双向高亮)"]
        UI <--> Store
        Store --> Core
        Core -->|"干净 .py + SourceMap + Diagnostics"| CodeView
    end

    subgraph Backend["本地渲染服务 (Python FastAPI · 127.0.0.1:8765)"]
        Env["Env Doctor\n环境体检 & PATH 探测"]
        Pre["AST Preflight\n语法与 LaTeX 预检"]
        Mgr["Render Manager\nL1 SHA-256 缓存 + 单飞队列 + SSE"]
        Err["Error Parser\nTraceback / TeX .log 结构化解析"]
        WorkDir["纯 ASCII 隔离渲染目录\ncache/ · media/ · jobs/"]
        Pre --> Mgr --> WorkDir
        Mgr --> Err
    end

    Manim["本地 Manim CE + FFmpeg + LaTeX"]

    Core -->|"POST /api/render (code, quality)"| Pre
    Mgr -->|"SSE 实时进度/日志 + HTTP Range MP4"| UI
    Env <-->|"GET /api/env"| UI
    WorkDir <--> Manim
```

---

## 内置教学模板

工作台预置 4 套开箱即用的教学模板（同时以 JSON 文件形式保存在 [`examples/templates/`](examples/templates/)）：

| 模板 ID | 模板名称 | 分类 | 是否需 LaTeX | 亮点演示 |
| :--- | :--- | :--- | :---: | :--- |
| `geometry-basics` *(默认)* | **几何与文字入门（免 LaTeX）** | 入门基础 | 否 | 中文标题、圆形/圆角矩形、箭头、平移动画、延迟高亮框 |
| `quadratic-explorer` | **二次函数图像分析（免 LaTeX）** | 函数图像 | 否 | `Axes` + `x**2` 与 `0.5*x**2 - 1` 双曲线对比与箭头批注 |
| `sine-derivative` | **正弦函数与导数推导** | 微积分 | 是 | `sin(x)` / `cos(x)` 曲线联动 + `TransformMatchingTex` 求导变形 |
| `pythagorean-proof` | **勾股定理公式推导** | 公式推导 | 是 | 多步 `MathTex` 移项开方变形 + `Circumscribe` 圈选强调 |

---

## 快速开始（Windows / macOS / Linux）

### 前置依赖

- **Node.js 18+**（推荐 20 LTS）
- **Python 3.11 ~ 3.12**（`requires-python >= 3.11`，推荐 `uv` 或 `venv`）
- **FFmpeg**（用于 Manim 合成 MP4 视频）
- **LaTeX 发行版**（可选：仅渲染 `MathTex` 公式与坐标系刻度数字时需要；Windows 推荐 TeX Live 或 MiKTeX，macOS 推荐 MacTeX / BasicTeX，Linux 推荐 TeX Live）

### 方式一：一键启动脚本（推荐）

**Windows（零命令行双点即用 / PowerShell）：**

- 直接在资源管理器中双击根目录的 **`start.bat`**（自动启动前后端并在就绪后打开浏览器），或在 PowerShell 中运行：

```powershell
.\scripts\dev.ps1 -OpenBrowser
```

**macOS / Linux:**

```bash
chmod +x ./scripts/dev.sh
./scripts/dev.sh
```

启动后在浏览器访问：**http://localhost:5173**（后端 API 运行在 `http://127.0.0.1:8765`）。

### 方式二：手动分步启动

#### 1. 安装并启动后端

```bash
cd backend
python -m venv .venv
```

- **Windows (PowerShell)**:
  ```powershell
  .\.venv\Scripts\Activate.ps1
  pip install -e ".[dev]"
  uvicorn app.main:app --host 127.0.0.1 --port 8765 --reload
  ```
- **macOS / Linux**:
  ```bash
  source .venv/bin/activate
  pip install -e ".[dev]"
  uvicorn app.main:app --host 127.0.0.1 --port 8765 --reload
  ```

> **Windows MiKTeX 提示**：为避免无头子进程渲染公式时弹出交互式装包窗口导致卡死，建议运行：
> ```powershell
> initexmf --set-config-value [MPM]AutoInstall=1
> ```

#### 2. 安装并启动前端

```bash
cd frontend
npm install
npm run dev
```

---

## 运行测试

```bash
# 前端 Core Engine 单元测试（表达式安全解析、Codegen、校验器、模板）
cd frontend
npm test
npm run build

# 后端 API、缓存、错误解析与 Manim 集成测试
cd backend
pytest tests -v
```

---

## 目录结构

```text
manim-studio/
├── frontend/
│   ├── src/
│   │   ├── core/            # 纯 TypeScript 核心引擎（IR、Zod Schema、Registry、Codegen、Validator、Sanitizer）
│   │   ├── templates/       # 4 套内置教学模板
│   │   ├── store/           # Zustand + Immer + Zundo 状态管理
│   │   ├── services/        # FastAPI / SSE 客户端
│   │   └── components/      # 四栏工作台 UI 组件（积木库、舞台、源码视图、属性面板、时间轴、EnvDoctor）
│   └── tests/               # Vitest 单元测试套件
├── backend/
│   ├── app/                 # FastAPI 路由、Env Doctor、Preflight、Render Manager、Error Parser
│   └── tests/               # Pytest 单元与 Manim 集成测试
├── schema/
│   └── scene.v1.schema.json # SceneDocument v1.0 JSON Schema (Draft 2020-12)
├── examples/
│   └── templates/           # 可直接导入的示例工程 JSON 文件
├── docs/
│   └── contributing-a-node.md # 5 分钟新增 Manim 对象/动画积木教程
└── scripts/                 # 跨平台一键开发启动脚本
```

---

## 路线图（Roadmap）

- [x] **v1.0 MVP**：Scene JSON IR v1.0、Registry 模式（8 对象 + 9 动画）、实时 `.py` 生成与 SourceMap、Env Doctor 与无 LaTeX 降级、双层缓存 + SSE 流式渲染、4 套教学模板。
- [ ] **v1.1**：更多几何与微积分积木（`Dot`、`Line`、`NumberPlane`、`VGroup`、`ValueTracker` + 切线/面积动点 `always_redraw`）。
- [ ] **v1.2**：画布可视化直接拖拽定位与对齐参考线、社区模板分享市场。
- [ ] **v1.3**：多场景分镜管理（多 Scene 拼接导出）与旁白字幕/配音轨对齐。

---

## 参与贡献

欢迎教师、开发者与 Manim 爱好者一起共建！

- 阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 了解开发环境与 PR 规范。
- 阅读 [5 分钟新增一个 Manim 积木教程](docs/contributing-a-node.md)，只需新增 1 个 Descriptor 文件即可扩展新对象或新动画！

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
