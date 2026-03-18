import { getDatabase } from './db';
import { eventBus } from './event-bus';
import { logger } from './logger';

const MAX_REPORT_ATTEMPTS = 3;
const RETRY_DELAYS = [2000, 4000, 8000]; // 2s, 4s, 8s

interface TaskReportMetadata {
  reportTo?: string;
  reportStatus?: 'pending' | 'sending' | 'sent' | 'failed';
  reportAttempts?: number;
  lastReportAt?: number;
}

/**
 * Handle task completion reporting
 * Called when a task status changes to 'done'
 */
export async function handleTaskCompletion(taskId: number, workspaceId: number): Promise<void> {
  const db = getDatabase();
  
  // Get task metadata
  const task = db.prepare(`
    SELECT id, title, status, metadata, outcome, assigned_to, created_by
    FROM tasks 
    WHERE id = ? AND workspace_id = ?
  `).get(taskId, workspaceId) as { id: number; title: string; metadata: string; outcome?: string; assigned_to?: string; created_by?: string } | undefined;
  
  if (!task) {
    logger.error({ taskId, workspaceId }, 'Task not found for reporting');
    return;
  }
  
  const metadata: TaskReportMetadata = task.metadata ? JSON.parse(task.metadata) : {};
  
  // Check if reporting is configured
  if (!metadata.reportTo || metadata.reportTo === 'none') {
    return; // No reporting needed
  }
  
  // Skip if already sent or failed permanently
  if (metadata.reportStatus === 'sent') {
    logger.debug({ taskId }, 'Task report already sent');
    return;
  }
  
  if (metadata.reportStatus === 'failed' && (metadata.reportAttempts || 0) >= MAX_REPORT_ATTEMPTS) {
    logger.warn({ taskId, attempts: metadata.reportAttempts }, 'Task report failed permanently');
    return;
  }
  
  // Update status to sending
  metadata.reportStatus = 'sending';
  metadata.reportAttempts = (metadata.reportAttempts || 0) + 1;
  
  db.prepare(`
    UPDATE tasks SET metadata = ? WHERE id = ? AND workspace_id = ?
  `).run(JSON.stringify(metadata), taskId, workspaceId);
  
  // Emit task.completed event for the target agent
  const eventData = {
    type: 'task_completed',
    taskId: task.id,
    title: task.title,
    outcome: task.outcome,
    assignedTo: task.assigned_to,
    createdBy: task.created_by,
    workspaceId,
    reportTo: metadata.reportTo,
    attempt: metadata.reportAttempts,
  };
  
  try {
    // Emit the event via eventBus
    eventBus.emit('task.completed', eventData);
    
    // Update status to sent
    metadata.reportStatus = 'sent';
    metadata.lastReportAt = Date.now();
    
    db.prepare(`
      UPDATE tasks SET metadata = ? WHERE id = ? AND workspace_id = ?
    `).run(JSON.stringify(metadata), taskId, workspaceId);
    
    logger.info({ taskId, reportTo: metadata.reportTo }, 'Task report sent successfully');
    
  } catch (error) {
    logger.error({ taskId, error }, 'Failed to send task report');
    
    // Schedule retry
    const attempt = metadata.reportAttempts || 1;
    if (attempt < MAX_REPORT_ATTEMPTS) {
      const delay = RETRY_DELAYS[attempt - 1] || RETRY_DELAYS[RETRY_DELAYS.length - 1];
      setTimeout(() => handleTaskCompletion(taskId, workspaceId), delay);
    } else {
      // Mark as permanently failed
      metadata.reportStatus = 'failed';
      db.prepare(`
        UPDATE tasks SET metadata = ? WHERE id = ? AND workspace_id = ?
      `).run(JSON.stringify(metadata), taskId, workspaceId);
    }
  }
}

/**
 * Register event listener for task completion reporting
 */
export function initTaskReporting(): void {
  // Listen for task status changes
  eventBus.on('task.status_changed', (data: { taskId: number; workspaceId: number; newStatus: string }) => {
    if (data.newStatus === 'done') {
      handleTaskCompletion(data.taskId, data.workspaceId);
    }
  });
  
  logger.info('Task reporting initialized');
}
