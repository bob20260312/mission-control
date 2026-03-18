# Engineer Git Workflow - 完整设计文档

## 1. 设计背景

### 1.1 问题描述

Mission Control 项目需要一个标准化的 Git 工作流来管理开发任务：
- 每个任务需要在隔离的环境中开发
- 代码提交前必须通过质量检查
- 需要自动化的审核流程
- 支持多任务并行开发

### 1.2 设计目标

1. **完全隔离**: 每个任务在独立的 Git worktree 中开发
2. **自动化**: 监听任务状态变化，自动触发 Git 操作
3. **质量保证**: 提交前强制运行测试
4. **审核驱动**: 仅在 Aegis 审核通过后推送代码
5. **并行支持**: 支持多个任务同时开发

### 1.3 参考实现

参考了 `openclaw-dev-team` 项目的两个技能：
- `git-operations`: 常规 Git 操作（提交、推送、拉取）
- `using-git-worktrees`: Git worktree 管理

## 2. 任务状态流转分析

### 2.1 Mission Control 任务生命周期

通过分析 `src/lib/task-dispatch.ts` 和 `src/app/api/quality-review/route.ts`，确定了任务状态流转：

```
assigned (任务分配)
    ↓ dispatchAssignedTasks()
in_progress (开发中)
    ↓ Agent 完成任务
review (等待审核)
    ↓ runAegisReviews()
quality_review (Aegis 审核中)
    ↓ 解析 VERDICT
    ├─ APPROVED → done (完成)
    └─ REJECTED → in_progress (返回修复)
```

### 2.2 关键发现

1. **自动化审核**: Aegis agent 自动评估任务质量
2. **事件驱动**: 使用 `eventBus.broadcast('task.status_changed')` 通知状态变化
3. **拒绝反馈**: rejected 任务的 error_message 包含拒绝原因
4. **重新执行**: rejected 任务回到 in_progress，agent 可以修复后重新提交


## 3. 工作流设计

### 3.1 Git 操作与任务状态映射

| 任务状态变化 | Git 操作 | 说明 |
|------------|---------|------|
| assigned → in_progress | 创建 worktree | 为任务创建隔离的开发环境 |
| in_progress → review | 测试 + 提交 | 运行测试，提交代码（不推送） |
| quality_review → done | 推送 + 清理 | 审核通过，推送代码并清理 worktree |
| quality_review → in_progress | 保留 worktree | 审核拒绝，保留环境供修复 |

### 3.2 完整工作流程图

```
任务分配 (assigned)
    ↓
    事件: task.status_changed
    (status: 'in_progress', previous: 'assigned')
    ↓
┌─────────────────────────────────────────┐
│ Git 操作: 创建 Worktree                  │
├─────────────────────────────────────────┤
│ 1. 生成分支名: feature/task-{id}-{slug} │
│ 2. 创建路径: .git/worktrees/task-{id}   │
│ 3. git worktree add                      │
└─────────────────────────────────────────┘
    ↓
in_progress (Agent 在 worktree 中开发)
    ↓
    事件: task.status_changed
    (status: 'review', previous: 'in_progress')
    ↓
┌─────────────────────────────────────────┐
│ Git 操作: 测试并提交                     │
├─────────────────────────────────────────┤
│ 1. pnpm typecheck                        │
│ 2. pnpm lint                             │
│ 3. pnpm test                             │
│ 4. git add -A                            │
│ 5. git commit -m "feat(task-{id}): ..."  │
│ 6. 不推送，等待审核                      │
└─────────────────────────────────────────┘
    ↓
review → quality_review (Aegis 审核)
    ↓
    ┌─────────┬─────────┐
    │ APPROVED│ REJECTED│
    └─────────┴─────────┘
         ↓         ↓
         ↓    ┌─────────────────────────────────────────┐
         ↓    │ Git 操作: 保留 Worktree                  │
         ↓    ├─────────────────────────────────────────┤
         ↓    │ 1. 不做任何操作                          │
         ↓    │ 2. 保留 worktree 和提交                  │
         ↓    │ 3. Agent 在同一环境中修复                │
         ↓    └─────────────────────────────────────────┘
         ↓         ↓
         ↓    回到 in_progress
         ↓
┌─────────────────────────────────────────┐
│ Git 操作: 推送并清理                     │
├─────────────────────────────────────────┤
│ 1. git push -u origin feature/task-{id}  │
│ 2. git worktree remove                   │
│ 3. 保留远程分支（等待 merge）            │
└─────────────────────────────────────────┘
    ↓
done (任务完成)
```

### 3.3 分支和 Worktree 命名规范

**分支命名**:
```
feature/task-{id}-{slug}
```
- `{id}`: 任务 ID
- `{slug}`: 任务标题的 slug 化（小写、连字符、最多30字符）

**Worktree 路径**:
```
.git/worktrees/task-{id}/
```

**示例**:
- 任务 ID: 123
- 任务标题: "Add User Authentication"
- 分支名: `feature/task-123-add-user-authentication`
- Worktree: `.git/worktrees/task-123/`


## 4. 技术实现

### 4.1 架构设计

```
src/lib/git-workflow/
├── handler.ts        # GitWorkflowHandler 类
└── index.ts          # 导出

skills/engineer-git-workflow/
├── SKILL.md          # 技能文档
└── DESIGN.md         # 设计文档（本文档）
```

### 4.2 核心类: GitWorkflowHandler

**职责**:
- 监听 `task.status_changed` 事件
- 根据状态变化触发相应的 Git 操作
- 管理 worktree 生命周期

**关键方法**:

```typescript
class GitWorkflowHandler {
  // 初始化事件监听
  init(): void
  
  // 处理状态变化
  private handleStatusChange(event: TaskStatusEvent): Promise<void>
  
  // 创建 worktree
  private createWorktree(taskId: number): Promise<void>
  
  // 测试并提交
  private testAndCommit(taskId: number): Promise<void>
  
  // 推送并清理
  private pushAndCleanup(taskId: number): Promise<void>
  
  // 辅助方法
  private getTask(taskId: number): Task | null
  private generateBranchName(task: Task): string
  private generateCommitMessage(task: Task): string
  private exec(command: string, cwd?: string): string
}
```

### 4.3 事件监听机制

使用 Mission Control 的 `eventBus` 监听任务状态变化：

```typescript
eventBus.on('task.status_changed', (event) => {
  const { id, status, previous_status } = event
  // 根据状态变化触发相应操作
})
```

**事件来源**:
- `src/lib/task-dispatch.ts`: dispatchAssignedTasks(), runAegisReviews()
- `src/app/api/quality-review/route.ts`: POST 审核结果


### 4.4 测试流程

提交前强制运行三项测试：

```bash
# 1. 类型检查
pnpm typecheck

# 2. 代码规范检查
pnpm lint

# 3. 单元测试
pnpm test
```

任何测试失败都会阻止提交，错误信息会记录到日志中。

### 4.5 提交消息生成

**格式**: Conventional Commits
```
<type>(task-{id}): <description>
```

**自动生成逻辑**:
```typescript
generateCommitMessage(task: Task): string {
  const description = task.title.substring(0, 50)
  return `feat(task-${task.id}): ${description}`
}
```

**类型判断**:
- 默认使用 `feat` (新功能)
- 可根据任务标题关键词自动判断类型

## 5. 集成方式

### 5.1 初始化

在 `src/lib/scheduler.ts` 的 `initScheduler()` 函数中初始化：

```typescript
import { gitWorkflowHandler } from './git-workflow'

export function initScheduler() {
  // ... 其他初始化代码
  
  // 初始化 Git Workflow Handler
  try {
    gitWorkflowHandler.init()
  } catch (err) {
    logger.warn({ err }, 'Git workflow handler init failed')
  }
}
```

### 5.2 .gitignore 配置

确保 worktree 目录不被提交：

```gitignore
# Git worktrees (engineer-git-workflow)
.git/worktrees/
```


### 5.3 CLAUDE.md 配置

在项目根目录的 `CLAUDE.md` 中添加配置说明：

```markdown
## Git Workflow for Engineers

所有开发任务必须使用自动化 Git 工作流：

### 自动触发机制
- 任务开始: 自动创建 worktree
- 任务完成: 自动测试并提交
- 审核通过: 自动推送并清理
- 审核拒绝: 保留 worktree 供修复

### Worktree 配置
- 位置: `.git/worktrees/task-{id}/`
- 分支命名: `feature/task-{id}-{slug}`
- 并行支持: 多个任务可同时开发

### 测试要求
- pnpm typecheck
- pnpm lint
- pnpm test

### 提交规范
格式: `<type>(task-{id}): <description>`
```

## 6. 使用场景

### 6.1 正常流程

```
1. 创建任务 → 分配给 agent
2. 任务状态变为 in_progress
   → 自动创建 worktree
3. Agent 在 worktree 中开发
4. Agent 完成任务 → 状态变为 review
   → 自动运行测试并提交
5. Aegis 审核通过 → 状态变为 done
   → 自动推送代码并清理 worktree
```

### 6.2 审核拒绝流程

```
1. Aegis 审核拒绝 → 状态回到 in_progress
   → 保留 worktree 和提交
2. Agent 在同一 worktree 中修复问题
3. 修复完成 → 状态变为 review
   → 再次测试并提交（追加新提交）
4. Aegis 重新审核
```

### 6.3 多任务并行

```
任务 123: .git/worktrees/task-123/ (feature/task-123-add-auth)
任务 124: .git/worktrees/task-124/ (feature/task-124-fix-bug)
任务 125: .git/worktrees/task-125/ (feature/task-125-refactor)

每个任务独立开发，互不干扰
```


## 7. 错误处理

### 7.1 测试失败

**场景**: 提交前测试失败
**处理**:
- 保留 worktree 和所有更改
- 记录错误日志
- 任务保持在 review 状态
- Agent 可以在同一 worktree 中修复

### 7.2 Worktree 已存在

**场景**: 创建 worktree 时发现已存在
**处理**:
- 检测到已存在则跳过创建
- 记录日志但不报错
- Agent 继续使用现有 worktree

### 7.3 推送失败

**场景**: 网络问题或权限问题导致推送失败
**处理**:
- 保留 worktree 和提交
- 记录错误日志
- 可以手动重试或等待下次状态变化

### 7.4 清理失败

**场景**: worktree 有未提交的更改
**处理**:
- Git 会拒绝删除
- 记录错误但不强制删除
- 需要手动检查和清理

## 8. 监控和日志

### 8.1 日志记录

所有操作都会记录到 Mission Control 的日志系统：

```typescript
logger.info({ taskId, branchName, worktreePath }, 'Worktree created')
logger.info({ taskId, commitMessage }, 'Code committed')
logger.info({ taskId, branchName }, 'Code pushed')
logger.error({ taskId, error: error.message }, 'Git workflow error')
```

### 8.2 查看日志

```bash
# 查看实时日志
tail -f .data/mc.log | grep -i "git\|worktree"

# 查看特定任务的日志
grep "taskId.*123" .data/mc.log
```


## 9. 测试和验证

### 9.1 单元测试

建议为 GitWorkflowHandler 添加单元测试：

```typescript
// src/lib/git-workflow/__tests__/handler.test.ts
describe('GitWorkflowHandler', () => {
  test('should create worktree on task start', async () => {
    // 测试 worktree 创建
  })
  
  test('should commit code on task completion', async () => {
    // 测试提交逻辑
  })
  
  test('should push and cleanup on approval', async () => {
    // 测试推送和清理
  })
})
```

### 9.2 集成测试

手动测试完整流程：

```bash
# 1. 启动 Mission Control
pnpm build && pnpm start

# 2. 创建测试任务
# 在 UI 中创建任务并分配给 agent

# 3. 验证 worktree 创建
git worktree list

# 4. 检查任务完成后的提交
cd .git/worktrees/task-{id}
git log

# 5. 验证审核通过后的推送
git branch -r | grep task-{id}
```

## 10. 优化和扩展

### 10.1 已实现的优化

1. **幂等性**: 重复触发不会重复创建 worktree
2. **错误恢复**: 失败时保留状态，可以重试
3. **并行支持**: 多个任务独立的 worktree
4. **日志完整**: 所有操作都有详细日志

### 10.2 未来可能的扩展

1. **智能提交类型**: 根据文件变更自动判断 feat/fix/docs
2. **自动 PR 创建**: 推送后自动创建 Pull Request
3. **冲突检测**: 推送前检测与 main 的冲突
4. **性能优化**: 大型仓库的 worktree 创建优化
5. **清理策略**: 定期清理长时间未使用的 worktree


## 11. 关键决策和权衡

### 11.1 为什么使用 Worktree？

**优势**:
- 完全隔离：每个任务独立的工作目录
- 并行开发：可以同时开发多个任务
- 快速切换：无需 stash 或 commit 就能切换任务
- 共享仓库：所有 worktree 共享 .git 目录，节省空间

**劣势**:
- 学习成本：开发者需要了解 worktree 概念
- 磁盘占用：每个 worktree 占用额外空间
- 清理复杂：需要正确清理避免残留

**决策**: 优势大于劣势，特别是对于 AI agent 自动化场景

### 11.2 为什么不在提交时推送？

**原因**:
1. 需要等待 Aegis 审核
2. 避免推送未审核的代码
3. 审核拒绝时可以在本地修复

**好处**:
- 保持远程仓库干净
- 强制代码审核流程
- 减少不必要的推送

### 11.3 为什么保留 rejected 任务的 worktree？

**原因**:
1. Agent 需要在同一环境中修复
2. 保留上下文和未提交的更改
3. 避免重新创建环境的开销

**实现**:
- 检测到 rejected 状态时不做任何操作
- Agent 继续在同一 worktree 中工作
- 修复后重新进入审核流程


## 12. 总结

### 12.1 核心特性

1. **事件驱动**: 监听任务状态变化，自动触发 Git 操作
2. **完全隔离**: 每个任务在独立的 worktree 中开发
3. **质量保证**: 提交前强制运行测试
4. **审核驱动**: 仅在 Aegis 审核通过后推送
5. **并行支持**: 支持多个任务同时开发
6. **错误恢复**: 失败时保留状态，可以重试

### 12.2 文件清单

```
src/lib/git-workflow/
├── handler.ts              # GitWorkflowHandler 类实现
└── index.ts                # 导出

skills/engineer-git-workflow/
├── SKILL.md                # 技能使用文档
└── DESIGN.md               # 设计文档（本文档）

集成点:
- src/lib/scheduler.ts      # 初始化 gitWorkflowHandler
- .gitignore                # 忽略 .git/worktrees/
- CLAUDE.md                 # 配置说明
```

### 12.3 快速开始

```bash
# 1. 确保已集成
grep -r "gitWorkflowHandler" src/lib/scheduler.ts

# 2. 重新构建
pnpm build

# 3. 启动服务
pnpm start

# 4. 创建测试任务
# 在 Mission Control UI 中创建任务并分配

# 5. 观察日志
tail -f .data/mc.log | grep -i "worktree\|git"
```

### 12.4 参考资料

- [Git Worktree 文档](https://git-scm.com/docs/git-worktree)
- [Conventional Commits](https://www.conventionalcommits.org/)
- Mission Control 源码:
  - `src/lib/task-dispatch.ts` - 任务调度
  - `src/app/api/quality-review/route.ts` - 审核流程
  - `src/lib/event-bus.ts` - 事件系统

---

**文档版本**: 1.0  
**最后更新**: 2026-03-18  
**作者**: Mission Control Team

