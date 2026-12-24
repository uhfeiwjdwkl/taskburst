import { Session } from '@/types/session';
import { Task } from '@/types/task';
import { readArray, asArray } from './safeStore';
import { resolveReminderItem } from './reminderLinks';

export interface TimerTarget {
  entityKey: string;
  itemName: string;
  itemKind: string;
  taskId?: string;
  taskName?: string;
  underlyingKey?: string;
  color?: string;
  task: Task;
}
export function resolveTimerTarget(key: string): TimerTarget | null {
  const found = resolveReminderItem(key);
  if (!found) return null;
  const { kind, item, parent, title } = found;
  let task: Task | undefined = kind === 'task' ? item : kind === 'subtask' ? parent : undefined;
  let underlyingKey: string | undefined;
  let color = item.color;
  if (kind === 'partial' || kind === 'session') {
    const type = item.itemType || item.type;
    const id = item.itemId || item.subtaskId || item.taskId;
    underlyingKey = type && id ? `${type}:${id}` : undefined;
    const underlying = underlyingKey ? resolveReminderItem(underlyingKey) : null;
    task = underlying?.kind === 'task' ? underlying.item : underlying?.kind === 'subtask' ? underlying.parent : undefined;
    color = underlying?.item.color;
  }
  const display: Task = task ? { ...task, name: title, description: found.description,
    estimatedMinutes: kind === 'subtask' ? item.estimatedMinutes || 0 : kind === 'partial' ? item.duration || 0 : task.estimatedMinutes,
  } : { id: key, name: title, description: found.description, category: '', importance: 1,
    estimatedMinutes: item.duration || 0, spentMinutes: 0, dueDate: '', completed: false, createdAt: new Date().toISOString(), progressGridSize: 0, progressGridFilled: 0 };
  return { entityKey: key, itemName: title, itemKind: kind, taskId: task?.id, taskName: task?.name, underlyingKey, color, task: display };
}
export function sessionKey(session: Session) { return session.entityKey || `task:${session.taskId}`; }
export function focusSessions(sessions: Session[]) {
  const seen = new Set<string>();
  return sessions.filter(s => {
    if (!s || s.deletedAt || s.phase === 'break' || !Number.isFinite(s.duration) || s.duration <= 0 || seen.has(s.id)) return false;
    seen.add(s.id); return true;
  });
}
export function itemMinutes(sessions: Session[], key: string) {
  return focusSessions(sessions).reduce((total, s) => total + (sessionKey(s) === key || s.underlyingKey === key ? s.duration : 0), 0);
}
export function formatSpent(minutes: number) {
  const seconds = Math.round(Math.max(0, minutes) * 60);
  return seconds >= 3600 ? `${Math.floor(seconds / 3600)}h ${Math.floor(seconds % 3600 / 60)}m` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;
}
export function taskTimeParts(sessions: Session[], task: Task) {
  const parts = new Map<string, { key: string; name: string; minutes: number; color: string }>();
  for (const s of focusSessions(sessions)) {
    if (s.taskId !== task.id) continue;
    const key = sessionKey(s);
    const subtask = asArray(task.subtasks).find(st => key === `subtask:${st.id}` || s.underlyingKey === `subtask:${st.id}`);
    const direct = key === `task:${task.id}`;
    const part = parts.get(key) || { key, name: direct ? `${task.name} (task itself)` : s.itemName || subtask?.title || s.taskName,
      minutes: 0, color: subtask?.color || s.itemColor || (direct ? 'hsl(var(--primary))' : 'hsl(var(--chart-2, 160 60% 45%))') };
    part.minutes += s.duration; parts.set(key, part);
  }
  return [...parts.values()];
}
export function notifySessionsChanged() { window.dispatchEvent(new Event('sessionsUpdated')); }
export function adjustTaskTime(taskId: string, minutes: number) {
  if (!taskId || !minutes) return;
  for (const key of ['tasks', 'archivedTasks']) {
    const tasks = readArray<Task>(key);
    if (!tasks.some(t => t.id === taskId)) continue;
    localStorage.setItem(key, JSON.stringify(tasks.map(t => t.id === taskId ? { ...t, spentMinutes: Math.max(0, (t.spentMinutes || 0) + minutes) } : t)));
  }
  window.dispatchEvent(new Event('taskTimeUpdated'));
}
export function commitTimerSession(session: Session) {
  const sessions = readArray<Session>('sessions');
  if (sessions.some(s => s.id === session.id)) return;
  localStorage.setItem('sessions', JSON.stringify([...sessions, session]));
  if (session.phase === 'focus' && !session.deletedAt) adjustTaskTime(session.taskId, session.duration);
  notifySessionsChanged();
}
