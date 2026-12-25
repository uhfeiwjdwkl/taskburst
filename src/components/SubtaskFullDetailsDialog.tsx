import { ItemTimeSpent, ItemTimerButton, TaskTimeBreakdown } from './ItemTimeSpent';
import { ItemNotificationMenu } from './ItemNotificationMenu';
import { ConfirmDelete } from './ConfirmDeleteButton';
import { useState } from 'react';
import { Subtask } from '@/types/subtask';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { X, Edit, Clock, Calendar as CalendarIcon, Check, Undo, ArrowUpRight, Trash2 } from 'lucide-react';
import { formatTimeTo12Hour } from '@/lib/dateFormat';

interface SubtaskFullDetailsDialogProps {
  subtask: Subtask | null;
  open: boolean;
  onClose: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
  onComplete?: () => void;
  onUncomplete?: () => void;
  onGoToParentTask?: () => void;
  parentTaskName?: string;
}

export const SubtaskFullDetailsDialog = ({
  subtask,
  open,
  onClose,
  onEdit,
  onDelete,
  onComplete,
  onUncomplete,
  onGoToParentTask,
  parentTaskName,
}: SubtaskFullDetailsDialogProps) => {
  if (!subtask) return null;

  const priorityLabels: Record<number, string> = {
    1: 'Low',
    2: 'Medium',
    3: 'High',
    4: 'Urgent',
    5: 'Critical',
  };

  const priorityColors: Record<number, string> = {
    1: 'bg-slate-500',
    2: 'bg-blue-500',
    3: 'bg-yellow-500',
    4: 'bg-orange-500',
    5: 'bg-red-500',
  };

  const mins = Math.floor(subtask.estimatedMinutes || 0);
  const secs = Math.round(((subtask.estimatedMinutes || 0) % 1) * 60);

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent
        className="max-w-md"
        showClose={false}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="flex flex-row items-center justify-between">
          <div>
            <DialogTitle>Subtask Details</DialogTitle>
            <DialogDescription>Full subtask information</DialogDescription>
          </div>
          <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0">
            <X className="h-4 w-4" />
          </Button>
        </DialogHeader>
          <ItemNotificationMenu itemTitle={subtask.title} itemDescription={subtask.description} entityKey={`subtask:${subtask.id}`} />
          <div className="flex flex-wrap items-center gap-2"><ItemTimeSpent entityKey={`subtask:${subtask.id}`} /><ItemTimerButton entityKey={`subtask:${subtask.id}`} title={subtask.title} label /></div>

        <div className="space-y-4 py-4">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-lg font-semibold flex-1">{subtask.title}</h3>
            {subtask.completed && (
              <Badge className="bg-green-500 text-white">Completed</Badge>
            )}
          </div>

          {(subtask.abbreviation || subtask.color) && (
            <div className="flex items-center gap-2 flex-wrap">
              {subtask.abbreviation && (
                <Badge variant="outline">Icon/Letters: {subtask.abbreviation}</Badge>
              )}
              {subtask.color && (
                <div className="flex items-center gap-1">
                  <span className="text-sm text-muted-foreground">Color:</span>
                  <div
                    className="w-5 h-5 rounded border border-border"
                    style={{ backgroundColor: subtask.color }}
                  />
                </div>
              )}
            </div>
          )}

          {subtask.description && (
            <div>
              <span className="text-sm font-medium text-muted-foreground">Description</span>
              <p className="text-sm mt-1 whitespace-pre-wrap">{subtask.description}</p>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2 text-sm">
            {subtask.priority ? (
              <Badge className={`${priorityColors[subtask.priority]} text-white col-span-2 w-fit`}>
                {priorityLabels[subtask.priority]} Priority
              </Badge>
            ) : null}

            {subtask.dueDate && (
              <Badge variant="secondary" className="justify-start">
                <CalendarIcon className="h-3 w-3 mr-1" />
                {new Date(subtask.dueDate).toLocaleDateString('en-GB')}
              </Badge>
            )}

            {subtask.scheduledTime && (
              <Badge variant="secondary" className="justify-start">
                <Clock className="h-3 w-3 mr-1" />
                {formatTimeTo12Hour(subtask.scheduledTime)}
              </Badge>
            )}

            <Badge variant="outline" className="justify-start">
              Duration: {mins}m {secs > 0 ? `${secs}s` : ''}
            </Badge>

            <Badge variant="outline" className="justify-start">
              Time spent: Not tracked yet
            </Badge>
          </div>

          {subtask.linkedToProgressGrid && subtask.progressGridIndex !== undefined && (
            <div className="text-sm text-muted-foreground">
              Progress box: #{subtask.progressGridIndex + 1}
            </div>
          )}

          {onGoToParentTask && (
            <Button variant="outline" className="w-full" onClick={onGoToParentTask}>
              <ArrowUpRight className="h-4 w-4 mr-2" />
              Go to Parent Task{parentTaskName ? `: ${parentTaskName}` : ''}
            </Button>
          )}
        </div>

        <div className="flex flex-wrap gap-2 justify-end border-t pt-4">
          {onDelete && <ConfirmDelete title="Delete this subtask?" description="This subtask will be moved to recently deleted." onConfirm={() => { onDelete(); onClose(); }} trigger={open => <Button type="button" variant="destructive" onClick={open}><Trash2 className="h-4 w-4 mr-1" />Delete</Button>} />}
          {onEdit && (
            <Button variant="outline" onClick={onEdit}>
              <Edit className="h-4 w-4 mr-1" />
              Edit
            </Button>
          )}
          {subtask.completed ? (
            onUncomplete && (
              <Button variant="outline" onClick={onUncomplete}>
                <Undo className="h-4 w-4 mr-1" />
                Mark Incomplete
              </Button>
            )
          ) : (
            onComplete && (
              <Button onClick={onComplete} className="bg-gradient-primary">
                <Check className="h-4 w-4 mr-1" />
                Complete
              </Button>
            )
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
