---
name: engineer-git-workflow
description: "Engineer专用 Git 工作流技能 - 确保代码修改在独立分支进行，测试通过后自动提交"
---

# Engineer Git 工作流

## 概述

本技能为 Engineer Agent 提供完整的 Git 工作流支持，确保所有代码修改：
1. 在独立的 Git Worktree 中进行
2. 自动生成分支名
3. 测试通过后自动提交
4. 推送到远程仓库

## 核心原则

| 规则 | 说明 |
|------|------|
| **必须使用 Worktree** | 在隔离的 worktree 中开发，不污染主分支 |
| **必须提交** | 每个任务完成后必须提交代码 |
| **必须推送** | 提交后推送到远程仓库 |
| **禁止直接操作 main** | 永远不在 main/master 分支直接开发 |
| **必须清理** | 完成后删除 worktree |

## 工作流

```
┌─────────────────────────────────────────────────────────────┐
│                   Engineer Git 工作流                        │
├─────────────────────────────────────────────────────────────┤
│                                                              │
│  任务开始                                                    │
│     │                                                       │
│     ▼                                                       │
│  1. 创建 Worktree ──▶ 2. 开发代码                        │
│     │                    │                                  │
│     │                    ▼                                  │
│     │               在独立分支修改代码                       │
│     │                    │                                  │
│     ▼                    ▼                                  │
│  3. 提交代码 ──▶ 4. 推送代码                               │
│     │                    │                                  │
│     │                    ▼                                  │
│     │               远程分支已更新                           │
│     │                    │                                  │
│     ▼                    ▼                                  │
│  5. 清理 Worktree ◀── 任务完成                             │
│                                                              │
└─────────────────────────────────────────────────────────────┘
```

## 使用方法

### 1. 创建 Worktree（任务开始时）

```bash
# 自动创建 worktree 和分支
skill:engineer-git-workflow
action: create-worktree
task_id: "6"
task_description: "user-management"
branch_type: "feature"
base_branch: "main"
```

**自动生成：**
- 分支名：`feature/task-6-user-management`
- Worktree 路径：`.git/worktrees/feature/task-6-user-management`

### 2. 提交代码（任务完成时）

```bash
# 在 worktree 中提交代码
skill:engineer-git-workflow
action: commit
task_id: "6"
task_description: "add user CRUD operations"
commit_message: "feat(task-6): add user management module"
repo_path: ".git/worktrees/feature/task-6-user-management"
```

**自动生成提交消息格式：**
```
<类型>(task-{id}): <描述>

类型：feat | fix | docs | refactor | test | chore
```

### 3. 推送代码

```bash
# 推送到远程
skill:engineer-git-workflow
action: push
task_id: "6"
repo_path: ".git/worktrees/feature/task-6-user-management"
auto_push: true
```

### 4. 创建 Pull Request

```bash
# 创建 PR（可选）
skill:engineer-git-workflow
action: create-pr
task_id: "6"
task_description: "add user management"
```

### 5. 清理 Worktree（任务完成后）

```bash
# 删除 worktree 和分支
skill:engineer-git-workflow
action: cleanup-worktree
task_id: "6"
repo_path: ".git/worktrees/feature/task-6-user-management"
```

## 分支命名规范

| 类型 | 格式 | 示例 |
|------|------|------|
| 功能 | feature/task-{id}-{描述} | feature/task-6-user-management |
| 修复 | fix/task-{id}-{描述} | fix/task-10-login-bug |
| 文档 | docs/task-{id}-{描述} | docs/task-15-update-readme |
| 重构 | refactor/task-{id}-{描述} | refactor/task-20-code-cleanup |

## 提交消息规范

### 格式

```
<类型>(task-{id}): <简短描述>

[可选的详细说明]
```

### 类型说明

| 类型 | 说明 | 示例 |
|------|------|------|
| feat | 新功能 | feat(task-6): add user login |
| fix | Bug修复 | fix(task-10): fix login redirect |
| docs | 文档更改 | docs(task-15): update README |
| style | 代码格式 | style(task-16): format code |
| refactor | 重构 | refactor(task-20): simplify logic |
| test | 测试 | test(task-25): add unit tests |
| chore | 构建/工具 | chore(task-30): update deps |

### 示例

```
feat(task-6): add user management module

- Add user CRUD operations
- Add role-based access control
- Add password reset functionality

Closes #6
```

## Worktree 管理

### 自动目录选择

系统自动按优先级选择 worktree 目录：

1. `.git/worktrees/`（隐藏目录，推荐）
2. `worktrees/`（非隐藏）
3. `~/.openclaw/worktrees/{项目名}/`

### 创建 Worktree

```bash
# 1. 确定分支名
BRANCH="feature/task-6-user-management"

# 2. 确定路径
PATH=".git/worktrees/$BRANCH"

# 3. 创建 worktree
git worktree add "$PATH" -b "$BRANCH"

# 4. 进入 worktree
cd "$PATH"
```

### 删除 Worktree

```bash
# 1. 切换回主目录
cd /path/to/main-repo

# 2. 删除 worktree
git worktree remove .git/worktrees/feature/task-6-user-management

# 3. 删除分支（可选）
git branch -d feature/task-6-user-management
```

## 与 Mission Control 集成

### 任务生命周期

```
任务状态: in_progress
    │
    ▼
┌─────────────────────────────────┐
│ Engineer 开始执行                │
│                                 │
│ skill: engineer-git-workflow   │
│ action: create-worktree        │
│ task_id: "6"                   │
│ task_description: "user-mgmt" │
└─────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────┐
│ 在 Worktree 中开发代码          │
│ (使用 read/write/edit/exec)    │
└─────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────┐
│ 任务完成                        │
│                                 │
│ skill: engineer-git-workflow   │
│ action: commit                 │
│ task_id: "6"                   │
│ commit_message: "..."          │
└─────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────┐
│ 推送代码                        │
│                                 │
│ skill: engineer-git-workflow   │
│ action: push                   │
│ task_id: "6"                   │
│ auto_push: true                │
└─────────────────────────────────┘
    │
    ▼
┌─────────────────────────────────┐
│ 清理 Worktree                   │
│                                 │
│ skill: engineer Engineer-git-workflow   │
│ action: cleanup-worktree       │
│ task_id: "6"                   │
└─────────────────────────────────┘
    │
    ▼
任务状态: review
```

### 自动触发

在 Mission Control 中配置：

1. **任务开始时**：自动创建 worktree
2. **Agent 执行完成后**：自动提交
3. **测试通过后**：自动推送
4. **任务完成时**：清理 worktree

## 强制规则

1. ✅ 所有代码修改必须在 worktree 中进行
2. ✅ 分支名必须包含 task ID
3. ✅ 提交消息必须包含 task ID
4. ✅ 完成后必须推送
5. ✅ 任务完成后必须清理 worktree
6. ❌ 禁止直接在 main/master 分支开发
7. ❌ 禁止跳过 worktree 直接提交

## 常见问题

### Q: Worktree 已存在？

```bash
# 查看现有 worktree
git worktree list

# 如果存在，直接使用
cd .git/worktrees/feature/task-6-user-management
```

### Q: 忘记在哪个 worktree？

```bash
git rev-parse --show-toplevel
```

### Q: 推送失败？

```bash
# 检查远程
git remote -v

# 重新设置上游
git push -u origin feature/task-6-user-management
```

### Q: 合并冲突？

```bash
# 1. 拉取最新
git fetch origin
git rebase origin/main

# 2. 解决冲突
# ... 编辑冲突文件 ...

# 3. 标记已解决
git add -A

# 4. 继续 rebase
git rebase --continue
```
