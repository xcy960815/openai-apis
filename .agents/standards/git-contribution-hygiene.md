# Git 贡献与合并规则

本文件约束本仓库的提交身份、commit message、分支合并、本地 Hook 与推送通道。

提交、推送、合并及其准备操作仅在用户明确要求时执行；未获授权时不主动提交、推送、合并或改写历史。授权提交不等于授权推送、合并或历史重写。

## 分支与 PR 合并

- 本仓库默认分支为 `main`。
- 后续分支合入 `main` 统一使用 **Merge commit**，保留源分支原始提交与合并节点。
- GitHub PR 选择 **Create a merge commit / Merge pull request**（`gh pr merge --merge`），不使用 Squash 或 Rebase 合并。
- 本地合并分支使用 `git merge --no-ff <分支名>`，即使可快进也保留合并节点。

## 固定提交身份

本仓库提交身份统一使用：

```text
xcy960815 <18763006837@163.com>
```

已授权提交前先核查身份：

```bash
git config user.name
git config user.email
git var GIT_AUTHOR_IDENT
git var GIT_COMMITTER_IDENT
```

若发现非维护者身份，先修正本仓库配置：

```bash
git config user.name xcy960815
git config user.email 18763006837@163.com
```

## 禁止 AI 协作者尾注

commit 只能归属于项目维护者本人，严禁在 commit message 中添加任何 AI 协作者或生成器尾注：

- 严禁 `Co-Authored-By`（包括任何 Claude / Cursor 等账号）
- 严禁 `Generated with`
- 严禁 `noreply@anthropic.com`
- 严禁 `cursoragent@cursor.com`

## 本地 Hook

本仓库使用 Husky 1.3（`.husky/`）：

- `.husky/pre-commit`：执行 `npx lint-staged`（对 `*.{js,jsx,ts,tsx,vue,json,md}` 执行 `prettier --write`）。
- `.husky/commit-msg`：执行 `npx --no -- commitlint --edit ${1}`（配置在 `commitlint.config.js`，继承 `@commitlint/config-conventional`，遵循 Conventional Commits 格式，如 `docs(agents): ...`、`feat(core): ...`、`fix(types): ...`）。
- 注意：commitlint 只校验 Conventional Commits 格式，不会自动拦截 AI 协作者尾注，必须人工与 AI 共同遵守禁止尾注规则。

不要擅自删除、绕过（如 `--no-verify`）或修改 `.husky/` 钩子。提交时如遇找不到 `pnpm` / `npx`，请先确认 `PATH` 包含 `/opt/homebrew/bin:/usr/local/bin`。

## 推送前检查

涉及 AI 协作、提交身份异常或合并前，检查即将推送的提交：

```bash
git log origin/main..HEAD --format='%an <%ae>%n%cn <%ce>%n%B' \
  | rg -n 'Claude|claude|anthropic|Cursor|cursoragent|Co-Authored-By|Co-authored-by|Generated with'
```

确认无输出后再执行已授权推送。

## 推送通道与网络回退

当前 `origin` 使用 **HTTPS**：`https://github.com/xcy960815/openai-apis.git`。

常规推送：

```bash
git push origin main
```

遇到 HTTPS / HTTP/2 链路错误（如 `Failed to connect to github.com port 443`、`Error in the HTTP2 framing layer` 或超时），临时改用 HTTP/1.1 重试：

```bash
git -c http.version=HTTP/1.1 push origin main
```

若后续切到 SSH 通道且 22 端口被代理或防火墙拦截，可使用 GitHub 官方 SSH over 443 一次性回退（不修改 `~/.ssh/config` 与 `origin`）：

```bash
GIT_SSH_COMMAND="ssh -o BatchMode=yes -o ConnectTimeout=10 -o StrictHostKeyChecking=accept-new -o HostName=ssh.github.com -o Port=443" git push origin main
```

两种回退均失败时按网络不可达处理并报告，不要反复空转。

## 安全底线

- 严禁在文档、代码、提交信息中写入任何明文密钥、Token 或凭据（尤其是根目录 `.env` 中的 `OPENAI_API_KEY`）。
- 提交前检查 `git status --short`，确保不混入 `.env` 或用户已有的无关本地修改。
