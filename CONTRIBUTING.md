# 参与贡献指南 (Contributing to Manim Studio)

感谢你对 **Manim Studio** 的关注与支持！无论你是想新增一个 Manim 积木、贡献一套数学教学模板、改进前端交互，还是优化后端渲染调度，我们都非常欢迎。

---

## 1. 开发环境准备

请先确保本机已安装：

- **Node.js 18+** & `npm`
- **Python 3.11 ~ 3.12**（`requires-python >= 3.11`）& `pip` / `uv`
- **FFmpeg**（用于本地 Manim 渲染集成测试）
- **LaTeX**（可选，用于测试 `MathTex` 公式模板）

克隆仓库并安装依赖：

```bash
# 后端依赖
cd backend
python -m venv .venv
# Windows: .\.venv\Scripts\Activate.ps1  |  macOS/Linux: source .venv/bin/activate
pip install -e ".[dev]"

# 前端依赖
cd ../frontend
npm install
```

---

## 2. 架构边界与代码规范

Manim Studio 遵循严格的**关注点分离**原则：

1. **纯 TypeScript 核心引擎（`frontend/src/core/`）**：
   - 严禁在 `core/` 中引入 React、DOM 或浏览器专属 API，确保 IR、Registry、Validator、Sanitizer 与 Compiler 可以在纯 Node/Vitest 环境中独立测试与复用。
   - 生成的 `.py` 必须保持干净可读（PEP8 规范，**禁止**向 `.py` 源码注入 `# @node:` 等机器注释；源码映射一律通过 `CompileResult.sourceMap` 带外传递）。
   - 所有数学表达式必须通过 `sanitizeMathExpression` 递归下降解析器校验，严禁直接拼接不受信任的用户输入到 Python `lambda` 中。
2. **Registry 扩展模式**：
   - 新增 Manim 对象或动画，请遵循 [5 分钟新增一个 Manim 积木](docs/contributing-a-node.md) 教程，不要在 UI 组件或编译器里写 `if (obj.type === ...)` 硬编码分支。
3. **跨平台与 Windows 兼容**：
   - 后端渲染目录必须严格保持纯 ASCII 路径，禁止在含非 ASCII（如中文）字符的仓库目录下直接执行 `pdflatex` / `dvisvgm`。
   - 所有子进程必须使用 `UTF-8` 环境变量，并确保取消任务时清理完整进程树。

---

## 3. 提交前自检清单

在发起 Pull Request 之前，请确保以下命令全部通过：

```bash
# 1. 前端核心测试与 TypeScript / Vite 构建
cd frontend
npm test
npm run build

# 2. 后端单元与集成测试
cd ../backend
pytest tests -v
```

如果修改了 Scene IR 结构，请同步更新：
- `frontend/src/core/ir/types.ts`
- `frontend/src/core/ir/schema.ts`
- `schema/scene.v1.schema.json`
- `examples/templates/*.json`（如有影响）

---

## 4. Commit 规范建议

推荐使用 [Conventional Commits](https://www.conventionalcommits.org/) 风格：

- `feat(core): add NumberPlane object descriptor`
- `feat(templates): add linear transformation teaching template`
- `fix(backend): handle MiKTeX missing package log parsing`
- `docs: update contributing-a-node tutorial`
- `test(core): add lifecycle edge cases for TransformMatchingTex`

---

## 5. 贡献教学模板

如果你用 Manim Studio 制作了精彩的数学/物理/计算机动画：
1. 在工作台点击「保存工程 .json」导出 Scene JSON 文件；
2. 放到 `examples/templates/<your-template-id>.json`，并在 `frontend/src/templates/` 中注册；
3. 运行 `npm test`（`templates.test.ts` 会自动验证所有模板符合 Schema 且编译零错误、零警告）；
4. 提交 PR 并附上渲染后的演示截图或短视频链接！
