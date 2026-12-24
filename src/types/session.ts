export interface Session {
  id: string;
  taskId: string;
  taskName: string;
  entityKey?: string; // Exact item selected; absent for legacy task-only sessions
  itemName?: string;
  itemKind?: string;
  underlyingKey?: string; // Parent item of a scheduled/partial session
  itemColor?: string;
  timerMode?: 'countdown' | 'stopwatch';
  description?: string; // User-defined session description
  startedAt?: string; // ISO string - when session started
  dateEnded: string; // ISO string
  duration: number; // in minutes
  progressGridStart: number; // number of squares filled at start
  progressGridEnd: number; // number of squares filled at end
  progressGridSize: number; // total grid size
  phase: 'focus' | 'break';
  deletedAt?: string; // ISO string - when moved to recently deleted
}
