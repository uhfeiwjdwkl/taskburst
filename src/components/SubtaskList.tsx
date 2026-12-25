import { ItemTimeSpent } from './ItemTimeSpent';
import { DescriptionIndicator } from '@/components/DescriptionIndicator';
import { getStoredFilledIndices, storeFilledIndices } from '@/components/UniversalProgressGrid';
import { useState } from 'react';
import { Subtask } from '@/types/subtask';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Plus, Edit, Trash2, Clock, Calendar, Grid3X3, GripVertical } from 'lucide-react';
import { SubtaskDialog } from './SubtaskDialog';
import { ConfirmDelete } from './ConfirmDeleteButton';
import { formatTimeTo12Hour } from '@/lib/dateFormat';

interface SubtaskListProps {
  subtasks: Subtask[];
  taskId: string;
  progressGridSize: number;
  progressGridFilled: number;
  onSubtasksChange: (subtasks: Subtask[]) => void;
  onProgressGridChange?: (filled: number) => void;
}

export const SubtaskList = ({
  subtasks,
  taskId,
  progressGridSize,
  progressGridFilled,
  onSubtasksChange,
  onProgressGridChange
}: SubtaskListProps) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [selectedSubtask, setSelectedSubtask] = useState<Subtask | null>(null);
  const [isNew, setIsNew] = useState(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Get available grid indices (not already linked to a subtask)
  const linkedIndices = subtasks
    .filter(s => s.linkedToProgressGrid && s.progressGridIndex !== undefined)
    .map(s => s.progressGridIndex!);
  
  const availableGridIndices = Array.from({ length: progressGridSize }, (_, i) => i)
    .filter(i => !linkedIndices.includes(i) || selectedSubtask?.progressGridIndex === i);

  const handleAddSubtask = () => {
    setSelectedSubtask(null);
    setIsNew(true);
    setDialogOpen(true);
  };

  const handleEditSubtask = (subtask: Subtask) => {
    setSelectedSubtask(subtask);
    setIsNew(false);
    setDialogOpen(true);
  };

  const handleSaveSubtask = (subtask: Subtask) => {
    let updated: Subtask[];
    if (isNew) {
      // Auto-link to grid if setting is enabled and subtask isn't already linked
      const appSettings = JSON.parse(localStorage.getItem('appSettings') || '{}');
      const autoLink = appSettings.autoLinkSubtasksToGrid || false;
      
      if (autoLink && progressGridSize > 0 && !subtask.linkedToProgressGrid) {
        // Find next available grid index
        const allLinked = [...subtasks, subtask]
          .filter(s => s.linkedToProgressGrid && s.progressGridIndex !== undefined)
          .map(s => s.progressGridIndex!);
        
        let nextIdx = 0;
        while (allLinked.includes(nextIdx) && nextIdx < progressGridSize) {
          nextIdx++;
        }
        
        if (nextIdx < progressGridSize) {
          subtask = {
            ...subtask,
            linkedToProgressGrid: true,
            progressGridIndex: nextIdx,
          };
        }
      }
      
      updated = [...subtasks, subtask];
    } else {
      updated = subtasks.map(s => s.id === subtask.id ? subtask : s);
    }
    onSubtasksChange(updated);
  };

  const handleDeleteSubtask = (subtaskId: string) => {
    const subtask = subtasks.find(s => s.id === subtaskId);
    const updated = subtasks.filter(s => s.id !== subtaskId);
    onSubtasksChange(updated);
    
    // If linked to progress grid and was completed, decrement progress
    if (subtask?.linkedToProgressGrid && subtask.completed && onProgressGridChange) {
      onProgressGridChange(Math.max(0, progressGridFilled - 1));
    }
  };

  const handleToggleComplete = (subtaskId: string, e?: React.MouseEvent | React.ChangeEvent) => {
    e?.stopPropagation?.();
    e?.preventDefault?.();
    
    const subtask = subtasks.find(s => s.id === subtaskId);
    if (!subtask) return;

    const wasCompleted = subtask.completed;
    const updated = subtasks.map(s => 
      s.id === subtaskId ? { ...s, completed: !s.completed } : s
    );
    
    // Update subtasks
    onSubtasksChange(updated);

    // Update progress grid if linked
    if (subtask.linkedToProgressGrid && onProgressGridChange) {
      // Also update localStorage for filled indices
      const stored = localStorage.getItem('progressGridFilledIndices');
      const data = stored ? JSON.parse(stored) : {};
      const taskFilledIndices: number[] = data[subtask.taskId] || [];
      
      if (wasCompleted) {
        // Was completed, now uncompleted - remove index
        const newIndices = taskFilledIndices.filter(i => i !== subtask.progressGridIndex);
        data[subtask.taskId] = newIndices;
        localStorage.setItem('progressGridFilledIndices', JSON.stringify(data));
        onProgressGridChange(Math.max(0, progressGridFilled - 1));
      } else {
        // Was not completed, now completed - add index
        const newIndices = subtask.progressGridIndex !== undefined 
          ? [...taskFilledIndices, subtask.progressGridIndex].filter((v, i, a) => a.indexOf(v) === i).sort((a, b) => a - b)
          : taskFilledIndices;
        data[subtask.taskId] = newIndices;
        localStorage.setItem('progressGridFilledIndices', JSON.stringify(data));
        onProgressGridChange(Math.min(progressGridSize, progressGridFilled + 1));
      }
    }
  };

  const priorityColors: Record<number, string> = {
    1: 'bg-slate-500',
    2: 'bg-blue-500',
    3: 'bg-yellow-500',
    4: 'bg-orange-500',
    5: 'bg-red-500',
  };

  const reorderSubtasks = (from: number, to: number) => {
    if (from === to || from < 0 || to < 0 || from >= subtasks.length || to >= subtasks.length) return;
    const reordered = [...subtasks];
    const [moved] = reordered.splice(from, 1);
    if (!moved) return;
    reordered.splice(to, 0, moved);
    // Progress boxes follow subtask order: linked subtasks keep the same set of
    // box slots, re-assigned in their new order (filled state moves with them).
    const slots = reordered
      .filter(st => st.linkedToProgressGrid && st.progressGridIndex !== undefined)
      .map(st => st.progressGridIndex as number)
      .sort((a, b) => a - b);
    const remap = new Map<number, number>();
    let k = 0;
    const withBoxes = reordered.map(st => {
      if (!st.linkedToProgressGrid || st.progressGridIndex === undefined) return st;
      const next = slots[k++];
      remap.set(st.progressGridIndex, next);
      return { ...st, progressGridIndex: next };
    });
    const taskId = moved.taskId;
    if (taskId && remap.size) {
      const filled = getStoredFilledIndices(taskId);
      if (filled) storeFilledIndices(taskId, filled.map(i => remap.get(i) ?? i).sort((a, b) => a - b));
    }
    onSubtasksChange(withBoxes);
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h4 className="text-sm font-medium">Subtasks ({subtasks.length})</h4>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={handleAddSubtask}
        >
          <Plus className="h-4 w-4 mr-1" />
          Add Subtask
        </Button>
      </div>

      {subtasks.length === 0 ? (
        <p className="text-sm text-muted-foreground text-center py-4">
          No subtasks yet. Add subtasks to break down this task.
        </p>
      ) : (
        <div className="space-y-2 max-h-[300px] overflow-y-auto">
          {subtasks.map((subtask, index) => (
            <div
              key={subtask.id}
              draggable
              onDragStart={(event) => {
                setDraggedIndex(index);
                event.dataTransfer.effectAllowed = 'move';
                event.dataTransfer.setData('text/plain', String(index));
              }}
              onDragOver={(event) => {
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
              }}
              onDrop={(event) => {
                event.preventDefault();
                const from = draggedIndex ?? Number(event.dataTransfer.getData('text/plain'));
                reorderSubtasks(from, index);
                setDraggedIndex(null);
              }}
              onDragEnd={() => setDraggedIndex(null)}
              className={`flex items-start gap-3 p-3 border rounded-lg ${
                subtask.completed ? 'bg-muted/50' : 'bg-background'
              } ${draggedIndex === index ? 'shadow-lg opacity-60' : ''}`}
            >
              <Button type="button" variant="ghost" size="icon" className="mt-0 h-7 w-7 cursor-grab active:cursor-grabbing text-muted-foreground hover:text-foreground" aria-label={`Reorder ${subtask.title}`}>
                <GripVertical className="h-4 w-4" />
              </Button>
              <Checkbox
                checked={subtask.completed}
                onCheckedChange={(checked) => {
                  // Directly handle the change
                  handleToggleComplete(subtask.id);
                }}
                onClick={(e) => e.stopPropagation()}
                className="mt-1"
              />
              
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`font-medium ${subtask.completed ? 'line-through text-muted-foreground' : ''}`}>
                    {subtask.title}
                  </span><DescriptionIndicator text={subtask.description}/><ItemTimeSpent entityKey={`subtask:${subtask.id}`} />
                  {subtask.priority && (
                    <Badge className={`${priorityColors[subtask.priority]} text-white text-xs`}>
                      P{subtask.priority}
                    </Badge>
                  )}
                  {subtask.linkedToProgressGrid && (
                    <Badge variant="outline" className="text-xs flex items-center gap-1">
                      <Grid3X3 className="h-3 w-3" />
                      Box {(subtask.progressGridIndex ?? 0) + 1}
                    </Badge>
                  )}
                </div>
                
                {subtask.description && (
                  <p className="text-sm text-muted-foreground mt-1 truncate">
                    {subtask.description}
                  </p>
                )}
                
                <div className="flex items-center gap-3 mt-2 text-xs text-muted-foreground">
                  {subtask.dueDate && (
                    <span className="flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      {new Date(subtask.dueDate).toLocaleDateString('en-GB')}
                    </span>
                  )}
                  {subtask.scheduledTime && (
                    <span className="flex items-center gap-1">
                      <Clock className="h-3 w-3" />
                      {formatTimeTo12Hour(subtask.scheduledTime)}
                    </span>
                  )}
                  {subtask.estimatedMinutes && (
                    <span>{subtask.estimatedMinutes}min</span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="h-8 w-8 p-0"
                  onClick={() => handleEditSubtask(subtask)}
                  title="Edit"
                >
                  <Edit className="h-4 w-4" />
                </Button>
                <ConfirmDelete
                  onConfirm={() => handleDeleteSubtask(subtask.id)}
                  title="Delete this subtask?"
                  trigger={(open) => (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                      onClick={open}
                      title="Delete"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      <SubtaskDialog
        subtask={selectedSubtask}
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSave={handleSaveSubtask}
        isNew={isNew}
        taskId={taskId}
        availableGridIndices={availableGridIndices}
      />
    </div>
  );
};
