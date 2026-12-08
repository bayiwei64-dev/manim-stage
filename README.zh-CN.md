# ManimStage

[English](README.md) | **简体中文**

**面向 Manim Community Edition 的本地优先 2D 可视化工作台——将结构化场景 JSON 编译为干净、可独立运行的标准 `.py` 源码。**

*专注 **2D** 数学图像、几何推导与公式动画（适配 Manim CE `v0.18–v0.22`）——零私有运行时锁定，导出即标准代码。*

[![CI](https://github.com/bayiwei64-dev/manim-stage/actions/workflows/ci.yml/badge.svg)](https://github.com/bayiwei64-dev/manim-stage/actions/workflows/ci.yml)
[![Version v2.2.0](https://img.shields.io/badge/Version-v2.2.0-6366F1.svg)](https://github.com/bayiwei64-dev/manim-stage/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-94A3B8.svg)](LICENSE)
[![Python 3.11+](https://img.shields.io/badge/Python-3.11%2B-83C167.svg)](backend/pyproject.toml)
[![Manim CE v0.18–v0.22](https://img.shields.io/badge/Manim%20CE-v0.18%E2%80%93v0.22-FACC15.svg)](https://www.manim.community/)

### 30 秒上手 · 3 种使用方式

| 方式 | 最适合人群 | 上手耗时 | 如何开始 |
| :--- | :--- | :---: | :--- |
| **1. 在线 Playground** | 零安装浏览器抢先体验（2D 可视化编排、实时 KaTeX 预览、导出 `.py`） | **0 秒** | 打开 **[bayiwei64-dev.github.io/manim-stage](https://bayiwei64-dev.github.io/manim-stage/)** *（100% 浏览器端运行，无需后端）* |
| **2. 独立桌面版（推荐）** | 零命令行基础的新手与教师，直接本地渲染 MP4 / GIF / WebM / PNG | **双击即用** | 前往 **[GitHub Releases](https://github.com/bayiwei64-dev/manim-stage/releases)** 下载 **Windows (`.exe`)**、**macOS Apple Silicon (`.dmg`)** 或 **Linux (`.AppImage`)** 安装包 *（已内置 Python 3.12、Manim CE 与 FFmpeg）* |
| **3. 开发者 / CLI 安装** | 开源贡献者或已有 Python / Manim 环境的开发者 | **2 分钟** | Windows 双击 [`start.bat`](start.bat) / macOS & Linux 运行 `./scripts/dev.sh`，或执行 `pip install -e backend && manim-stage` |

> **桌面版首次使用提示：**
> - **Windows SmartScreen 提示**：开源社区安装包暂未购买商业代码签名证书，Windows 首次启动可能弹出「Windows 已保护你的电脑」——点击 **更多信息 → 仍要运行** 即可正常使用。
> - **数学公式组件（`MathTex` / TinyTeX）**：纯文本、几何图形、函数曲线与动态微积分模板开箱即用、无需 LaTeX；需要渲染 `MathTex` 公式时，打开应用内 **环境体检** 点击 **一键安装数学公式组件 (TinyTeX)** 即可按需自动配置。

![ManimStage 2D 可视化工作台总览](docs/assets/workbench-en.png)

---

## 真实渲染效果示例

以下三组 GIF 均由 ManimStage 内置模板直接导出，并使用本地 **Manim CE `v0.22.1`** 原生渲染生成（无后期剪辑）：

| 微积分动点切线与面积扫描（16:9 · 免 LaTeX） | 正弦函数与导数推导（16:9 · LaTeX） | 欧拉公式之美（9:16 竖屏 · LaTeX） |
| :---: | :---: | :---: |
| <img src="docs/assets/demo-calculus-sweep.gif" width="300" alt="ManimStage 渲染的微积分动点切线与面积扫描" /> | <img src="docs/assets/demo-sine-derivative.gif" width="300" alt="ManimStage 渲染的正弦函数与导数推导" /> | <img src="docs/assets/demo-euler-shorts.gif" width="168" alt="ManimStage 渲染的 9:16 竖屏欧拉公式动画" /> |
| `ValueTracker` + `always_redraw` 动态积分面积、曲线动点与屏幕空间切线 | `MathTex` + `TransformMatchingTex` 公式变形与 `SurroundingRectangle` / `Indicate` 高亮 | 竖屏 `config.frame_width = 4.5` 复平面单位圆与欧拉恒等式推导 |

---

## 零锁定逃生舱（Zero Lock-In）

ManimStage 将 `.manim-stage.json` 作为结构化 2D 场景 IR，在浏览器端直接编译为清晰、符合 PEP8 风格的 Manim CE Python 代码——**不依赖任何私有运行时库，也不在源码中注入标记注释**。

以下是由上方 `sine-derivative` 模板**原样编译导出、未经修改的完整 `.py` 代码**：

```python
from manim import *
import numpy as np


class SineDerivativeScene(Scene):
    def construct(self):
        self.camera.background_color = "#0F172A"

        # Objects
        title = Text("Sine Function and Its Derivative", font_size=38, color="#FFFFFF", weight=BOLD)
        title.to_edge(UP, buff=0.45)

        axes_1 = Axes(
            x_range=[-3.5, 3.5, 1],
            y_range=[-1.5, 1.5, 1],
            x_length=8.5,
            y_length=3.6,
            tips=True,
            axis_config={"color": "#94A3B8", "include_numbers": True},
        )
        axes_1.move_to([0, 0.25, 0])

        graph_sin = axes_1.plot(lambda x: np.sin(x), x_range=[-3.14, 3.14], color="#38BDF8", stroke_width=4.5)

        graph_cos = axes_1.plot(lambda x: np.cos(x), x_range=[-3.14, 3.14], color="#FACC15", stroke_width=4.5)

        formula_sin = MathTex(r"f(x) = \sin(x)", substrings_to_isolate=[r"x", r"="], font_size=46, color="#38BDF8")
        formula_sin.to_edge(DOWN, buff=0.55)

        formula_cos = MathTex(r"f'(x) = \cos(x)", substrings_to_isolate=[r"x", r"="], font_size=46, color="#FACC15")
        formula_cos.to_edge(DOWN, buff=0.55)

        # Timeline
        self.play(FadeIn(title, shift=DOWN * 0.25), run_time=0.8)
        self.play(Create(axes_1), run_time=1.2)
        self.play(
            Create(graph_sin),
            Write(formula_sin),
            run_time=1.5,
        )
        self.wait(0.8)
        self.play(
            TransformMatchingTex(formula_sin, formula_cos),
            Create(graph_cos),
            run_time=1.5,
        )
        highlight_formula = SurroundingRectangle(formula_cos, color="#FACC15", buff=0.3, corner_radius=0.14, stroke_width=3.5, fill_opacity=0.08)
        self.play(Create(highlight_formula), run_time=0.8)
        self.play(Indicate(formula_cos, color="#FACC15", scale_factor=1.08), run_time=1)
        self.wait(1.4)
```

导出后可随时彻底脱离 ManimStage，用原生 Manim CE 直接渲染出完全一致的结果：

```bash
manim -qh sine_derivative.py SineDerivativeScene
```

动态联动模板（如 `calculus-dynamic`）同样导出标准 `ValueTracker` + `always_redraw` 代码（`manim -qh calculus_dynamic.py CalculusDynamicScene`）。非 `16:9` 画幅（`9:16` / `1:1`）导出时会在 `config.frame_width` 上方附带简洁的命令行分辨率提示注释（如 `-r 480,854` 或 `-r 600,600`），避免脱离工作台单独运行时像素拉伸。

---

## 为什么选择 ManimStage？（客观定位对比）

不同工具面向不同的制作阶段。ManimStage 的定位是与代码优先工作流互补，而非替代它：

| 工具 | 工作流 | 代码输出 | 最适用场景 | 权衡取舍 |
| :--- | :--- | :--- | :--- | :--- |
| **ManimStage** | 可视化 2D 场景 JSON → 交互画布与时间轴 → 本地 Manim CE 渲染 | 确定性、独立可运行的标准 Manim CE `.py` + 带外 `SourceMap` | 快速 2D 排版、公式推导、课程/演讲演示，以及导出后再用代码深度扩展的原型 | 仅专注 2D Manim CE；复杂自定义 updater 或算法逻辑仍适合手写 Python |
| **VS Code + Manim Sideview** | 代码优先 IDE + 侧边实时预览 | 手写 Python（完整 Manim API） | 含复杂自定义 Mobject、循环生成、数据驱动或 3D 的专业场景 | 手动微调坐标排版耗时较高，对非程序员上手门槛较高 |
| **PyQt `manim-studio`** | 直接耦合 Manim 运行时与 Qt 控件的桌面 GUI | 直接与 Python/Qt 运行时交互 | 偏好 Python 原生桌面环境的交互式探索 | 与桌面运行时耦合较深，不提供纯浏览器无后端 Playground |
| **AI 提示词生成 Manim 工具** | 自然语言描述 → 大模型生成脚本 | 非确定性的生成代码 | 快速起草初始思路或一次性草稿 | 时间轴节奏与精确排版较难微调，偶发 API 版本漂移与调试成本 |

关于 Manim 社区真实痛点与现有工具的逐项对比，请参阅 [`docs/competitive-audit.md`](docs/competitive-audit.md)。

---

## 核心 2D 能力

- **14 种 2D 积木对象（Registry 注册表架构）**：
  - **数学与文字**：`MathTex`（内置常用 LaTeX 片段 + 即时 KaTeX 预览）、`Text`（免 LaTeX 原生 Unicode 文本）
  - **图像与参数联动**：`Axes`、`function_plot`（白名单递归下降解析器）、`Area`（静态或绑定 `ValueTracker` 的动态积分面积）、`NumberLine`（支持任意旋转角）、非可视参数控制器 `ValueTracker`
  - **几何图形**：`Circle`、`Rectangle` / `RoundedRectangle`、`Dot`（世界坐标 / `axes.c2p` / 动态 `axes.i2gp`）、`Line` / `DashedLine`（两点连线或屏幕空间动态切线）
  - **标注组件**：`Arrow`、`SurroundingRectangle`（惰性声明）、`Brace`（惰性声明，支持纯文本或 LaTeX）
- **13 种动画与三步引导流**：`Write`、`Create`、`FadeIn`、`GrowFromCenter`、`TransformMatchingTex`、`Indicate`、`Circumscribe`、`SetColor`、`MoveTo`、`Shift`、`Scale`、`SetValue`、`FadeOut`，以及 `Wait` 停顿卡片、并行动作编排与**一键清场**（仅对当前活跃可视对象生成 `FadeOut`）。
- **交互式 2D 世界坐标画布**：直接拖拽与磁吸对齐（`0.15` 世界单位，按住 `Alt` 临时关闭）、几何控制柄、拖拽合并撤销，以及无需等待 `pdflatex` 的即时 KaTeX 公式渲染。
- **一键公式推导与静态防错校验**：选中 `MathTex` 自动提取公共片段（`autoIsolateLatexTokens`）生成 `TransformMatchingTex`，并在渲染前主动提示 `MathTex` 中误填中文/非 ASCII 字符、不安全的 `substrings_to_isolate` 拆词，以及切换 `16:9`↔`9:16`/`1:1` 时的对象出界风险。
- **稳健的本地渲染引擎**：支持**单步快速预览**（`self.next_section(skip_animations=...)`）、单步**静态帧 PNG（`-s`）**、双车道队列（预览可抢占 vs 导出独立 FIFO）、L1 SHA-256 内容哈希缓存（清理缓存同时释放 `media/videos` 临时碎片）、**局部缓存损坏自愈**（遇到 `InvalidDataError` / `partial_movie_files` 损坏时自动清理并禁用缓存重试一次），以及 50/50 **双栏分屏**（联动 CodeMirror 6 高亮）。
- **多画幅与高兼容媒体导出**：支持 `16:9`、`9:16`、`1:1` 方像素画幅；**MP4** 自动执行零重编码 `ffmpeg -movflags +faststart` 封装（确保 Safari、微信、网页与 PowerPoint Online 秒开起播），同时支持 **GIF / 透明 GIF**、**透明 WebM（VP9 Alpha）** 与 **透明 PNG**（带棋盘格预览）。
- **完整中英文双语与无 LaTeX 优雅降级**：界面、属性面板、校验诊断与环境体检一键切换 `EN / 中文`。未安装 LaTeX 时，纯文本、几何图形、函数曲线与动态微积分模板均可正常渲染，坐标轴与数轴会自动避开 LaTeX 刻度标签。

### 内置教学模板（`examples/templates/`）

全部 8 套模板均同时提供中文版与纯 ASCII 英文版：

| 模板 ID | 画幅 | LaTeX | 核心展示内容 |
| :--- | :---: | :---: | :--- |
| `geometry-basics` *（默认）* | `16:9` | 否 | 图形、箭头、平移与惰性高亮框 |
| `calculus-dynamic` | `16:9` | 否 | `ValueTracker` + `always_redraw` 动态积分面积、动点与屏幕空间切线 |
| `quadratic-explorer` | `16:9` | 否 | `Axes` 双抛物线对比（`x**2` 与 `0.5*x**2 - 1`） |
| `tangent-analysis` | `16:9` | 否 | `axes.c2p` 切点、`DashedLine` 虚线、`Scale` 缩放与 `Brace` 标注 |
| `number-line-interval` | `16:9` | 否 | `NumberLine` 数轴、闭区间线段、`Brace`、`SetColor` 与 `Scale` |
| `sine-derivative` | `16:9` | 是 | `sin(x)` / `cos(x)` 函数曲线联动与 `TransformMatchingTex` 推导 |
| `pythagorean-proof` | `16:9` | 是 | 多步链式 `TransformMatchingTex` 与 `Circumscribe` |
| `euler-shorts` | `9:16` | 是 | 竖屏复平面单位圆与欧拉恒等式变形 |

---

## Manim 版本兼容性

> **重要说明**：ManimStage 仅适配 **2D Manim Community Edition（`v0.18–v0.22`）**。  
> **不兼容 `manimgl`**（3Blue1Brown 的 OpenGL 版本）。

---

## 详细安装与快速开始

### 方式 1：在线 Playground（0 秒纯浏览器体验）

本地构建或部署零后端静态版——100% 在浏览器内完成 2D 排版、实时 KaTeX 预览与 `.py` 代码生成：

```bash
cd frontend
npm install
VITE_PLAYGROUND_MODE=true npm run build
```

将 `frontend/dist` 部署至任意静态托管服务，或使用 [`.github/workflows/pages.yml`](.github/workflows/pages.yml) 一键发布至 GitHub Pages（支持 `VITE_BASE_PATH` 子路径）。

### 方式 2：独立桌面版（推荐 · 开箱即用）

前往 **[GitHub Releases](https://github.com/bayiwei64-dev/manim-stage/releases)** 下载对应系统的安装包（由 [`.github/workflows/release.yml`](.github/workflows/release.yml) 自动构建）：

- **Windows**：`ManimStage_*_x64-setup.exe`（NSIS 安装程序，无需管理员权限）
- **macOS（Apple Silicon）**：`ManimStage_*_aarch64.dmg`
- **Linux**：`ManimStage_*_amd64.AppImage`

桌面版已完整内嵌 **Python 3.12**、**Manim Community Edition** 与 **FFmpeg**，双击安装即可本地渲染 MP4 / GIF / 透明 WebM / PNG，无需手动配置命令行、Python 或系统 `PATH`。

- **Windows SmartScreen 提示说明**：由于开源安装包暂未购买商业代码签名证书，Windows 首次运行时可能弹出「Windows 已保护你的电脑」提示。点击 **更多信息 → 仍要运行** 即可正常安装与启动。
- **按需一键安装数学公式组件（TinyTeX）**：为控制安装包体积，桌面版默认不捆绑庞大的 LaTeX 发行版。普通文本、几何图形、函数曲线与动态微积分模板均可立即可用；需要渲染 `MathTex` 公式时，打开应用内 **环境体检**（或点击公式编辑器中的提示按钮），点击 **一键安装数学公式组件 (TinyTeX)** 即可自动静默下载并配置完成。
- **本地自行打包 Windows 安装包**：安装 Rust（`x86_64-pc-windows-msvc`）、Node.js 20+ 与 Python 3.12 后，在仓库根目录执行 `.\scripts\build_desktop.ps1`。

### 方式 3：开发者 / CLI 安装

#### 环境前置要求（源码 / CLI 模式）

- **Python 3.11+**（`requires-python >= 3.11`）
- **Manim Community Edition（`v0.18–v0.22`）**（执行 `pip install -e backend` 时会自动安装）
- **FFmpeg**（用于 MP4、WebM 与 GIF 编码）
- **LaTeX** *（可选）* — 仅在渲染 `MathTex` 公式或 LaTeX 刻度数字时需要（Windows 推荐 `TeX Live` / `MiKTeX`，macOS 使用 `MacTeX`，Linux 使用 `TeX Live`）
- **Node.js 20+（LTS）** *（仅前端开发或构建 `frontend/dist` 时需要；使用单端口 `manim-stage` 运行预构建产物时无需 Node.js）*

#### 选项 A：本地开发一键启动（热重载）

- **Windows**：双击根目录 [`start.bat`](start.bat)，或执行 `.\scripts\dev.ps1`
- **macOS / Linux**：
  ```bash
  chmod +x ./scripts/dev.sh && ./scripts/dev.sh
  ```

启动脚本会优先使用 `uv`，未安装 `uv` 时自动回退到 `python -m venv` + `pip`。启动后访问 **http://127.0.0.1:5173**（后端 API 文档位于 `http://127.0.0.1:8765/api/docs`，访问 `/docs` 会自动跳转）。

#### 选项 B：单端口 CLI（`manim-stage`）

构建一次前端并安装后端包，即可通过单一本地端口运行完整工作台：

```bash
cd frontend && npm install && npm run build
cd ..
pip install -e backend
manim-stage
```

默认自动打开 **http://127.0.0.1:8765**（支持 `--host`、`--port`、`--no-browser`、`--static-dir` 参数）。

### 环境变量说明

| 环境变量 | 用途 |
| :--- | :--- |
| `MANIM_STAGE_WORKDIR` | 指定隔离的纯 ASCII 渲染与缓存目录（向后兼容旧版 `MANIM_STUDIO_WORKDIR` 回退） |
| `MANIM_STAGE_PORT` | 由 CLI 或 Tauri 桌面端动态传入的监听端口，使 CORS / CSRF 本地白名单自动匹配实际端口 |
| `MANIM_STAGE_STATIC_DIR` | 指定 `manim-stage` 托管的前端构建目录（`frontend/dist`） |
| `MANIM_STAGE_ALLOWED_ORIGINS` | 逗号分隔的额外本地白名单 `Origin` |
| `VITE_PLAYGROUND_MODE` | 前端构建时设为 `true`，关闭后端调用并以纯前端 Playground 模式运行 |
| `VITE_BASE_PATH` | 可选静态部署子路径前缀（如 `"/manim-stage/"`） |

---

## 边界与非目标（Scope & Non-Goals）

为了保持编译器与工作台的可预测性和可维护性，ManimStage 明确专注 **2D** 领域，**不包含**以下方向：

- **不支持 3D 场景与 3D 相机**（不做 `ThreeDScene`、三维曲面或 `manimgl` OpenGL 管线）
- **不内置 AI / 大模型提示词生成 Manim 代码功能**
- **不做配音、TTS、音轨或专业多轨 NLE 视频剪辑**（推荐导出 MP4 / 透明 WebM / PNG 后导入常用剪辑软件合成）

---

## 本地安全模型

ManimStage 是默认绑定在 `127.0.0.1:8765` 的**单用户本地桌面工具**，切勿将其暴露在 `0.0.0.0` 或不可信网络中。核心防护机制包括：

- **DNS 重绑定防护**：`HostAllowlistMiddleware`（`backend/app/security.py`）拒绝一切非本地 `Host` 请求头（返回 `400`）——即便在 Tauri 桌面版中，`tauri.localhost` 也仅作为 `Origin` 放行，绝不放行非回环 `Host`。
- **写接口 CSRF 防护**：`WriteApiGuardMiddleware` 要求所有 `POST` / `DELETE` `/api/*` 请求携带 `X-ManimStage-Client: 1` 且 `Origin` 严格命中本地 / Tauri 白名单（否则返回 `403`），并强制 `POST /api/render` 使用 `Content-Type: application/json`（否则返回 `415`）。
- **白名单数学表达式解析器**：场景 JSON 中的函数表达式通过递归下降解析器校验（`frontend/src/core/codegen/exprSanitizer.ts`），不使用 `eval`。
- **关于自由代码编辑模式的坦诚说明**：当你主动开启可选的**自由代码编辑**模式时，本地后端会按设计执行你修改后的 Python 脚本——其安全边界与你在本地终端直接运行 `manim` 或本地 Jupyter Notebook 一致。

完整安全策略与漏洞报告方式请查阅 [`SECURITY.md`](SECURITY.md)。

---

## 架构与贡献者文档

```mermaid
flowchart LR
    subgraph Frontend["ManimStage 前端 (React + TypeScript + Vite)"]
        Canvas["2D 世界坐标画布与 KaTeX 预览"]
        Store["Zustand + Immer + Zundo (Scene JSON IR)"]
        Core["纯 TS 核心引擎 (14 种 2D 对象, 13 种动画, 校验器, 表达式解析, 编译器)"]
        Stage["视频播放器、CodeMirror 6 与分镜时间轴"]
        Canvas <--> Store
        Store --> Core
        Core -->|"干净 .py + SourceMap + 诊断信息"| Stage
    end

    subgraph Backend["本地渲染后端 (FastAPI · 127.0.0.1:8765 / 桌面端动态端口)"]
        Sec["本地安全中间件 (Host 白名单 + CSRF 防护)"]
        Pre["AST 预检与环境体检"]
        Mgr["渲染管理器 (双车道队列, SHA-256 缓存, +faststart 封装, 缓存损坏自愈, SSE)"]
        WorkDir["纯 ASCII 隔离目录 (cache, media, jobs)"]
        Sec --> Pre --> Mgr --> WorkDir
    end

    Manim["本地 Manim CE + FFmpeg + 可选 LaTeX / TinyTeX"]

    Core -->|"POST /api/render"| Sec
    Mgr -->|"SSE 进度 + MP4 / WebM / GIF / PNG"| Stage
    WorkDir <--> Manim
```

- **5 分钟贡献者代码导览（英文）**：[`docs/architecture.md`](docs/architecture.md)
- **参与贡献指南与本地 CI 检查**：[`CONTRIBUTING.md`](CONTRIBUTING.md)
- **新增一个 2D Manim 积木节点（Registry 教程）**：[`docs/contributing-a-node.md`](docs/contributing-a-node.md)
- **Scene IR v1.0 JSON Schema（Draft 2020-12）**：[`schema/scene.v1.schema.json`](schema/scene.v1.schema.json)
- **社区痛点与竞品分析审计**：[`docs/competitive-audit.md`](docs/competitive-audit.md)

---

## 开发协作说明

本项目的部分实现、测试与文档是在人类架构设计、代码审查以及自动化与真实浏览器 QA 验收的指导下，结合 AI 辅助工程工作流协作完成的。

---

## 许可证与免责声明

本项目基于 [MIT License](LICENSE) 开源。

*免责声明：ManimStage 是一个独立的非官方开源项目，与 Manim Community 及 3Blue1Brown 无关，亦未获得其官方背书或赞助。*
