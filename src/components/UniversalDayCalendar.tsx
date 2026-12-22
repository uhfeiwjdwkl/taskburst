import { ScreenAwakeToggle } from './ScreenAwakeToggle';
import { DescriptionIndicator } from './DescriptionIndicator';
import { useState, useEffect, useMemo, useRef, Fragment } from 'react';
import { eventTimingLabel, MIN_EVENT_MINUTES, timelinePixelsPerMinute, displayEventMinutes, isCompactEvent } from '@/lib/eventTiming';
import { Task } from '@/types/task';
import { ListItemFullDetailsDialog } from '@/components/ListItemFullDetailsDialog';
import { updateStoredListItem, deleteStoredListItem } from '@/lib/listItemStore';
import { Subtask } from '@/types/subtask';
import { CalendarEvent } from '@/types/event';
import { Assessment } from '@/types/assessment';
import { Timetable, FlexibleEvent, TimetableCell } from '@/types/timetable';
import { cn } from '@/lib/utils';
import { formatTimeTo12Hour } from '@/lib/dateFormat';
import { eventOccursOnDate, getEventDatesForRange, getEventTimeSpanForDate } from '@/lib/eventUtils';
import { format, isSameDay, parseISO, addDays, subDays } from 'date-fns';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, CheckCircle2, Play, Maximize2, Minimize2, Download } from 'lucide-react';
import { useAppSettings } from '@/hooks/useAppSettings';
import { ExportDayPlanDialog } from './ExportDayPlanDialog';
import { getPartialSlotsForDate, PartialSlot } from '@/lib/partialSchedule';
import { PartialSlotDialog } from './PartialSlotDialog';
import { List, ListItem } from '@/types/list';

const safeParse = (key: string): any[] => {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : [];
  } catch { return []; }
};

interface UniversalDayCalendarProps {
  initialDate?: Date;
  date?: Date;
  onDateChange?: (date: Date) => void;
  tasks?: Task[];
  events?: CalendarEvent[];
  assessments?: Assessment[];
  onTaskClick?: (task: Task) => void;
  onSubtaskClick?: (subtask: Subtask, task: Task) => void;
  onEventClick?: (event: CalendarEvent) => void;
  onAssessmentClick?: (assessment: Assessment) => void;
  onTimetableEventClick?: (event: FlexibleEvent, timetable: Timetable) => void;
  onStartSubtask?: (subtask: Subtask, task: Task) => void;
  onListClick?: (list: List) => void;
  onListItemClick?: (item: ListItem, list: List) => void;
  onPartialSlotClick?: (slot: PartialSlot) => void;
  showCard?: boolean;
  screenAwakeControl?: boolean;
  className?: string;
  selectedTimetableId?: string;
  moveMode?: boolean;
  onMoveItems?: (items: { id: string; type: TimelineItem['type']; data: any; originalMinutes: number }[], targetMinutes: number, date: string) => void;
}

interface TimelineItem {
  id: string;
  type: 'task' | 'subtask' | 'event' | 'timetable' | 'assessment' | 'rigid-timetable' | 'partial' | 'listItem';
  title: string;
  time?: string;
  endTime?: string;
  duration?: number;
  completed?: boolean;
  color?: string;
  parentTitle?: string;
  data: any;
}

const getFlexibleEventsForTimetable = (timetableId: string): FlexibleEvent[] => {
  const saved = localStorage.getItem('flexibleTimetableEvents');
  if (!saved) return [];
  try {
    const allEvents = JSON.parse(saved) as FlexibleEvent[];
    return Array.isArray(allEvents) ? allEvents.filter(e => e.timetableId === timetableId) : [];
  } catch { return []; }
};

export const UniversalDayCalendar = ({
  initialDate,
  date: controlledDate,
  onDateChange,
  tasks: externalTasks,
  events: externalEvents,
  assessments: externalAssessments,
  onTaskClick,
  onSubtaskClick,
  onEventClick,
  onAssessmentClick,
  onTimetableEventClick,
  onStartSubtask,
  onListClick,
  onListItemClick,
  onPartialSlotClick,
  showCard = true,
  screenAwakeControl = false,
  className,
  selectedTimetableId,
  moveMode = false,
  onMoveItems,
}: UniversalDayCalendarProps) => {
  const scrollRoot = useRef<HTMLDivElement>(null);
  const settings = useAppSettings();
  const mirrorColor = Boolean((settings as any).mirrorColorToProgressBox);
  const [internalDate, setInternalDate] = useState(initialDate || new Date());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [slotsVersion, setSlotsVersion] = useState(0);
  const [editingSlot, setEditingSlot] = useState<PartialSlot | null>(null);
  const [lists, setLists] = useState<List[]>([]);
  const [internalListItem, setInternalListItem] = useState<{ item: ListItem; list: List } | null>(null);
  const [moveSelection, setMoveSelection] = useState<Set<string>>(new Set());

  const currentDate = controlledDate || internalDate;

  const setDate = (d: Date) => {
    setInternalDate(d);
    onDateChange?.(d);
  };

  const [tasks, setTasks] = useState<Task[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [timetables, setTimetables] = useState<Timetable[]>([]);
  const [flexibleEvents, setFlexibleEvents] = useState<FlexibleEvent[]>([]);
  const [currentTimePosition, setCurrentTimePosition] = useState(0);

  useEffect(() => {
    if (externalTasks) {
      setTasks(externalTasks);
    } else {
      setTasks(safeParse('tasks') as Task[]);
    }

    if (externalEvents) {
      setEvents(externalEvents);
    } else {
      setEvents(safeParse('calendarEvents') as CalendarEvent[]);
    }

    if (externalAssessments) {
      setAssessments(externalAssessments);
    } else {
      setAssessments(safeParse('assessments') as Assessment[]);
    }

    try {
      const savedTimetables = localStorage.getItem('timetables');
      if (savedTimetables) {
        const allTimetables = JSON.parse(savedTimetables) as Timetable[];
        const arr = Array.isArray(allTimetables) ? allTimetables : [];
        setTimetables(arr);
        const allFlexEvents: FlexibleEvent[] = [];
        arr.filter(t => t.mode === 'flexible').forEach(t => {
          allFlexEvents.push(...getFlexibleEventsForTimetable(t.id));
        });
        setFlexibleEvents(allFlexEvents);
      }
    } catch {}
  }, [externalTasks, externalEvents, externalAssessments]);

  // Lists are needed to resolve titles for list / list-item work sessions.
  useEffect(() => {
    const load = () => {
      setLists(safeParse('lists') as List[]);
      setSlotsVersion((v) => v + 1);
    };
    load();
    window.addEventListener('storage', load);
    window.addEventListener('listsUpdated', load);
    window.addEventListener('partialScheduleUpdated', load);
    const loadEvents = () => setEvents(safeParse('calendarEvents') as CalendarEvent[]);
    window.addEventListener('calendarEventsUpdated', loadEvents);
    window.addEventListener('storage', loadEvents);
    return () => { window.removeEventListener('storage', load); window.removeEventListener('listsUpdated', load); window.removeEventListener('partialScheduleUpdated', load); window.removeEventListener('calendarEventsUpdated', loadEvents); window.removeEventListener('storage', loadEvents); };
  }, []);

  useEffect(() => {
    const updatePosition = () => {
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes();
      const startHour = expanded ? 0 : Math.max(0, Math.min(23, (settings as any).calendarStartHour ?? 6));
      const endHour = expanded ? 24 : Math.max(startHour + 1, Math.min(24, (settings as any).calendarEndHour ?? 22));
      const position = ((hours - startHour) * 60 + minutes) / ((endHour - startHour) * 60) * 100;
      setCurrentTimePosition(Math.max(0, Math.min(100, position)));
    };
    updatePosition();
    const interval = setInterval(updatePosition, 60000);
    return () => clearInterval(interval);
  }, [expanded, settings]);

  const dateStr = format(currentDate, 'yyyy-MM-dd');
  const dayOfWeek = currentDate.getDay();
  const timetableDayIndex = dayOfWeek === 0 ? 6 : dayOfWeek - 1;

  const todayItems = useMemo(() => {
    const items: TimelineItem[] = [];

    // Tasks & subtasks
    tasks.forEach(task => {
      if (task.dueDate && format(parseISO(task.dueDate), 'yyyy-MM-dd') === dateStr) {
        items.push({
          id: `task-${task.id}`,
          type: 'task',
          title: task.name,
          time: task.scheduledTime || (task.dueDate.includes('T') ? format(parseISO(task.dueDate), 'HH:mm') : undefined),
          duration: task.estimatedMinutes,
          completed: task.completed,
          color: task.color,
          data: task,
        });
      }
      task.subtasks?.forEach(subtask => {
        if (subtask.dueDate === dateStr) {
          items.push({
            id: `subtask-${subtask.id}`,
            type: 'subtask',
            title: subtask.title,
            time: subtask.scheduledTime,
            duration: subtask.estimatedMinutes,
            completed: subtask.completed,
            color: mirrorColor ? subtask.color : undefined,
            parentTitle: task.name,
            data: { subtask, task },
          });
        }
      });
    });

    // List items with their own date/time
    lists.forEach(list => {
      if (list.deletedAt || list.archivedAt) return;
      (list.items || []).forEach(li => {
        if (!li.dateTime || li.deletedAt) return;
        let d: Date;
        try { d = parseISO(li.dateTime); } catch { return; }
        if (isNaN(d.getTime()) || format(d, 'yyyy-MM-dd') !== dateStr) return;
        const hasTime = li.dateTime.includes('T');
        items.push({
          id: `listitem-${list.id}-${li.id}`,
          type: 'listItem',
          title: li.title,
          time: hasTime ? format(d, 'HH:mm') : undefined,
          duration: hasTime ? 30 : undefined,
          completed: li.completed,
          parentTitle: list.title,
          data: { item: li, list },
        });
      });
    });

    // Calendar events
    events.forEach(event => {
      if (eventOccursOnDate(event, currentDate)) {
        const span = getEventTimeSpanForDate(event, currentDate);
        items.push({
          id: `event-${event.id}`,
          type: 'event',
          title: event.title,
          time: span.time,
          duration: span.duration,
          color: event.color,
          data: event,
        });
      }
    });

    // Assessments (by due date, all-day items)
    assessments.forEach(assessment => {
      if (!assessment.deletedAt && assessment.dueDate) {
        try {
          if (format(parseISO(assessment.dueDate), 'yyyy-MM-dd') === dateStr) {
            items.push({
              id: `assessment-${assessment.id}`,
              type: 'assessment',
              title: assessment.name,
              completed: assessment.completed,
              data: assessment,
            });
          }
        } catch {}
      }
    });

    // Flexible timetable events
    flexibleEvents
      .filter(e => e.dayIndex === timetableDayIndex)
      .filter(e => {
        const sel = selectedTimetableId ?? (typeof window !== 'undefined' ? localStorage.getItem('calendarSelectedTimetableId') : null);
        if (!sel || sel === 'all') return true;
        if (sel === 'none') return false;
        return e.timetableId === sel;
      })
      .filter(e => {
        const tt = timetables.find(t => t.id === e.timetableId);
        if (tt?.type === 'fortnightly' && tt.fortnightStartDate && e.week) {
          const startDate = new Date(tt.fortnightStartDate);
          const daysDiff = Math.floor((currentDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));
          const calculatedWeek = (Math.floor(daysDiff / 7) % 2) === 0 ? 1 : 2;
          return e.week === calculatedWeek;
        }
        return true;
      })
      .forEach(event => {
        const timetable = timetables.find(t => t.id === event.timetableId);
        const [startH, startM] = event.startTime.split(':').map(Number);
        const [endH, endM] = event.endTime.split(':').map(Number);
        const duration = (endH * 60 + endM) - (startH * 60 + startM);
        items.push({
          id: `timetable-${event.id}`,
          type: 'timetable',
          title: event.title,
          time: event.startTime,
          duration,
          color: event.color,
          data: { event, timetable },
        });
      });

    // Rigid timetable events
    timetables
      .filter(t => t.mode === 'rigid' && !t.deletedAt)
      .filter(t => {
        const sel = selectedTimetableId ?? (typeof window !== 'undefined' ? localStorage.getItem('calendarSelectedTimetableId') : null);
        if (!sel || sel === 'all') return true;
        if (sel === 'none') return false;
        return t.id === sel;
      })
      .forEach(timetable => {
        const colIndex = timetable.columns.indexOf(
          ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][timetableDayIndex]
        );
        if (colIndex === -1) return;

        timetable.rows.forEach((row, rowIndex) => {
          const cellKey = `${rowIndex}-${colIndex}`;
          const cell = timetable.cells[cellKey];
          if (!cell || cell.hidden) return;
          const hasContent = cell.fields?.some(f => f && f.trim() !== '');
          if (!hasContent) return;

          const title = cell.fields.filter(f => f && f.trim()).join(' · ');
          items.push({
            id: `rigid-${timetable.id}-${cellKey}`,
            type: 'rigid-timetable',
            title,
            time: row.startTime,
            duration: row.duration,
            color: cell.color,
            parentTitle: timetable.name,
            data: { cell, timetable, row },
          });
        });
      });

    // Partial scheduling slots (task/subtask/list-item work sessions)
    getPartialSlotsForDate(dateStr).forEach(slot => {
      const parentTask = tasks.find(t => t.id === slot.itemId);
      let subtaskMatch: { subtask: Subtask; task: Task } | null = null;
      if (!parentTask) {
        for (const t of tasks) {
          const s = t.subtasks?.find(x => x.id === slot.itemId);
          if (s) { subtaskMatch = { subtask: s, task: t }; break; }
        }
      }
      const parentList = slot.listId ? lists.find(l => l.id === slot.listId) : undefined;
      const listItem = parentList && slot.itemType === 'listItem'
        ? parentList.items.find(i => i.id === slot.itemId)
        : undefined;
      const title =
        parentTask?.name ||
        subtaskMatch?.subtask.title ||
        listItem?.title ||
        (slot.itemType === 'list' ? parentList?.title : undefined) ||
        slot.itemTitle ||
        'Scheduled session';
      const parentTitle = subtaskMatch
        ? subtaskMatch.task.name
        : parentList
          ? parentList.title
          : 'Partial session';
      items.push({
        id: `partial-${slot.id}`,
        type: 'partial',
        title,
        time: slot.time,
        duration: slot.duration,
        completed: slot.completed,
        color: parentTask?.color || (mirrorColor ? subtaskMatch?.subtask.color : undefined),
        parentTitle,
        data: { slot, task: parentTask, subtask: subtaskMatch?.subtask, parentTask: subtaskMatch?.task, list: parentList, listItem },
      });
    });

    return items;
  }, [tasks, events, assessments, timetables, flexibleEvents, lists, slotsVersion, dateStr, currentDate, timetableDayIndex, selectedTimetableId, mirrorColor]);

  const allDayItems = todayItems.filter(item => !item.time);
  const timedItems = todayItems.filter(item => item.time).sort((a, b) =>
    (a.time || '').localeCompare(b.time || '')
  );

  // Compute overlap layout: assign each timed item a column and the total columns for its cluster
  const layoutMap = useMemo(() => {
    const map = new Map<string, { col: number; cols: number }>();
    const items = timedItems.map(it => {
      const [h, m] = (it.time || '0:0').split(':').map(Number);
      const start = h * 60 + m;
      const end = start + Math.max(MIN_EVENT_MINUTES, it.duration ?? 30);
      return { it, start, end };
    }).sort((a, b) => a.start - b.start || a.end - b.end);

    let cluster: typeof items = [];
    let clusterEnd = -1;
    const flush = () => {
      const colEnds: number[] = [];
      const assigned: { id: string; col: number }[] = [];
      for (const x of cluster) {
        let placed = false;
        for (let i = 0; i < colEnds.length; i++) {
          if (colEnds[i] <= x.start) { colEnds[i] = x.end; assigned.push({ id: x.it.id, col: i }); placed = true; break; }
        }
        if (!placed) { colEnds.push(x.end); assigned.push({ id: x.it.id, col: colEnds.length - 1 }); }
      }
      const cols = colEnds.length;
      assigned.forEach(a => map.set(a.id, { col: a.col, cols }));
    };
    for (const x of items) {
      if (cluster.length === 0 || x.start < clusterEnd) {
        cluster.push(x);
        clusterEnd = Math.max(clusterEnd, x.end);
      } else {
        flush();
        cluster = [x];
        clusterEnd = x.end;
      }
    }
    if (cluster.length) flush();
    return map;
  }, [timedItems]);

  const currentItems = useMemo(() => {
    const now = new Date();
    if (!isSameDay(now, currentDate)) return [];
    const currentMinutes = now.getHours() * 60 + now.getMinutes();
    return timedItems.filter(item => {
      if (!item.time) return false;
      const [h, m] = item.time.split(':').map(Number);
      const startMinutes = h * 60 + m;
      const endMinutes = startMinutes + (item.duration || 60);
      return currentMinutes >= startMinutes && currentMinutes < endMinutes;
    });
  }, [timedItems, currentDate]);

  const startHour = expanded ? 0 : Math.max(0, Math.min(23, (settings as any).calendarStartHour ?? 6));
  const endHour = expanded ? 24 : Math.max(startHour + 1, Math.min(24, (settings as any).calendarEndHour ?? 22));
  const totalHours = endHour - startHour;
  const hours = Array.from({ length: totalHours + 1 }, (_, i) => i + startHour);

  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const viewport = scrollRoot.current?.querySelector<HTMLElement>('[data-radix-scroll-area-viewport]');
      if (!viewport || !isSameDay(currentDate, new Date())) return;
      const now = new Date();
      viewport.scrollTop = Math.max(0, (now.getHours() * 60 + now.getMinutes() - startHour * 60) * timelinePixelsPerMinute(settings.calendarReadableMinutes) - viewport.clientHeight / 2);
    });
    return () => cancelAnimationFrame(frame);
  }, [dateStr, expanded, settings.calendarReadableMinutes, startHour]);

  const getTimePosition = (time: string): number => {
    const [hours, minutes] = time.split(':').map(Number);
    return ((hours - startHour) * 60 + minutes) / (totalHours * 60) * 100;
  };

  const getHeightForDuration = (minutes: number): number => {
    return (minutes / (totalHours * 60)) * 100;
  };

  const handleItemClick = (item: TimelineItem) => {
    if (moveMode && item.type !== 'timetable' && item.type !== 'rigid-timetable') {
      setMoveSelection(previous => {
        const next = new Set(previous);
        if (next.has(item.id)) next.delete(item.id); else next.add(item.id);
        return next;
      });
      return;
    }
    switch (item.type) {
      case 'task':
        onTaskClick?.(item.data);
        break;
      case 'subtask':
        onSubtaskClick?.(item.data.subtask, item.data.task);
        break;
      case 'event':
        onEventClick?.(item.data);
        break;
      case 'assessment':
        onAssessmentClick?.(item.data);
        break;
      case 'timetable':
        onTimetableEventClick?.(item.data.event, item.data.timetable);
        break;
      case 'rigid-timetable':
        // For rigid timetable, we can still fire timetable event click with a synthetic FlexibleEvent
        break;
      case 'listItem':
        if (onListItemClick) onListItemClick(item.data.item, item.data.list);
        else setInternalListItem({ item: item.data.item, list: item.data.list });
        break;
      case 'partial':
        // A partial slot is its own calendar entity — open its dedicated editor.
        if (onPartialSlotClick) onPartialSlotClick(item.data.slot);
        else setEditingSlot(item.data.slot);
        break;
    }
  };

  useEffect(() => { if (!moveMode) setMoveSelection(new Set()); }, [moveMode]);

  const movablePayload = (dragged: TimelineItem) => {
    const selected = moveSelection.has(dragged.id) ? timedItems.filter(item => moveSelection.has(item.id)) : [dragged];
    return selected
      .filter(item => item.type !== 'timetable' && item.type !== 'rigid-timetable' && item.time)
      .map(item => {
        const [hour, minute] = (item.time || '00:00').split(':').map(Number);
        return { id: item.id, type: item.type, data: item.data, originalMinutes: hour * 60 + minute };
      });
  };

  const getItemEmoji = (type: string) => {
    switch (type) {
      case 'task': return '📋 ';
      case 'subtask': return '📝 ';
      case 'assessment': return '📊 ';
      case 'rigid-timetable': return '🕐 ';
      case 'partial': return '⏱ ';
      case 'listItem': return '☑ ';
      default: return '';
    }
  };

  const getItemBgClass = (item: TimelineItem) => {
    switch (item.type) {
      case 'event': return 'bg-blue-500/20 border-blue-500';
      case 'timetable': return 'bg-purple-500/20 border-purple-500';
      case 'rigid-timetable': return 'bg-indigo-500/20 border-indigo-500';
      case 'assessment': return 'bg-amber-500/20 border-amber-500';
      case 'partial': return 'bg-teal-500/20 border-teal-500';
      case 'listItem': return 'bg-emerald-500/20 border-emerald-500';
      default: return item.completed ? 'bg-green-500/20 border-green-500' : 'bg-primary/20 border-primary';
    }
  };

  // Compute dates with tasks and events for calendar modifiers
  const datesWithTasks = useMemo(() => {
    const dates: Date[] = [];
    tasks.forEach(task => {
      if (task.dueDate) { try { dates.push(parseISO(task.dueDate)); } catch {} }
    });
    return dates;
  }, [tasks]);

  const datesWithEvents = useMemo(() => {
    return getEventDatesForRange(events.filter(event => !event.recurring?.enabled), addDays(currentDate, -120), addDays(currentDate, 120));
  }, [events, currentDate]);

  const isToday = isSameDay(currentDate, new Date());

  const internalListItemDialog = (
    <ListItemFullDetailsDialog
      item={internalListItem?.item || null}
      list={internalListItem?.list || null}
      open={!!internalListItem}
      onClose={() => setInternalListItem(null)}
      onEdit={() => { if (internalListItem) { const l = internalListItem.list; setInternalListItem(null); onListClick?.(l); } }}
      onComplete={() => {
        if (!internalListItem) return;
        const updated = { ...internalListItem.item, completed: !internalListItem.item.completed };
        setLists(updateStoredListItem(internalListItem.list.id, updated));
        setInternalListItem({ ...internalListItem, item: updated });
      }}
      onDelete={() => {
        if (!internalListItem) return;
        setLists(deleteStoredListItem(internalListItem.list.id, internalListItem.item.id));
        setInternalListItem(null);
      }}
    />
  );

  const slotDialog = (
    <PartialSlotDialog
      slot={editingSlot}
      open={!!editingSlot}
      onClose={() => setEditingSlot(null)}
      onChanged={() => setSlotsVersion(v => v + 1)}
      parentLabel={
        editingSlot?.itemType === 'list' || editingSlot?.itemType === 'listItem'
          ? 'list'
          : editingSlot?.itemType === 'subtask'
            ? 'subtask'
            : 'task'
      }
      onOpenParent={(slot) => {
        setEditingSlot(null);
        if (slot.itemType === 'task') {
          const t = tasks.find(x => x.id === slot.itemId);
          if (t) onTaskClick?.(t);
          return;
        }
        if (slot.itemType === 'subtask') {
          for (const t of tasks) {
            const s = t.subtasks?.find(x => x.id === slot.itemId);
            if (s) { onSubtaskClick?.(s, t); return; }
          }
          return;
        }
        const l = lists.find(x => x.id === slot.listId);
        if (l) onListClick?.(l);
      }}
    />
  );

  const content = (
    <div className="flex flex-col h-full">
      {screenAwakeControl && <div className="mb-2"><ScreenAwakeToggle /></div>}
      {/* Header with navigation */}
      <div className="flex items-center justify-between mb-3 flex-shrink-0">
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDate(subDays(currentDate, 1))}>
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-7 px-2 gap-1" onClick={() => setExportOpen(true)} title="Export day plan">
            <Download className="h-3 w-3" />
            <span className="hidden sm:inline text-xs">Export</span>
          </Button>
          <Button variant="outline" size="sm" className="h-7 px-2 gap-1" onClick={() => setExpanded(v => !v)} title={expanded ? 'Collapse' : 'Expand to full 24 hours'}>
            {expanded ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}
            <span className="hidden sm:inline text-xs">{expanded ? 'Collapse' : 'Expand'}</span>
          </Button>
          <h3 className="font-semibold text-sm">
            {format(currentDate, 'EEE, MMM d')}
          </h3>
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7">
                <CalendarIcon className="h-4 w-4" />
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="center">
              <Calendar
                mode="single"
                selected={currentDate}
                onSelect={(d) => {
                  if (d) { setDate(d); setCalendarOpen(false); }
                }}
                className="pointer-events-auto"
                modifiers={{ hasTask: datesWithTasks, hasEvent: datesWithEvents }}
                modifiersStyles={{
                  hasTask: { textDecoration: 'underline', textDecorationColor: 'hsl(var(--primary))', textDecorationThickness: '2px' },
                  hasEvent: { fontWeight: 'bold' },
                }}
              />
            </PopoverContent>
          </Popover>
          <Badge variant="outline" className="text-xs">
            {todayItems.length}
          </Badge>
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => setDate(addDays(currentDate, 1))}>
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {/* Current Items Highlight */}
      {currentItems.length > 0 && (
        <div className="mb-2 p-2 bg-primary/10 rounded-lg border border-primary/20 flex-shrink-0">
          <div className="text-xs font-medium text-primary mb-1">Now</div>
          {currentItems.map(item => (
            <div
              key={item.id}
              className="flex items-center gap-2 text-sm cursor-pointer hover:bg-primary/10 rounded p-1"
              onClick={() => handleItemClick(item)}
            >
              <div className="w-2 h-2 rounded-full" style={{ backgroundColor: item.color || 'hsl(var(--primary))' }} />
              <span className="font-medium truncate">{item.title}</span><DescriptionIndicator text={item.data?.description || item.data?.notes || item.data?.subtask?.description || item.data?.item?.notes || item.data?.slot?.note} />
              {item.type === 'subtask' && onStartSubtask && (
                <Button size="sm" variant="ghost" className="ml-auto h-6 px-2" onClick={(e) => {
                  e.stopPropagation();
                  onStartSubtask(item.data.subtask, item.data.task);
                }}>
                  <Play className="h-3 w-3" />
                </Button>
              )}
              {item.type === 'partial' && onStartSubtask && item.data.subtask && (
                <Button size="sm" variant="ghost" className="ml-auto h-6 px-2" onClick={(e) => {
                  e.stopPropagation();
                  onStartSubtask(item.data.subtask, item.data.parentTask);
                }}>
                  <Play className="h-3 w-3" />
                </Button>
              )}
              {item.type === 'partial' && onTaskClick && !item.data.subtask && item.data.task && (
                <Button size="sm" variant="ghost" className="ml-auto h-6 px-2" onClick={(e) => {
                  e.stopPropagation();
                  onTaskClick(item.data.task);
                }}>
                  <Play className="h-3 w-3" />
                </Button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* All Day Section */}
      {allDayItems.length > 0 && (
        <div className="mb-2 pb-2 border-b flex-shrink-0">
          <div className="text-xs font-medium text-muted-foreground mb-1">All Day</div>
          <div className="flex flex-wrap gap-1">
            {allDayItems.map(item => (
              <Badge
                key={item.id}
                variant={item.completed ? "secondary" : "outline"}
                className={cn(
                  "text-xs cursor-pointer hover:bg-accent",
                  item.completed && "line-through opacity-60"
                )}
                onClick={() => handleItemClick(item)}
              >
                {getItemEmoji(item.type)}
                {item.title}
              </Badge>
            ))}
          </div>
        </div>
      )}

      {/* Timeline Grid */}
      <ScrollArea ref={scrollRoot} className="flex-1 min-h-0">
        <div
          className="relative"
          style={{ height: `${totalHours * 60 * timelinePixelsPerMinute(settings.calendarReadableMinutes)}px` }}
          onDragOver={(event) => { if (moveMode) event.preventDefault(); }}
          onDrop={(event) => {
            if (!moveMode || !onMoveItems) return;
            event.preventDefault();
            const raw = event.dataTransfer.getData('application/taskburst-move');
            if (!raw) return;
            try {
              const payload = JSON.parse(raw);
              const rect = event.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));
              const minutes = Math.round((startHour * 60 + ratio * totalHours * 60) / 30) * 30;
              onMoveItems(payload, Math.max(0, Math.min(1430, minutes)), dateStr);
              setMoveSelection(new Set());
            } catch { /* ignore malformed drag payload */ }
          }}
        >
          {/* Hour lines */}
          {hours.map((hour, index) => (
            <div
              key={hour}
              className="absolute left-0 right-0 border-t border-border/50 flex"
              style={{ top: `${(index / totalHours) * 100}%` }}
            >
              <div className="w-10 text-[10px] text-muted-foreground pr-1 text-right -mt-2 bg-card">
                {hour.toString().padStart(2, '0')}:00
              </div>
            </div>
          ))}

          {/* Current time indicator */}
          {isToday && currentTimePosition > 0 && currentTimePosition < 100 && (
            <div
              className="absolute left-10 right-0 h-0.5 bg-destructive z-20"
              style={{ top: `${currentTimePosition}%` }}
            >
              <div className="absolute -left-1 -top-1 w-2 h-2 rounded-full bg-destructive" />
            </div>
          )}

          {/* Timed Items */}
          <div className="absolute left-12 right-1 top-0 bottom-0">
            {timedItems.map(item => {
              if (!item.time) return null;
              const top = getTimePosition(item.time);
              const height = getHeightForDuration(displayEventMinutes(item.duration, settings.calendarReadableMinutes));
              const compact = isCompactEvent(item.duration, settings.calendarReadableMinutes);
              const layout = layoutMap.get(item.id) || { col: 0, cols: 1 };
              const widthPct = 100 / layout.cols;
              const leftPct = layout.col * widthPct;

              const travelBefore = item.type === 'event' ? Number(item.data?.travelTimeStart) || 0 : 0;
              const travelAfter = item.type === 'event' ? Number(item.data?.travelTimeEnd) || 0 : 0;
              const travelStyle = (t: number, h: number) => ({
                top: `${t}%`, height: `${h}%`, left: `${leftPct}%`, width: `calc(${widthPct}% - 2px)`,
                backgroundColor: item.color ? `${item.color}20` : undefined, borderColor: item.color || undefined,
              });
              return (
                <Fragment key={item.id}>
                {travelBefore > 0 && (
                  <div className="absolute border-l-2 border-dotted rounded-r px-2 opacity-40 bg-primary/10 border-primary pointer-events-none overflow-hidden" style={travelStyle(top - getHeightForDuration(travelBefore), getHeightForDuration(travelBefore))}>
                    
                  </div>
                )}
                {travelAfter > 0 && (
                  <div className="absolute border-l-2 border-dotted rounded-r px-2 opacity-40 bg-primary/10 border-primary pointer-events-none overflow-hidden" style={travelStyle(top + getHeightForDuration(item.duration ?? 30), getHeightForDuration(travelAfter))}>
                    
                  </div>
                )}
                <div
                  className={cn(
                    "absolute border-l-2 rounded-r px-2 py-0.5 cursor-pointer overflow-hidden transition-colors hover:opacity-80",
                    getItemBgClass(item),
                    item.completed && "opacity-60"
                  )}
                  style={{
                    top: `${top}%`,
                    height: `${height}%`,
                    left: `${leftPct}%`,
                    width: `calc(${widthPct}% - 2px)`,
                    backgroundColor: item.color ? `${item.color}30` : undefined,
                    borderColor: item.color || undefined,
                  }}
                  onClick={() => handleItemClick(item)}
                   draggable={moveMode && item.type !== 'timetable' && item.type !== 'rigid-timetable'}
                   onDragStart={(event) => event.dataTransfer.setData('application/taskburst-move', JSON.stringify(movablePayload(item)))}
                   aria-selected={moveSelection.has(item.id)}
                >
                   {moveSelection.has(item.id) && <div className="absolute inset-0 z-10 ring-2 ring-ring pointer-events-none" />}
                  <div className="flex items-center gap-1 h-4">
                    {item.completed && <CheckCircle2 className="h-3 w-3 text-green-600 flex-shrink-0" />}
                    <span className={cn("text-xs leading-4 font-medium truncate min-w-0", item.completed && "line-through")}>
                      {item.title}
                    </span><DescriptionIndicator text={item.data?.description || item.data?.notes || item.data?.subtask?.description || item.data?.item?.notes || item.data?.slot?.note} />
                    {compact && <span className="text-[10px] leading-4 text-muted-foreground flex-shrink-0">{formatTimeTo12Hour(item.time)}</span>}
                    {item.type === 'subtask' && !item.completed && onStartSubtask && (
                      <Button size="sm" variant="ghost" className="ml-auto h-5 w-5 p-0 flex-shrink-0" onClick={(e) => {
                        e.stopPropagation();
                        onStartSubtask(item.data.subtask, item.data.task);
                      }}>
                        <Play className="h-3 w-3" />
                      </Button>
                    )}
                    {item.type === 'partial' && !item.completed && (onStartSubtask || onTaskClick) && (
                      <Button size="sm" variant="ghost" className="ml-auto h-5 w-5 p-0 flex-shrink-0" onClick={(e) => {
                        e.stopPropagation();
                        if (item.data.subtask) onStartSubtask?.(item.data.subtask, item.data.parentTask);
                        else if (item.data.task) onTaskClick?.(item.data.task);
                      }}>
                        <Play className="h-3 w-3" />
                      </Button>
                    )}
                  </div>
                  {!compact && <div className="text-[10px] leading-[14px] text-muted-foreground truncate" title={item.type === 'event' ? eventTimingLabel(item.data) : undefined}>
                    {item.type === 'event' ? eventTimingLabel(item.data) : `${formatTimeTo12Hour(item.time)}${item.duration !== undefined ? ` • ${item.duration}m` : ''}`}
                  </div>}
                  {item.parentTitle && (
                    <div className="text-[10px] text-muted-foreground truncate">
                      {item.parentTitle}
                    </div>
                  )}
                </div>
                </Fragment>
              );
            })}
          </div>
        </div>
      </ScrollArea>
    </div>
  );

  if (showCard) {
    return (
      <>
        <Card className={cn("p-4 h-full flex flex-col", className)}>{content}</Card>
        <ExportDayPlanDialog open={exportOpen} onClose={() => setExportOpen(false)} date={currentDate} />
        {slotDialog}
        {internalListItemDialog}
      </>
    );
  }

  return <>
    <div className={cn("h-full flex flex-col", className)}>{content}</div>
    <ExportDayPlanDialog open={exportOpen} onClose={() => setExportOpen(false)} date={currentDate} />
    {slotDialog}
    {internalListItemDialog}
  </>;
};
