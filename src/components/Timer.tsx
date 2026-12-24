import { TimerTarget, commitTimerSession } from '@/lib/timerSessions';
import { ScreenAwakeToggle } from './ScreenAwakeToggle';
import { useState, useEffect, useRef } from 'react';
import { Play, Pause, RotateCcw, SkipForward, Settings } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import ProgressRing from './ProgressRing';
import ProgressGridEditor from './ProgressGridEditor';
import { BreakDurationMenu } from './BreakDurationMenu';
import { TimerPhase, Task } from '@/types/task';
import { Session } from '@/types/session';
import confetti from 'canvas-confetti';
import { playTimerEndSound } from '@/lib/sounds';
import { toast } from 'sonner';

const DEFAULT_FOCUS_DURATION = 25; // minutes
const DEFAULT_BREAK_DURATION = 5; // minutes
const DEFAULT_LONG_BREAK_DURATION = 15; // minutes
const DEFAULT_LONG_BREAK_INTERVAL = 4; // every 4 sessions

interface TimerProps {
  target?: TimerTarget | null;
  onTick?: (seconds: number) => void;
  activeTaskId?: string | null;
  activeTask?: Task | null;
  onTaskComplete?: (taskId: string) => void;
  onRunningChange?: (isRunning: boolean) => void;
  onUpdateTask?: (task: Task) => void;
  tasks?: Task[];
  onSelectTask?: (taskId: string) => void;
}

const Timer = ({ target, onTick, activeTaskId, activeTask, onTaskComplete, onRunningChange, onUpdateTask, tasks, onSelectTask }: TimerProps) => {
  // Load durations and settings from localStorage
  const [timerMode, setTimerMode] = useState<'countdown' | 'stopwatch'>(() => {
    const settings = localStorage.getItem('appSettings');
    if (settings) {
      return JSON.parse(settings).timerMode || 'countdown';
    }
    return 'countdown';
  });
  const [focusDuration, setFocusDuration] = useState(() => {
    const settings = localStorage.getItem('appSettings');
    if (settings) {
      return JSON.parse(settings).focusDuration || DEFAULT_FOCUS_DURATION;
    }
    return DEFAULT_FOCUS_DURATION;
  });
  const [breakDuration, setBreakDuration] = useState(() => {
    const settings = localStorage.getItem('appSettings');
    if (settings) {
      return JSON.parse(settings).breakDuration || DEFAULT_BREAK_DURATION;
    }
    return DEFAULT_BREAK_DURATION;
  });
  const [longBreakDuration, setLongBreakDuration] = useState(() => {
    const settings = localStorage.getItem('appSettings');
    if (settings) {
      return JSON.parse(settings).longBreakDuration || DEFAULT_LONG_BREAK_DURATION;
    }
    return DEFAULT_LONG_BREAK_DURATION;
  });
  const [longBreakInterval, setLongBreakInterval] = useState(() => {
    const settings = localStorage.getItem('appSettings');
    if (settings) {
      return JSON.parse(settings).longBreakInterval || DEFAULT_LONG_BREAK_INTERVAL;
    }
    return DEFAULT_LONG_BREAK_INTERVAL;
  });
  const [completedFocusSessions, setCompletedFocusSessions] = useState(() => {
    const saved = localStorage.getItem('completedFocusSessions');
    return saved ? parseInt(saved) : 0;
  });
  // Stopwatch elapsed seconds (counts up)
  const [stopwatchSeconds, setStopwatchSeconds] = useState(0);

  const FOCUS_DURATION = focusDuration * 60;
  const BREAK_DURATION = breakDuration * 60;
  const LONG_BREAK_DURATION = longBreakDuration * 60;

  const [phase, setPhase] = useState<TimerPhase>('focus');
  const [seconds, setSeconds] = useState(FOCUS_DURATION);
  const [isRunning, setIsRunning] = useState(false);
  const [breakBonus, setBreakBonus] = useState(0);
  const [customBreakDuration, setCustomBreakDuration] = useState<number | null>(null);
  const [showStartEditor, setShowStartEditor] = useState(false);
  const [showEndEditor, setShowEndEditor] = useState(false);
  const [sessionStartProgress, setSessionStartProgress] = useState(0);
  const [sessionStartSpentMinutes, setSessionStartSpentMinutes] = useState(0);
  const [sessionStartPhase, setSessionStartPhase] = useState<TimerPhase>('focus');
  const [currentSessionStartTime, setCurrentSessionStartTime] = useState<Date | null>(null);
  const [currentSessionStartSeconds, setCurrentSessionStartSeconds] = useState<number>(0);
  const [showRewindOption, setShowRewindOption] = useState(false);
  const [pendingAction, setPendingAction] = useState<'skip' | 'reset' | null>(null);
  const [pendingSessionData, setPendingSessionData] = useState<{ endProgress: number; duration: number } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const [tempFocusDuration, setTempFocusDuration] = useState(focusDuration);
  const [tempBreakDuration, setTempBreakDuration] = useState(breakDuration);
  const [tempTimerMode, setTempTimerMode] = useState(timerMode);
  const intervalRef = useRef<number>();
  // Session naming dialog state
  const [showSessionNameDialog, setShowSessionNameDialog] = useState(false);
  const [sessionNameInput, setSessionNameInput] = useState('');
  const [pendingSessionSave, setPendingSessionSave] = useState<{ endProgress: number; calculatedDuration: number } | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);
  // Auto-end "need more time?" dialog
  const [showNeedMoreTime, setShowNeedMoreTime] = useState(false);
  const [extraMinutesInput, setExtraMinutesInput] = useState(5);
  const autoEndShownRef = useRef<string | null>(null);

  const totalDuration = phase === 'focus' 
    ? FOCUS_DURATION 
    : (customBreakDuration !== null ? customBreakDuration * 60 : (completedFocusSessions % longBreakInterval === 0 && completedFocusSessions > 0 ? LONG_BREAK_DURATION : BREAK_DURATION)) + breakBonus;
  const progress = timerMode === 'stopwatch' 
    ? (stopwatchSeconds > 0 ? Math.min((stopwatchSeconds / (focusDuration * 60)) * 100, 100) : 0)
    : ((totalDuration - seconds) / totalDuration) * 100;

  // Calculate task progress
  const taskProgress = activeTask 
    ? activeTask.estimatedMinutes > 0 ? Math.min((activeTask.spentMinutes / activeTask.estimatedMinutes) * 100, 100) : 0
    : 0;

  // Load timer state from localStorage on mount
  useEffect(() => {
    const savedState = localStorage.getItem('timerState');
    if (savedState) {
      try {
        const state = JSON.parse(savedState);
        setPhase(state.phase);
        setSeconds(state.seconds);
        setBreakBonus(state.breakBonus || 0);
        setCustomBreakDuration(state.customBreakDuration || null);
        if (state.currentSessionStartTime) {
          setCurrentSessionStartTime(new Date(state.currentSessionStartTime));
        }
        setCurrentSessionStartSeconds(state.currentSessionStartSeconds || 0);
        setSessionStartProgress(state.sessionStartProgress || 0);
        setSessionStartSpentMinutes(state.sessionStartSpentMinutes || 0);
        setSessionStartPhase(state.sessionStartPhase || 'focus');
      } catch (e) {
        console.error('Failed to load timer state:', e);
      }
    }
  }, []);

  // Save timer state to localStorage whenever it changes
  useEffect(() => {
    const state = {
      phase,
      seconds,
      breakBonus,
      customBreakDuration,
      currentSessionStartTime: currentSessionStartTime?.toISOString(),
      currentSessionStartSeconds,
      sessionStartProgress,
      sessionStartSpentMinutes,
      sessionStartPhase,
    };
    localStorage.setItem('timerState', JSON.stringify(state));
  }, [phase, seconds, breakBonus, customBreakDuration, currentSessionStartTime, currentSessionStartSeconds, sessionStartProgress, sessionStartSpentMinutes, sessionStartPhase]);

  // Handle page visibility changes
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && isRunning) {
        // Page is being hidden - auto pause
        setIsRunning(false);
        onRunningChange?.(false);
        if (activeTask) {
          setShowEndEditor(true);
        }
      }
    };

    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (isRunning) {
        e.preventDefault();
        e.returnValue = '';
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('beforeunload', handleBeforeUnload);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [isRunning, activeTask, onRunningChange]);

  // Auto-start timer when a new task is selected (Study button pressed)
  const prevActiveTaskIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (activeTaskId && activeTaskId !== prevActiveTaskIdRef.current && activeTask) {
      // New task selected - reset to focus phase and show start editor
      if (isRunning) {
        setIsRunning(false);
        onRunningChange?.(false);
      }
      setPhase('focus');
      setSeconds(FOCUS_DURATION);
      setBreakBonus(0);
      setShowStartEditor(true);
      prevActiveTaskIdRef.current = activeTaskId; // Update ref only when dialog opens
    }
  }, [activeTaskId, activeTask, FOCUS_DURATION, isRunning, onRunningChange]);

  const fireConfetti = () => {
    const count = 200;
    const defaults = {
      origin: { y: 0.7 },
      zIndex: 9999,
    };

    function fire(particleRatio: number, opts: any) {
      confetti({
        ...defaults,
        ...opts,
        particleCount: Math.floor(count * particleRatio),
      });
    }

    fire(0.25, {
      spread: 26,
      startVelocity: 55,
    });

    fire(0.2, {
      spread: 60,
    });

    fire(0.35, {
      spread: 100,
      decay: 0.91,
      scalar: 0.8,
    });

    fire(0.1, {
      spread: 120,
      startVelocity: 25,
      decay: 0.92,
      scalar: 1.2,
    });

    fire(0.1, {
      spread: 120,
      startVelocity: 45,
    });
  };

  const saveSession = (endProgress: number, duration?: number, skipRewindCheck: boolean = false): boolean => {
    if (!activeTask || !currentSessionStartTime) {
      console.warn('Cannot save session: missing activeTask or currentSessionStartTime');
      return false;
    }

    // Calculate duration based on timer mode
    let calculatedDuration: number;
    if (timerMode === 'stopwatch') {
      calculatedDuration = duration ?? stopwatchSeconds / 60;
    } else {
      calculatedDuration = duration ?? (currentSessionStartSeconds - seconds) / 60;
    }
    console.log('Saving session with duration:', calculatedDuration, 'minutes');
    
    // If session is <2 minutes and we haven't skipped the check, prompt for permanent delete confirmation
    // (applies to both countdown and stopwatch modes)
    if (calculatedDuration < 2 && !skipRewindCheck) {
      console.log('Session too short, showing delete confirmation');
      setPendingSessionData({ endProgress, duration: calculatedDuration });
      setShowRewindOption(true);
      return false; // Session not saved yet, pending user decision
    }

    // Show session naming dialog instead of prompt
    setPendingSessionSave({ endProgress, calculatedDuration });
    setSessionNameInput('');
    setShowSessionNameDialog(true);
    setPendingSessionData(null);
    return true; // Consider it saved (will finalize in dialog)
  };

  const finishSessionSave = (saveName: boolean) => {
    if (!activeTask || !pendingSessionSave) return;
    
    if (!saveName) {
      // User cancelled - save as deleted session for recovery, then rewind task
      const discardedSession: Session = {
        id: Date.now().toString(),
        taskId: target?.taskId || (target ? '' : activeTask.id),
        entityKey: target?.entityKey || `task:${activeTask.id}`,
        itemName: target?.itemName || activeTask.name,
        itemKind: target?.itemKind || 'task',
        underlyingKey: target?.underlyingKey,
        itemColor: target?.color,
        timerMode,
        taskName: target?.taskName || activeTask.name,
        description: 'Discarded session',
        startedAt: currentSessionStartTime?.toISOString(),
        dateEnded: new Date().toISOString(),
        duration: pendingSessionSave.calculatedDuration,
        progressGridStart: sessionStartProgress,
        progressGridEnd: pendingSessionSave.endProgress,
        progressGridSize: activeTask.progressGridSize,
        phase: timerMode === 'stopwatch' ? 'focus' : sessionStartPhase,
        deletedAt: new Date().toISOString(),
      };
      const deletedSessions = JSON.parse(localStorage.getItem('deletedSessions') || '[]');
      localStorage.setItem('deletedSessions', JSON.stringify([...deletedSessions, discardedSession]));

      // Rewind task
      if (onUpdateTask) {
        onUpdateTask({
          ...activeTask,
          spentMinutes: sessionStartSpentMinutes,
          progressGridFilled: sessionStartProgress,
        });
      }
      setPendingSessionSave(null);
      setShowSessionNameDialog(false);
      setCurrentSessionStartTime(null);
      return;
    }

    const session: Session = {
      id: Date.now().toString(),
      taskId: target?.taskId || (target ? '' : activeTask.id),
        entityKey: target?.entityKey || `task:${activeTask.id}`,
        itemName: target?.itemName || activeTask.name,
        itemKind: target?.itemKind || 'task',
        underlyingKey: target?.underlyingKey,
        itemColor: target?.color,
        timerMode,
      taskName: target?.taskName || activeTask.name,
      description: sessionNameInput.trim() || undefined,
      startedAt: currentSessionStartTime?.toISOString(),
      dateEnded: new Date().toISOString(),
      duration: pendingSessionSave.calculatedDuration,
      progressGridStart: sessionStartProgress,
      progressGridEnd: pendingSessionSave.endProgress,
      progressGridSize: activeTask.progressGridSize,
      phase: timerMode === 'stopwatch' ? 'focus' : sessionStartPhase,
    };

    commitTimerSession(session);
    setPendingSessionSave(null);
    setShowSessionNameDialog(false);
    setCurrentSessionStartTime(null);
  };

  useEffect(() => {
    if (timerMode === 'stopwatch') {
      // Stopwatch mode - count up
      if (isRunning) {
        intervalRef.current = window.setInterval(() => {
          setStopwatchSeconds(prev => prev + 1);
          // Only count toward task time during focus (not break)
          if (onTick && phase === 'focus') {
            onTick(1);
          }
        }, 1000);
      }
      return () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
      };
    }

    // Countdown mode
    if (isRunning && seconds > 0) {
      intervalRef.current = window.setInterval(() => {
        setSeconds((prev) => {
          const newSeconds = prev - 1;
          if (onTick && phase === 'focus') {
            onTick(1);
          }
          
          if (activeTask && phase === 'focus') {
            const taskCompleted = activeTask.estimatedMinutes > 0 && activeTask.spentMinutes >= activeTask.estimatedMinutes;
            if (taskCompleted && newSeconds > 0 && autoEndShownRef.current !== activeTask.id) {
              // Estimated time elapsed — pause and ask
              autoEndShownRef.current = activeTask.id;
              setIsRunning(false);
              onRunningChange?.(false);
              setShowNeedMoreTime(true);
            }
          }
          
          return newSeconds;
        });
      }, 1000);
    } else if (seconds === 0 && timerMode === 'countdown') {
      playTimerEndSound();
      if (activeTask) {
        setShowEndEditor(true);
      }
      setIsRunning(false);
      onRunningChange?.(false);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isRunning, seconds, phase, timerMode, onTick, activeTask, onTaskComplete, onRunningChange]);

  const handleStart = () => {
    // Auto-select most important task if none is selected and tasks are available
    if (!activeTaskId && tasks && tasks.length > 0 && onSelectTask) {
      const sortedByPriority = [...tasks].sort((a, b) => {
        if (b.importance !== a.importance) {
          return b.importance - a.importance;
        }
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      });
      onSelectTask(sortedByPriority[0].id);
      toast.success(`Starting focus session for: ${sortedByPriority[0].name}`);
      return; // Will trigger useEffect to show start editor
    }

    if (!isRunning && phase === 'focus' && activeTask) {
      // Show start editor before starting focus
      setShowStartEditor(true);
    } else if (!isRunning && activeTask) {
      // Starting/resuming timer - track session start
      setCurrentSessionStartTime(new Date());
      setCurrentSessionStartSeconds(seconds);
      setSessionStartProgress(activeTask.progressGridFilled);
      setSessionStartSpentMinutes(activeTask.spentMinutes);
      setSessionStartPhase(phase); // Track which phase we're starting
      setIsRunning(true);
      onRunningChange?.(true);
    } else if (isRunning && activeTask) {
      // Pausing - show end editor to record progress
      setIsRunning(false);
      onRunningChange?.(false);
      setShowEndEditor(true);
    }
  };

  const handleStartEditorSave = (filled: number) => {
    setSessionStartProgress(filled);
    setSessionStartSpentMinutes(activeTask?.spentMinutes || 0);
    setCurrentSessionStartTime(new Date());
    if (timerMode === 'stopwatch') {
      setStopwatchSeconds(0);
    }
    setCurrentSessionStartSeconds(seconds);
    setSessionStartPhase(phase); // Track which phase we're starting
    setIsRunning(true);
    onRunningChange?.(true);
  };

  const handleEndEditorSave = (filled: number) => {
    const sessionSaved = saveSession(filled);
    
    // Preserve start time until the naming/short-session decision has been finalized.
    
    // Handle pending actions
    if (pendingAction === 'skip') {
      if (phase === 'focus') {
        setPhase('break');
        setSeconds(BREAK_DURATION);
        setBreakBonus(0);
      } else {
        setPhase('focus');
        setSeconds(FOCUS_DURATION);
        setBreakBonus(0);
      }
      setPendingAction(null);
    } else if (pendingAction === 'reset') {
      setSeconds(phase === 'focus' ? FOCUS_DURATION : BREAK_DURATION + breakBonus);
      setStopwatchSeconds(0);
      setPendingAction(null);
    }
  };

  const handlePhaseComplete = (filled: number) => {
    saveSession(filled);
    
    // Increment focus session counter if completing focus phase
    if (phase === 'focus') {
      const newCount = completedFocusSessions + 1;
      setCompletedFocusSessions(newCount);
      localStorage.setItem('completedFocusSessions', newCount.toString());
    }
    
    const nextPhase = phase === 'focus' ? 'break' : 'focus';
    setPhase(nextPhase);
    
    // Determine break duration
    if (nextPhase === 'break') {
      const shouldBeLongBreak = completedFocusSessions % longBreakInterval === 0 && completedFocusSessions > 0;
      setSeconds(shouldBeLongBreak ? LONG_BREAK_DURATION : BREAK_DURATION);
    } else {
      setSeconds(FOCUS_DURATION);
    }
    
    setBreakBonus(0);
    setCustomBreakDuration(null);
  };

  const handleRewind = () => {
    // Restore timer
    setSeconds(currentSessionStartSeconds);
    if (timerMode === 'stopwatch') setStopwatchSeconds(0);
    
    // Restore task progress and time
    if (activeTask && onUpdateTask) {
      onUpdateTask({
        ...activeTask,
        spentMinutes: sessionStartSpentMinutes,
        progressGridFilled: sessionStartProgress
      });
    }
    
    setShowRewindOption(false);
    setPendingSessionData(null);
    setCurrentSessionStartTime(null);
  };

  const handleContinueWithoutRewind = () => {
    // Save the session even though it's <2 minutes, using the stored duration
    if (pendingSessionData && activeTask) {
      saveSession(pendingSessionData.endProgress, pendingSessionData.duration, true);
    }
    setShowRewindOption(false);
    setPendingSessionData(null);
    // Keep the start timestamp until Save Session.
  };

  const handleReset = () => {
    if (currentSessionStartTime && activeTask) {
      setIsRunning(false); onRunningChange?.(false); setPendingAction('reset'); setShowEndEditor(true); return;
    }
    if (timerMode === 'stopwatch') {
      setIsRunning(false);
      onRunningChange?.(false);
      setStopwatchSeconds(0);
      setCurrentSessionStartTime(null);
      return;
    }

    if (isRunning && activeTask) {
      // If running, show end editor to save session
      setIsRunning(false);
      onRunningChange?.(false);
      setPendingAction('reset');
      setShowEndEditor(true);
      return;
    }
    
    setIsRunning(false);
    onRunningChange?.(false);
    setSeconds(phase === 'focus' ? FOCUS_DURATION : BREAK_DURATION + breakBonus);
    setCurrentSessionStartTime(null);
  };

  const handleSkip = () => {
    if (isRunning && activeTask) {
      // If running, show end editor to save session first
      setIsRunning(false);
      onRunningChange?.(false);
      setPendingAction('skip');
      setShowEndEditor(true);
      return;
    }
    
    // Skip to next phase
    if (phase === 'focus') {
      setPhase('break');
      const shouldBeLongBreak = completedFocusSessions % longBreakInterval === 0 && completedFocusSessions > 0;
      setSeconds(shouldBeLongBreak ? LONG_BREAK_DURATION : BREAK_DURATION);
      setBreakBonus(0);
      setCustomBreakDuration(null);
    } else {
      setPhase('focus');
      setSeconds(FOCUS_DURATION);
      setBreakBonus(0);
      setCustomBreakDuration(null);
    }
    setCurrentSessionStartTime(null);
  };

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins.toString().padStart(2, '0')}:${remainingSecs.toString().padStart(2, '0')}`;
  };

  const handleSaveSettings = () => {
    setFocusDuration(tempFocusDuration);
    setBreakDuration(tempBreakDuration);
    setTimerMode(tempTimerMode);
    localStorage.setItem('focusDuration', tempFocusDuration.toString());
    localStorage.setItem('breakDuration', tempBreakDuration.toString());
    
    // Reset timer to new duration if not running
    if (!isRunning) {
      if (tempTimerMode === 'stopwatch') {
        setStopwatchSeconds(0);
      } else {
        setSeconds(phase === 'focus' ? tempFocusDuration * 60 : tempBreakDuration * 60);
      }
    }
    
    setShowSettings(false);
  };

  return (
    <>
      {activeTask && (
        <>
          <ProgressGridEditor
            task={activeTask}
            open={showStartEditor}
            onClose={() => setShowStartEditor(false)}
            onSave={(filled, filledIndices, updatedSubtasks) => {
              // Update task's progressGridFilled when starting
              if (onUpdateTask && activeTask) {
                onUpdateTask({ ...activeTask, progressGridFilled: filled, subtasks: updatedSubtasks ?? activeTask.subtasks });
              }
              handleStartEditorSave(filled);
              setShowStartEditor(false);
            }}
            title="Session Starting"
            description="Mark your current progress before starting the focus session."
          />
          <ProgressGridEditor
            task={activeTask}
            open={showEndEditor}
            onClose={() => {
              // Cancel/X must still save the session to history with current progress
              const filled = activeTask?.progressGridFilled ?? 0;
              if (seconds === 0) {
                handlePhaseComplete(filled);
              } else {
                handleEndEditorSave(filled);
              }
              setShowEndEditor(false);
            }}
            onSave={(filled, filledIndices, updatedSubtasks) => {
              // Update task's progressGridFilled when ending session - synced with task
              if (onUpdateTask && activeTask) {
                onUpdateTask({ ...activeTask, progressGridFilled: filled, subtasks: updatedSubtasks ?? activeTask.subtasks });
              }
              if (seconds === 0) {
                handlePhaseComplete(filled);
              } else {
                handleEndEditorSave(filled);
              }
              setShowEndEditor(false);
            }}
            title="Session Complete"
            description="Update your progress to reflect what you achieved in this session."
          />
        </>
      )}

      {/* Settings Dialog */}
      <Dialog open={showSettings} onOpenChange={setShowSettings}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Timer Settings</DialogTitle>
            <DialogDescription>
              Customize your focus and break durations
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Timer Mode</Label>
              <div className="flex gap-2">
                <Button
                  variant={tempTimerMode === 'countdown' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTempTimerMode('countdown')}
                >
                  ⏳ Countdown
                </Button>
                <Button
                  variant={tempTimerMode === 'stopwatch' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setTempTimerMode('stopwatch')}
                >
                  ⏱️ Stopwatch
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                {tempTimerMode === 'countdown' ? 'Pomodoro-style with session limits' : 'No time limit, counts elapsed time'}
              </p>
            </div>
            {tempTimerMode === 'countdown' && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="focus-duration">Focus Duration (minutes)</Label>
                  <Input
                    id="focus-duration"
                    type="number"
                    min="1"
                    max="120"
                    value={tempFocusDuration}
                    onChange={(e) => setTempFocusDuration(parseInt(e.target.value) || DEFAULT_FOCUS_DURATION)}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="break-duration">Break Duration (minutes)</Label>
                  <Input
                    id="break-duration"
                    type="number"
                    min="1"
                    max="60"
                    value={tempBreakDuration}
                    onChange={(e) => setTempBreakDuration(parseInt(e.target.value) || DEFAULT_BREAK_DURATION)}
                  />
                </div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setTempFocusDuration(focusDuration);
              setTempBreakDuration(breakDuration);
              setShowSettings(false);
            }}>
              Cancel
            </Button>
            <Button onClick={handleSaveSettings} className="bg-gradient-primary">
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Session Name Dialog */}
      <Dialog open={showSessionNameDialog} onOpenChange={(open) => {
        if (!open) finishSessionSave(true);
      }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Name This Session</DialogTitle>
            <DialogDescription>
              Enter a name for this session (or leave blank). Closing this dialog will save the session without a name.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Input
              value={sessionNameInput}
              onChange={(e) => setSessionNameInput(e.target.value)}
              placeholder="Session name (optional)"
              onKeyDown={(e) => { if (e.key === 'Enter') finishSessionSave(true); }}
              autoFocus
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowDiscardConfirm(true)}>
              Discard
            </Button>
            <Button onClick={() => finishSessionSave(true)} className="bg-gradient-primary">
              Save Session
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Discard Confirmation */}
      <AlertDialog open={showDiscardConfirm} onOpenChange={setShowDiscardConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard this session?</AlertDialogTitle>
            <AlertDialogDescription>
              This will discard the session time and reset the timer to your configured focus duration. The session will be moved to Recently Deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                finishSessionSave(false);
                // Reset the pomodoro card display to original configured focus duration
                const settings = localStorage.getItem('appSettings');
                let configuredFocus = focusDuration;
                if (settings) {
                  try {
                    configuredFocus = JSON.parse(settings).focusDuration || focusDuration;
                  } catch {}
                }
                setPhase('focus');
                setSeconds(configuredFocus * 60);
                setStopwatchSeconds(0);
                setBreakBonus(0);
                setCustomBreakDuration(null);
                setShowDiscardConfirm(false);
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Need more time? (auto-end) */}
      <AlertDialog open={showNeedMoreTime} onOpenChange={setShowNeedMoreTime}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Do you need more time?</AlertDialogTitle>
            <AlertDialogDescription>
              The estimated time for "{activeTask?.name}" has elapsed. Add more minutes or finish the task.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="py-2">
            <Label htmlFor="extraMinutes" className="text-sm">Extra minutes</Label>
            <Input
              id="extraMinutes"
              type="number"
              min={1}
              value={extraMinutesInput}
              onChange={(e) => setExtraMinutesInput(parseInt(e.target.value) || 0)}
              className="mt-1"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogAction
              onClick={() => {
                if (activeTask && onUpdateTask && extraMinutesInput > 0) {
                  onUpdateTask({ ...activeTask, estimatedMinutes: activeTask.estimatedMinutes + extraMinutesInput });
                }
                setShowNeedMoreTime(false);
                setIsRunning(true);
                onRunningChange?.(true);
              }}
            >
              Add minutes
            </AlertDialogAction>
            <AlertDialogAction
              onClick={() => {
                setShowNeedMoreTime(false);
                if (activeTask) {
                  fireConfetti();
                  onTaskComplete?.(activeTask.id);
                  setBreakBonus(300);
                }
              }}
            >
              Finish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Short-session permanent-delete confirmation */}
      <AlertDialog open={showRewindOption} onOpenChange={setShowRewindOption}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this session?</AlertDialogTitle>
            <AlertDialogDescription>
              This session was less than 2 minutes. Confirming will <strong>permanently delete</strong> it — it will be moved to Recently Deleted Sessions and the task progress will be rewound. Choose Save session to retain this time in History.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              handleContinueWithoutRewind();
            }}>Save session</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                // Delete: send to deletedSessions and rewind task (same as existing discard logic)
                if (activeTask && pendingSessionData) {
                  const discardedSession: Session = {
                    id: Date.now().toString(),
                    taskId: target?.taskId || (target ? '' : activeTask.id),
        entityKey: target?.entityKey || `task:${activeTask.id}`,
        itemName: target?.itemName || activeTask.name,
        itemKind: target?.itemKind || 'task',
        underlyingKey: target?.underlyingKey,
        itemColor: target?.color,
        timerMode,
                    taskName: target?.taskName || activeTask.name,
                    description: 'Discarded session',
                    startedAt: currentSessionStartTime?.toISOString(),
                    dateEnded: new Date().toISOString(),
                    duration: pendingSessionData.duration,
                    progressGridStart: sessionStartProgress,
                    progressGridEnd: pendingSessionData.endProgress,
                    progressGridSize: activeTask.progressGridSize,
                    phase: timerMode === 'stopwatch' ? 'focus' : sessionStartPhase,
                    deletedAt: new Date().toISOString(),
                  };
                  const deletedSessions = JSON.parse(localStorage.getItem('deletedSessions') || '[]');
                  localStorage.setItem('deletedSessions', JSON.stringify([...deletedSessions, discardedSession]));
                  if (onUpdateTask) {
                    onUpdateTask({
                      ...activeTask,
                      spentMinutes: sessionStartSpentMinutes,
                      progressGridFilled: sessionStartProgress,
                    });
                  }
                }
                if (timerMode === 'stopwatch') setStopwatchSeconds(0);
                setShowRewindOption(false);
                setPendingSessionData(null);
                setCurrentSessionStartTime(null);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      
      <div className="flex flex-col items-center gap-8">
      <div className="text-center">
        <ScreenAwakeToggle running={isRunning} remember />
        <div className="flex items-center justify-center gap-2 mb-2">
          <h2 className="text-2xl font-bold">
            {timerMode === 'stopwatch' ? '⏱️ Stopwatch' : (phase === 'focus' ? '🎯 Focus Time' : '☕ Break Time')}
          </h2>
          <Button
            variant="outline"
            size="sm"
            className="h-7 px-2 text-xs"
            onClick={() => {
              const newMode = timerMode === 'countdown' ? 'stopwatch' : 'countdown';
              setTimerMode(newMode);
              if (!isRunning) {
                if (newMode === 'stopwatch') {
                  setStopwatchSeconds(0);
                } else {
                  setSeconds(phase === 'focus' ? FOCUS_DURATION : BREAK_DURATION);
                }
              }
            }}
          >
            {timerMode === 'countdown' ? '⏱️' : '⏳'}
          </Button>
        </div>
        {activeTask && (phase === 'focus' || timerMode === 'stopwatch') && (
          <p className="text-lg font-medium mt-2">{activeTask.name}</p>
        )}
      </div>

      <div className="flex items-center gap-8">
        {/* Task Progress Ring */}
        {activeTask && phase === 'focus' && timerMode === 'countdown' && (
          <div className="relative">
            <ProgressRing progress={taskProgress} size={180} strokeWidth={10} />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center">
                <div className="text-2xl font-bold bg-gradient-primary bg-clip-text text-transparent">
                  {Math.round(taskProgress)}%
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  Task
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Main Timer Ring (countdown only) / Stopwatch display */}
        {timerMode === 'stopwatch' ? (
          <div className="text-center">
            <div className="text-7xl font-bold bg-gradient-primary bg-clip-text text-transparent tabular-nums">
              {formatTime(stopwatchSeconds)}
            </div>
            <div className="text-sm text-muted-foreground mt-2">
              Elapsed time
            </div>
          </div>
        ) : (
          <div className="relative">
            <ProgressRing progress={progress} />
            <div className="absolute inset-0 flex items-center justify-center">
              <div className="text-center">
                <div className="text-6xl font-bold bg-gradient-primary bg-clip-text text-transparent">
                  {formatTime(seconds)}
                </div>
                <div className="text-sm text-muted-foreground mt-2">
                  {phase === 'focus' ? 'Stay focused!' : 'Take a break!'}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="flex gap-4 flex-wrap justify-center relative z-50">
        {phase === 'break' && (
          <BreakDurationMenu
            onSelectDuration={(minutes) => {
              setCustomBreakDuration(minutes);
              setSeconds(minutes * 60);
              setBreakBonus(0);
            }}
          />
        )}
        <Button
          size="lg"
          onClick={handleStart}
          className="bg-gradient-primary hover:opacity-90 transition-opacity shadow-glow relative z-50"
        >
          {isRunning ? (
            <>
              <Pause className="mr-2 h-5 w-5" />
              Pause
            </>
          ) : (
            <>
              <Play className="mr-2 h-5 w-5" />
              Start
            </>
          )}
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={handleReset}
          className="relative z-50 bg-card"
        >
          <RotateCcw className="mr-2 h-5 w-5" />
          Reset
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={handleSkip}
          className="relative z-50 bg-card"
        >
          <SkipForward className="mr-2 h-5 w-5" />
          {phase === 'focus' ? 'Skip to Break' : 'Skip to Focus'}
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={() => setShowSettings(true)}
          className="relative z-50 bg-card"
        >
          <Settings className="mr-2 h-5 w-5" />
          Settings
        </Button>
      </div>
    </div>
    </>
  );
};

export default Timer;
