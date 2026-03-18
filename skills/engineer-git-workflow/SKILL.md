---
name: engineer-git-workflow
description: "Mission Control 项目的标准 Git 工作流：为每个任务创建隔离的 worktree，自动测试、提交、审核后推送"
---

# Engineer Git Workflow

## 概述

为 Mission Control 项目的每个开发任务提供标准化、自动化的 Git 工作流。通过监听任务状态变化，自动触发相应的 Git 操作，确保代码隔离、质量保证和规范提交

## 核心原则

1. **完全隔离**: 每个任务在独立的 worktree 中开发
2. **自动化**: 监听任务状态变化，自动触发 Git 操作
3. **质量保证**: 提交前必须通过测试
4. **审核驱动**: 仅在审核通过后推送代码
5. **并行支持**: 支持多个任务同时开发

## 工作流程

```
任务分配 (assigned)
    ↓ 事件触发
创建 Worktree (in_progress)
    ↓ Agent 开发
提交代码 (review)
    ↓ Aegis 自动审核
    ├─ Approved → 推送 + 清理 (done)
    └─ Rejected → 保留 worktree (in_progress)
```

## 任务状态与 Git 操作

### 1. assigned → in_progress: 创建 Worktree
**事件**: `task.status_changed` (status: 'in_progress', previous: 'assigned')
**操作**:
```bash
git worktree add .git/worktrees/task-{id} -b feature/task-{id}-{slug}
```

### 2. in_progress → review: 测试并提交
**事件**: `task.status_changed` (status: 'review', previous: 'in_progress')
**操作**:
```bash
cd .git/worktrees/task-{id}
pnpm typecheck && pnpm lint && pnpm test
git add -A
git commit -m "feat(task-{id}): {description}"
```

### 3. quality_review → done: 推送并清理 (Approved)
**事件**: `task.status_changed` (status: 'done', previous: 'quality_review')
**操作**:
```bash
cd .git/worktrees/task-{id}
git push -u origin feature/task-{id}-{slug}
cd ../..
git worktree remove .git/worktrees/task-{id}
```

### 4. quality_review → in_progress: 保留 (Rejected)
**事件**: `task.status_changed` (status: 'in_progress', previous: 'quality_review')
**操作**: 无操作，保留 worktree 供修复

## 提交规范

### Conventional Commits 格式
```
<type>(task-{id}): <description>
```

### 类型
- `feat`: 新功能
- `fix`: Bug 修复
- `docs`: 文档
- `refactor`: 重构
- `test`: 测试
- `chore`: 构建/工具

### 示例
```
feat(task-123): add user authentication
fix(task-124): resolve login redirect issue
```

## 测试要求

提交前必须通过：
1. `pnpm typecheck` - 类型检查
2. `pnpm lint` - 代码规范
3. `pnpm test` - 单元测试

## 强制规则

### ✅ 必须
1. 在 worktree 中开发
2. 提交前通过测试
3. 审核通过后推送
4. 符合提交规范

### ❌ 禁止
1. 直接在 main 开发
2. 跳过测试
3. 手动推送未审核代码
4. 提交 worktree 目录

## 集成说明

本技能通过监听 `task.status_changed` 事件自动触发，无需手动调用。

