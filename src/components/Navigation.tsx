import React, { useState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Home, Calendar, FolderOpen, History as HistoryIcon, Table, Archive, Clock, List, Briefcase, Settings, Award, Menu, ChevronDown, RefreshCw, ArrowLeft, ArrowRight } from "lucide-react";
import { toast } from "sonner";
import { useNavigate, useLocation } from "react-router-dom";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Badge } from "@/components/ui/badge";
import { SettingsDialog } from "./SettingsDialog";
import { KommenszlapfAccountButton, KommenszlapfAccountMenuItem } from "./KommenszlapfAccountDialog";
import { KommenszlapfAccountDialog } from "./KommenszlapfAccountDialog";
import { forceSync, undoLastSync, redoLastSync, getSyncBackupState } from '@/lib/kommenszlapfSync';
import { useKommenszlapfAuth } from "@/lib/kommenszlapfAuth";
import { AppSettings, DEFAULT_SETTINGS, PageConfig } from "@/types/settings";
import { nowInZone } from "@/lib/timezone";
import { Wifi, WifiOff, RefreshCw as RefreshIcon } from "lucide-react";

export function Navigation() {
  const navigate = useNavigate();
  const location = useLocation();
  const [currentTime, setCurrentTime] = useState(new Date());
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [navRows, setNavRows] = useState<1 | 2 | 'dropdown'>(1);
  const navRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const identityRef = useRef<HTMLDivElement>(null);
  const [activeTaskName, setActiveTaskName] = useState<string | null>(null);
  const [todayItems, setTodayItems] = useState<{ id: string; name: string; kind: 'task' | 'event' | 'subtask' }[]>([]);
  const [syncStatus, setSyncStatus] = useState<'syncing' | 'synced' | 'offline' | 'error'>(
    typeof navigator !== 'undefined' && navigator.onLine === false ? 'offline' : 'synced'
  );
  const [pendingChanges, setPendingChanges] = useState(0);
  const [lastSyncAt, setLastSyncAt] = useState<string | undefined>(undefined);
  const [accountOpen, setAccountOpen] = useState(false);
  const { user, profile } = useKommenszlapfAuth();

  useEffect(() => {
    const on = (e: any) => setSyncStatus(e.detail);
    const info = (e: any) => {
      setPendingChanges(e.detail?.pending ?? 0);
      setLastSyncAt(e.detail?.lastSyncAt);
    };
    const off = () => setSyncStatus('offline');
    const online = () => setSyncStatus('syncing');
    window.addEventListener('kommenszlapf-sync-status', on as any);
    window.addEventListener('kommenszlapf-sync-info', info as any);
    window.addEventListener('offline', off);
    window.addEventListener('online', online);
    return () => {
      window.removeEventListener('kommenszlapf-sync-status', on as any);
      window.removeEventListener('kommenszlapf-sync-info', info as any);
      window.removeEventListener('offline', off);
      window.removeEventListener('online', online);
    };
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setCurrentTime(nowInZone(settings));
    }, 1000);
    return () => clearInterval(interval);
  }, [settings.overrideTimezone, settings.timezone, settings.customUtcOffset]);

  // Read active task & today items from localStorage
  useEffect(() => {
    const refresh = () => {
      try {
        const id = localStorage.getItem('activeTaskId');
        const tasksRaw = localStorage.getItem('tasks');
        const tasks = tasksRaw ? JSON.parse(tasksRaw) : [];
        const safeTasks = Array.isArray(tasks) ? tasks : [];
        const active = id ? safeTasks.find((t: any) => t.id === id) : null;
        setActiveTaskName(active ? active.name : null);

        const todayStr = new Date().toISOString().split('T')[0];
        const nowMin = new Date().getHours() * 60 + new Date().getMinutes();
        const remainingTasks: { id: string; name: string; kind: 'task' | 'event' | 'subtask' }[] = [];
        const remainingSubtasks: { id: string; name: string; kind: 'task' | 'event' | 'subtask' }[] = [];
        safeTasks.forEach((t: any) => {
          if (!t.completed && t.dueDate && t.dueDate.split('T')[0] === todayStr) {
            remainingTasks.push({ id: `t-${t.id}`, name: t.name, kind: 'task' });
          }
          // Subtasks scheduled for today and not yet finished
          (t.subtasks || []).forEach((s: any) => {
            if (s.completed) return;
            if (s.dueDate !== todayStr) return;
            // If a scheduled time exists, only include if the end time hasn't passed
            if (s.scheduledTime) {
              const [h, m] = s.scheduledTime.split(':').map(Number);
              const end = h * 60 + m + (s.estimatedMinutes || 30);
              if (end <= nowMin) return;
            }
            remainingSubtasks.push({ id: `s-${s.id}`, name: `${s.title} · ${t.name}`, kind: 'subtask' });
          });
        });

        const eventsRaw = localStorage.getItem('calendarEvents');
        const events = eventsRaw ? JSON.parse(eventsRaw) : [];
        const safeEvents = Array.isArray(events) ? events : [];
        const remainingEvents = safeEvents
          .filter((e: any) => !e.deletedAt && e.date === todayStr && (() => {
            if (!e.time) return true;
            const [h, m] = e.time.split(':').map(Number);
            const end = h * 60 + m + (e.duration || 60);
            return end > nowMin;
          })())
          .map((e: any) => ({ id: `e-${e.id}`, name: e.title, kind: 'event' as const }));

        setTodayItems([...remainingTasks, ...remainingSubtasks, ...remainingEvents]);
      } catch (e) {
        // silent
      }
    };
    refresh();
    const id = setInterval(refresh, 30000);
    window.addEventListener('storage', refresh);
    window.addEventListener('activeTaskIdChange', refresh);
    window.addEventListener('appSettingsUpdated', refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('activeTaskIdChange', refresh);
      window.removeEventListener('appSettingsUpdated', refresh);
    };
  }, []);

  useEffect(() => {
    const saved = localStorage.getItem('appSettings');
    if (saved) {
      try {
        setSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(saved) });
      } catch (e) {
        console.error('Failed to load settings:', e);
      }
    }
  }, [showSettings]);

  // Measure the real labels and identity cluster, not an assumed button width.
  useEffect(() => {
    const calculateLayout = () => {
      if (settings.useDropdownNav || window.innerWidth < 768) { setNavRows('dropdown'); return; }
      const available = barRef.current?.clientWidth || window.innerWidth;
      const identity = identityRef.current?.scrollWidth || 0;
      const links = navRef.current?.scrollWidth || 0;
      setNavRows(identity + links + 24 <= available ? 1 : links <= available * 2 && identity + 160 <= available ? 2 : 'dropdown');
    };
    calculateLayout();
    const observer = new ResizeObserver(calculateLayout);
    for (const element of [barRef.current, identityRef.current, navRef.current]) if (element) observer.observe(element);
    window.addEventListener('resize', calculateLayout);
    return () => { observer.disconnect(); window.removeEventListener('resize', calculateLayout); };
  }, [settings.pages, settings.useDropdownNav, user, activeTaskName, todayItems.length]);

  const isActive = (path: string) => location.pathname === path;

  const visiblePages = settings.pages
    .filter(p => p.visible)
    .sort((a, b) => a.order - b.order);

  // Analogue clock (compact)
  const showAnalogue = Boolean((settings as any).showAnalogueClock);
  const hourAngle = ((currentTime.getHours() % 12) + currentTime.getMinutes() / 60) * 30;
  const minAngle = (currentTime.getMinutes() + currentTime.getSeconds() / 60) * 6;
  const secAngle = currentTime.getSeconds() * 6;

  const getIcon = (iconName: string, className = "h-4 w-4 mr-2") => {
    const icons: Record<string, React.ReactNode> = {
      Home: <Home className={className} />,
      FolderOpen: <FolderOpen className={className} />,
      List: <List className={className} />,
      Briefcase: <Briefcase className={className} />,
      Calendar: <Calendar className={className} />,
      Table: <Table className={className} />,
      Award: <Award className={className} />,
      HistoryIcon: <HistoryIcon className={className} />,
      Archive: <Archive className={className} />,
      Clock: <Clock className={className} />,
    };
    return icons[iconName] || <Home className={className} />;
  };

  const renderNavButtons = (pages: PageConfig[]) => (
    <>
      {pages.map((page) => (
        <Button
          key={page.id}
          variant={isActive(page.path) ? 'secondary' : 'ghost'}
          size="sm"
          onClick={() => navigate(page.path)}
          className="whitespace-nowrap"
        >
          {getIcon(page.icon)}
          {page.name}
        </Button>
      ))}
      <Button
        variant="ghost"
        size="sm"
        onClick={() => setShowSettings(true)}
      >
        <Settings className="h-4 w-4 mr-2" />
        Settings
      </Button>
      <KommenszlapfAccountButton />
    </>
  );

  return (
    <>
      <nav className="border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 sticky top-0 z-50">
        <div ref={navRef} aria-hidden="true" className="pointer-events-none invisible fixed left-0 top-0 flex w-max gap-1">
          {settings.pages.filter(p => p.visible).map(page => <span key={page.id} className="inline-flex items-center px-3 py-2 text-sm font-medium"><span className="mr-2 w-4" />{page.name}</span>)}
          <span className="px-3 py-2 text-sm font-medium">Settings</span><span className="px-3 py-2 text-sm font-medium">{user ? (profile?.username || user.email) : 'Sign in / Create account'}</span>
        </div>
        <div className="mx-auto flex w-full max-w-6xl flex-col px-3 sm:px-6">
          <div ref={barRef} className="flex min-h-14 items-center gap-2 py-2">
            <div ref={identityRef} className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5 md:flex-none md:flex-nowrap">
              <div className="relative group">
                <Button
                  variant="ghost"
                  onClick={() => navigate('/')}
                  className="mr-0 sm:mr-2 font-semibold px-1 sm:px-2"
                >
                  TaskBurst
                </Button>
                <button
                  type="button"
                  onClick={() => { (window.location as any).reload(true); }}
                  title="Refresh app"
                  aria-label="Refresh app"
                  className="absolute -right-1 top-1/2 -translate-y-1/2 p-1 rounded-full bg-muted border opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all hover:bg-accent"
                >
                  <RefreshCw className="h-3 w-3" />
                </button>
                <div className="absolute left-0 top-full mt-1 bg-popover rounded-md shadow-lg border border-border opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 min-w-[200px]">
                  <a
                    href="https://kommenszlapf.website"
                    className="block px-3 py-2 text-sm hover:bg-muted rounded-t-md transition-colors"
                  >
                    Return to kommenszlapf.website
                  </a>
                  <button
                    onClick={() => navigate('/guide')}
                    className="block w-full text-left px-3 py-2 text-sm hover:bg-muted rounded-b-md transition-colors"
                  >
                    📖 TaskBurst Guide
                  </button>
                </div>
              </div>
              <div className="px-1.5 sm:px-3 py-1 rounded-md bg-muted border flex-shrink-0">
                <div className="font-mono text-xs font-bold leading-tight text-center">
                  <div>{settings.timeFormat === '12h' ? (() => {
                    const h = currentTime.getHours();
                    const period = h >= 12 ? 'PM' : 'AM';
                    const displayH = h % 12 || 12;
                    return `${displayH}:${currentTime.getMinutes().toString().padStart(2, '0')}:${currentTime.getSeconds().toString().padStart(2, '0')} ${period}`;
                  })() : `${currentTime.getHours().toString().padStart(2, '0')}:${currentTime.getMinutes().toString().padStart(2, '0')}:${currentTime.getSeconds().toString().padStart(2, '0')}`}</div>
                  <div className="text-[10px] whitespace-nowrap">
                    {currentTime.toLocaleDateString('en-GB', { weekday: 'short' })} {currentTime.getDate().toString().padStart(2, '0')}/{(currentTime.getMonth() + 1).toString().padStart(2, '0')}/{currentTime.getFullYear()}
                  </div>
                </div>
              </div>
              {showAnalogue && (
                <svg width="32" height="32" viewBox="-16 -16 32 32" className="flex-shrink-0">
                  <circle r="15" fill="hsl(var(--muted))" stroke="hsl(var(--border))" strokeWidth="1" />
                  <line x1="0" y1="0" x2="0" y2="-8" stroke="hsl(var(--foreground))" strokeWidth="2" strokeLinecap="round" transform={`rotate(${hourAngle})`} />
                  <line x1="0" y1="0" x2="0" y2="-11" stroke="hsl(var(--foreground))" strokeWidth="1.5" strokeLinecap="round" transform={`rotate(${minAngle})`} />
                  <line x1="0" y1="0" x2="0" y2="-12" stroke="hsl(var(--destructive))" strokeWidth="1" strokeLinecap="round" transform={`rotate(${secAngle})`} />
                  <circle r="1.2" fill="hsl(var(--foreground))" />
                </svg>
              )}
              {activeTaskName && (
                <Popover>
                  <PopoverTrigger asChild>
                    <button type="button" className="cursor-pointer">
                      <Badge variant="secondary" className="max-w-[140px] truncate">▶ {activeTaskName}</Badge>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent className="w-60">
                    <div className="text-xs font-semibold mb-1">Active session</div>
                    <div className="text-sm">{activeTaskName}</div>
                  </PopoverContent>
                </Popover>
              )}
              <Popover>
                <PopoverTrigger asChild>
                  <button type="button" className="cursor-pointer">
                    <Badge variant="outline">{todayItems.length} today</Badge>
                  </button>
                </PopoverTrigger>
                <PopoverContent className="w-64">
                  <div className="text-xs font-semibold mb-2">Remaining today</div>
                  {todayItems.length === 0 ? (
                    <div className="text-xs text-muted-foreground">All caught up.</div>
                  ) : (
                    <ul className="space-y-1 max-h-64 overflow-y-auto">
                      {todayItems.map(it => (
                        <li key={it.id}>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-auto w-full justify-start px-2 py-1 text-left"
                            onClick={() => navigate(it.kind === 'event' ? '/calendar' : '/')}
                          >
                            <span className="text-xs text-muted-foreground mr-1">{it.kind === 'task' ? '📋' : it.kind === 'subtask' ? '📝' : '📅'}</span>
                            <span className="truncate">{it.name}</span>
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </PopoverContent>
              </Popover>
              {user ? (
                <button
                  type="button"
                  onClick={() => { void forceSync(); }}
                  title={
                    syncStatus === 'offline'
                      ? `Offline — ${pendingChanges} change(s) queued. Click to retry.`
                      : syncStatus === 'syncing'
                        ? 'Syncing…'
                        : syncStatus === 'error'
                          ? `Sync failed — ${pendingChanges} change(s) queued. Click to retry.`
                          : `Synced${lastSyncAt ? ` at ${new Date(lastSyncAt).toLocaleTimeString()}` : ''}. Click to sync now.`
                  }
                >
                  <Badge
                    variant="outline"
                    className={`text-[10px] gap-1 cursor-pointer hover:bg-accent ${
                      syncStatus === 'offline' || syncStatus === 'error'
                        ? 'border-destructive text-destructive'
                        : syncStatus === 'syncing'
                          ? 'text-muted-foreground'
                          : 'text-success'
                    }`}
                  >
                    {syncStatus === 'offline' || syncStatus === 'error'
                      ? <WifiOff className="h-3 w-3" />
                      : syncStatus === 'syncing'
                        ? <RefreshIcon className="h-3 w-3 animate-spin" />
                        : <Wifi className="h-3 w-3" />}
                    {syncStatus === 'offline'
                      ? 'Offline'
                      : syncStatus === 'syncing'
                        ? 'Syncing'
                        : syncStatus === 'error'
                          ? 'Retry'
                          : 'Synced'}
                    {pendingChanges > 0 && syncStatus !== 'syncing' && ` (${pendingChanges})`}
                  </Badge>
                </button>
              ) : (
                <Badge variant="outline" className="text-[10px] gap-1 text-muted-foreground" title="Sign in to sync">
                  <WifiOff className="h-3 w-3" /> Signed out
                </Badge>
              )}
              {user && (
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    title="Undo the most recent sync changes"
                    onClick={() => {
                      if (!undoLastSync()) toast.info('No sync backup available to undo.');
                      else toast.success('Reverted to the state before the last sync.');
                    }}
                  >
                    <ArrowLeft className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    title="Return to the latest synced state"
                    onClick={() => {
                      if (!redoLastSync()) toast.info('Already on the latest synced state.');
                      else toast.success('Restored the latest synced state.');
                    }}
                  >
                    <ArrowRight className="h-3 w-3" />
                  </Button>
                </div>
              )}
            </div>

            {/* Single row navigation - only show when navRows is 1 (fits) */}
            {navRows === 1 && (
              <div className="hidden min-w-0 md:flex md:gap-1">
                {renderNavButtons(visiblePages)}
              </div>
            )}

            {/* Dropdown navigation - only show when explicitly dropdown mode */}
            {navRows === 'dropdown' && (
              <div className="hidden md:flex ml-auto">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" size="sm" className="gap-2">
                      <Menu className="h-4 w-4" />
                      Navigation
                      <ChevronDown className="h-3 w-3" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48 max-h-[80vh] overflow-y-auto">
                    <DropdownMenuLabel>Pages</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {visiblePages.map((page) => (
                      <DropdownMenuItem 
                        key={page.id} 
                        onClick={() => navigate(page.path)}
                        className={isActive(page.path) ? 'bg-muted' : ''}
                      >
                        {getIcon(page.icon)}
                        {page.name}
                      </DropdownMenuItem>
                    ))}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={() => setShowSettings(true)}>
                      <Settings className="h-4 w-4 mr-2" />
                      Settings
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setAccountOpen(true); }}>
                      <span className="mr-2">👤</span>
                      {user ? (profile?.username ?? user.email) : 'Sign in / Create account'}
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            )}

            {/* Mobile Navigation */}
            <div className="ml-auto shrink-0 md:hidden">
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="sm" aria-label="Navigation">
                    <Menu className="h-5 w-5" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 bg-background max-h-[80vh] overflow-y-auto">
                  <DropdownMenuLabel>Navigation</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {visiblePages.map((page) => (
                    <DropdownMenuItem key={page.id} onClick={() => navigate(page.path)}>
                      {getIcon(page.icon)}
                      {page.name}
                    </DropdownMenuItem>
                  ))}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => setShowSettings(true)}>
                    <Settings className="h-4 w-4 mr-2" />
                    Settings
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={(e) => { e.preventDefault(); setAccountOpen(true); }}>
                    <span className="mr-2">👤</span>
                    {user ? (profile?.username ?? user.email) : 'Sign in / Create account'}
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>

          {/* Two row navigation - second row (when items don't fit in one row) */}
          {navRows === 2 && (
            <div className="hidden md:flex min-w-0 gap-1 pb-2 flex-wrap justify-start">
              {renderNavButtons(visiblePages)}
            </div>
          )}
        </div>
      </nav>
      
      <SettingsDialog open={showSettings} onClose={() => setShowSettings(false)} />
      <KommenszlapfAccountDialog open={accountOpen} onOpenChange={setAccountOpen} />
    </>
  );
}