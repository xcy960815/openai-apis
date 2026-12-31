# 项目总览与模块边界

## 定位与边界

`openai-apis` 是一个轻量、类型安全、可插拔的 OpenAI-compatible Chat Completions SDK，同时面向 Node.js 与浏览器环境。聚焦 Chat Completions 接口（普通响应、SSE 流式、Tool Calling、显式会话存储），不包含完整的 OpenAI 官方 Responses API。

## 目录与真源

| 路径 | 职责 | 维护方式 |
| --- | --- | --- |
| `src/index.ts` | 聚合导出入口 | 仅做导出聚合，不写业务逻辑 |
| `src/clients/` | `ChatClient` 对外主入口，封装 Chat Completions 请求与响应 | 直接维护 |
| `src/core/` | `ClientCore`（超时、会话拼装、上下文读取、响应转换）与 `content-transformer.ts` | 直接维护 |
| `src/errors/` | `ChatgptError` 统一错误定义 | 直接维护 |
| `src/stores/` | `InMemoryConversationStore` 默认内存会话存储 | 直接维护 |
| `src/tokenizers/` | `JsTiktokenTokenCounter`（基于 `js-tiktoken`）与 `js-tiktoken-shim.d.ts` | 直接维护 |
| `src/transports/` | `FetchOpenAITransport` 默认传输层（普通 HTTP 与 SSE 解析） | 直接维护 |
| `src/types/` | `sdk-types.ts` 对外类型定义与 `global.d.ts` | 直接维护 |
| `src/__tests__/clients/chat-client.test.ts` | Jest 单元测试（mock `fetch` 与 `marked`，不依赖真实网络） | 随核心逻辑同步维护 |
| `example/node/` | Node.js 示例脚本（`index.ts`、`cli.ts`、`function-calling.ts`、`README.md`），读取根目录 `.env` | 手工联调使用，不进入库产物 |
| `example/client/` | Vite 浏览器演示示例（`index.html`、`main.ts`、`tsconfig.json`） | 手工联调使用，不进入库产物 |
| `types/index.d.ts` | 发布给消费者的打包声明文件（Git 已跟踪） | 由 `pnpm build` 生成，不手工编辑 |
| `dist/` | 发布产物（`index.mjs`、`index.cjs`） | 由 `pnpm build` 生成，已 gitignore |
| `.github/workflows/` | `ci.yml`（lint/test/build，Node 14/16/18 矩阵）与 `cd.yml`（`v*` tag 自动发 npm） | 按 CI/CD 边界维护 |
| `scripts/` | 预留脚本目录（当前为空） | 按需维护 |

## 测试与 Lint 配置记录

### Jest 测试（`jest.config.js`）

- 预设与环境：`preset: 'ts-jest'`，`testEnvironment: 'node'`。
- 匹配规则：`testMatch: ['**/__tests__/**/*.ts', '**/?(*.)+(spec|test).ts']`。
- 忽略目录：`/node_modules/`、`/temp/`、`/dist/`。
- 扩展名：`['ts', 'js', 'json', 'node']`。
- 现有测试：`src/__tests__/clients/chat-client.test.ts`（通过 `jest.fn()` mock `globalThis.fetch` 并 mock `marked`，覆盖非流式/SSE 流式等场景，不依赖真实 API Key）。

### ESLint 与 Prettier 配置

- 仓库同时存在 ESLint 9 flat config `eslint.config.js`（当前生效）与旧版 `.eslintrc.js`（历史遗留配置文件）：
  - `eslint.config.js` 忽略 `dist/**`、`types/**`、`node_modules/**`，仅对 `src/**/*.ts` 启用 `@typescript-eslint` recommended + `prettier/prettier: 'error'`，关闭 `arrow-body-style`、`prefer-arrow-callback`、`@typescript-eslint/no-explicit-any`、`@typescript-eslint/no-empty-object-type`、`@typescript-eslint/explicit-module-boundary-types`、`@typescript-eslint/no-namespace`，并将 `@typescript-eslint/no-unused-vars` 设为 `warn`（忽略 `_` 前缀参数）。
  - `.eslintrc.js` 使用等价的旧式 `@typescript-eslint/recommended` + `plugin:prettier/recommended` 规则。
- Prettier 配置位于 `.prettierrc`。
- 注意：改动 ESLint 配置时需先确认是否同步或清理旧 `.eslintrc.js`，不要擅自删除配置文件。

## 构建链路

`pnpm build`（`NODE_ENV=production ENV=prod rollup -c rollup.config.mjs && rimraf temp`）：

1. `rollup-plugin-delete` 清理 `dist/` 和 `types/`。
2. `esmConfig` 与 `cjsConfig` 将 `src/index.ts` 编译输出 `dist/index.mjs` 与 `dist/index.cjs`（`baseExternal` 包含 `crypto`、`eventsource-parser`、`isomorphic-fetch`、`js-tiktoken` 及其子路径、`uuid`；`marked` 为纯 ESM，仅在 ESM 产物保持 external，在 CJS 产物内联打包），并由 `tsconfig.json` 将声明临时输出到 `temp/`。
3. `dtsConfig` 使用 `rollup-plugin-dts` 将 `temp/index.d.ts` 打包为 `types/index.d.ts`。
4. 构建末尾执行 `rimraf temp` 清理临时目录。

## 兼容边界

- 默认无状态：不传 `conversationStore`（默认 `false`）时不保存历史消息；需要多轮对话时显式传入 `InMemoryConversationStore` 或兼容开关 `withContent: true`。
- 兼容别名：`ClientBase`（指向 `ClientCore`）、`Gpt3TokenizerTokenCounter`（指向 `JsTiktokenTokenCounter`）与 `markdown2Html` 选项未经确认不得删除。
- 双端兼容：外部依赖与新增 API 需兼顾 Node.js 与浏览器打包环境，不要引入仅单端可用的无条件顶层导入。

## 文档归属规则

本项目当前没有 `docs/` 目录，文档职责划分如下：

- **`.agents/`**：长期有效、指导 AI 与开发者实现、排障、审查的精简执行规则与架构边界。
- **`README.md`**：对外主文档（特性、环境变量、快速开始、流式/多轮/Tool Calling 示例、核心架构、配置项、自定义扩展、开发与构建说明）。
- **`CONTRIBUTING.md`**：开源贡献流程与提交规范。
- **`CHANGELOG.md`**：由 `standard-version`（`pnpm release`）维护的变更日志，不手工随意改写历史条目。
- **`example/node/README.md`**：Node.js 示例运行说明。

维护原则：

1. 长期执行规则只写入 `.agents/`，变更走 `.agents/core/decision-gates.md` 的规则沉淀流程。
2. 公开 API、选项或示例用法变更时同步更新 `README.md` 及对应 `example/` 说明。
3. 不在仓库根目录或 `src/` 中堆放一次性草稿或过程记录。
