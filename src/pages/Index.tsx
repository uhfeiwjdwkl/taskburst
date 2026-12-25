import { resolveTimerTarget, TimerTarget } from '@/lib/timerSessions';
import { NotificationBell, HomeNotifications } from '@/components/NotificationBell';
import { ReminderButton } from '@/components/ReminderButton';
import { BulkAttributeEditor } from '@/components/BulkAttributeEditor';
import { taskBulkFields, applyBulkPatch } from '@/lib/bulkEditing';
import { HomeLayout, HomeWidget } from '@/components/HomeLayout';
import { duplicateFreshTask } from '@/lib/taskScheduling';
import { removeSubtask } from '@/lib/itemDeletion';
import { useState, useEffect, useMemo } from 'react';
import { Task } from '@/types/task';
import { Subtask } from '@/types/subtask';
import { CalendarEvent } from '@/types/event';
import { Timetable, FlexibleEvent } from '@/types/timetable';
import { List } from '@/types/list';
import { Project } from '@/types/project';
import Timer from '@/components/Timer';
import TaskCard from '@/components/TaskCard';
import TaskDetailsDialog from '@/components/TaskDetailsDialog';
import TaskDetailsViewDialog from '@/components/TaskDetailsViewDialog';
import AddTaskDialog from '@/components/AddTaskDialog';
import { TimetableCurrentBlock } from '@/components/TimetableCurrentBlock';
import { CurrentEventDisplay } from '@/components/CurrentEventDisplay';
import { CurrentScheduledTask } from '@/components/CurrentScheduledTask';
import { UniversalDayCalendar } from '@/components/UniversalDayCalendar';
import { ExportImportButton } from '@/components/ExportImportButton';
import { exportAllData } from '@/lib/exportImport';
import { ImportAllButton } from '@/components/ImportAllButton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Plus, Archive, Calendar, FolderOpen, History as HistoryIcon, Table, Star, List as ListIcon, Download, Briefcase, ChevronDown, ChevronRight, GripVertical, Search, Trash2, CheckCircle, ChevronLeft, Info, Eye, Edit } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { readArray } from '@/lib/safeStore';
import { toast } from 'sonner';
import { playTaskCompleteSound } from '@/lib/sounds';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { formatDateTimeToDDMMYYYY } from '@/lib/dateFormat';
import { ListCard } from '@/components/ListCard';
import { ListDetailsDialog } from '@/components/ListDetailsDialog';
import { EditListDialog } from '@/components/EditListDialog';
import { ListScheduleDialog } from '@/components/ListScheduleDialog';
import { DayTimetableView } from '@/components/DayTimetableView';
import { SubtaskFullDetailsDialog } from '@/components/SubtaskFullDetailsDialog';
import EventDetailsViewDialog from '@/components/EventDetailsViewDialog';
import { EditEventDialog } from '@/components/EditEventDialog';
import { AddEventDialog } from '@/components/AddEventDialog';
import { SubtaskDialog } from '@/components/SubtaskDialog';
import { FlexibleEventDetailsDialog } from '@/components/FlexibleEventDetailsDialog';
import { AssessmentDetailsDialog } from '@/components/AssessmentDetailsDialog';
import type { Assessment } from '@/types/assessment';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { ListItem } from '@/types/list';
import { ListItemDetailsDialog } from '@/components/ListItemDetailsDialog';
import { ListItemFullDetailsDialog } from '@/components/ListItemFullDetailsDialog';
import { deleteStoredListItem, updateStoredListItem } from '@/lib/listItemStore';

const Index = () => {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [addEventOpen, setAddEventOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [tasksLoaded, setTasksLoaded] = useState(false);
  const [timerRunning, setTimerRunning] = useState(false);
  const [timerTarget, setTimerTarget] = useState<TimerTarget | null>(null);
  const [params, setParams] = useSearchParams();
  const startItem = (key: string) => {
    if (timerRunning) { toast.error('Pause and save the current session before selecting another item.'); return; }
    const target = resolveTimerTarget(key);
    if (!target) { toast.error('This item is no longer available.'); return; }
    setTimerTarget(target); setActiveTaskId(key);
  };
  useEffect(() => {
    const start = (event: Event) => startItem((event as CustomEvent<string>).detail);
    window.addEventListener('startItemTimer', start);
    return () => window.removeEventListener('startItemTimer', start);
  }, [timerRunning]);
  useEffect(() => {
    const key = params.get('timer');
    if (key && tasksLoaded) {
      startItem(key);
      setParams(previous => { const next = new URLSearchParams(previous); next.delete('timer'); return next; }, { replace: true });
    }
  }, [params, tasksLoaded]);
  const [favoriteTimetables, setFavoriteTimetables] = useState<Timetable[]>([]);
  const [favoriteLists, setFavoriteLists] = useState<List[]>([]);
  const [starredListIndex, setStarredListIndex] = useState(0);
  const [activeProjects, setActiveProjects] = useState<Project[]>([]);
  const [expandedProjects, setExpandedProjects] = useState<Set<string>>(new Set());
  const [selectedList, setSelectedList] = useState<List | null>(null);
  const [listDetailsOpen, setListDetailsOpen] = useState(false);
  const [listEditOpen, setListEditOpen] = useState(false);
  const [scheduleList, setScheduleList] = useState<List | null>(null);
  const [selectedSubtask, setSelectedSubtask] = useState<{ subtask: Subtask; task: Task } | null>(null);
  const [subtaskDetailsOpen, setSubtaskDetailsOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);
  const [eventDetailsOpen, setEventDetailsOpen] = useState(false);
  const [eventEditOpen, setEventEditOpen] = useState(false);
  const [subtaskEditOpen, setSubtaskEditOpen] = useState(false);
  const [selectedTimetableEvent, setSelectedTimetableEvent] = useState<FlexibleEvent | null>(null);
  const [timetableEventDetailsOpen, setTimetableEventDetailsOpen] = useState(false);
  const [selectedAssessment, setSelectedAssessment] = useState<Assessment | null>(null);
  const [assessmentDetailsOpen, setAssessmentDetailsOpen] = useState(false);
  const [calendarListItem, setCalendarListItem] = useState<{ item: ListItem; list: List } | null>(null);
  const [calendarListItemEdit, setCalendarListItemEdit] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [taskSortBy, setTaskSortBy] = useState<'manual' | 'subject' | 'priority' | 'due'>(
    () => (localStorage.getItem('homeTaskSortBy') as any) || 'manual'
  );
  const [selectedTaskIds, setSelectedTaskIds] = useState<Set<string>>(new Set());
  const [selectionMode, setSelectionMode] = useState(false);

  // Load tasks from localStorage
  useEffect(() => {
    const savedTasks = localStorage.getItem('tasks');
    if (savedTasks) {
      try {
        const loadedTasks = JSON.parse(savedTasks);
        if (!Array.isArray(loadedTasks)) throw new Error('Not array');
        const migratedTasks = loadedTasks.map((task: Task, index: number) => ({
          ...task,
          progressGridSize: task.progressGridSize ?? 10,
          progressGridFilled: task.progressGridFilled ?? 0,
          order: task.order ?? index,
        }));
        setTasks(migratedTasks);
        setTasksLoaded(true);
      } catch (e) {
        console.error('Failed to parse tasks:', e);
        // Do NOT mark loaded — refusing to save protects existing storage
        // from being clobbered with [] when a sync race produced bad data.
      }
    } else {
      setTasks([]);
      localStorage.setItem('tasks', JSON.stringify([]));
      setTasksLoaded(true);
    }
  }, []);

  // Re-load tasks when sync pulls new cloud values into localStorage.
  useEffect(() => {
    const reload = () => {
      const savedTasks = localStorage.getItem('tasks');
      if (!savedTasks) return;
      try {
        const parsed = JSON.parse(savedTasks);
        if (!Array.isArray(parsed)) return;
        setTasks(parsed.map((task: Task, index: number) => ({
          ...task,
          progressGridSize: task.progressGridSize ?? 10,
          progressGridFilled: task.progressGridFilled ?? 0,
          order: task.order ?? index,
        })));
        setTasksLoaded(true);
      } catch { /* ignore */ }
    };
    window.addEventListener('storage', reload);
    window.addEventListener('taskTimeUpdated', reload);
    return () => { window.removeEventListener('storage', reload); window.removeEventListener('taskTimeUpdated', reload); };
  }, []);

  // Load favorite timetables
  useEffect(() => {
    const safeParse = (key: string): any[] => {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch { return []; }
    };

    setFavoriteTimetables(safeParse('timetables').filter((t: Timetable) => t.favorite && !t.deletedAt));
    setFavoriteLists(safeParse('lists').filter((l: List) => l.favorite && !l.deletedAt && !l.archivedAt));
    setActiveProjects(safeParse('projects').filter((p: Project) => !p.deletedAt && !p.archivedAt));
  }, []);

  // Save tasks to localStorage only after initial load
  useEffect(() => {
    if (tasksLoaded && !timerRunning) {
      localStorage.setItem('tasks', JSON.stringify(tasks));
    }
  }, [tasks, tasksLoaded, timerRunning]);

  // Broadcast active task so nav pills can read it
  useEffect(() => {
    if (activeTaskId) localStorage.setItem('activeTaskId', activeTaskId);
    else localStorage.removeItem('activeTaskId');
    window.dispatchEvent(new Event('activeTaskIdChange'));
  }, [activeTaskId]);

  // Note: Task selection is now manual via Study button - no auto-selection

  const handleAddTask = (newTask: Omit<Task, 'id' | 'createdAt'>) => {
    const task: Task = {
      ...newTask,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
      // Insert at the top: bump every existing order up by 1, new task gets 0
      order: 0,
    };
    setTasks([
      task,
      ...tasks.map((t) => ({ ...t, order: (t.order ?? 0) + 1 })),
    ]);
    toast.success('Task added successfully!');
  };

  const handleUpdateTask = (updatedTask: Task) => {
    setTasks(tasks.map(t => t.id === updatedTask.id ? updatedTask : t));
    toast.success('Task updated!');
  };

  const handleStartFocus = (taskId: string) => startItem(`task:${taskId}`);

  const handleDeleteTask = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      const deletedTask = { ...task, deletedAt: new Date().toISOString() };
      const deleted = readArray('deletedTasks');
      localStorage.setItem('deletedTasks', JSON.stringify([...deleted, deletedTask]));
      setTasks(tasks.filter(t => t.id !== taskId));
      toast.success('Task moved to recently deleted');
      
      if (activeTaskId === taskId) {
        setActiveTaskId(null);
      }
    }
  };

  const handleCompleteTask = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      const completedTask = { ...task, completed: true, archivedAt: new Date().toISOString() };
      
      // Play completion sound
      playTaskCompleteSound();
      
      // Move to archive
      const archived = readArray('archivedTasks');
      localStorage.setItem('archivedTasks', JSON.stringify([completedTask, ...archived]));
      
      // Remove from active tasks
      setTasks(tasks.filter(t => t.id !== taskId));
      
      // Fire confetti
      const confetti = (window as any).confetti;
      if (confetti) {
        confetti({
          particleCount: 200,
          spread: 70,
          origin: { y: 0.6 },
          zIndex: 9999,
        });
      }
      
      toast.success('Task completed and archived! 🎉');
      
      // Clear active task if it was this one
      if (activeTaskId === taskId) {
        setActiveTaskId(null);
      }
    }
  };

  const handleShowDetails = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      setSelectedTask(task);
      setDetailsDialogOpen(true);
    }
  };

  const handleEdit = (taskId: string) => {
    const task = tasks.find(t => t.id === taskId);
    if (task) {
      setSelectedTask(task);
      setEditDialogOpen(true);
    }
  };

  // Handle drag and drop reordering
  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;
    if (result.destination.index === result.source.index) return;

    // The rendered list is `filteredTasks` (visible + search-filtered), so the
    // drag indices refer to that list — reorder it, then map the result back
    // onto the positions those tasks occupy in the full sorted list.
    const visible = Array.from(filteredTasks);
    const [moved] = visible.splice(result.source.index, 1);
    if (!moved) return;
    visible.splice(result.destination.index, 0, moved);

    const visibleIds = new Set(filteredTasks.map(t => t.id));
    const slots: number[] = [];
    sortedTasks.forEach((t, i) => { if (visibleIds.has(t.id)) slots.push(i); });

    const nextSorted = [...sortedTasks];
    slots.forEach((slot, i) => { nextSorted[slot] = visible[i]; });

    // Re-index every task so orders are always unique and contiguous.
    setTasks(nextSorted.map((task, index) => ({ ...task, order: index })));
    // A manual drag means the list is now in manual order.
    if (taskSortBy !== 'manual') { setTaskSortBy('manual'); localStorage.setItem('homeTaskSortBy', 'manual'); }
  };

  // Sort tasks by manual order first, then by importance and due date
  const sortedTasks = [...tasks].sort((a, b) => {
    // If both have order, use that
    if (a.order !== undefined && b.order !== undefined) {
      if (a.order !== b.order) return a.order - b.order;
      // Stable tie-break so equal orders never shuffle between renders
      return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    }
    // Otherwise fall back to importance and due date
    if (b.importance !== a.importance) {
      return b.importance - a.importance;
    }
    return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
  });

  const orderedTasks = useMemo(() => {
    if (taskSortBy === 'manual') return sortedTasks;
    const arr = [...sortedTasks];
    if (taskSortBy === 'subject') {
      arr.sort((a, b) =>
        (a.category || '\uffff').localeCompare(b.category || '\uffff') ||
        (a.subcategory || '').localeCompare(b.subcategory || '') ||
        a.name.localeCompare(b.name)
      );
    } else if (taskSortBy === 'priority') {
      arr.sort((a, b) => b.importance - a.importance || a.name.localeCompare(b.name));
    } else {
      arr.sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
    }
    return arr;
  }, [sortedTasks, taskSortBy]);

  const hiddenTasks = orderedTasks.filter(t => t.hidden);
  const visibleSortedTasks = orderedTasks.filter(t => !t.hidden);

  const filteredTasks = useMemo(() => {
    if (!searchQuery.trim()) return visibleSortedTasks;
    const q = searchQuery.toLowerCase();
    return visibleSortedTasks.filter(t =>
      t.name.toLowerCase().includes(q) ||
      t.category?.toLowerCase().includes(q) ||
      t.description?.toLowerCase().includes(q)
    );
  }, [visibleSortedTasks, searchQuery]);

  const handleToggleTaskSelection = (taskId: string) => {
    setSelectedTaskIds(prev => {
      const next = new Set(prev);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  };

  const handleSelectAllTasks = () => {
    if (selectedTaskIds.size === filteredTasks.length) {
      setSelectedTaskIds(new Set());
    } else {
      setSelectedTaskIds(new Set(filteredTasks.map(t => t.id)));
    }
  };

  const handleBulkComplete = () => {
    const toComplete = tasks.filter(t => selectedTaskIds.has(t.id));
    const archived = readArray('archivedTasks');
    localStorage.setItem('archivedTasks', JSON.stringify([...toComplete.map(t => ({ ...t, completed: true, archivedAt: new Date().toISOString() })), ...archived]));
    setTasks(tasks.filter(t => !selectedTaskIds.has(t.id)));
    toast.success(`${toComplete.length} tasks completed and archived!`);
    setSelectedTaskIds(new Set());
    setSelectionMode(false);
  };

  const handleBulkDelete = () => {
    const toDelete = tasks.filter(t => selectedTaskIds.has(t.id));
    const deleted = readArray('deletedTasks');
    localStorage.setItem('deletedTasks', JSON.stringify([...deleted, ...toDelete.map(t => ({ ...t, deletedAt: new Date().toISOString() }))]));
    setTasks(tasks.filter(t => !selectedTaskIds.has(t.id)));
    toast.success(`${toDelete.length} tasks moved to recently deleted`);
    setSelectedTaskIds(new Set());
    setSelectionMode(false);
  };

  const activeTask = timerTarget ? { ...timerTarget.task,
    ...(timerTarget.taskId ? tasks.find(t => t.id === timerTarget.taskId) || {} : {}),
    name: timerTarget.itemName,
    estimatedMinutes: timerTarget.task.estimatedMinutes,
  } : tasks.find(t => t.id === activeTaskId) || null;
  const handleHideTask = (taskId: string) => {
    setTasks(tasks.map(t => t.id === taskId ? { ...t, hidden: true } : t));
    toast.success('Task hidden');
  };
  const handleDuplicateTask = (task: Task) => {
    const copy = duplicateFreshTask(task);
    setTasks([copy, ...tasks.map((t) => ({ ...t, order: (t.order ?? 0) + 1 }))]);
    toast.success('Task duplicated');
  };

  const handleUnhideTask = (taskId: string) => {
    setTasks(tasks.map(t => t.id === taskId ? { ...t, hidden: false } : t));
    toast.success('Task shown');
  };

  return (
    <div className="min-h-screen bg-background relative">
      {/* Dimming overlay when timer is running */}
      {timerRunning && (
        <div className="fixed inset-0 bg-black/60 z-40 pointer-events-none" />
      )}
      
      <div className="container max-w-6xl mx-auto px-4 py-8 relative z-0">
        {/* Header */}
        <header className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
          <div>
            <h1 className="text-4xl font-bold bg-gradient-primary bg-clip-text text-transparent">
              Home
            </h1>
            <p className="text-muted-foreground mt-1">Your timer, day and tasks at a glance</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={exportAllData}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              Export All
            </Button>
            <ImportAllButton onImport={() => window.location.reload()} />
            <NotificationBell />
            <ReminderButton />
            <Button variant="outline" onClick={() => setAddEventOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />Add Event
            </Button>
            <Button
              onClick={() => setAddDialogOpen(true)}
              className="bg-gradient-primary hover:opacity-90 shadow-glow"
            >
              <Plus className="h-4 w-4 mr-2" />
              New Task
            </Button>
          </div>
        </header>

        <HomeNotifications />
        {/* Timer Section with Day Calendar */}
        <HomeLayout>
        <HomeWidget kind="timer">
          {/* Timer */}
          <div className="bg-card rounded-2xl shadow-lg p-8 border border-border relative z-50 pointer-events-auto">
            <TimetableCurrentBlock />
            <CurrentScheduledTask tasks={tasks} onUpdateTask={handleUpdateTask} />
            <CurrentEventDisplay />
            <Timer
              target={timerTarget} 
              activeTaskId={activeTaskId} 
              activeTask={activeTask}
              onTaskComplete={id => timerTarget?.itemKind === 'task' && timerTarget.taskId && handleCompleteTask(timerTarget.taskId)}
              onRunningChange={setTimerRunning}
              onUpdateTask={updated => {
                if (!timerTarget?.taskId) return;
                setTasks(previous => previous.map(task => task.id === timerTarget.taskId ? { ...task, progressGridFilled: updated.progressGridFilled, subtasks: updated.subtasks ?? task.subtasks } : task));
              }}
              tasks={tasks}
              onSelectTask={handleStartFocus}
            />
          </div>

        </HomeWidget>
        <HomeWidget kind="calendar">
          <div className="widget-fill h-[550px]">
            <UniversalDayCalendar
              tasks={tasks}
              onTaskClick={(task) => {
                setSelectedTask(task);
                setDetailsDialogOpen(true);
              }}
              onSubtaskClick={(subtask, task) => {
                setSelectedSubtask({ subtask, task });
                setSubtaskDetailsOpen(true);
              }}
              onEventClick={(event) => {
                setSelectedEvent(event);
                setEventDetailsOpen(true);
              }}
              onAssessmentClick={(assessment) => {
                setSelectedAssessment(assessment);
                setAssessmentDetailsOpen(true);
              }}
              onTimetableEventClick={(event) => {
                setSelectedTimetableEvent(event);
                setTimetableEventDetailsOpen(true);
              }}
              onStartSubtask={(subtask, task) => {
                startItem(`subtask:${subtask.id}`);
              }}
              onListItemClick={(item, list) => setCalendarListItem({ item, list })}
            />
          </div>
        </HomeWidget>

        {/* Tasks Section with Drag & Drop */}
        <HomeWidget kind="tasks">
          <div className="flex flex-col gap-3 mb-4">
            <div className="flex items-center justify-between">
              <h2 className="text-2xl font-semibold">
                Your Tasks ({filteredTasks.length})
                {!selectionMode && (
                  <span className="text-sm font-normal text-muted-foreground ml-2">
                    Drag to reorder
                  </span>
                )}
              </h2>
              <Button
                variant={selectionMode ? 'default' : 'outline'}
                size="sm"
                onClick={() => { setSelectionMode(!selectionMode); setSelectedTaskIds(new Set()); }}
              >
                {selectionMode ? 'Cancel' : 'Select'}
              </Button>
            </div>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search tasks..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9"
                />
              </div>
              <Select
                value={taskSortBy}
                onValueChange={(v: 'manual' | 'subject' | 'priority' | 'due') => {
                  setTaskSortBy(v);
                  localStorage.setItem('homeTaskSortBy', v);
                }}
              >
                <SelectTrigger className="w-[150px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="manual">Manual order</SelectItem>
                  <SelectItem value="subject">Subject</SelectItem>
                  <SelectItem value="priority">Priority</SelectItem>
                  <SelectItem value="due">Due date</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {selectionMode && (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" size="sm" onClick={handleSelectAllTasks}>
                  {selectedTaskIds.size === filteredTasks.length ? 'Deselect All' : 'Select All'}
                </Button>
                <span className="text-sm text-muted-foreground">{selectedTaskIds.size} selected</span>
                <BulkAttributeEditor fields={taskBulkFields} disabled={!selectedTaskIds.size} onApply={(key, value) => setTasks(ts => ts.map(t => selectedTaskIds.has(t.id) ? applyBulkPatch(t, key, value) : t))} />
                <div className="ml-auto flex gap-2">
                  <Button variant="outline" size="sm" onClick={handleBulkComplete} className="gap-1">
                    <CheckCircle className="h-4 w-4" /> Complete
                  </Button>
                  <Button variant="destructive" size="sm" onClick={handleBulkDelete} className="gap-1">
                    <Trash2 className="h-4 w-4" /> Delete
                  </Button>
                </div>
              </div>
            )}
          </div>
          <DragDropContext onDragEnd={handleDragEnd}>
            <Droppable droppableId="tasks">
              {(provided) => (
                <div
                  {...provided.droppableProps}
                  ref={provided.innerRef}
                  className="space-y-4"
                >
                  {filteredTasks.map((task, index) => (
                    <Draggable key={task.id} draggableId={task.id} index={index} isDragDisabled={selectionMode}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.draggableProps}
                          className={snapshot.isDragging ? 'opacity-80' : ''}
                        >
                          <div className="flex gap-2 items-start">
                            {selectionMode ? (
                              <div className="mt-4 p-1">
                                <Checkbox
                                  checked={selectedTaskIds.has(task.id)}
                                  onCheckedChange={() => handleToggleTaskSelection(task.id)}
                                />
                              </div>
                            ) : (
                              <div
                                {...provided.dragHandleProps}
                                className="mt-4 p-1 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground"
                              >
                                <GripVertical className="h-5 w-5" />
                              </div>
                            )}
                            <div className="flex-1">
                              <TaskCard
                                task={task}
                                onStartFocus={handleStartFocus}
                                onShowDetails={handleShowDetails}
                                onEdit={handleEdit}
                                onComplete={handleCompleteTask}
                                onDelete={handleDeleteTask}
                                onUpdateTask={handleUpdateTask}
                                onStartSubtask={(subtask, parentTask) => {
                                  startItem(`subtask:${subtask.id}`);
                                }}
                                onHide={handleHideTask}
                                onDuplicate={handleDuplicateTask}
                              />
                            </div>
                          </div>
                        </div>
                      )}
                    </Draggable>
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        {hiddenTasks.length > 0 && (
          <Collapsible className="mt-8">
            <CollapsibleTrigger asChild>
              <Button variant="outline" className="w-full justify-between">
                Hidden Tasks ({hiddenTasks.length})
                <ChevronDown className="h-4 w-4" />
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-3 space-y-2">
              {hiddenTasks.map(task => (
                <Card key={task.id} className="p-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{task.name}</p>
                    {task.category && <p className="text-xs text-muted-foreground truncate">{task.category}</p>}
                  </div>
                  <Button size="sm" variant="outline" onClick={() => handleUnhideTask(task.id)}>
                    <Eye className="h-4 w-4 mr-1" /> Show
                  </Button>
                </Card>
              ))}
            </CollapsibleContent>
          </Collapsible>
        )}
        </HomeWidget>


        {/* Favorite Lists Section */}
        {!favoriteLists.length && <HomeWidget kind="lists" valid={false} />}
        {favoriteLists.length > 0 && (() => {
          const idx = Math.min(starredListIndex, favoriteLists.length - 1);
          const current = favoriteLists[idx];
          const handleToggleItem = (itemId: string) => {
            const updatedItems = current.items.map(it =>
              it.id === itemId ? { ...it, completed: !it.completed } : it
            );
            const updatedList = { ...current, items: updatedItems };
            const allLists = readArray('lists');
            const next = allLists.map((l: List) => l.id === updatedList.id ? updatedList : l);
            localStorage.setItem('lists', JSON.stringify(next));
            setFavoriteLists(favoriteLists.map(l => l.id === updatedList.id ? updatedList : l));
          };
          return (
            <HomeWidget kind="lists">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-2xl font-semibold flex items-center gap-2">
                  <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                  Favorite Lists
                </h2>
                <div className="flex items-center gap-2">
                  {favoriteLists.length > 1 && (
                    <>
                      <Button variant="ghost" size="icon" onClick={() => setStarredListIndex((idx - 1 + favoriteLists.length) % favoriteLists.length)}>
                        <ChevronLeft className="h-4 w-4" />
                      </Button>
                      <span className="text-xs text-muted-foreground">{idx + 1} / {favoriteLists.length}</span>
                      <Button variant="ghost" size="icon" onClick={() => setStarredListIndex((idx + 1) % favoriteLists.length)}>
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </>
                  )}
                  <Button variant="outline" size="sm" onClick={() => navigate('/lists')}>View All</Button>
                </div>
              </div>
              <Card className="p-4">
                <div className="flex items-center justify-between mb-3">
                  <button
                    className="font-semibold text-lg hover:underline text-left"
                    onClick={() => { setSelectedList(current); setListDetailsOpen(true); }}
                  >
                    {current.title}
                  </button>
                  <Badge variant="secondary" className="text-xs">
                    {current.items.filter(i => i.completed).length}/{current.items.length} done
                  </Badge>
                </div>
                <div className="flex gap-2 mb-3">
                  <Button size="sm" variant="outline" onClick={() => { setSelectedList(current); setListEditOpen(true); }}>
                    <Edit className="h-3 w-3 mr-1" /> Edit
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setScheduleList(current)}>
                    <Calendar className="h-3 w-3 mr-1" /> Schedule
                  </Button>
                </div>
                <div className="space-y-1 max-h-72 overflow-y-auto">
                  {current.items.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No items.</p>
                  ) : current.items.map(item => (
                    <div key={item.id} className="flex items-center gap-2 p-2 rounded hover:bg-accent/50">
                      <Checkbox
                        checked={item.completed}
                        onCheckedChange={() => handleToggleItem(item.id)}
                      />
                      <span className={`flex-1 text-sm ${item.completed ? 'line-through text-muted-foreground' : ''}`}>
                        {item.title}
                      </span>
                    </div>
                  ))}
                </div>
              </Card>
            </HomeWidget>
          );
        })()}

        {/* Favorite Timetables Section */}
        {(
          <HomeWidget kind="timetables">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-semibold flex items-center gap-2">
                <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                Favorite Timetables
              </h2>
              <Button variant="outline" size="sm" onClick={() => navigate('/timetable')}>
                View All
              </Button>
            </div>
            {favoriteTimetables.length === 0 && <p className="text-sm text-muted-foreground">Star a timetable on the Timetable page to show it here.</p>}
            <div className="grid gap-4 grid-cols-[repeat(auto-fit,minmax(min(100%,260px),1fr))]">
              {favoriteTimetables.map((timetable) => (
                <div key={timetable.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-semibold text-lg">{timetable.name}</h3>
                    <Star className="h-5 w-5 fill-yellow-400 text-yellow-400" />
                  </div>
                  <DayTimetableView
                    timetableId={timetable.id}
                    showEvents={false}
                    events={[]}
                    selectedDate={new Date()}
                    onEventClick={() => navigate('/timetable')}
                  />
                </div>
              ))}
            </div>
          </HomeWidget>
        )}
        </HomeLayout>

        {/* Dialogs */}
        <AddEventDialog
          open={addEventOpen}
          onClose={() => setAddEventOpen(false)}
          onAdd={event => {
            const events = readArray('calendarEvents') as CalendarEvent[];
            localStorage.setItem('calendarEvents', JSON.stringify([...events, { ...event, id: crypto.randomUUID(), createdAt: new Date().toISOString() }]));
            window.dispatchEvent(new Event('calendarEventsUpdated'));
            toast.success('Event added');
          }}
        />
        <TaskDetailsDialog
          task={selectedTask}
          open={editDialogOpen}
          onClose={() => setEditDialogOpen(false)}
          onSave={handleUpdateTask}
        />

        <TaskDetailsViewDialog
          task={selectedTask}
          open={detailsDialogOpen}
          onClose={() => setDetailsDialogOpen(false)}
          onUpdateTask={handleUpdateTask}
          onEdit={handleEdit}
          onDelete={handleDeleteTask}
        />

        <AddTaskDialog
          open={addDialogOpen}
          onClose={() => setAddDialogOpen(false)}
          onAdd={handleAddTask}
        />

        {selectedList && (
          <ListDetailsDialog
            list={selectedList}
            open={listDetailsOpen}
            onClose={() => setListDetailsOpen(false)}
            onUpdate={(updatedList) => {
              const allLists = readArray('lists');
              const safeAll = Array.isArray(allLists) ? allLists : [];
              const updated = safeAll.map((l: List) => l.id === updatedList.id ? updatedList : l);
              localStorage.setItem('lists', JSON.stringify(updated));
              setSelectedList(updatedList);
              setFavoriteLists(updated.filter((l: List) => l.favorite && !l.deletedAt && !l.archivedAt));
            }}
            onDelete={() => {
              if (selectedList) {
                const deletedList = { ...selectedList, deletedAt: new Date().toISOString() };
                const allLists = readArray('lists');
                localStorage.setItem('lists', JSON.stringify([...allLists.filter((l: List) => l.id !== selectedList.id), deletedList]));
                setFavoriteLists(favoriteLists.filter(l => l.id !== selectedList.id));
                setListDetailsOpen(false);
                toast.success('List moved to recently deleted');
              }
            }}
            onArchive={() => {
              if (selectedList) {
                const archivedList = { ...selectedList, archivedAt: new Date().toISOString() };
                const allLists = readArray('lists');
                localStorage.setItem('lists', JSON.stringify([...allLists.filter((l: List) => l.id !== selectedList.id), archivedList]));
                setFavoriteLists(favoriteLists.filter(l => l.id !== selectedList.id));
                setListDetailsOpen(false);
                toast.success('List archived!');
              }
            }}
            onDeleteItem={(itemId) => {
              if (selectedList) {
                const deletedItem = selectedList.items.find(item => item.id === itemId);
                if (deletedItem) {
                  const deletedItems = readArray('deletedListItems');
                  localStorage.setItem('deletedListItems', JSON.stringify([...deletedItems, { ...deletedItem, deletedAt: new Date().toISOString(), listId: selectedList.id }]));
                  const updatedList = {
                    ...selectedList,
                    items: selectedList.items.filter(item => item.id !== itemId),
                  };
                  setSelectedList(updatedList);
                  const allLists = readArray('lists');
                  const updated = allLists.map((l: List) => l.id === updatedList.id ? updatedList : l);
                  localStorage.setItem('lists', JSON.stringify(updated));
                  setFavoriteLists(updated.filter((l: List) => l.favorite && !l.deletedAt && !l.archivedAt));
                  toast.success('Item moved to recently deleted');
                }
              }
            }}
          />
        )}

        {/* Subtask Details Dialog */}
        <EditListDialog
          list={selectedList}
          open={listEditOpen}
          onClose={() => setListEditOpen(false)}
          onSave={(updatedList) => {
            const allLists = readArray('lists');
            const safeAll = Array.isArray(allLists) ? allLists : [];
            const updated = safeAll.map((l: List) => l.id === updatedList.id ? updatedList : l);
            localStorage.setItem('lists', JSON.stringify(updated));
            setSelectedList(updatedList);
            setFavoriteLists(updated.filter((l: List) => l.favorite && !l.deletedAt && !l.archivedAt));
            setListEditOpen(false);
            toast.success('List updated!');
          }}
        />

        <ListScheduleDialog
          list={scheduleList}
          open={!!scheduleList}
          onClose={() => setScheduleList(null)}
        />

        <SubtaskFullDetailsDialog
          subtask={selectedSubtask?.subtask || null}
          open={subtaskDetailsOpen && !!selectedSubtask}
            onClose={() => {
              setSubtaskDetailsOpen(false);
              setSelectedSubtask(null);
            }}
            onDelete={() => { if (!selectedSubtask) return; const task = tasks.find(task => task.id === selectedSubtask.task.id); if (task) handleUpdateTask(removeSubtask(task, selectedSubtask.subtask.id)); setSubtaskDetailsOpen(false); setSelectedSubtask(null); }}
            parentTaskName={selectedSubtask?.task.name}
            onGoToParentTask={() => {
              setSubtaskDetailsOpen(false);
              setSelectedTask(selectedSubtask.task);
              setDetailsDialogOpen(true);
              setSelectedSubtask(null);
            }}
            onEdit={() => {
              // Open the specific subtask's edit dialog, NOT the parent task editor
              setSubtaskDetailsOpen(false);
              setSubtaskEditOpen(true);
            }}
            onComplete={() => {
              const subtask = selectedSubtask.subtask;
              const task = selectedSubtask.task;
              let progressGridFilled = task.progressGridFilled;
              if (subtask.linkedToProgressGrid && !subtask.completed) {
                progressGridFilled = Math.min(task.progressGridSize, (task.progressGridFilled || 0) + 1);
                try {
                  const stored = localStorage.getItem('progressGridFilledIndices');
                  const data = stored ? JSON.parse(stored) : {};
                  const arr: number[] = Array.isArray(data[task.id]) ? data[task.id] : [];
                  if (subtask.progressGridIndex !== undefined && !arr.includes(subtask.progressGridIndex)) {
                    arr.push(subtask.progressGridIndex);
                    arr.sort((a, b) => a - b);
                  }
                  data[task.id] = arr;
                  localStorage.setItem('progressGridFilledIndices', JSON.stringify(data));
                } catch { /* ignore */ }
              }
              const updatedSubtasks = (task.subtasks || []).map(s =>
                s.id === subtask.id ? { ...s, completed: true } : s
              );
              const updatedTask = { ...task, progressGridFilled, subtasks: updatedSubtasks };
              handleUpdateTask(updatedTask);
              setSubtaskDetailsOpen(false);
              setSelectedSubtask(null);
              toast.success('Subtask completed!');
            }}
            onUncomplete={() => {
              const subtask = selectedSubtask.subtask;
              const task = selectedSubtask.task;
              let progressGridFilled = task.progressGridFilled;
              if (subtask.linkedToProgressGrid && subtask.completed) {
                progressGridFilled = Math.max(0, (task.progressGridFilled || 0) - 1);
                try {
                  const stored = localStorage.getItem('progressGridFilledIndices');
                  const data = stored ? JSON.parse(stored) : {};
                  const arr: number[] = Array.isArray(data[task.id]) ? data[task.id] : [];
                  data[task.id] = arr.filter((i) => i !== subtask.progressGridIndex);
                  localStorage.setItem('progressGridFilledIndices', JSON.stringify(data));
                } catch { /* ignore */ }
              }
              const updatedSubtasks = (task.subtasks || []).map(s =>
                s.id === subtask.id ? { ...s, completed: false } : s
              );
              const updatedTask = { ...task, progressGridFilled, subtasks: updatedSubtasks };
              handleUpdateTask(updatedTask);
              setSubtaskDetailsOpen(false);
              setSelectedSubtask(null);
              toast.success('Subtask marked incomplete');
            }}
          />
        <EventDetailsViewDialog
          event={selectedEvent}
          open={eventDetailsOpen}
          onClose={() => {
            setEventDetailsOpen(false);
            setSelectedEvent(null);
          }}
          onDelete={() => { if (!selectedEvent) return; const all = readArray<CalendarEvent>('calendarEvents'); localStorage.setItem('calendarEvents', JSON.stringify(all.filter(e => e.id !== selectedEvent.id))); const deleted = readArray<CalendarEvent>('deletedCalendarEvents'); localStorage.setItem('deletedCalendarEvents', JSON.stringify([...deleted, { ...selectedEvent, deletedAt: new Date().toISOString() }])); window.dispatchEvent(new Event('calendarEventsUpdated')); setEventDetailsOpen(false); }}
          onEdit={() => {
            setEventDetailsOpen(false);
            setEventEditOpen(true);
          }}
        />
        <EditEventDialog
          event={selectedEvent}
          open={eventEditOpen}
          onClose={() => setEventEditOpen(false)}
          onSave={(updated) => {
            try {
              const raw = localStorage.getItem('calendarEvents');
              const all = raw ? JSON.parse(raw) : [];
              const arr = Array.isArray(all) ? all : [];
              const next = arr.map((e: CalendarEvent) => e.id === updated.id ? updated : e);
              localStorage.setItem('calendarEvents', JSON.stringify(next));
              setSelectedEvent(updated);
              toast.success('Event updated');
            } catch (e) {
              toast.error('Failed to save event');
            }
            setEventEditOpen(false);
          }}
        />
        {selectedSubtask && (
          <SubtaskDialog
            subtask={selectedSubtask.subtask}
            open={subtaskEditOpen}
            onClose={() => setSubtaskEditOpen(false)}
            taskId={selectedSubtask.task.id}
            onSave={(updatedSubtask) => {
              const updatedSubtasks = (selectedSubtask.task.subtasks || []).map((s) =>
                s.id === updatedSubtask.id ? updatedSubtask : s,
              );
              const updatedTask = { ...selectedSubtask.task, subtasks: updatedSubtasks };
              handleUpdateTask(updatedTask);
              setSelectedSubtask({ subtask: updatedSubtask, task: updatedTask });
              setSubtaskEditOpen(false);
            }}
          />
        )}
        <FlexibleEventDetailsDialog
          event={selectedTimetableEvent}
          open={timetableEventDetailsOpen}
          onOpenChange={setTimetableEventDetailsOpen}
          onSave={() => {}}
          onDelete={() => {}}
          readOnly
          onGoToTimetable={() => navigate('/timetable')}
        />
        <AssessmentDetailsDialog
          assessment={selectedAssessment}
          open={assessmentDetailsOpen}
          onClose={() => { setAssessmentDetailsOpen(false); setSelectedAssessment(null); }}
          onSave={(updated) => {
            const all = readArray('assessments') as Assessment[];
            const next = (Array.isArray(all) ? all : []).map(a => a.id === updated.id ? updated : a);
            localStorage.setItem('assessments', JSON.stringify(next));
            setSelectedAssessment(updated);
          }}
        />
        <ListItemFullDetailsDialog
          item={calendarListItem?.item || null}
          list={calendarListItem?.list || null}
          open={!!calendarListItem && !calendarListItemEdit}
          onClose={() => setCalendarListItem(null)}
          onEdit={() => setCalendarListItemEdit(true)}
          onComplete={() => {
            if (!calendarListItem) return;
            const updatedItem = { ...calendarListItem.item, completed: !calendarListItem.item.completed };
            const next = updateStoredListItem(calendarListItem.list.id, updatedItem);
            setFavoriteLists(next.filter(list => list.favorite && !list.deletedAt && !list.archivedAt));
            setCalendarListItem({ ...calendarListItem, item: updatedItem });
          }}
          onDelete={() => {
            if (!calendarListItem) return;
            const next = deleteStoredListItem(calendarListItem.list.id, calendarListItem.item.id);
            setFavoriteLists(next.filter(list => list.favorite && !list.deletedAt && !list.archivedAt));
            setCalendarListItem(null);
          }}
        />
        <ListItemDetailsDialog
          item={calendarListItem?.item || null}
          open={calendarListItemEdit}
          onClose={() => setCalendarListItemEdit(false)}
          onUpdate={(updatedItem) => {
            if (!calendarListItem) return;
            const next = updateStoredListItem(calendarListItem.list.id, updatedItem);
            setFavoriteLists(next.filter(list => list.favorite && !list.deletedAt && !list.archivedAt));
            setCalendarListItem({ ...calendarListItem, item: updatedItem });
          }}
          onDelete={(itemId) => {
            if (!calendarListItem) return;
            const next = deleteStoredListItem(calendarListItem.list.id, itemId);
            setFavoriteLists(next.filter(list => list.favorite && !list.deletedAt && !list.archivedAt));
            setCalendarListItemEdit(false);
            setCalendarListItem(null);
          }}
        />
      </div>
    </div>
  );
};

export default Index;
