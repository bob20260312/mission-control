# Engineer Git Workflow Skill

Engineer Agent 专用的 Git 工作流技能，确保代码修改在独立分支进行。

## 安装

将 `engineer-git-workflow` 目录复制到 Agent 的 skills 目录：

```bash
cp -r engineer-git-workflow /path/to/agent/skills/
```

## 快速开始

### 1. 开始任务

```bash
skill: engineer-git-workflow
action: create-worktree
task_id: "6"
task_description: "user-management"
```

### 2. 开发代码

在创建的 worktree 中使用标准工具修改代码。

### 3. 提交代码

```bash
skill: engineer-git-workflow
action: commit
task_id: "6"
task_description: "add user CRUD operations"
```

### 4. 推送代码

```bash
skill: engineer-git-workflow
action: push
task_id: "6"
```

### 5. 清理环境

```bash
skill: engineer-git-workflow
action: cleanup-worktree
task_id: "6"
```

## 核心原则

- 所有代码修改在 worktree 中进行
- 分支命名包含 task ID
- 提交消息包含 task ID
- 完成后必须清理 worktree

## 文件结构

```
engineer-git-workflow/
├── skill.json     # 技能元数据
├── SKILL.md       # 技能说明文档
└── README.md      # 本文件
```

## 集成

与 Mission Control 任务系统集成，自动触发：
- 任务开始时创建 worktree
- 任务完成时提交代码
- 测试通过后推送
- 任务结束时清理环境
