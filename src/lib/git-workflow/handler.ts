import { eventBus } from '@/lib/event-bus'
import { logger } from '@/lib/logger'
import { getDatabase } from '@/lib/db'
import { execSync } from 'child_process'
import { existsSync } from 'fs'
import path from 'path'

interface TaskStatusEvent {
  id: number
  status: string
  previous_status?: string
  updated_at?: number
}

interface Task {
  id: number
  title: string
  description: string | null
  workspace_id: number
}

/**
 * Git Workflow Handler
 * 监听任务状态变化，自动触发 Git 操作
 */
export class GitWorkflowHandler {
  private projectRoot: string

  constructor(projectRoot: string = process.cwd()) {
    this.projectRoot = projectRoot
  }

  /**
   * 初始化事件监听
   */
  init() {
    eventBus.on('server-event', (event: any) => {
      if (event.type === 'task.status_changed') {
        this.handleStatusChange(event.data)
      }
    })
    logger.info('GitWorkflowHandler initialized')
  }

  /**
   * 处理任务状态变化
   */
  private async handleStatusChange(event: TaskStatusEvent) {
    const { id, status, previous_status } = event

    // 调试日志
    logger.info({ taskId: id, status, previous_status }, 'GitWorkflow: Task status changed')

    try {
      // 场景 1: assigned → in_progress - 创建 worktree
      if (status === 'in_progress' && previous_status === 'assigned') {
        logger.info({ taskId: id }, 'GitWorkflow: Creating worktree')
        await this.createWorktree(id)
      }

      // 场景 2: in_progress → review - 测试并提交
      if (status === 'review' && previous_status === 'in_progress') {
        logger.info({ taskId: id }, 'GitWorkflow: Testing and committing')
        await this.testAndCommit(id)
      }

      // 场景 3: quality_review → done - 推送并清理
      if (status === 'done' && previous_status === 'quality_review') {
        logger.info({ taskId: id }, 'GitWorkflow: Pushing and cleaning up')
        await this.pushAndCleanup(id)
      }

      // 场景 4: quality_review → in_progress - 保留 worktree
      if (status === 'in_progress' && previous_status === 'quality_review') {
        logger.info({ taskId: id }, 'GitWorkflow: Task rejected, keeping worktree for fixes')
      }
    } catch (error: any) {
      logger.error({ taskId: id, error: error.message }, 'Git workflow error')
    }
  }

  /**
   * 创建 worktree
   */
  private async createWorktree(taskId: number) {
    const task = this.getTask(taskId)
    if (!task) return

    const branchName = this.generateBranchName(task)
    const worktreePath = path.join(this.projectRoot, '.git/worktrees', `task-${taskId}`)

    // 检查 worktree 是否已存在
    if (existsSync(worktreePath)) {
      logger.info({ taskId, worktreePath }, 'Worktree already exists')
      return
    }

    try {
      // 创建 worktree
      this.exec(`git worktree add "${worktreePath}" -b ${branchName}`)
      logger.info({ taskId, branchName, worktreePath }, 'Worktree created')
    } catch (error: any) {
      logger.error({ taskId, error: error.message }, 'Failed to create worktree')
      throw error
    }
  }

  /**
   * 测试并提交代码
   */
  private async testAndCommit(taskId: number) {
    const task = this.getTask(taskId)
    if (!task) return

    const worktreePath = path.join(this.projectRoot, '.git/worktrees', `task-${taskId}`)

    if (!existsSync(worktreePath)) {
      logger.warn({ taskId }, 'Worktree not found, skipping commit')
      return
    }

    try {
      // 运行测试
      logger.info({ taskId }, 'Running tests...')
      this.exec('pnpm typecheck', worktreePath)
      this.exec('pnpm lint', worktreePath)
      this.exec('pnpm test', worktreePath)

      // 检查是否有更改
      const status = this.exec('git status --porcelain', worktreePath)
      if (!status.trim()) {
        logger.info({ taskId }, 'No changes to commit')
        return
      }

      // 获取代码变更摘要
      const gitDiff = this.exec('git diff --stat HEAD~1..HEAD', worktreePath)
      const fullDiff = this.exec('git diff HEAD~1..HEAD', worktreePath)
      
      // 提交代码
      const commitMessage = this.generateCommitMessage(task)
      this.exec('git add -A', worktreePath)
      this.exec(`git commit -m "${commitMessage}"`, worktreePath)

      logger.info({ taskId, commitMessage }, 'Code committed')
      
      // 自动添加评论记录代码变更
      await this.addCodeChangeComment(taskId, task, gitDiff, fullDiff, commitMessage)
    } catch (error: any) {
      logger.error({ taskId, error: error.message }, 'Test or commit failed')
      throw error
    }
  }

  /**
   * 添加代码变更评论
   */
  private async addCodeChangeComment(
    taskId: number,
    task: Task,
    gitDiff: string,
    fullDiff: string,
    commitMessage: string
  ) {
    try {
      const db = getDatabase()
      const workspaceId = task.workspace_id || 1
      
      // 构建评论内容
      const commentContent = `📝 **代码变更已提交**

\`\`\`diff
${fullDiff.substring(0, 2000)}${fullDiff.length > 2000 ? '\n... (truncated)' : ''}
\`\`\`

**提交信息:** ${commitMessage}

**变更摘要:**
\`\`\`
${gitDiff}
\`\`\``

      // 插入评论
      const stmt = db.prepare(`
        INSERT INTO comments (task_id, author, content, created_at, mentions, workspace_id)
        VALUES (?, ?, ?, ?, ?, ?)
      `)
      
      stmt.run(
        taskId,
        'system',
        commentContent,
        Math.floor(Date.now() / 1000),
        '[]',
        workspaceId
      )
      
      logger.info({ taskId }, 'Code change comment added to task')
    } catch (error: any) {
      logger.error({ taskId, error: error.message }, 'Failed to add code change comment')
    }
  }

  /**
   * 推送并清理 worktree
   */
  private async pushAndCleanup(taskId: number) {
    const task = this.getTask(taskId)
    if (!task) return

    const worktreePath = path.join(this.projectRoot, '.git/worktrees', `task-${taskId}`)
    const branchName = this.generateBranchName(task)

    if (!existsSync(worktreePath)) {
      logger.warn({ taskId }, 'Worktree not found, skipping push')
      return
    }

    try {
      // 检查是否有新的 commit
      const currentCommit = this.exec('git rev-parse HEAD', worktreePath).trim()
      const mainCommit = this.exec('git rev-parse main', this.projectRoot).trim()

      if (currentCommit === mainCommit) {
        logger.info({ taskId }, 'No new commits, skipping push')
      } else {
        // 推送代码
        this.exec(`git push -u origin ${branchName}`, worktreePath)
        logger.info({ taskId, branchName }, 'Code pushed')
      }

      // 清理 worktree
      this.exec(`git worktree remove --force "${worktreePath}"`, this.projectRoot)
      logger.info({ taskId }, 'Worktree cleaned up')
    } catch (error: any) {
      logger.error({ taskId, error: error.message }, 'Push or cleanup failed')
      throw error
    }
  }

  /**
   * 获取任务信息
   */
  private getTask(taskId: number): Task | null {
    try {
      const db = getDatabase()
      const task = db.prepare('SELECT id, title, description, workspace_id FROM tasks WHERE id = ?').get(taskId) as Task | undefined
      return task || null
    } catch (error) {
      logger.error({ taskId, error }, 'Failed to get task')
      return null
    }
  }

  /**
   * 生成分支名
   */
  private generateBranchName(task: Task): string {
    const slug = (task.title || 'task')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .substring(0, 30)

    return `feature/task-${task.id}-${slug}`
  }

  /**
   * 生成提交消息
   */
  private generateCommitMessage(task: Task): string {
    const description = (task.title || 'update').substring(0, 50)
    return `feat(task-${task.id}): ${description}`
  }

  /**
   * 执行命令
   */
  private exec(command: string, cwd: string = this.projectRoot): string {
    return execSync(command, { cwd, encoding: 'utf-8' })
  }
}

// 导出单例
export const gitWorkflowHandler = new GitWorkflowHandler()
