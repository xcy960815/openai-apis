# openai-apis AI 协作入口

本仓库是轻量、类型安全、面向 OpenAI-compatible 服务的 Chat Completions TypeScript SDK，适用于 Node.js 和浏览器，支持普通响应、SSE 流式响应、Tool Calling、显式会话存储与可插拔传输层/Token 计算器。默认使用简体中文沟通与编写规则。

## 先读什么

开始实现或排障前，按任务范围按需建立上下文：

1. 了解目录分层、核心组件、Jest/ESLint 配置、构建链路与文档归属：读 [.agents/core/project-overview.md](.agents/core/project-overview.md)。
2. 判断改动是否可直接执行或需先确认：读 [.agents/core/decision-gates.md](.agents/core/decision-gates.md)。
3. 核对真实命令、Jest 测试、ESLint 检查与风险分级验证要求：读 [.agents/core/verification.md](.agents/core/verification.md)。
4. 涉及提交流程、Conventional Commits、分支合并或推送时：读 [.agents/standards/git-contribution-hygiene.md](.agents/standards/git-contribution-hygiene.md)。
5. 对外使用与扩展接口说明以 [README.md](README.md) 和 [CONTRIBUTING.md](CONTRIBUTING.md) 为准。

## 规则索引

- [.agents/core/project-overview.md](.agents/core/project-overview.md)：项目地图、核心架构、兼容别名、Jest/ESLint 配置现状、构建链路与文档归属规则。
- [.agents/core/decision-gates.md](.agents/core/decision-gates.md)：可直接做 vs 必须先确认、精简优先规则、极简代码洁癖规则与规则沉淀模板。
- [.agents/core/verification.md](.agents/core/verification.md)：`package.json` 真实脚本、Jest 测试与 ESLint 命令、示例运行方式、风险分级验证要求与交付说明清单。
- [.agents/standards/git-contribution-hygiene.md](.agents/standards/git-contribution-hygiene.md)：固定提交身份、禁止 AI 协作者尾注、`main` Merge commit 合并方式、Husky v1/commitlint 钩子与推送回退命令。

## 项目事实

- 技术栈：TypeScript 5.8 + Rollup 4 + `rollup-plugin-dts` + Babel + Jest 30（`ts-jest`，node 环境）+ ESLint 9 + Prettier 3 + Vite 5（浏览器示例）+ `tsx`（Node 示例）+ `standard-version` + Husky 1.3 + `lint-staged` + `commitlint`。
- 环境：推荐 Node.js 18+（Volta 配置为 `18.20.2`），仓库使用 `pnpm-lock.yaml`（CI 使用 pnpm 8 安装依赖并调用 `npm run` 脚本）。
- 聚合入口 `src/index.ts` 只做导出汇总，按职责拆分为 `clients/`、`core/`、`errors/`、`stores/`、`tokenizers/`、`transports/`、`types/`，单测在 `src/__tests__/`，示例在 `example/node/` 与 `example/client/`。
- 兼容边界：默认无状态（不传 `conversationStore` 则不保存历史消息）；保留旧名称导出 `ClientBase`（`ClientCore` 别名）、`Gpt3TokenizerTokenCounter`（`JsTiktokenTokenCounter` 别名）与旧选项 `withContent`、`markdown2Html`。
- 运行时凭据红线：根目录 `.env` 已被 `.gitignore` 忽略，仅用于本地运行 `example/node/*` 示例，严禁读取输出、提交或写入文档。

## 默认工作方式

1. 定位需求所属模块（`clients/`、`core/`、`errors/`、`stores/`、`tokenizers/`、`transports/`、`types/`、`example/` 或测试）。
2. 查找真实入口与调用链（`src/index.ts` → `clients/chat-client.ts` → `core/client-core.ts` → `transports/fetch-openai-transport.ts`）。
3. 核对上下游边界：请求/响应契约、SSE 流式中断与超时、Tool Calling 消息角色、Token 裁剪、兼容别名及 `types/index.d.ts`。
4. 新增函数、接口或适配层前，先用 `rg` 查重并复用现有实现。
5. 对照 `.agents/core/decision-gates.md` 判断是否必须先提示用户确认。
6. 保持现有分层：业务入口留在 `clients/`，公共编排留在 `core/`，HTTP/SSE 传输留在 `transports/`，存储与 Token 计数留在各自可插拔目录，`src/index.ts` 仅作聚合导出。
7. 做最小必要修改，不顺手重构无关模块或破坏 Node/浏览器双端兼容。
8. 按 `.agents/core/verification.md` 执行最小充分验证（ESLint / Jest / 按需构建），如实说明未验证项（如未连接真实 OpenAI-compatible 网关）。
9. 未获用户明确授权，不主动执行 `git commit`、推送、合并、`pnpm release`、打 tag 或发包。

## 代码取舍

- **防过度防御**：几乎不会发生的边界或并发问题，先讲清概率并经用户确认后再加，严禁为“理论上更稳”私自膨胀代码。
- **入口单次校验**：外部数据（`ChatClientOptions`、`sendMessage` 参数、HTTP/SSE 响应载荷与环境变量等）只在边界校验一次，内部靠类型系统流转，禁止层层重复判断。
- **拒绝提前抽象**：单次使用的逻辑就近内联（至少 2 个长期真实调用方或隔离明确复杂性才抽公共模块），禁止无边界价值的换名/透传包装。
- **控制复杂度**：非必要不用 `try/catch`（禁止 `throw` + 紧邻 `catch` 当局部控制流），能单函数清晰搞定的别硬拆；语义不同路径保持分开，不硬合带开关的函数。
- **严格类型与减法优先**：虽然现有 ESLint 配置关闭了 `@typescript-eslint/no-explicit-any` 且 `tsconfig.json` 设置了 `noImplicitAny: false`，新增/修改代码禁写新的 `any`（外部响应/错误边界收窄后消费）；改完默认追求相关代码变少，变多时必须是新的真实业务行为。

## 不要碰的内容

默认不要手工编辑或提交以下生成物、缓存或敏感文件：

- `.env`（本机真实 API Key 与服务地址，严禁读取复述或提交）
- `node_modules/`、`.pnpm-store/`
- `dist/`（Rollup 输出的 `index.esm.js`、`index.cjs.js`，已 gitignore）
- `temp/`（TypeScript 临时声明目录，构建后会被 `rimraf temp` 删除，已 gitignore）
- `types/index.d.ts`（Git 已跟踪的构建生成声明文件，仅通过 `pnpm build` 更新，禁止手工编辑）
- `public/`、`package-lock.json`

凭据保护红线：严禁在仓库文档、测试、示例或提交信息中写入任何明文 `OPENAI_API_KEY`、npm Token 或个人凭据。

## 交付要求

每次交付至少说明：

- **改了什么**
- **为什么这么改**
- **做了哪些验证**（区分已通过、已失败）
- **没有验证什么或还依赖哪些外部环境**（如是否实际请求了真实 API 网关）

新规则沉淀流程见 `.agents/core/decision-gates.md`。
