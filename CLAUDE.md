# Mission Control

Open-source dashboard for AI agent orchestration. Manage agent fleets, track tasks, monitor costs, and orchestrate workflows.

**Stack**: Next.js 16, React 19, TypeScript 5, SQLite (better-sqlite3), Tailwind CSS 3, Zustand, pnpm

## Prerequisites

- Node.js >= 22 (LTS recommended; 24.x also supported)
- pnpm (`corepack enable` to auto-install)

## Setup

```bash
pnpm install
pnpm build
```

Secrets (AUTH_SECRET, API_KEY) auto-generate on first run if not set.
Visit `http://localhost:3000/setup` to create an admin account, or set `AUTH_USER`/`AUTH_PASS` in `.env` for headless/CI seeding.

## Run

```bash
pnpm dev              # development (localhost:3000)
pnpm start            # production
node .next/standalone/server.js   # standalone mode (after build)
```

## Docker

```bash
docker compose up                 # zero-config
bash install.sh --docker          # full guided setup
```

Production hardening: `docker compose -f docker-compose.yml -f docker-compose.hardened.yml up -d`

## Tests

```bash
pnpm test             # unit tests (vitest)
pnpm test:e2e         # end-to-end (playwright)
pnpm typecheck        # tsc --noEmit
pnpm lint             # eslint
pnpm test:all         # lint + typecheck + test + build + e2e
```

## Key Directories

```
src/app/          Next.js pages + API routes (App Router)
src/components/   UI panels and shared components
src/lib/          Core logic, database, utilities
.data/            SQLite database + runtime state (gitignored)
scripts/          Install, deploy, diagnostics scripts
docs/             Documentation and guides
```

Path alias: `@/*` maps to `./src/*`

## Data Directory

Set `MISSION_CONTROL_DATA_DIR` env var to change the data location (defaults to `.data/`).
Database path: `MISSION_CONTROL_DB_PATH` (defaults to `.data/mission-control.db`).

## Conventions

- **Commits**: Conventional Commits (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`)
- **No AI attribution**: Never add `Co-Authored-By` or similar trailers to commits
- **Package manager**: pnpm only (no npm/yarn)
- **Icons**: No icon libraries -- use raw text/emoji in components
- **Standalone output**: `next.config.js` sets `output: 'standalone'`

## Common Pitfalls

- **Standalone mode**: Use `node .next/standalone/server.js`, not `pnpm start` (which requires full `node_modules`)
- **better-sqlite3**: Native addon -- needs rebuild when switching Node versions (`pnpm rebuild better-sqlite3`)
- **AUTH_PASS with `#`**: Quote it (`AUTH_PASS="my#pass"`) or use `AUTH_PASS_B64` (base64-encoded)
- **Gateway optional**: Set `NEXT_PUBLIC_GATEWAY_OPTIONAL=true` for standalone deployments without gateway connectivity

## Git Workflow for Engineers

所有开发任务必须使用自动化 Git 工作流（`engineer-git-workflow` 技能）：

### 自动触发机制
- **任务开始** (assigned → in_progress): 自动创建 worktree
- **任务完成** (in_progress → review): 自动测试并提交
- **审核通过** (quality_review → done): 自动推送并清理
- **审核拒绝** (quality_review → in_progress): 保留 worktree 供修复

### Worktree 配置
- **位置**: `.git/worktrees/task-{id}/`
- **分支命名**: `feature/task-{id}-{slug}`
- **并行支持**: 多个任务可同时在不同 worktree 中开发

### 测试要求
提交前必须通过：
- `pnpm typecheck` - 类型检查
- `pnpm lint` - 代码规范
- `pnpm test` - 单元测试

### 提交规范
格式: `<type>(task-{id}): <description>`
类型: `feat` | `fix` | `docs` | `refactor` | `test` | `chore`

### 分支策略
- **推送时机**: 仅在 Aegis 审核通过后自动推送
- **分支保留**: 推送后保留远程分支，等待手动 merge
- **清理时机**: merge 到 main 后手动删除远程分支

### 注意事项
- 不要手动操作 worktree，所有操作由技能自动管理
- 不要直接推送代码，等待审核通过后自动推送
- 确保 `.git/worktrees/` 在 .gitignore 中
