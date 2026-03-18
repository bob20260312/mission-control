# Mission Control Pipeline 设计方案

## 1. 背景分析

### openclaw-dev-team Workflow 核心特点
- **6阶段固定流程**: Requirements → Design → Planning → Execution → Testing → Completion
- **强制检查点**: 每个阶段需要用户审批才能进入下一阶段
- **状态文件驱动**: 使用 workflow-state.json 跟踪进度
- **唯一入口**: /dev-team 命令统一启动

### mission-control 当前状态
- **任务驱动模式**: 任务创建 → 执行 → 完成
- **缺乏完整流程**: 没有需求分析、设计、测试阶段
- **任务类型多样**: Spawn Task, Recurring Task, Agent Task 等
- **已有组件**: task-dispatch.ts, task-reporting.ts, recurring-tasks.ts

---

## 2. Pipeline 设计目标

1. **统一任务入口**: 类似于 /dev-team，用户提供需求描述
2. **自动流程编排**: 任务自动经过多个阶段
3. **检查点机制**: 关键节点需要人工审批
4. **状态可视化**: UI 实时显示任务进度

---

## 3. Pipeline 架构

### 3.1 任务生命周期

```
用户输入需求
    ↓
/mc-pipeline <需求描述>
    ↓
自动执行 5 个阶段：
  1. Requirement（需求理解）
  2. Planning（任务拆分）
  3. Execution（执行）
  4. Review（审查）
  5. Completion（完成）
    ↓
每个阶段更新状态
    ↓
UI 实时显示进度
```

### 3.2 阶段详情

| 阶段 | 描述 | 输出 |
|------|------|------|
| **Requirement** | 理解需求，提取关键点 | 需求文档 |
| **Planning** | 拆分为可执行任务 | 任务列表 |
| **Execution** | 执行任务 | 完成的工作 |
| **Review** | 代码审查/质量检查 | 审查结果 |
| **Completion** | 汇总完成 | 完成报告 |

---

## 4. 核心实现

### 4.1 命令格式

**启动 Pipeline:**
```bash
/mc-pipeline <需求描述>
```

**示例:**
```bash
/mc-pipeline 优化首页加载速度到3秒以内
/mc-pipeline 实现用户反馈功能
```

### 4.2 状态文件

**位置:** `.mission-control/pipeline-state.json`

```json
{
  "pipeline": {
    "id": "pipeline-xxx",
    "requirement": "需求描述",
    "currentPhase": "planning",
    "status": "in_progress"
  },
  "phases": {
    "requirement": { "status": "completed", "output": "..." },
    "planning": { "status": "in_progress", "tasks": [] },
    "execution": { "status": "pending" },
    "review": { "status": "pending" },
    "completion": { "status": "pending" }
  },
  "checkpoints": {
    "requirement_approved": true,
    "planning_approved": false
  }
}
```

### 4.3 API 设计

| 方法 | 路径 | 功能 |
|------|------|------|
| POST | /api/pipeline | 创建 Pipeline |
| GET | /api/pipeline/:id | 获取 Pipeline 状态 |
| PUT | /api/pipeline/:id/approve | 审批检查点 |
| DELETE | /api/pipeline/:id | 取消 Pipeline |

### 4.4 技能设计

**Skills:** `skills/mc-pipeline/SKILL.md`

```markdown
---
name: mc-pipeline
description: "启动 Mission Control Pipeline"
---

# MC Pipeline - 任务流程编排

你是 Mission Control 的流程编排器。

## 执行流程

### 步骤 1: 需求分析
1. 解析用户需求
2. 提取关键要求
3. 生成需求文档

### 步骤 2: 任务规划
1. 将需求拆分为具体任务
2. 分配给合适的 Agent

### 步骤 3: 执行
1. 按计划执行任务
2. 更新任务状态

### 步骤 4: 审查
1. 代码审查
2. 质量检查

### 步骤 5: 完成
1. 生成完成报告
2. 通知相关人员
```

---

## 5. 与现有系统集成

### 5.1 复用现有组件

| 组件 | 用途 |
|------|------|
| task-dispatch.ts | 任务分发 |
| task-reporting.ts | 任务完成汇报 |
| recurring-tasks.ts | 周期任务 |

### 5.2 Agent 集成

```typescript
// 使用现有 Agent 系统
const pipeline = {
  phases: {
    requirement: {
      agent: 'architect',
      skill: 'requirements-analysis'
    },
    planning: {
      agent: 'project-manager',
      skill: 'task-breakdown'
    },
    execution: {
      agent: 'engineer',
      skill: 'code-implementation'
    },
    review: {
      agent: 'reviewer',
      skill: 'code-review'
    }
  }
}
```

---

## 6. UI 设计

### 6.1 Pipeline 面板

显示当前 Pipeline 进度：

```
┌─────────────────────────────────────────┐
│  Pipeline: 优化首页加载速度              │
│  ━━━━━━━━━●━━━━━━━━━━━━━━━━━━━━━━      │
│  阶段: Planning                         │
│  ┌─────────┬─────────┬─────────┐         │
│  │Require │Planning │Execute │ ...     │
│  │   ✓    │   ◐    │   ○    │         │
│  └─────────┴─────────┴─────────┘         │
└─────────────────────────────────────────┘
```

### 6.2 检查点审批

```
⏸️ 设计阶段已完成

请审查设计方案，然后输入：
- "批准继续" - 进入执行阶段
- "需要修改" - 返回修改
```

---

## 7. 实施计划

### Phase 1: 基础设施
- [ ] 创建 Pipeline 状态管理
- [ ] 设计 API 端点
- [ ] 创建 MC Pipeline 技能

### Phase 2: UI 集成
- [ ] Pipeline 进度面板
- [ ] 检查点审批 UI
- [ ] 任务列表展示

### Phase 3: Agent 集成
- [ ] 定义 Agent 角色
- [ ] 配置技能映射
- [ ] 任务分发逻辑

### Phase 4: 测试
- [ ] 端到端测试
- [ ] 错误处理
- [ ] 性能优化

---

## 8. 优势

✅ **统一入口**: 用户通过自然语言描述需求
✅ **自动流程**: 无需手动创建多个任务
✅ **检查点**: 确保关键步骤有人审批
✅ **可视化**: 实时显示 Pipeline 进度
✅ **可追溯**: 每个阶段都有记录

---

## 9. 与 openclaw-dev-team 对比

| 特性 | dev-team | mc-pipeline |
|------|----------|--------------|
| 阶段数 | 6 | 5 |
| 任务类型 | 代码开发 | 各类任务 |
| 审批点 | 设计/计划 | 需求/计划/审查 |
| Agent | Engineer | 多种 Agent |
| 状态文件 | workflow-state.json | pipeline-state.json |
