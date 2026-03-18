import { getDatabase } from './db';
import { eventBus } from './event-bus';
import { logger } from './logger';

/**
 * PRD Task Automation Handler
 * When a PRD task is completed, automatically create a design task
 */
export class TaskAutomationHandler {
  init() {
    // Listen for task completion events
    eventBus.on('task.status_changed', this.handleTaskStatusChange.bind(this));
    logger.info('TaskAutomationHandler initialized');
  }

  private async handleTaskStatusChange(event: { id: number; status: string; previous_status?: string; workspaceId?: number }) {
    const { id, status, previous_status, workspaceId } = event;

    // When a task is completed (done)
    if (status === 'done' && previous_status === 'quality_review') {
      await this.checkAndCreateDesignTask(id, workspaceId || 1);
    }
  }

  /**
   * Check if completed task is PRD-related and create design task
   */
  private async checkAndCreateDesignTask(taskId: number, workspaceId: number) {
    try {
      const db = getDatabase();

      // Get the completed task
      const task = db.prepare(`
        SELECT * FROM tasks WHERE id = ? AND workspace_id = ?
      `).get(taskId, workspaceId) as any;

      if (!task) {
        logger.warn({ taskId }, 'Task not found for PRD check');
        return;
      }

      // Check if task is PRD-related (by title or tags)
      const isPRDTask = this.isPRDTask(task);
      
      if (isPRDTask) {
        logger.info({ taskId, taskTitle: task.title }, 'PRD task completed, creating design task');

        // Create design task for architect
        await this.createDesignTask(task, workspaceId);
      }
    } catch (error: any) {
      logger.error({ taskId, error: error.message }, 'Failed to create design task');
    }
  }

  /**
   * Check if task is PRD-related
   */
  private isPRDTask(task: any): boolean {
    const title = task.title?.toLowerCase() || '';
    const tags = task.tags ? JSON.parse(task.tags) : [];
    
    // Check title for PRD keywords
    const prdKeywords = ['prd', 'product requirements', '产品需求', '需求文档'];
    const hasPRDKeyword = prdKeywords.some(k => title.includes(k));
    
    // Check tags
    const hasPRDsTag = tags.some((t: string) => 
      ['prd', 'product', '需求'].includes(t.toLowerCase())
    );

    return hasPRDKeyword || hasPRDsTag;
  }

  /**
   * Create design task for architect
   */
  private async createDesignTask(prdTask: any, workspaceId: number) {
    const db = getDatabase();

    const designTaskTitle = `【设计】根据PRD设计系统架构 - ${prdTask.title.replace(/^【PRD】/i, '').replace(/^【需求】/i, '')}`;
    const designTaskDescription = `## 任务来源
完成 PRD 任务后自动创建

## PRD 任务信息
- 原任务: ${prdTask.title}
- PRD 文档: ${prdTask.description || '见原任务'}

## 设计要求
根据 ${prdTask.title || 'PRD文档'} 完成以下设计工作：

### 1. 系统概要设计
- 系统架构图
- 模块划分
- 技术选型

### 2. 详细设计文档
- 数据库设计
- 接口设计
- 核心流程设计

### 3. 交付物
- 系统概要设计文档
- 详细设计文档（接口设计、数据库设计）

## 备注
汇报给: project-manager
`;

    const metadata = {
      ...(prdTask.metadata ? JSON.parse(prdTask.metadata) : {}),
      parentTaskId: prdTask.id,
      autoCreated: true,
      reportTo: 'project-manager',
      reportStatus: 'pending',
      reportAttempts: 0,
    };

    try {
      const stmt = db.prepare(`
        INSERT INTO tasks (
          title, description, status, priority, workspace_id, 
          assigned_to, created_by, tags, metadata, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      stmt.run(
        designTaskTitle,
        designTaskDescription,
        'inbox',
        'high',
        workspaceId,
        'architect',
        'system',
        JSON.stringify(['design', 'architecture', 'auto-created']),
        JSON.stringify(metadata),
        Math.floor(Date.now() / 1000),
        Math.floor(Date.now() / 1000)
      );

      logger.info({ 
        prdTaskId: prdTask.id, 
        designTaskTitle 
      }, 'Design task created automatically');

      // Emit event for UI update
      eventBus.emit('task.created', { 
        id: prdTask.id, 
        autoCreated: true 
      });

    } catch (error: any) {
      logger.error({ error: error.message }, 'Failed to insert design task');
      throw error;
    }
  }
}

// Singleton instance
export const taskAutomationHandler = new TaskAutomationHandler();
