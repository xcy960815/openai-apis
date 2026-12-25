# 决策门槛

先判断变更是否影响公开 SDK 契约、兼容别名、双端运行环境、发布流程或协作历史；无法确定时按“必须先提示用户确认”处理。

## 可以直接做

以下改动在确认真实调用链与影响范围后可直接完成：

- 不改变公开 API、请求/响应格式、流式 SSE 协议、兼容别名或双端兼容性的局部修复与重构。
- 在 `src/__tests__/` 中补充不依赖真实网络的 Jest 单元测试用例。
- 明确的拼写、注释修正，以及与既有行为一致的 `README.md` / `example/node/README.md` 文字修正。
- 已确认方案中的 `.agents/` 规则措辞维护，不扩大规则边界。
- 修复 ESLint / Prettier 问题或删除明显未使用的局部变量。
- 执行只读状态检查、lint、Jest 单元测试。

直接做也必须在交付中说明影响范围和验证方式。

## 必须先提示用户确认

如果用户未明确授权，遇到以下情况不要擅自决定；用户已明确要求相应改动时，在已授权范围内执行并说明影响，不重复确认。

### SDK 契约、兼容别名与运行时边界

- 修改 `ChatClient`、`ClientCore`、`FetchOpenAITransport`、`InMemoryConversationStore`、`JsTiktokenTokenCounter`、`ChatgptError` 的公开方法签名、返回值结构、错误类型或默认参数（如默认模型 `gpt-5-mini`、默认超时 `60000`、默认无状态 `conversationStore: false`）。
- 删除或破坏旧名称/选项兼容：`ClientBase`、`Gpt3TokenizerTokenCounter`、`withContent`、`markdown2Html`。
- 改变 `OpenAITransport`、`TokenCounter`、`ConversationStore` 扩展接口契约。
- 改变 SSE 解析行为、中止信号（`AbortSignal`）处理、Token 上下文裁剪规则或 `/v1` baseURL 归一化逻辑。
- 新增或改变影响 Node.js / 浏览器双端兼容性的运行时依赖。

### 工具链、CI/CD 发布与协作历史

- 升级、增加或删除 `dependencies` / `devDependencies`（或修改 `rollup.config.mjs` 的 `external` 列表）。
- 修改 `tsconfig.json`、`jest.config.js`、`eslint.config.js`、`.eslintrc.js`（包括删除旧 `.eslintrc.js`）、`.prettierrc`、`vite.config.mjs`、`files` 发布清单。
- 修改 `.github/workflows/ci.yml`、`.github/workflows/cd.yml`（`v*` tag 自动发布 npm）。
- 修改 `.husky/`、`lint-staged`、`commitlint.config.js` 或提交流程。
- 读取/修改/提交根目录 `.env` 或调整其忽略规则。
- 大规模删除、目录迁移、批量重命名或变更 `types/index.d.ts` 的跟踪策略。
- `git commit`、推送、合并、执行 `pnpm release`、打 `v*` tag、发布 npm 包或改写 Git 历史。

### 存在多种合理方案

先列出可选方案、对兼容性 / 包体积 / 维护成本的影响和推荐项，等待用户选择。

## 规则沉淀

发现值得沉淀的新规则时，不直接写入 `.agents/`，先按以下格式提出建议并等待用户确认；纯审计或无关任务只报告建议，不暂停主任务。已批准具体建议时直接写入。

```text
发现一个可能值得沉淀的新规则：
- 场景：
- 风险：
- 建议规则：
- 建议放入哪个 .agents 文件：
```

## 精简优先规则

- **防过度防御**：几乎不会发生的边界或并发问题，先讲清概率并经用户确认后再加，严禁为“理论上更稳”私自膨胀代码。
- **入口单次校验**：外部数据（`ChatClientOptions`、`sendMessage` 参数、HTTP/SSE 响应与 `.env` 变量等）只在边界校验一次，内部靠类型系统流转，禁止层层重复判断。
- **拒绝提前抽象**：单次使用的逻辑就近内联，至少 2 个长期真实调用方或隔离明确复杂性才抽公共模块。
- **控制复杂度**：非必要不用 `try/catch`，禁止 `throw` + 紧邻 `catch` 当局部控制流；能单函数清晰搞定的别硬拆；语义不同路径保持分开，不硬合带开关的函数。
- 不为假想的兼容网关提前增加无调用方的适配分支、重试策略或配置项。
- 尽管 `eslint.config.js` 关闭了 `@typescript-eslint/no-explicit-any`，新增或修改代码禁写新的 `any`，通过类型收窄解决。

## 极简代码洁癖规则

- 写新代码前先用 `rg` 查重，确认 `src/` 对应分层目录是否已有可复用方法或类型，禁止重复造轮子。
- 在功能、双端兼容性、错误边界与可读性不下降的前提下，默认追求改动后的代码总量减少；若代码变多，交付说明必须交代新增代码承担的真实业务职责。
- 优先删除死代码、无效默认值、单次调用私有包装与未使用变量；但对明确对外保留的兼容别名（`ClientBase`、`Gpt3TokenizerTokenCounter`、`withContent`、`markdown2Html`），未经确认不得删除。
- 修改函数时复查职责归属（入口 `clients/`、编排 `core/`、错误 `errors/`、存储 `stores/`、分词 `tokenizers/`、传输 `transports/`、类型 `types/`）；可控范围内迁移放错层级的代码并同步更新引用，不留空壳转发文件。
- 公共 API、扩展接口与复杂规则（如 SSE 分片解析、上下文裁剪、`/v1` 路径归一化、兼容别名说明）保持表达真实业务语义的注释/JSDoc；简单代码不堆砌废话。
