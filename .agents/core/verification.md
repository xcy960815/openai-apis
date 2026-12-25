# 命令与验证规则

验证按改动风险选择最小充分路径，并如实报告已执行、失败与未执行项。

## 真实命令清单（来自 `package.json`）

```bash
pnpm install              # 按 pnpm-lock.yaml 安装依赖（CI 使用 pnpm 8）
pnpm dev                  # vite（启动 example/client/ 浏览器示例）
pnpm build                # NODE_ENV=production ENV=prod rollup -c rollup.config.mjs && rimraf temp
pnpm lint                 # eslint src --ext .ts（使用 eslint.config.js flat config + Prettier 校验）
pnpm test                 # jest（使用 jest.config.js / ts-jest，node 环境）
pnpm test --runInBand     # 串行运行 Jest 用例（README 推荐写法）
pnpm example:node         # tsx example/node/index.ts（需根目录 .env）
pnpm example:node:cli     # tsx example/node/cli.ts（需根目录 .env）
pnpm example:node:fc      # tsx example/node/function-calling.ts（需根目录 .env 与 OPENAI_API_BASE_URL）
pnpm release              # standard-version（未获授权禁止运行）
```

注：

- 单个 Jest 测试文件可运行：`pnpm exec jest src/__tests__/clients/chat-client.test.ts`。
- 仓库 `package.json` 未定义独立的 `typecheck` / `format` 脚本；`prettier` 通过 `eslint-plugin-prettier` 在 `pnpm lint`（仅 `src/**/*.ts`）以及 `lint-staged`（pre-commit）中执行。
- `example:node*` 脚本需要根目录 `.env` 中配置真实 `OPENAI_API_KEY`（及可选 `OPENAI_API_BASE_URL` / `OPENAI_MODEL`），会产生真实网络请求与费用，未获明确需要时不要擅自执行。

## 按风险分级的最小充分验证

所有改动完成后均应运行基础检查：

```bash
git diff --check
git status --short
```

按改动类型补充：

| 变更类型 | 最小充分验证 |
| --- | --- |
| 仅改 `AGENTS.md` / `.agents/` / `README.md` / 文档 | `pnpm exec prettier --check <改动文件>` 与基础检查 |
| `src/` 核心模块改动 | `pnpm lint` 与 `pnpm test --runInBand`；涉及 `ChatClient` / `ClientCore` / `FetchOpenAITransport` 行为变化时同步更新或新增 `src/__tests__/` 单测 |
| 公共 API、`src/types/`、`rollup.config.mjs`、`tsconfig.json` 或发布配置改动 | `pnpm lint`、`pnpm test --runInBand`、`pnpm build`，核对 `dist/index.esm.js`、`dist/index.cjs.js` 与 `types/index.d.ts` 差异（确保 `temp/` 已清理） |
| `example/` 示例改动 | 检查导入路径与环境变量说明；如需真实联调，明确说明依赖 `.env` 与目标网关 |

### 声明文件追踪提醒

`pnpm build` 会重写 Git 已跟踪的 `types/index.d.ts`。若出现非本次公共 API 变更预期的差异，必须停止并报告，不要静默保留或丢弃。

### CI / CD 说明

- `.github/workflows/ci.yml` 在 `main` push / PR 上按 Node `14.x / 16.x / 18.x` 矩阵执行：`npm run lint` → `npm test` → `npm run build`。
- `.github/workflows/cd.yml` 在推送 `v*` tag 时于 Node `18.x` 执行构建并 `npm publish`。

## 交付说明清单

每次交付至少说明：

- **改了什么**
- **为什么这么改**
- **验证了什么**（区分已通过与失败）
- **未验证什么或原因**（如未连接真实 OpenAI-compatible 网关、未运行 `example:node*` 或浏览器示例、未执行构建等）
- **外部依赖或剩余风险**（如 Node/浏览器双端兼容性、第三方网关 SSE 差异、旧 `.eslintrc.js` 与 `eslint.config.js` 并存等）
