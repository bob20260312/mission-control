import { NextRequest, NextResponse } from 'next/server';
import { getDatabase, Task } from '@/lib/db';
import { requireRole } from '@/lib/auth';
import { logger } from '@/lib/logger';

function formatTicketRef(prefix?: string | null, num?: number | null): string | undefined {
  if (!prefix || typeof num !== 'number' || !Number.isFinite(num) || num <= 0) return undefined
  return `${prefix}-${String(num).padStart(3, '0')}`
}

function mapTaskRow(task: any): Task & { tags: string[]; metadata: Record<string, unknown> } {
  return {
    ...task,
    tags: task.tags ? JSON.parse(task.tags) : [],
    metadata: task.metadata ? JSON.parse(task.metadata) : {},
    ticket_ref: formatTicketRef(task.project_prefix, task.project_ticket_no),
  }
}

/**
 * GET /api/tasks/board-data - Combined endpoint for task board
 * Returns all data needed for the board in a single request:
 * - tasks (all statuses)
 * - agents
 * - projects
 * - quality reviews
 */
export async function GET(request: NextRequest) {
  const auth = requireRole(request, 'viewer');
  if ('error' in auth) return NextResponse.json({ error: auth.error }, { status: auth.status });

  try {
    const db = getDatabase();
    const workspaceId = auth.user.workspace_id;
    const { searchParams } = new URL(request.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '100'), 500);

    // Fetch tasks (all statuses)
    const tasksStmt = db.prepare(`
      SELECT t.*, p.name as project_name, p.ticket_prefix as project_prefix
      FROM tasks t
      LEFT JOIN projects p ON p.id = t.project_id AND p.workspace_id = t.workspace_id
      WHERE t.workspace_id = ?
      ORDER BY t.created_at DESC
      LIMIT ?
    `);
    const tasks = tasksStmt.all(workspaceId, limit) as Task[];
    const tasksWithParsedData = tasks.map(mapTaskRow);

    // Get task IDs for quality review lookup
    const taskIds = tasksWithParsedData.map(t => t.id);

    // Fetch agents
    const agentsStmt = db.prepare(`
      SELECT id, name, description, status, last_seen, avatar_url, capabilities, agent_type
      FROM agents
      WHERE workspace_id = ?
      ORDER BY name ASC
    `);
    const agents = agentsStmt.all(workspaceId);

    // Fetch projects
    const projectsStmt = db.prepare(`
      SELECT id, name, slug, status, ticket_prefix
      FROM projects
      WHERE workspace_id = ? AND status = 'active'
      ORDER BY name ASC
    `);
    const projects = projectsStmt.all(workspaceId);

    // Fetch quality reviews if there are tasks
    let qualityReviews: Record<number, boolean> = {};
    if (taskIds.length > 0) {
      const placeholders = taskIds.map(() => '?').join(',');
      const reviewStmt = db.prepare(`
        SELECT task_id, status FROM quality_reviews
        WHERE workspace_id = ? AND task_id IN (${placeholders}) AND reviewer = 'aegis'
      `);
      const reviews = reviewStmt.all(workspaceId, ...taskIds) as { task_id: number; status: string }[];
      qualityReviews = reviews.reduce((acc, r) => {
        acc[r.task_id] = r.status === 'approved';
        return acc;
      }, {} as Record<number, boolean>);
    }

    // Attach aegisApproved to tasks
    const tasksWithReviews = tasksWithParsedData.map(task => ({
      ...task,
      aegisApproved: qualityReviews[task.id] || false,
    }));

    return NextResponse.json({
      tasks: tasksWithReviews,
      agents,
      projects,
      qualityReviews,
    });
  } catch (error) {
    logger.error({ err: error }, 'GET /api/tasks/board-data error');
    return NextResponse.json({ error: 'Failed to fetch board data' }, { status: 500 });
  }
}
