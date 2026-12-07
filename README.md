# Manim Studio

> **所见即源码（What You See Is Source Code）的本地优先 Manim 可视化动画工作台**  
> 让数学教师、学生与科普创作者无需背诵 Python API，也能用 **Figma 级交互画布 + 一键公式推导向导 + 可视化时间轴** 轻松制作 3Blue1Brown 风格的横屏/竖屏数学与科学动画，并实时生成干净、规范、可独立运行的 Manim Community Edition `.py` 代码。

[![Version](https://img.shields.io/badge/Manim%20Studio-v2.0-38BDF8.svg)](README.md)
[![Schema Version](https://img.shields.io/badge/Scene%20IR-v1.0-A78BFA.svg)](schema/scene.v1.schema.json)
[![Manim CE](https://img.shields.io/badge/Manim%20CE-v0.18%2B%20%2F%20v0.22-FACC15.svg)](https://www.manim.community/)
[![License: MIT](https://img.shields.io/badge/License-MIT-83C167.svg)](LICENSE)

---

## 核心特性（v2.0 全面升级）

- **所见即源码（Single Source of Truth）**：所有积木、布局与时间轴均以结构化 **Scene JSON IR** 存储，前端纯 TypeScript 引擎实时（`<5ms`）确定性编译出 PEP8 规范、零机器注释污染的标准 Manim CE `.py` 脚本。支持 **50/50 双栏分屏视图**（左侧画布/视频，右侧 CodeMirror 6 源码双向高亮），导出的 `.py` 可直接运行 `manim -qh scene.py SceneName` 产出完全一致的视频。
- **Figma 级 60fps 直接拖拽画布（Interactive World-Space Canvas）**：
  - 支持直接拖拽定位任意积木、磁吸对齐参考线（居中轴、对象对齐、0.25 网格，按住 `Alt` 自由拖动）、悬浮世界坐标 `(x, y)` 读数与快捷操作条；
  - 支持几何控制柄直接调节圆形半径、矩形尺寸以及箭头/线段起终点；
  - 画布上实时渲染 **0ms 真 KaTeX 数学公式**、函数曲线与 `axes.c2p(x, y)` 绑定切点；完整拖拽自动合并为单次 Undo。
- **✨ 一键公式推导向导（1-Click Formula Derivation）**：
  - 选中任意 `MathTex` 公式点击「推导下一步」，输入新公式即可自动识别公共安全子串（`autoIsolateLatexTokens`，自动规避切片 `\sin`/`\pi` 等命令或断开上标的风险），一键创建目标公式并接入 `TransformMatchingTex` 平滑变形步骤！
- **12 大高频教学积木 + 12 种经典动画**（Registry Pattern 插件化注册）：
  - **公式文本**：`MathTex`（20+ LaTeX 快捷片段 + 0ms KaTeX 预览）、`Text`（原生中英文免 LaTeX）
  - **坐标函数**：`Axes`（二维坐标系）、`function_plot`（纯递归下降安全表达式解析器，支持 `sin/cos/exp/log/sqrt/pi/e`、`^` 与隐式乘法 `2x`，彻底杜绝 `eval` 注入）、`NumberLine`（数轴，支持旋转角度）
  - **基础几何**：`Circle`、`Rectangle` / `RoundedRectangle`、`Dot`（支持自由坐标或绑定 `axes.c2p(x, y)`）、`Line` / `DashedLine`（实线与虚线切线/辅助线）
  - **高亮标注**：`Arrow`、`SurroundingRectangle`（延迟声明自动跟随实时位置）、`Brace`（大括号标注，支持中文免 LaTeX 文本与 LaTeX 公式）
  - **时间轴动画**：`Write`、`Create`、`FadeIn`、`GrowFromCenter`、`TransformMatchingTex`、`Indicate`、`Circumscribe`、`SetColor`、`MoveTo`、`Shift`、`Scale`、`FadeOut` + `Wait` 停顿与并行轨道编排
- **专业视频播放器 + 播放头联动时间轴**：
  - 内置进度条步骤刻度标记、逐帧微调（`±1/15s`）、`0.5× ~ 2×` 倍速、循环播放、**一键截取高清 PNG 静帧**；
  - 时间轴内置时间刻度尺与实时播放头高亮，点击步骤时间戳即可精准跳转视频，支持拖拽排序与一键复制步骤。
- **多画幅短视频 & GIF 导出 + 本地作品库**：
  - 原生支持 **`16:9` 横屏 / `9:16` 竖屏短视频（B站/抖音/小红书）/ `1:1` 方形**（前后端统一精确正方形像素 `frame_width`/`frame_height`，圆永不拉伸）；
  - 支持 `360p12` / `480p15` / `720p30` / `1080p60` **MP4** 导出、**GIF 动图** 导出、`.py` 下载、`.json` 导入导出，以及浏览器 **我的本地作品库** 与 **自动预览开关**。
- **环境体检（Env Doctor）与无 LaTeX 优雅降级**：
  - 启动自动检测 `Python`、`Manim CE`、`FFmpeg`、`LaTeX`、`dvisvgm` 及 Windows `MiKTeX` 配置，内置缓存统计与一键清理；
  - 未安装 LaTeX 时自动安全降级 `Axes`/`NumberLine` 刻度数字与 `Brace` 标注，零 LaTeX 场景依然流畅渲染；
  - **Windows 中文路径免疫**：渲染隔离于纯 ASCII 工作目录，L1 SHA-256 缓存 `<10ms` 秒开 + 实时中文分段进度解析 + 结构化中文报错定位。

---

## 工作台布局一览

| 区域 | 核心功能 |
| :--- | :--- |
| **顶栏 (TopBar)** | 场景标题编辑、模板中心（7 套模板预览卡片）、我的本地作品库、Undo/Redo、自动预览开关、环境体检状态灯、4 档画质选择、渲染/取消（`Ctrl+Enter`）、MP4 / GIF / `.py` / `.json` 导入导出与快捷键速查（`?`） |
| **左侧栏 (积木库 & 大纲)** | 4 分组 12 类 Manim 积木一键添加（无 LaTeX 时智能标注）+ 场景对象大纲（复制、安全删除、诊断徽标），支持拖拽调节栏宽 |
| **中央舞台 (4 模式切换)** | `画布排布`（60fps 拖拽 + 磁吸对齐 + 真 KaTeX）/ `视频预览`（专业播放器 + PNG 截屏 + 示意图叠加）/ `双栏分屏`（50/50 实时源码对照）/ `实时 .py`（CodeMirror 6 双向 `SourceMap` 行高亮 + 解锁自由编辑）+ `F` 专注全屏模式 |
| **右侧属性面板 (Inspector)** | 由 Registry 动态驱动的三标签属性编辑：内置 **✨ 一键公式推导向导**、KaTeX 0ms 实时预览、安全表达式校验、3B1B 色板、三模式位置布局与「⚡ 快速添加动画」快捷条 |
| **底部时间轴 (Timeline)** | 带时间刻度尺与实时播放头的横向卡片时间轴，支持步骤拖拽排序、点击时间戳联动视频跳转、并行动画组合、复制/禁用与 `Wait` 停顿 |

---

## 系统架构

```mermaid
flowchart LR
    subgraph Frontend["前端工作台 (React + TypeScript + Vite + Tailwind)"]
        Canvas["交互式世界坐标画布\n拖拽 · 磁吸 · 几何手柄 · KaTeX"]
        Store["Zustand + Immer + Zundo\n(SceneDocument IR · 撤销合并 · 本地作品库)"]
        Core["Pure TS Core Engine\n12 Objects · 12 Animations · Sanitizer · Compiler"]
        CodeView["CodeMirror 6 & 专业视频播放器\n(SourceMap 双向高亮 · 播放头联动)"]
        Canvas <--> Store
        Store --> Core
        Core -->|"干净 .py + SourceMap + Schedule + Diagnostics"| CodeView
    end

    subgraph Backend["本地渲染服务 (Python FastAPI · 127.0.0.1:8765)"]
        Env["Env Doctor\n环境体检 & PATH 探测"]
        Pre["AST Preflight\n语法与 LaTeX 预检"]
        Mgr["Render Manager\nL1 SHA-256 缓存 + 多画幅 manim.cfg + 中文进度 SSE"]
        Err["Error Parser\nTraceback / TeX .log 结构化解析"]
        WorkDir["纯 ASCII 隔离渲染目录\ncache/ · media/ · jobs/"]
        Pre --> Mgr --> WorkDir
        Mgr --> Err
    end

    Manim["本地 Manim CE + FFmpeg + LaTeX"]

    Core -->|"POST /api/render (code, quality, aspectRatio, outputFormat)"| Pre
    Mgr -->|"SSE 进度/日志 + HTTP Range MP4 / GIF"| CodeView
    Env <-->|"GET /api/env"| Frontend
    WorkDir <--> Manim
```

---

## 内置教学模板（7 套开箱即用）

工作台「模板中心」预置 7 套分类模板（同时以 JSON 文件形式保存在 [`examples/templates/`](examples/templates/)）：

| 模板 ID | 模板名称 | 分类 | 画幅 | 需 LaTeX | 亮点演示 |
| :--- | :--- | :--- | :---: | :---: | :--- |
| `geometry-basics` *(默认)* | **几何与文字入门（免 LaTeX）** | 几何演示 | `16:9` | 否 | 中文标题、圆形/圆角矩形、箭头、平移与延迟高亮框 |
| `quadratic-explorer` | **二次函数图像分析（免 LaTeX）** | 函数图像 | `16:9` | 否 | `Axes` + `x**2` 与 `0.5*x**2 - 1` 双曲线对比与箭头批注 |
| `tangent-analysis` | **函数切点与大括号标注（免 LaTeX）** | 函数图像 | `16:9` | 否 | `axes.c2p` 数据绑定切点、虚线切线、`Scale` 与中文 `Brace` |
| `number-line-interval` | **数轴区间与动态变色（免 LaTeX）** | 几何演示 | `16:9` | 否 | `NumberLine`、区间端点与高亮线段、`Brace`、`SetColor` & `Scale` |
| `sine-derivative` | **正弦函数与导数推导** | 数学推导 | `16:9` | 是 | `sin(x)` / `cos(x)` 曲线联动 + `TransformMatchingTex` 求导变形 |
| `pythagorean-proof` | **勾股定理公式推导** | 数学推导 | `16:9` | 是 | 多步 `MathTex` 移项开方变形 + `Circumscribe` 圈选强调 |
| `euler-shorts` | **欧拉公式之美（9:16 竖屏短视频）** | 竖屏短视频 | `9:16` | 是 | 9:16 复平面单位圆、旋转向量、欧拉公式变形至 `e^(iπ) + 1 = 0` |

---

## 快速开始（Windows / macOS / Linux）

### 前置依赖

- **Node.js 18+**（推荐 20 LTS）
- **Python 3.11 ~ 3.12**（`requires-python >= 3.11`，推荐 `uv` 或 `venv`）
- **FFmpeg**（用于 Manim 合成 MP4 / GIF 视频）
- **LaTeX 发行版**（可选：仅渲染 `MathTex` 公式与刻度数字时需要；Windows 推荐 TeX Live 或 MiKTeX，macOS 推荐 MacTeX / BasicTeX，Linux 推荐 TeX Live）

### 方式一：一键启动脚本（推荐）

**Windows (PowerShell):**

```powershell
.\scripts\dev.ps1
```

**macOS / Linux:**

```bash
chmod +x ./scripts/dev.sh
./scripts/dev.sh
```

启动后在浏览器访问：**http://localhost:5173**（后端 API 运行在 `http://127.0.0.1:8765`，接口文档 `http://127.0.0.1:8765/docs`）。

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

> **Windows MiKTeX 提示**：若使用 MiKTeX，为避免无头子进程渲染公式时弹出交互式装包窗口导致卡死，建议运行：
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
# 前端 Core Engine 单元测试（表达式安全解析、Codegen、校验器、辅助工具、7 套模板）
cd frontend
npm test
npm run build

# 后端 API、多画幅/GIF 导出、缓存、错误解析与 Manim 集成测试
cd backend
pytest tests -v
```

---

## 目录结构

```text
manim-studio/
├── frontend/
│   ├── src/
│   │   ├── core/            # 纯 TypeScript 核心引擎（IR、Zod、12 对象 + 12 动画 Registry、Codegen、Validator、Sanitizer、Helpers）
│   │   ├── templates/       # 7 套内置教学模板（含 9:16 竖屏短视频模板）
│   │   ├── store/           # Zustand + Immer + Zundo（撤销合并、一键公式推导、本地作品库）
│   │   ├── services/        # FastAPI / SSE / GIF / 缓存管理客户端
│   │   └── components/      # 可缩放四栏工作台（交互画布、专业播放器、双栏源码、推导向导、播放头时间轴、模板中心/作品库弹窗）
│   └── tests/               # Vitest 单元测试套件
├── backend/
│   ├── app/                 # FastAPI 路由、Env Doctor、Preflight、多画幅/GIF Render Manager、进度与错误解析器
│   └── tests/               # Pytest 单元与 Manim 真机集成测试
├── schema/
│   └── scene.v1.schema.json # SceneDocument v1.0 JSON Schema (Draft 2020-12)
├── examples/
│   └── templates/           # 7 套可直接导入的示例工程 JSON 文件
├── docs/
│   └── contributing-a-node.md # 5 分钟新增 Manim 对象/动画积木教程
└── scripts/                 # 跨平台一键开发启动脚本
```

---

## 路线图（Roadmap）

- [x] **v1.0**：Scene JSON IR v1.0、Registry 模式（8 对象 + 9 动画）、实时 `.py` 生成与 SourceMap、Env Doctor 与无 LaTeX 降级、双层缓存 + SSE 流式渲染、4 套教学模板。
- [x] **v2.0**：Figma 级交互式拖拽画布（磁吸参考线 + 几何手柄 + 画布真 KaTeX）、50/50 双栏分屏与专注模式、一键公式推导向导、专业视频播放器 + 播放头联动时间轴、12 对象 + 12 动画、9:16 竖屏短视频 + GIF 导出、7 套模板中心与本地作品库。
- [ ] **v2.1**：`ValueTracker` 动态参数滑块与 `always_redraw` 切线/面积联动动点、`VGroup` 编组操作。
- [ ] **v2.2**：多场景分镜拼接导出、配音/字幕时间轨对齐与社区模板市场。

---

## 参与贡献

欢迎教师、开发者与 Manim 爱好者一起共建！

- 阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 了解开发环境与 PR 规范。
- 阅读 [5 分钟新增一个 Manim 积木教程](docs/contributing-a-node.md)，只需新增 1 个 Descriptor 文件即可扩展新对象或新动画！

## 许可证

本项目基于 [MIT License](LICENSE) 开源。
