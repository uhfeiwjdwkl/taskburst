import { DescriptionIndicator } from '@/components/DescriptionIndicator';
import { ResultPart, emptyResultPart, resolveResultPart, resultNotes } from '@/lib/resultParts';
import { useState, useEffect } from 'react';
import { Task, TaskResultPart } from '@/types/task';
import { Project, ProjectResultPart } from '@/types/project';
import { Assessment } from '@/types/assessment';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { ResultCellDialog } from '@/components/ResultCellDialog';
import { ResultPartsEditor } from '@/components/ResultPartsEditor';
import TaskDetailsViewDialog from '@/components/TaskDetailsViewDialog';
import TaskDetailsDialog from '@/components/TaskDetailsDialog';
import { AddAssessmentDialog } from '@/components/AddAssessmentDialog';
import { AssessmentDetailsDialog } from '@/components/AssessmentDetailsDialog';
import { Settings2, Plus, Minus, Eye, EyeOff, Edit2, Check, X, Calendar } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { toast } from 'sonner';
import { getTerms, matchesTerm, termLabel } from '@/lib/terms';
import { WeightGroupDialog } from '@/components/WeightGroupDialog';
import { calculateGroupScore, getScorableItems, getWeightGroups, WeightGroup } from '@/lib/weightGroups';
import { ChevronDown, ChevronRight, Scale, Flag } from 'lucide-react';

type ResultItem = {
  id: string;
  type: 'task' | 'project';
  name: string;
  shortName?: string;
  category: string;
  subcategory?: string;
  date?: string;
  termId?: string;
  flagged?: boolean;
  result: {
    notes?: string;
    flagged?: boolean;
    totalScore: number | null;
    totalMaxScore: number;
    totalMode?: 'marks' | 'average';
    parts: (TaskResultPart | ProjectResultPart)[];
  };
  originalTask?: Task;
  originalProject?: Project;
};

// Column names storage key
const COLUMN_NAMES_KEY = 'resultsColumnNames';
const GROUP_BY_KEY = 'resultsGroupBy';
const TERM_FILTER_KEY = 'resultsTermFilter';

const slugify = (value: string) => `group-${value.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}`;

export default function Results() {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [archivedTasks, setArchivedTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [archivedProjects, setArchivedProjects] = useState<Project[]>([]);
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [assessmentViewMode, setAssessmentViewMode] = useState<'grid' | 'list'>('grid');
  const [showCompletedAssessments, setShowCompletedAssessments] = useState(true);
  const [groupBy, setGroupBy] = useState<'none' | 'category' | 'subcategory' | 'term' | 'weightGroup'>(() => {
    const saved = localStorage.getItem(GROUP_BY_KEY);
    if (saved === 'category' || saved === 'subcategory' || saved === 'none' || saved === 'term' || saved === 'weightGroup') return saved;
    return 'none';
  });
  const [terms, setTerms] = useState(() => getTerms());
  const [termFilter, setTermFilter] = useState<string>(() => localStorage.getItem(TERM_FILTER_KEY) || 'all');
  const [weightGroups, setWeightGroups] = useState<WeightGroup[]>([]);
  const [weightGroupsOpen, setWeightGroupsOpen] = useState(true);
  const [hiddenGroupsOpen, setHiddenGroupsOpen] = useState(false);
  const [weightGroupView, setWeightGroupView] = useState<'grid' | 'list'>('grid');
  const [activeWeightGroupId, setActiveWeightGroupId] = useState<string | null>(null);
  const [weightDialogOpen, setWeightDialogOpen] = useState(false);
  const [editingCell, setEditingCell] = useState<{
    itemId: string;
    itemType: 'task' | 'project';
    partIndex: number;
  } | null>(null);
  const [partsEditorOpen, setPartsEditorOpen] = useState(false);
  const [editingPartsItem, setEditingPartsItem] = useState<ResultItem | null>(null);
  const [defaultPartCount, setDefaultPartCount] = useState(1);
  
  // Task details dialogs
  const [viewingTask, setViewingTask] = useState<Task | null>(null);
  const [detailsDialogOpen, setDetailsDialogOpen] = useState(false);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  // Assessment dialogs
  const [addAssessmentOpen, setAddAssessmentOpen] = useState(false);
  const [selectedAssessment, setSelectedAssessment] = useState<Assessment | null>(null);
  const [assessmentDetailsOpen, setAssessmentDetailsOpen] = useState(false);

  // Column name editing
  const [columnNames, setColumnNames] = useState<Record<number, string>>({});
  const [editingColumnIndex, setEditingColumnIndex] = useState<number | null>(null);
  const [editingColumnName, setEditingColumnName] = useState('');
  const [editingTotalColumn, setEditingTotalColumn] = useState(false);
  const [totalColumnName, setTotalColumnName] = useState('Total');

  useEffect(() => {
    loadData();
    // Load column names
    const savedColumnNames = localStorage.getItem(COLUMN_NAMES_KEY);
    if (savedColumnNames) {
      const parsed = JSON.parse(savedColumnNames);
      setColumnNames(parsed.columns || {});
      setTotalColumnName(parsed.totalColumn || 'Total');
    }
  }, []);

  useEffect(() => {
    localStorage.setItem(GROUP_BY_KEY, groupBy);
  }, [groupBy]);

  useEffect(() => {
    localStorage.setItem(TERM_FILTER_KEY, termFilter);
  }, [termFilter]);

  useEffect(() => {
    const refresh = () => {
      setWeightGroups(getWeightGroups());
      setTerms(getTerms());
    };
    refresh();
    window.addEventListener('weightGroupsUpdated', refresh);
    window.addEventListener('appSettingsUpdated', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('weightGroupsUpdated', refresh);
      window.removeEventListener('appSettingsUpdated', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  const loadData = () => {
    const safeParse = (key: string): any[] => {
      const raw = localStorage.getItem(key);
      if (!raw) return [];
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [];
      } catch { return []; }
    };
    
    setTasks(safeParse('tasks'));
    setArchivedTasks(safeParse('archivedTasks'));
    setProjects(safeParse('projects'));
    setArchivedProjects(safeParse('archivedProjects'));
    setAssessments(safeParse('assessments').filter((a: Assessment) => !a.deletedAt));
  };

  const saveColumnNames = (cols: Record<number, string>, total: string) => {
    localStorage.setItem(COLUMN_NAMES_KEY, JSON.stringify({ columns: cols, totalColumn: total }));
  };

  const getResultItems = (): ResultItem[] => {
    const items: ResultItem[] = [];
    
    const allTasks = [...tasks, ...archivedTasks];
    allTasks.forEach(task => {
      if (task.showInResults && !task.hiddenInResults) {
        const result = task.result || {
          totalScore: null,
          totalMaxScore: 100,
          totalMode: 'marks' as const,
          parts: Array.from({ length: defaultPartCount }, (_, i) => ({
            name: '',
            score: null,
            maxScore: null,
            notes: ''
          }))
        };
        items.push({
          id: task.id,
          type: 'task',
          name: task.name,
          shortName: task.resultShortName,
          category: task.category || 'Uncategorized',
          subcategory: task.subcategory,
          date: task.dueDate,
          flagged: task.flagged,
          result,
          originalTask: task
        });
      }
    });

    const allProjects = [...projects, ...archivedProjects];
    allProjects.forEach(project => {
      if (project.showInResults) {
        const result = project.result || {
          totalScore: null,
          totalMaxScore: 100,
          totalMode: 'marks' as const,
          parts: Array.from({ length: defaultPartCount }, (_, i) => ({
            name: '',
            score: null,
            maxScore: null,
            notes: ''
          }))
        };
        items.push({
          id: project.id,
          type: 'project',
          name: project.title,
          shortName: project.resultShortName,
          category: 'Projects',
          date: (project as any).dueDateTime,
          result,
          originalProject: project
        });
      }
    });

    // Include unlinked assessments (those without linkedTaskId) as result items
    assessments.forEach(a => {
      if (!a.linkedTaskId && a.showInResults !== false) {
        items.push({
          id: a.id,
          type: 'task', // treat as task for table rendering
          name: a.name,
          shortName: a.resultShortName,
          category: a.category || 'Uncategorized',
          date: a.dueDate,
          termId: a.termId,
          result: {
            totalScore: a.result.totalScore,
            totalMaxScore: a.result.totalMaxScore,
            totalMode: a.result.totalMode || 'marks',
            parts: a.result.parts,
            notes: a.result.notes,
            flagged: a.result.flagged,
          },
        });
      }
    });

    return items.map(item => ({ ...item, result: { ...item.result, parts: item.result.parts.map(resolveResultPart) } }));
  };

  const resultItems = getResultItems()
    .filter(item => item.termId ? (termFilter === 'all' || item.termId === termFilter) : matchesTerm(item.date, termFilter, terms))
    .sort((a, b) => (a.shortName || a.name).localeCompare(b.shortName || b.name));
  const maxParts = Math.max(defaultPartCount, ...resultItems.map(item => item.result.parts.length));

  const getGroupedItems = () => {
    const sortGroups = (grouped: Record<string, ResultItem[]>) =>
      Object.keys(grouped)
        .sort((a, b) => a.localeCompare(b))
        .reduce((acc, key) => {
          acc[key] = grouped[key];
          return acc;
        }, {} as Record<string, ResultItem[]>);

    if (groupBy === 'subcategory') {
      // Group by category then subcategory
      const grouped: Record<string, ResultItem[]> = {};
      resultItems.forEach(item => {
        const key = item.subcategory 
          ? `${item.category} › ${item.subcategory}`
          : item.category;
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(item);
      });
      return sortGroups(grouped);
    } else if (groupBy === 'category') {
      const grouped = resultItems.reduce((acc, item) => {
        const key = item.category;
        if (!acc[key]) acc[key] = [];
        acc[key].push(item);
        return acc;
      }, {} as Record<string, ResultItem[]>);
      return sortGroups(grouped);
    } else if (groupBy === 'term') {
      const grouped: Record<string, ResultItem[]> = {};
      resultItems.forEach(item => {
        const key = terms.find(t => t.id === item.termId)?.name || termLabel(item.date, terms);
        if (!grouped[key]) grouped[key] = [];
        grouped[key].push(item);
      });
      return sortGroups(grouped);
    } else if (groupBy === 'weightGroup') {
      const grouped: Record<string, ResultItem[]> = {};
      const assigned = new Set<string>();
      weightGroups
        .filter(g => !g.hidden)
        .forEach(g => {
          const members = resultItems.filter(item => g.items.some(i => i.itemId === item.id));
          if (members.length > 0) {
            grouped[g.name] = members;
            members.forEach(m => assigned.add(m.id));
          }
        });
      const rest = resultItems.filter(item => !assigned.has(item.id));
      if (rest.length > 0) grouped['Ungrouped'] = rest;
      return sortGroups(grouped);
    }
    return { 'All Results': resultItems };
  };

  const groupedItems = getGroupedItems();

  const calculatePercentage = (score: number | null, maxScore: number | null): string => {
    if (score === null || !maxScore || maxScore <= 0) return '-';
    return ((score / maxScore) * 100).toFixed(2) + '%';
  };

  const calculateTotalScore = (item: ResultItem): { score: number | null; maxScore: number; percentage: string; displayValue: string } => {
    const mode = item.result.totalMode || 'marks';
    // A whole-task score overrides any part sums/averages.
    if (item.result.totalScore !== null && item.result.totalScore !== undefined && item.result.totalMaxScore > 0) {
      const s = item.result.totalScore, m = item.result.totalMaxScore;
      return { score: s, maxScore: m, percentage: ((s / m) * 100).toFixed(2) + '%', displayValue: `${s}/${m}` };
    }
    const parts = item.result.parts.map(resolveResultPart);
    const scoredParts = parts.filter(p => p.score !== null && (p.maxScore ?? 0) > 0);
    
    if (scoredParts.length === 0) return { score: null, maxScore: item.result.totalMaxScore, percentage: '-', displayValue: '-' };
    
    if (mode === 'average') {
      const totalWeight = scoredParts.reduce((sum, p) => sum + (p.weight ?? 1), 0);
      const weightedAvg = scoredParts.reduce((sum, p) => sum + ((p.score || 0) / Number(p.maxScore)) * 100 * (p.weight ?? 1), 0) / totalWeight;
      return { score: null, maxScore: 100, percentage: weightedAvg.toFixed(2) + '%', displayValue: weightedAvg.toFixed(2) + '%' };
    } else {
      const totalScore = scoredParts.reduce((sum, p) => sum + (p.score || 0), 0);
      const totalMax = scoredParts.reduce((sum, p) => sum + (p.maxScore ?? 0), 0);
      return { score: totalScore, maxScore: totalMax, percentage: ((totalScore / totalMax) * 100).toFixed(2) + '%', displayValue: `${totalScore}/${totalMax}` };
    }
  };

  const calculateCategoryTotal = (items: ResultItem[]): { score: number | null; maxScore: number; percentage: string } => {
    const validItems = items.filter(item => {
      const total = calculateTotalScore(item);
      return total.score !== null || total.percentage !== '-';
    });
    
    if (validItems.length === 0) return { score: null, maxScore: 0, percentage: '-' };
    
    const percentages = validItems.map(item => {
      const total = calculateTotalScore(item);
      return parseFloat(total.percentage.replace('%', '')) || 0;
    });
    
    const avgPercentage = percentages.reduce((sum, p) => sum + p, 0) / percentages.length;
    return { score: null, maxScore: 100, percentage: avgPercentage.toFixed(2) + '%' };
  };

  const calculateGlobalAverage = (): { percentage: string; categories: { name: string; percentage: string }[] } => {
    const categories: { name: string; percentage: string }[] = [];
    
    Object.entries(groupedItems).forEach(([groupName, items]) => {
      const total = calculateCategoryTotal(items);
      if (total.percentage !== '-') {
        categories.push({ name: groupName, percentage: total.percentage });
      }
    });
    
    if (categories.length === 0) return { percentage: '-', categories: [] };
    
    const avgPercentage = categories.reduce((sum, c) => sum + parseFloat(c.percentage.replace('%', '')), 0) / categories.length;
    return { percentage: avgPercentage.toFixed(2) + '%', categories };
  };

  const globalAvg = calculateGlobalAverage();

  const handleCellClick = (itemId: string, itemType: 'task' | 'project', partIndex: number) => {
    setEditingCell({ itemId, itemType, partIndex });
  };

  const handleViewTask = (item: ResultItem) => {
    if (item.type === 'task' && item.originalTask) {
      setViewingTask(item.originalTask);
      setDetailsDialogOpen(true);
    } else {
      const assessment = assessments.find(a => a.id === item.id);
      if (assessment) { setSelectedAssessment(assessment); setAssessmentDetailsOpen(true); }
    }
  };

  const handleEditTask = (taskId: string) => {
    const task = [...tasks, ...archivedTasks].find(t => t.id === taskId);
    if (task) {
      setViewingTask(task);
      setDetailsDialogOpen(false);
      setEditDialogOpen(true);
    }
  };

  const handleUpdateTask = (updatedTask: Task) => {
    const newTasks = tasks.map(t => t.id === updatedTask.id ? updatedTask : t);
    setTasks(newTasks);
    localStorage.setItem('tasks', JSON.stringify(newTasks));
    
    const newArchivedTasks = archivedTasks.map(t => t.id === updatedTask.id ? updatedTask : t);
    setArchivedTasks(newArchivedTasks);
    localStorage.setItem('archivedTasks', JSON.stringify(newArchivedTasks));
    
    toast.success('Task updated');
  };

  const handleCellSave = (score: number | null, maxScore: number | null, notes: string, fullPart: ResultPart) => {
    if (!editingCell) return;

    const { itemId, itemType, partIndex } = editingCell;
    const assessment = assessments.find(a => a.id === itemId);
    if (assessment) {
      const parts = [...assessment.result.parts];
      while (parts.length <= partIndex) parts.push(emptyResultPart());
      parts[partIndex] = resolveResultPart(fullPart);
      handleSaveAssessment({ ...assessment, result: { ...assessment.result, parts } });
      setEditingCell(null);
      return;
    }


    if (itemType === 'task') {
      const updateTasks = (taskList: Task[]) => taskList.map(task => {
        if (task.id === itemId) {
          const result = task.result || {
            totalScore: null,
            totalMaxScore: 100,
            totalMode: 'marks' as const,
            parts: Array.from({ length: defaultPartCount }, (_, i) => ({
              name: '',
            score: null,
            maxScore: null,
              notes: ''
            }))
          };
          result.parts = [...result.parts];
          while (result.parts.length <= partIndex) result.parts.push(emptyResultPart());
          result.parts[partIndex] = resolveResultPart(fullPart);
          return { ...task, result };
        }
        return task;
      });

      const newTasks = updateTasks(tasks);
      const newArchivedTasks = updateTasks(archivedTasks);
      setTasks(newTasks);
      setArchivedTasks(newArchivedTasks);
      localStorage.setItem('tasks', JSON.stringify(newTasks));
      localStorage.setItem('archivedTasks', JSON.stringify(newArchivedTasks));
    } else {
      const updateProjects = (projectList: Project[]) => projectList.map(project => {
        if (project.id === itemId) {
          const result = project.result || {
            totalScore: null,
            totalMaxScore: 100,
            totalMode: 'marks' as const,
            parts: Array.from({ length: defaultPartCount }, (_, i) => ({
              name: '',
            score: null,
            maxScore: null,
              notes: ''
            }))
          };
          result.parts = [...result.parts];
          while (result.parts.length <= partIndex) result.parts.push(emptyResultPart());
          result.parts[partIndex] = resolveResultPart(fullPart);
          return { ...project, result };
        }
        return project;
      });

      const newProjects = updateProjects(projects);
      const newArchivedProjects = updateProjects(archivedProjects);
      setProjects(newProjects);
      setArchivedProjects(newArchivedProjects);
      localStorage.setItem('projects', JSON.stringify(newProjects));
      localStorage.setItem('archivedProjects', JSON.stringify(newArchivedProjects));
    }

    setEditingCell(null);
  };

  const handleEditParts = (item: ResultItem) => {
    setEditingPartsItem(item);
    setPartsEditorOpen(true);
  };

  const handleToggleTotalMode = (item: ResultItem) => {
    const newMode: 'marks' | 'average' = item.result.totalMode === 'average' ? 'marks' : 'average';
    
    // Check if this is an unlinked assessment
    const matchingAssessment = assessments.find(a => a.id === item.id && !a.linkedTaskId);
    if (matchingAssessment) {
      const updated = assessments.map(a => a.id === item.id ? { ...a, result: { ...a.result, totalMode: newMode } } : a);
      setAssessments(updated);
      const raw = localStorage.getItem('assessments');
      const allAssessments = raw ? (Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : []) : [];
      const allUpdated = allAssessments.map((a: Assessment) => a.id === item.id ? { ...a, result: { ...a.result, totalMode: newMode } } : a);
      localStorage.setItem('assessments', JSON.stringify(allUpdated));
      return;
    }

    if (item.type === 'task') {
      const updateTasks = (taskList: Task[]): Task[] => taskList.map(task => {
        if (task.id === item.id) {
          const result = task.result || {
            totalScore: null,
            totalMaxScore: 100,
            parts: []
          };
          return { ...task, result: { ...result, totalMode: newMode } };
        }
        return task;
      });

      const newTasks = updateTasks(tasks);
      const newArchivedTasks = updateTasks(archivedTasks);
      setTasks(newTasks);
      setArchivedTasks(newArchivedTasks);
      localStorage.setItem('tasks', JSON.stringify(newTasks));
      localStorage.setItem('archivedTasks', JSON.stringify(newArchivedTasks));
    } else {
      const updateProjects = (projectList: Project[]) => projectList.map(project => {
        if (project.id === item.id) {
          const result = project.result || {
            totalScore: null,
            totalMaxScore: 100,
            parts: []
          };
          return { ...project, result: { ...result, totalMode: newMode } };
        }
        return project;
      });

      const newProjects = updateProjects(projects);
      const newArchivedProjects = updateProjects(archivedProjects);
      setProjects(newProjects);
      setArchivedProjects(newArchivedProjects);
      localStorage.setItem('projects', JSON.stringify(newProjects));
      localStorage.setItem('archivedProjects', JSON.stringify(newArchivedProjects));
    }
  };

  const handlePartsSave = (parts: (TaskResultPart | ProjectResultPart)[]) => {
    if (!editingPartsItem) return;

    const { id, type } = editingPartsItem;
    const assessment = assessments.find(a => a.id === id);
    if (assessment) {
      handleSaveAssessment({ ...assessment, result: { ...assessment.result, parts: parts.map(resolveResultPart) } });
      setPartsEditorOpen(false); setEditingPartsItem(null); return;
    }

    if (type === 'task') {
      const updateTasks = (taskList: Task[]) => taskList.map(task => {
        if (task.id === id) {
          const result = task.result || { totalScore: null, totalMaxScore: 100, parts: [] };
          return { ...task, result: { ...result, parts } };
        }
        return task;
      });

      const newTasks = updateTasks(tasks);
      const newArchivedTasks = updateTasks(archivedTasks);
      setTasks(newTasks);
      setArchivedTasks(newArchivedTasks);
      localStorage.setItem('tasks', JSON.stringify(newTasks));
      localStorage.setItem('archivedTasks', JSON.stringify(newArchivedTasks));
    } else {
      const updateProjects = (projectList: Project[]) => projectList.map(project => {
        if (project.id === id) {
          const result = project.result || { totalScore: null, totalMaxScore: 100, parts: [] };
          return { ...project, result: { ...result, parts } };
        }
        return project;
      });

      const newProjects = updateProjects(projects);
      const newArchivedProjects = updateProjects(archivedProjects);
      setProjects(newProjects);
      setArchivedProjects(newArchivedProjects);
      localStorage.setItem('projects', JSON.stringify(newProjects));
      localStorage.setItem('archivedProjects', JSON.stringify(newArchivedProjects));
    }

    setPartsEditorOpen(false);
    setEditingPartsItem(null);
  };

  const getCurrentCellData = () => {
    if (!editingCell) return null;
    const item = resultItems.find(i => i.id === editingCell.itemId);
    if (!item) return null;
    const part = item.result.parts[editingCell.partIndex];
    return part || emptyResultPart();
  };

  const getPartColumnName = (index: number): string => {
    if (columnNames[index]) return columnNames[index];
    const itemWithPart = resultItems.find(item => item.result.parts[index]?.name);
    return itemWithPart?.result.parts[index]?.name || `Part ${index + 1}`;
  };

  const handleSaveColumnName = (index: number, name: string) => {
    const newColumnNames = { ...columnNames, [index]: name };
    setColumnNames(newColumnNames);
    saveColumnNames(newColumnNames, totalColumnName);
    setEditingColumnIndex(null);
    toast.success('Column renamed');
  };

  const handleSaveTotalColumn = (name: string) => {
    setTotalColumnName(name);
    saveColumnNames(columnNames, name);
    setEditingTotalColumn(false);
    toast.success('Total column renamed');
  };

  const handleAddAssessment = (newAssessment: Omit<Assessment, 'id' | 'createdAt'>) => {
    const assessment: Assessment = {
      ...newAssessment,
      id: Date.now().toString(),
      createdAt: new Date().toISOString(),
    };
    const updated = [...JSON.parse(localStorage.getItem('assessments') || '[]'), assessment];
    setAssessments(updated);
    localStorage.setItem('assessments', JSON.stringify(updated));
    toast.success('Assessment added!');
  };

  const handleSaveAssessment = (updated: Assessment) => {
    const stored: Assessment[] = JSON.parse(localStorage.getItem('assessments') || '[]');
    const newList = stored.map(a => a.id === updated.id ? updated : a);
    setAssessments(newList.filter(a => !a.deletedAt));
    localStorage.setItem('assessments', JSON.stringify(newList));
    toast.success('Assessment updated!');
  };

  const handleDeleteAssessment = (id: string) => {
    const assessment = assessments.find(a => a.id === id);
    if (assessment) {
      const deleted = { ...assessment, deletedAt: new Date().toISOString() };
      const raw = localStorage.getItem('assessments');
      const allAssessments = raw ? (Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : []) : [];
      const updated = allAssessments.map((a: Assessment) => a.id === id ? deleted : a);
      localStorage.setItem('assessments', JSON.stringify(updated));
      setAssessments(assessments.filter(a => a.id !== id));
      toast.success('Assessment deleted');
    }
    setAssessmentDetailsOpen(false);
  };

  const handleToggleAssessmentComplete = (id: string) => {
    const updated = assessments.map(a => a.id === id ? { ...a, completed: !a.completed } : a);
    setAssessments(updated);
    const raw = localStorage.getItem('assessments');
    const allAssessments = raw ? (Array.isArray(JSON.parse(raw)) ? JSON.parse(raw) : []) : [];
    const allUpdated = allAssessments.map((a: Assessment) => a.id === id ? { ...a, completed: !a.completed } : a);
    localStorage.setItem('assessments', JSON.stringify(allUpdated));
    toast.success('Assessment updated');
  };

  const handleHideTaskInResults = (taskId: string) => {
    const updateTasks = (taskList: Task[]) => taskList.map(task =>
      task.id === taskId ? { ...task, hiddenInResults: !task.hiddenInResults } : task
    );
    const newTasks = updateTasks(tasks);
    const newArchivedTasks = updateTasks(archivedTasks);
    setTasks(newTasks);
    setArchivedTasks(newArchivedTasks);
    localStorage.setItem('tasks', JSON.stringify(newTasks));
    localStorage.setItem('archivedTasks', JSON.stringify(newArchivedTasks));
    toast.success('Task visibility updated');
  };

  return (
    <div className="container mx-auto p-4 max-w-7xl">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-6 gap-4">
        <h1 className="text-2xl font-bold">Results</h1>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">Default parts:</span>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setDefaultPartCount(Math.max(1, defaultPartCount - 1))}
            >
              <Minus className="h-4 w-4" />
            </Button>
            <span className="w-8 text-center">{defaultPartCount}</span>
            <Button
              variant="outline"
              size="icon"
              onClick={() => setDefaultPartCount(Math.min(10, defaultPartCount + 1))}
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
          <Select value={termFilter} onValueChange={setTermFilter}>
            <SelectTrigger className="w-44">
              <SelectValue placeholder="All time" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All time</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              {terms.map(t => (
                <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={groupBy} onValueChange={(v) => setGroupBy(v as typeof groupBy)}>
            <SelectTrigger className="w-40">
              <SelectValue placeholder="Group by" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No grouping</SelectItem>
              <SelectItem value="category">By Category</SelectItem>
              <SelectItem value="subcategory">By Subcategory</SelectItem>
              <SelectItem value="term">By Semester / Year</SelectItem>
              <SelectItem value="weightGroup">By Weight Group</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Global Average Summary */}
      {resultItems.length > 0 && (
        <Card className="mb-6 p-4">
          <h2 className="text-lg font-semibold mb-3">Global Summary</h2>
          <div className="flex flex-wrap gap-4 items-center">
            <div className="text-center p-3 bg-gradient-primary text-primary-foreground rounded-lg">
              <div className="text-2xl font-bold">{globalAvg.percentage}</div>
              <div className="text-xs opacity-80">Overall Average</div>
            </div>
            {globalAvg.categories.map((cat) => (
              <button
                key={cat.name}
                type="button"
                title={`Jump to ${cat.name}`}
                onClick={() => document.getElementById(slugify(cat.name))?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                className="text-center p-3 bg-muted rounded-lg hover:bg-accent transition-colors"
              >
                <div className="text-lg font-bold">{cat.percentage}</div>
                <div className="text-xs text-muted-foreground">{cat.name}</div>
              </button>
            ))}
          </div>
        </Card>
      )}

      {resultItems.length === 0 ? (
        <Card className="p-8 text-center">
          <p className="text-muted-foreground">
            No results to display. Enable "Show in Results" on tasks or projects to see them here.
          </p>
        </Card>
      ) : (
        Object.entries(groupedItems).map(([groupName, items]) => {
          const categoryTotal = calculateCategoryTotal(items);
          // Per-group max parts: only show as many columns as the maximum
          // parts found in any single item within this specific group.
          const groupMaxParts = Math.max(
            1,
            ...items.map(it => it.result.parts.length)
          );
          return (
            <Card key={groupName} id={slugify(groupName)} className="mb-6 overflow-hidden scroll-mt-20">
              {groupBy !== 'none' && (
                <div className="bg-muted px-4 py-2 font-semibold border-b flex items-center justify-between">
                  <span>{groupName}</span>
                  <Badge variant="secondary" className="text-sm">
                    Avg: {categoryTotal.percentage}
                  </Badge>
                </div>
              )}
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="min-w-[200px]">Name</TableHead>
                      <TableHead className="text-center min-w-[120px]">
                        {editingTotalColumn ? (
                          <div className="flex items-center gap-1 justify-center">
                            <Input
                              value={totalColumnName}
                              onChange={(e) => setTotalColumnName(e.target.value)}
                              className="h-6 w-20 text-xs"
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') handleSaveTotalColumn(totalColumnName);
                                if (e.key === 'Escape') setEditingTotalColumn(false);
                              }}
                              autoFocus
                            />
                            <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => handleSaveTotalColumn(totalColumnName)}>
                              <Check className="h-3 w-3" />
                            </Button>
                            <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => setEditingTotalColumn(false)}>
                              <X className="h-3 w-3" />
                            </Button>
                          </div>
                        ) : (
                          <div 
                            className="flex items-center gap-1 justify-center cursor-pointer hover:text-primary"
                            onClick={() => setEditingTotalColumn(true)}
                          >
                            {totalColumnName}
                            <Edit2 className="h-3 w-3 opacity-50" />
                          </div>
                        )}
                      </TableHead>
                      {Array.from({ length: groupMaxParts }, (_, i) => (
                        <TableHead key={i} className="text-center min-w-[120px]">
                          {editingColumnIndex === i ? (
                            <div className="flex items-center gap-1 justify-center">
                              <Input
                                value={editingColumnName}
                                onChange={(e) => setEditingColumnName(e.target.value)}
                                className="h-6 w-20 text-xs"
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') handleSaveColumnName(i, editingColumnName);
                                  if (e.key === 'Escape') setEditingColumnIndex(null);
                                }}
                                autoFocus
                              />
                              <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => handleSaveColumnName(i, editingColumnName)}>
                                <Check className="h-3 w-3" />
                              </Button>
                              <Button size="sm" variant="ghost" className="h-5 w-5 p-0" onClick={() => setEditingColumnIndex(null)}>
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          ) : (
                            <div 
                              className="flex items-center gap-1 justify-center cursor-pointer hover:text-primary"
                              onClick={() => { setEditingColumnIndex(i); setEditingColumnName(getPartColumnName(i)); }}
                            >
                              {getPartColumnName(i)}
                              <Edit2 className="h-3 w-3 opacity-50" />
                            </div>
                          )}
                        </TableHead>
                      ))}
                      <TableHead className="w-20"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {items.map((item) => {
                      const total = calculateTotalScore(item);
                      return (
                        <TableRow key={item.id} className={item.flagged || item.result.flagged ? 'outline outline-1 outline-destructive' : ''}>
                          <TableCell className="font-medium">
                            <div 
                              className="cursor-pointer hover:text-primary transition-colors"
                              onClick={() => handleViewTask(item)}
                            >
                              <span>{(item.flagged || item.result.flagged) && <Flag aria-label="Flagged result" className="inline mr-1 h-3 w-3 text-destructive fill-current" />}{item.shortName || item.name}</span>
                              {item.shortName && (
                                <span className="text-xs text-muted-foreground block">
                                  {item.name}
                                </span>
                              )}
                              {item.subcategory && (
                                <span className="text-xs text-muted-foreground block">
                                  {item.category} › {item.subcategory}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          <TableCell 
                            className="text-center cursor-pointer hover:bg-muted/50"
                            onClick={() => handleToggleTotalMode(item)}
                            title="Click to toggle between marks and average mode"
                          >
                            <div className="text-sm font-medium">
                              {total.displayValue}
                              <Badge variant="outline" className="ml-1 text-xs">
                                {item.result.totalMode === 'average' ? 'Avg' : 'Sum'}
                              </Badge>
                            </div>
                            {item.result.totalMode !== 'average' && (
                              <div className="text-xs text-muted-foreground">
                                {total.percentage}
                              </div>
                            )}
                          </TableCell>
                          {Array.from({ length: groupMaxParts }, (_, i) => {
                            const part = item.result.parts[i];
                            return (
                              <TableCell
                                key={i}
                                className="text-center cursor-pointer hover:bg-muted/50 transition-colors"
                                onClick={() => handleCellClick(item.id, item.type, i)}
                              >
                                {part ? (
                                  <div>
                                    <div className="text-sm font-medium">
                                      {part.score !== null ? `${Number(part.score.toFixed(2))}/${part.maxScore ?? '—'}` : '-'}{part.subparts?.length ? <span aria-label="Has subparts" className="ml-1">…</span> : null}{part.flagged && <Flag className="inline ml-1 h-3 w-3 text-destructive fill-current" />}
                                    </div>
                                    <div className="text-xs text-muted-foreground">
                                      {calculatePercentage(part.score, part.maxScore)}
                                    </div>
                                    {(part.weight ?? 1) !== 1 && (
                                      <div className="text-xs text-primary/70 font-medium">
                                        ×{part.weight}
                                      </div>
                                    )}
                                    <div className="text-xs text-muted-foreground truncate max-w-[100px]">
                                      {part.name}
                                    </div>
                                  </div>
                                ) : (
                                  <span className="text-muted-foreground">-</span>
                                )}
                              </TableCell>
                            );
                          })}
                          <TableCell>
                            <div className="flex gap-1">
                              {item.type === 'task' && item.originalTask && (
                                <>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleViewTask(item)}
                                    title="View details"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => handleHideTaskInResults(item.id)}
                                    title="Hide from results (scores retained)"
                                  >
                                    <EyeOff className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleEditParts(item)}
                                title="Edit parts"
                              >
                                <Settings2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </Card>
          );
        })
      )}

      {/* Weighting Groups Section */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <button
            type="button"
            className="flex items-center gap-2 text-xl font-bold"
            onClick={() => setWeightGroupsOpen(!weightGroupsOpen)}
          >
            {weightGroupsOpen ? <ChevronDown className="h-5 w-5" /> : <ChevronRight className="h-5 w-5" />}
            <Scale className="h-5 w-5" /> Weighting Groups
          </button>
          <div className="flex items-center gap-2">
            <Button variant={weightGroupView === 'grid' ? 'default' : 'outline'} size="sm" onClick={() => setWeightGroupView('grid')}>Grid</Button>
            <Button variant={weightGroupView === 'list' ? 'default' : 'outline'} size="sm" onClick={() => setWeightGroupView('list')}>List</Button>
            <Button size="sm" className="bg-gradient-primary" onClick={() => { setActiveWeightGroupId(null); setWeightDialogOpen(true); }}>
              <Plus className="h-4 w-4 mr-1" /> Manage
            </Button>
          </div>
        </div>

        {weightGroupsOpen && (() => {
          const scorables = getScorableItems();
          const visible = weightGroups.filter(g => !g.hidden).sort((a, b) => a.name.localeCompare(b.name));
          const hidden = weightGroups.filter(g => g.hidden).sort((a, b) => a.name.localeCompare(b.name));

          const renderCard = (g: WeightGroup) => {
            const score = calculateGroupScore(g, scorables);
            return (
              <Card
                key={g.id}
                className="p-4 cursor-pointer hover:shadow-lg transition-shadow"
                onClick={() => { setActiveWeightGroupId(g.id); setWeightDialogOpen(true); }}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold truncate">{g.name}</h3>
                  <Badge variant="outline" className="text-xs shrink-0">{g.items.length} items</Badge>
                </div>
                <div className="text-2xl font-bold text-center mt-2">{score.display}</div>
                <div className="text-center text-xs text-muted-foreground">total weight {score.totalWeight}%</div>
              </Card>
            );
          };

          return (
            <>
              {visible.length === 0 ? (
                <Card className="p-6 text-center text-muted-foreground">
                  No weighting groups yet. Use the Weights button in a task or assessment to create one.
                </Card>
              ) : weightGroupView === 'grid' ? (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{visible.map(renderCard)}</div>
              ) : (
                <div className="space-y-2">
                  {visible.map(g => {
                    const score = calculateGroupScore(g, scorables);
                    return (
                      <Card
                        key={g.id}
                        className="p-3 flex items-center gap-3 cursor-pointer hover:shadow-md transition-shadow"
                        onClick={() => { setActiveWeightGroupId(g.id); setWeightDialogOpen(true); }}
                      >
                        <span className="flex-1 min-w-0 font-medium text-sm truncate">{g.name}</span>
                        <Badge variant="outline" className="text-xs">{g.items.length} items</Badge>
                        <span className="font-bold text-sm">{score.display}</span>
                      </Card>
                    );
                  })}
                </div>
              )}

              {hidden.length > 0 && (
                <div className="mt-4">
                  <button
                    type="button"
                    className="flex items-center gap-2 text-sm font-semibold text-muted-foreground"
                    onClick={() => setHiddenGroupsOpen(!hiddenGroupsOpen)}
                  >
                    {hiddenGroupsOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                    Hidden groups ({hidden.length})
                  </button>
                  {hiddenGroupsOpen && (
                    <div className="mt-2 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 opacity-70">
                      {hidden.map(renderCard)}
                    </div>
                  )}
                </div>
              )}
            </>
          );
        })()}
      </div>

      {/* Assessments Section */}
      <div className="mt-8">
        <div className="flex items-center justify-between mb-4 flex-wrap gap-2">
          <h2 className="text-xl font-bold">Assessments</h2>
          <div className="flex items-center gap-2">
            <Button
              variant={assessmentViewMode === 'grid' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setAssessmentViewMode('grid')}
            >
              Grid
            </Button>
            <Button
              variant={assessmentViewMode === 'list' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setAssessmentViewMode('list')}
            >
              List
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowCompletedAssessments(!showCompletedAssessments)}
            >
              {showCompletedAssessments ? 'Hide Done' : 'Show Done'}
            </Button>
            <Button onClick={() => setAddAssessmentOpen(true)} className="bg-gradient-primary" size="sm">
              <Plus className="h-4 w-4 mr-1" /> Add
            </Button>
          </div>
        </div>
        {(() => {
          const filtered = assessments
            .filter(a => (showCompletedAssessments || !a.completed) && (a.termId ? (termFilter === 'all' || a.termId === termFilter) : matchesTerm(a.dueDate, termFilter, terms)))
            .sort((a, b) => (a.resultShortName || a.name).localeCompare(b.resultShortName || b.name));
          if (filtered.length === 0) return (
            <Card className="p-6 text-center text-muted-foreground">No assessments to display.</Card>
          );
          
          if (assessmentViewMode === 'list') {
            return (
              <div className="space-y-2">
                {filtered.map(a => {
                  const scored = a.result.parts.map(resolveResultPart).filter(p => p.score !== null && (p.maxScore ?? 0) > 0);
                  const totalScore = scored.reduce((s, p) => s + (p.score || 0), 0);
                  const totalMax = scored.reduce((s, p) => s + (p.maxScore ?? 0), 0);
                  const mode = a.result.totalMode || 'marks';
                  const pct = mode === 'average' && scored.length > 0
                    ? (() => { const tw = scored.reduce((s, p) => s + (p.weight ?? 1), 0); return (scored.reduce((s, p) => s + ((p.score || 0) / Number(p.maxScore)) * 100 * (p.weight ?? 1), 0) / tw).toFixed(1); })()
                    : totalMax > 0 ? ((totalScore / totalMax) * 100).toFixed(1) : '-';
                  const displayTotal = mode === 'average' && scored.length > 0 ? `${pct}% avg` : scored.length > 0 ? `${totalScore}/${totalMax}` : '—';
                  const daysUntil = a.dueDate ? Math.ceil((new Date(a.dueDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;
                  const getDueBadgeClass = () => {
                    if (a.completed) return 'bg-green-500/20 text-green-700 dark:text-green-300 border-green-500/30';
                    if (daysUntil === null) return '';
                    if (daysUntil < 0) return 'bg-destructive/20 text-destructive border-destructive/30';
                    if (daysUntil <= 3) return 'bg-yellow-500/20 text-yellow-700 dark:text-yellow-300 border-yellow-500/30';
                    return '';
                  };
                  return (
                    <Card key={a.id} className={`relative p-3 cursor-pointer hover:shadow-md transition-shadow flex items-center gap-3 ${a.completed ? 'opacity-60' : ''}`} onClick={() => {
                      if (a.linkedTaskId) {
                        const task = [...tasks, ...archivedTasks].find(t => t.id === a.linkedTaskId);
                        if (task) { setViewingTask(task); setDetailsDialogOpen(true); return; }
                      }
                      setSelectedAssessment(a); setAssessmentDetailsOpen(true);
                    }}>
                      {a.result?.flagged && (
                        <Flag className="absolute top-1 right-1 h-3 w-3 fill-current text-destructive" />
                      )}
                      <div className="flex-1 min-w-0">
                        <span className="font-medium text-sm">{a.name}</span>
                        <span className="text-xs text-muted-foreground ml-2">{a.assessmentType}</span>
                      </div>
                      <span className="font-bold text-sm">{displayTotal}{mode !== 'average' && scored.length > 0 ? ` (${pct}%)` : ''}</span>
                      <Badge className={`text-xs ${getDueBadgeClass()}`} variant="outline">
                        {a.completed ? '✓' : daysUntil !== null ? (daysUntil < 0 ? `${Math.abs(daysUntil)}d late` : `${daysUntil}d`) : '—'}
                      </Badge>
                      <Button variant="ghost" size="sm" className="h-7 px-2" onClick={(e) => {
                        e.stopPropagation();
                        handleToggleAssessmentComplete(a.id);
                      }}>
                        {a.completed ? <X className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                      </Button>
                    </Card>
                  );
                })}
              </div>
            );
          }
          
          return (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtered.map(a => {
                const scored = a.result.parts.map(resolveResultPart).filter(p => p.score !== null && (p.maxScore ?? 0) > 0);
                const totalScore = scored.reduce((s, p) => s + (p.score || 0), 0);
                const totalMax = scored.reduce((s, p) => s + (p.maxScore ?? 0), 0);
                const mode = a.result.totalMode || 'marks';
                const pct = mode === 'average' && scored.length > 0
                  ? (() => { const tw = scored.reduce((s, p) => s + (p.weight ?? 1), 0); return (scored.reduce((s, p) => s + ((p.score || 0) / Number(p.maxScore)) * 100 * (p.weight ?? 1), 0) / tw).toFixed(1); })()
                  : totalMax > 0 ? ((totalScore / totalMax) * 100).toFixed(1) : '-';
                const displayTotal = mode === 'average' && scored.length > 0 ? `${pct}% avg` : scored.length > 0 ? `${totalScore}/${totalMax}` : '—';
                const daysUntil = a.dueDate ? Math.ceil((new Date(a.dueDate).getTime() - Date.now()) / (1000 * 60 * 60 * 24)) : null;
                const getDueBadgeClass = () => {
                  if (a.completed) return 'bg-green-500/20 text-green-700 dark:text-green-300 border-green-500/30';
                  if (daysUntil === null) return '';
                  if (daysUntil < 0) return 'bg-destructive/20 text-destructive border-destructive/30';
                  if (daysUntil === 0) return 'bg-orange-500/20 text-orange-700 dark:text-orange-300 border-orange-500/30';
                  if (daysUntil <= 3) return 'bg-yellow-500/20 text-yellow-700 dark:text-yellow-300 border-yellow-500/30';
                  if (daysUntil <= 7) return 'bg-blue-500/20 text-blue-700 dark:text-blue-300 border-blue-500/30';
                  return '';
                };
                return (
                  <Card key={a.id} className={`relative p-4 cursor-pointer hover:shadow-lg transition-shadow ${a.completed ? 'opacity-60' : ''}`} onClick={() => {
                    if (a.linkedTaskId) {
                      const task = [...tasks, ...archivedTasks].find(t => t.id === a.linkedTaskId);
                      if (task) { setViewingTask(task); setDetailsDialogOpen(true); return; }
                    }
                    setSelectedAssessment(a); setAssessmentDetailsOpen(true);
                  }}>
                    {a.result?.flagged && (
                      <Flag className="absolute top-1.5 right-1.5 h-3.5 w-3.5 fill-current text-destructive" />
                    )}
                    <div className="flex items-start justify-between mb-2">
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold truncate">{a.name} <DescriptionIndicator text={a.description}/></h3>
                        <p className="text-xs text-muted-foreground">{a.assessmentType} • {a.category || 'Uncategorized'}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        <Badge className={`text-xs shrink-0 ${getDueBadgeClass()}`} variant="outline">
                          {a.completed ? '✓ Done' : daysUntil !== null ? (daysUntil < 0 ? `${Math.abs(daysUntil)}d overdue` : daysUntil === 0 ? 'Today!' : `${daysUntil}d left`) : 'No date'}
                        </Badge>
                        <Button variant="ghost" size="sm" className="h-6 w-6 p-0" onClick={(e) => {
                          e.stopPropagation();
                          handleToggleAssessmentComplete(a.id);
                        }}>
                          {a.completed ? <X className="h-3 w-3" /> : <Check className="h-3 w-3" />}
                        </Button>
                      </div>
                    </div>
                    {a.linkedTaskId && (
                      <p className="text-xs text-muted-foreground mb-1">📋 Linked to task</p>
                    )}
                    <div className="text-2xl font-bold text-center mt-2">
                      {displayTotal}
                    </div>
                    {scored.length > 0 && mode !== 'average' && <div className="text-center text-sm text-muted-foreground">{pct}%</div>}
                    <Badge variant="outline" className="mt-1 text-xs mx-auto block w-fit">{mode === 'average' ? 'Avg' : 'Sum'}</Badge>
                    {a.dueDate && (
                      <div className="text-center text-xs text-muted-foreground mt-1">
                        <Calendar className="h-3 w-3 inline mr-1" />
                        {new Date(a.dueDate).toLocaleDateString('en-GB')}
                      </div>
                    )}
                  </Card>
                );
              })}
            </div>
          );
        })()}
      </div>

      <details className="mt-8 border-t pt-4"><summary className="cursor-pointer text-lg font-semibold">Notes by subject</summary>
        {Object.entries([...getResultItems(), ...assessments.filter(a => a.linkedTaskId).map(a => ({ id: a.id, category: a.category || 'Uncategorized', name: a.name, result: a.result }))].reduce((groups, item) => {
          const notes = [...(item.result.notes?.trim() ? [{ label: 'General', note: item.result.notes }] : []), ...resultNotes(item.result.parts)];
          if (notes.length) (groups[item.category] ||= []).push(...notes.map(n => ({ ...n, item: item.name })));
          return groups;
        }, {} as Record<string, {label: string; note: string; item: string}[]>)).sort(([a],[b]) => a.localeCompare(b)).map(([subject, notes]) => <details key={subject} className="mt-3"><summary className="cursor-pointer font-medium">{subject} ({notes.length})</summary><ul className="ml-4 space-y-3 py-2">{notes.map((note,index) => <li key={index}><div className="text-sm font-medium">{note.item} · {note.label}</div><p className="whitespace-pre-wrap text-sm text-muted-foreground">{note.note}</p></li>)}</ul></details>)}
      </details>
      <ResultCellDialog
        open={editingCell !== null}
        onClose={() => setEditingCell(null)}
        onSave={handleCellSave}
        initialData={getCurrentCellData()}
      />

      <ResultPartsEditor
        open={partsEditorOpen}
        onClose={() => { setPartsEditorOpen(false); setEditingPartsItem(null); }}
        onSave={handlePartsSave}
        parts={editingPartsItem?.result.parts || []}
        itemName={editingPartsItem?.name || ''}
      />

      <TaskDetailsViewDialog
        task={viewingTask}
        open={detailsDialogOpen}
        onClose={() => setDetailsDialogOpen(false)}
        onUpdateTask={handleUpdateTask}
        onEdit={handleEditTask}
      />

      <TaskDetailsDialog
        task={viewingTask}
        open={editDialogOpen}
        onClose={() => setEditDialogOpen(false)}
        onSave={handleUpdateTask}
      />

      <AddAssessmentDialog
        open={addAssessmentOpen}
        onClose={() => setAddAssessmentOpen(false)}
        onAdd={handleAddAssessment}
      />

      <AssessmentDetailsDialog
        assessment={selectedAssessment}
        open={assessmentDetailsOpen}
        onClose={() => { setAssessmentDetailsOpen(false); setSelectedAssessment(null); }}
        onSave={handleSaveAssessment}
        onDelete={handleDeleteAssessment}
        onViewLinkedTask={(taskId) => {
          const task = [...tasks, ...archivedTasks].find(t => t.id === taskId);
          if (task) { setViewingTask(task); setDetailsDialogOpen(true); setAssessmentDetailsOpen(false); }
        }}
      />

      <WeightGroupDialog
        open={weightDialogOpen}
        onClose={() => { setWeightDialogOpen(false); setActiveWeightGroupId(null); setWeightGroups(getWeightGroups()); }}
        groupId={activeWeightGroupId ?? undefined}
        onOpenItem={(id, type) => {
          if (type === 'task') {
            const task = [...tasks, ...archivedTasks].find(t => t.id === id);
            if (task) { setWeightDialogOpen(false); setViewingTask(task); setDetailsDialogOpen(true); }
            return;
          }
          const assessment = assessments.find(a => a.id === id);
          if (assessment) { setWeightDialogOpen(false); setSelectedAssessment(assessment); setAssessmentDetailsOpen(true); }
        }}
      />
    </div>
  );
}
