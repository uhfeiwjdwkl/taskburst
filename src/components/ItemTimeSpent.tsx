import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Clock, Play } from 'lucide-react';
import { Session } from '@/types/session';
import { Task } from '@/types/task';
import { readArray } from '@/lib/safeStore';
import { itemMinutes, formatSpent, taskTimeParts } from '@/lib/timerSessions';
import { itemPath } from '@/lib/reminderLinks';
import { Button } from './ui/button';

export function useTimerSessions() {
  const [sessions, setSessions] = useState(() => readArray<Session>('sessions'));
  useEffect(() => {
    const reload = () => setSessions(readArray<Session>('sessions'));
    for (const event of ['sessionsUpdated', 'storage', 'kommenszlapfSync']) window.addEventListener(event, reload);
    return () => { for (const event of ['sessionsUpdated', 'storage', 'kommenszlapfSync']) window.removeEventListener(event, reload); };
  }, []);
  return sessions;
}
export function ItemTimeSpent({ entityKey }: { entityKey: string }) {
  const minutes = itemMinutes(useTimerSessions(), entityKey);
  if (!minutes) return null;
  return <span className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs text-foreground" title="Recorded focus time"><Clock className="h-3 w-3 shrink-0"/>Time spent: {formatSpent(minutes)}</span>;
}
export function ItemTimerButton({ entityKey, title, onStarted, label = false }: { entityKey: string; title: string; onStarted?: () => void; label?: boolean }) {
  const navigate = useNavigate();
  return <Button size="sm" variant="outline" className={label ? '' : 'h-6 w-6 p-0 shrink-0'} aria-label={`Start timer for ${title}`} onClick={e => {
    e.stopPropagation(); onStarted?.();
    if (window.location.pathname === '/') window.dispatchEvent(new CustomEvent('startItemTimer', { detail: entityKey }));
    else navigate(`/?timer=${encodeURIComponent(entityKey)}`);
  }}><Play className="h-3 w-3"/>{label && <span className="ml-1">Start timer</span>}</Button>;
}
export function TaskTimeBreakdown({ task }: { task: Task }) {
  const sessions = useTimerSessions(); const navigate = useNavigate();
  const parts = taskTimeParts(sessions, task);
  const total = parts.reduce((sum, p) => sum + p.minutes, 0);
  if (!total) return null;
  return <section aria-label="Task time breakdown" className="space-y-2">
    <h3 className="text-sm font-medium">Recorded focus time · {formatSpent(total)}</h3>
    <div className="flex h-12 overflow-hidden rounded-md border" aria-label="Cumulative time by item">
      {parts.map(p => <button key={p.key} style={{ flexGrow: p.minutes, flexBasis: 0, backgroundColor: p.color }} className="min-w-[4px] border-r border-background/50 hover:opacity-80 focus-visible:outline focus-visible:outline-2 focus-visible:outline-foreground" aria-label={`Open ${p.name}, ${formatSpent(p.minutes)}`} title={`${p.name}: ${formatSpent(p.minutes)}`} onClick={() => navigate(itemPath(p.key))}/>) }
    </div>
    <div className="flex flex-wrap gap-2">{parts.map(p => <button key={p.key} className="flex items-center gap-1 rounded border px-2 py-1 text-xs text-left hover:bg-accent" onClick={() => navigate(itemPath(p.key))}><span className="h-2 w-2 shrink-0 rounded-sm" style={{ backgroundColor: p.color }}/>{p.name} · {formatSpent(p.minutes)}</button>)}</div>
  </section>;
}
