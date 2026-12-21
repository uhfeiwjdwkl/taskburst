import { NotificationSettings } from './NotificationSettings';
import { DEFAULT_DUE_BANDS } from '@/lib/dueBands';
import { useState, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { 
  AppSettings, 
  DEFAULT_SETTINGS, 
  PageConfig, 
  DEFAULT_PAGES,
  TIMEZONE_PRESETS,
  COLOR_THEMES,
  SUBTASK_TEXT_SIZES,
  PROGRESS_GRID_ICONS,
  PRESET_COLORS,
  DateFormat,
  TimeFormat,
  SubtaskTextSize,
} from '@/types/settings';
import { toast } from 'sonner';
import { Download, Upload, GripVertical, Eye, EyeOff, X } from 'lucide-react';
import { DragDropContext, Droppable, Draggable, DropResult } from '@hello-pangea/dnd';
import { ProgressGridBox } from './ProgressGridShape';
import { ColorPickerGrid } from './ColorPickerGrid';
import { IconGrid } from './IconGrid';
import { hashPin } from '@/lib/pin';
import { verifyPin } from '@/lib/pin';
import { clearAllAppData } from '@/lib/exportImport';
import { applyColorThemeToDocument } from '@/lib/theme';
import { useKommenszlapfAuth } from '@/lib/kommenszlapfAuth';
import { wipeAllCloudData } from '@/lib/kommenszlapfSync';
import { supabase } from '@/integrations/supabase/client';
import { useNavigate } from 'react-router-dom';
import { Database } from 'lucide-react';
import { readArray } from '@/lib/safeStore';

interface SettingsDialogProps {
  open: boolean;
  onClose: () => void;
}

export const SettingsDialog = ({ open, onClose }: SettingsDialogProps) => {
  const navigate = useNavigate();
  const { user } = useKommenszlapfAuth();
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [newPin, setNewPin] = useState('');
  const [newSymbol, setNewSymbol] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [wipeOpen, setWipeOpen] = useState(false);
  const [wipePin1, setWipePin1] = useState('');
  const [wipePin2, setWipePin2] = useState('');
  const [wipePwd1, setWipePwd1] = useState('');
  const [wipePwd2, setWipePwd2] = useState('');
  const [wipeBusy, setWipeBusy] = useState(false);

  const handleDeleteAllData = async () => {
    setWipeBusy(true);
    try {
      if (settings.pinProtection && settings.pinHash) {
        if (!wipePin1 || wipePin1 !== wipePin2) {
          toast.error('Enter your PIN twice and ensure they match');
          return;
        }
        const ok = await verifyPin(wipePin1, settings.pinHash);
        if (!ok) { toast.error('Incorrect PIN'); return; }
      }
      if (user?.email) {
        if (!wipePwd1 || wipePwd1 !== wipePwd2) {
          toast.error('Enter your account password twice and ensure they match');
          return;
        }
        const { error } = await supabase.auth.signInWithPassword({
          email: user.email, password: wipePwd1,
        });
        if (error) { toast.error('Account password incorrect'); return; }
        const ok = await wipeAllCloudData(user.id);
        if (!ok) {
          toast.error('Could not wipe cloud data. Aborted — local data left intact.');
          return;
        }
      }
      clearAllAppData();
      toast.success('All data deleted');
      setWipeOpen(false); setWipePin1(''); setWipePin2(''); setWipePwd1(''); setWipePwd2('');
      onClose();
      setTimeout(() => window.location.reload(), 400);
    } finally { setWipeBusy(false); }
  };

  useEffect(() => {
    const saved = localStorage.getItem('appSettings');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Merge with defaults to ensure all pages exist
        const savedPages = Array.isArray(parsed.pages) ? parsed.pages : [];
        const mergedPages = DEFAULT_PAGES.map(defaultPage => {
          const savedPage = savedPages.find((p: PageConfig) => p.id === defaultPage.id);
          return savedPage || defaultPage;
        });
        setSettings({ ...DEFAULT_SETTINGS, ...parsed, pages: mergedPages });
      } catch (e) {
        console.error('Failed to load settings:', e);
      }
    }
  }, [open]);

  useEffect(() => {
    // Apply dark mode
    if (settings.darkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    
    // Apply brightness
    document.documentElement.style.filter = `brightness(${settings.brightness / 100})`;

    // Apply theme live while previewing settings
    const theme = COLOR_THEMES.find(t => t.id === settings.colorTheme);
    if (theme) applyColorThemeToDocument(theme.colors);
  }, [settings.darkMode, settings.brightness, settings.colorTheme]);

  const handleSave = () => {
    localStorage.setItem('appSettings', JSON.stringify(settings));
    window.dispatchEvent(new Event('appSettingsUpdated'));
    toast.success('Settings saved');
    onClose();
  };

  const handleExport = () => {
    const dataStr = JSON.stringify(settings, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `taskburst-settings-${new Date().toISOString().split('T')[0]}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    toast.success('Settings exported');
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;

      try {
        const text = await file.text();
        const imported = JSON.parse(text);
        
        if (typeof imported.darkMode === 'boolean') {
          setSettings({ ...DEFAULT_SETTINGS, ...imported });
          localStorage.setItem('appSettings', JSON.stringify({ ...DEFAULT_SETTINGS, ...imported }));
          window.dispatchEvent(new Event('appSettingsUpdated'));
          toast.success('Settings imported');
        } else {
          toast.error('Invalid settings file');
        }
      } catch (error) {
        toast.error('Failed to import settings');
      }
    };
    input.click();
  };

  const handleDragEnd = (result: DropResult) => {
    if (!result.destination) return;

    const items = Array.from(settings.pages);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);

    const updatedItems = items.map((item, index) => ({ ...item, order: index }));
    setSettings({ ...settings, pages: updatedItems });
  };

  const togglePageVisibility = (pageId: string) => {
    const updatedPages = settings.pages.map(page =>
      page.id === pageId ? { ...page, visible: !page.visible } : page
    );
    setSettings({ ...settings, pages: updatedPages });
  };

  const handleSetPin = async () => {
    if (newPin.length < 4) {
      toast.error('PIN must be at least 4 characters');
      return;
    }
    if (newPin !== confirmPin) {
      toast.error('PINs do not match');
      return;
    }
    
    const hash = await hashPin(newPin);
    setSettings({ ...settings, pinProtection: true, pinHash: hash });
    setNewPin('');
    setConfirmPin('');
    toast.success('PIN protection enabled');
  };

  const handleRemovePin = () => {
    setSettings({ ...settings, pinProtection: false, pinHash: undefined });
    toast.success('PIN protection disabled');
  };

  const handleAddCustomColor = (color: string) => {
    if (!settings.customColors.includes(color)) {
      setSettings({ 
        ...settings, 
        customColors: [...settings.customColors, color] 
      });
    }
  };

  const handleEditCustomColor = (oldColor: string, newColor: string) => {
    const updated = settings.customColors.map(c => c === oldColor ? newColor : c);
    setSettings({ ...settings, customColors: updated });
    // If the current progressGridColor was the old color, update it
    if (settings.progressGridColor === oldColor) {
      setSettings({ ...settings, customColors: updated, progressGridColor: newColor });
    }
  };

  const handleDeleteCustomColor = (color: string) => {
    const updated = settings.customColors.filter(c => c !== color);
    setSettings({ ...settings, customColors: updated });
    // If current color is deleted, reset to first preset
    if (settings.progressGridColor === color) {
      setSettings({ ...settings, customColors: updated, progressGridColor: PRESET_COLORS[0] });
    }
  };

  const selectedTheme = COLOR_THEMES.find(t => t.id === settings.colorTheme) || COLOR_THEMES[0];

  return (
    <Dialog open={open} onOpenChange={() => {}}>
      <DialogContent 
        className="max-w-2xl max-h-[90vh] overflow-hidden flex flex-col"
        showClose={false}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader className="flex flex-row items-center justify-between flex-shrink-0">
          <div>
            <DialogTitle>Settings</DialogTitle>
            <DialogDescription>Configure your TaskBurst preferences</DialogDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={handleSave}>Save</Button>
            <Button variant="ghost" size="sm" onClick={onClose} className="h-8 w-8 p-0" aria-label="Close">
              <X className="h-4 w-4" />
            </Button>
          </div>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto pr-4" style={{ maxHeight: 'calc(85vh - 120px)' }}>
          <div className="space-y-6 pb-4">
            <NotificationSettings />
            {/* Appearance Section */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Appearance</h3>
              
              <div className="flex items-center justify-between">
                <Label htmlFor="darkMode">Dark Mode</Label>
                <Switch
                  id="darkMode"
                  checked={settings.darkMode}
                  onCheckedChange={(checked) => setSettings({ ...settings, darkMode: checked })}
                />
              </div>

              <div>
                <Label>Brightness: {settings.brightness}%</Label>
                <Slider
                  value={[settings.brightness]}
                  onValueChange={([value]) => setSettings({ ...settings, brightness: value })}
                  min={50}
                  max={150}
                  step={5}
                  className="mt-2"
                />
              </div>

              {/* Color Theme */}
              <div>
                <Label htmlFor="colorTheme">Site Color Theme</Label>
                <Select
                  value={settings.colorTheme}
                  onValueChange={(value) => setSettings({ ...settings, colorTheme: value })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select theme" />
                  </SelectTrigger>
                  <SelectContent>
                    {COLOR_THEMES.map((theme) => (
                      <SelectItem key={theme.id} value={theme.id}>
                        <div className="flex items-center gap-2">
                          <div className="flex gap-0.5">
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: theme.colors.primary }} />
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: theme.colors.secondary }} />
                            <div className="w-3 h-3 rounded-full" style={{ backgroundColor: theme.colors.accent }} />
                          </div>
                          <span>{theme.name}</span>
                        </div>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Date/Time Section */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Date & Time</h3>
              
              {/* Timezone */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label htmlFor="timezone">Timezone</Label>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="override-tz" className="text-xs text-muted-foreground font-normal">
                      Override system time
                    </Label>
                    <Switch
                      id="override-tz"
                      checked={!!settings.overrideTimezone}
                      onCheckedChange={(v) => setSettings({ ...settings, overrideTimezone: v })}
                    />
                  </div>
                </div>
                {!settings.overrideTimezone && (
                  <p className="text-xs text-muted-foreground mb-2">
                    Using system time ({Intl.DateTimeFormat().resolvedOptions().timeZone}). Toggle override to pick a UTC offset.
                  </p>
                )}
                <Select
                  value={settings.timezone}
                  disabled={!settings.overrideTimezone}
                  onValueChange={(value) => {
                    if (value === 'custom') {
                      setSettings({ ...settings, timezone: 'custom' });
                    } else {
                      setSettings({ ...settings, timezone: value, customUtcOffset: undefined });
                    }
                  }}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select timezone" />
                  </SelectTrigger>
                  <SelectContent className="max-h-60">
                    {TIMEZONE_PRESETS.map((tz) => (
                      <SelectItem key={tz.value} value={tz.value}>
                        {tz.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                
                {settings.overrideTimezone && settings.timezone === 'custom' && (
                  <div className="mt-2">
                    <Label>Custom UTC Offset (hours)</Label>
                    <Input
                      type="number"
                      min="-12"
                      max="14"
                      step="0.5"
                      value={settings.customUtcOffset ?? 0}
                      onChange={(e) => setSettings({ 
                        ...settings, 
                        customUtcOffset: parseFloat(e.target.value) || 0 
                      })}
                      className="mt-1"
                    />
                  </div>
                )}
              </div>

              {/* Date Format */}
              <div>
                <Label>Date Format</Label>
                <Select
                  value={settings.dateFormat}
                  onValueChange={(value) => setSettings({ ...settings, dateFormat: value as DateFormat })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select format" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="DD-MM-YYYY">DD-MM-YYYY (31-12-2024)</SelectItem>
                    <SelectItem value="MM-DD-YYYY">MM-DD-YYYY (12-31-2024)</SelectItem>
                    <SelectItem value="YYYY-MM-DD">YYYY-MM-DD (2024-12-31)</SelectItem>
                    <SelectItem value="DD/MM/YYYY">DD/MM/YYYY (31/12/2024)</SelectItem>
                    <SelectItem value="MM/DD/YYYY">MM/DD/YYYY (12/31/2024)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Time Format */}
              <div>
                <Label>Time Format</Label>
                <Select
                  value={settings.timeFormat}
                  onValueChange={(value) => setSettings({ ...settings, timeFormat: value as TimeFormat })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select format" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="12h">12-hour (3:30 PM)</SelectItem>
                    <SelectItem value="24h">24-hour (15:30)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Analogue Clock Toggle */}
              <div className="flex items-center justify-between">
                <Label htmlFor="showAnalogueClock">Show analogue clock in nav</Label>
                <Switch
                  id="showAnalogueClock"
                  checked={Boolean((settings as any).showAnalogueClock)}
                  onCheckedChange={(checked) => setSettings({ ...settings, showAnalogueClock: checked } as any)}
                />
              </div>

              <div className="flex items-center justify-between gap-3">
                <Label htmlFor="typedDateTimeOnMobile">Type dates and times on mobile (instead of scroll pickers)</Label>
                <Switch
                  id="typedDateTimeOnMobile"
                  checked={settings.typedDateTimeOnMobile !== false}
                  onCheckedChange={(checked) => setSettings({ ...settings, typedDateTimeOnMobile: checked })}
                />
              </div>

              {/* Calendar visible time range */}
              <div>
                <Label htmlFor="calendarReadableMinutes">Calendar size: minutes per two-line event</Label>
                <Input
                  id="calendarReadableMinutes"
                  type="number"
                  min={1}
                  max={60}
                  step={1}
                  value={settings.calendarReadableMinutes ?? 15}
                  onChange={event => setSettings({ ...settings, calendarReadableMinutes: Math.max(1, Math.min(60, Number(event.target.value) || 15)) })}
                  className="mt-1"
                />
              </div>
              <div>
                <Label>Calendar visible time range (hours)</Label>
                <div className="mt-1 grid grid-cols-2 gap-2">
                  <div>
                    <Label className="text-xs text-muted-foreground">Start</Label>
                    <Select
                      value={String((settings as any).calendarStartHour ?? 6)}
                      onValueChange={(v) => setSettings({ ...settings, calendarStartHour: parseInt(v) } as any)}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent className="max-h-64">
                        {Array.from({ length: 24 }, (_, i) => (
                          <SelectItem key={i} value={String(i)}>{i}:00</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div>
                    <Label className="text-xs text-muted-foreground">End</Label>
                    <Select
                      value={String((settings as any).calendarEndHour ?? 22)}
                      onValueChange={(v) => setSettings({ ...settings, calendarEndHour: parseInt(v) } as any)}
                    >
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent className="max-h-64">
                        {Array.from({ length: 24 }, (_, i) => i + 1).map((h) => (
                          <SelectItem key={h} value={String(h)}>{h}:00</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-1">Applies to homepage and calendar day view. Use the "Expand" button on those pages to temporarily view the full 24 hours.</p>
              </div>

              {/* Semesters / years */}
              <div className="border-t pt-4">
                <Label>Semesters & years</Label>
                <p className="text-xs text-muted-foreground mt-1">
                  Define date ranges to group and filter tasks, assessments and results by period.
                </p>
                <div className="mt-2 space-y-2">
                  {((settings as any).terms || []).map((term: any, index: number) => (
                    <div key={term.id} className="flex flex-wrap items-center gap-2 border rounded-md p-2">
                      <Input
                        value={term.name}
                        placeholder="Name"
                        className="h-8 flex-1 min-w-[120px]"
                        onChange={(e) => {
                          const terms = [...((settings as any).terms || [])];
                          terms[index] = { ...term, name: e.target.value };
                          setSettings({ ...settings, terms } as any);
                        }}
                      />
                      <Select
                        value={term.type}
                        onValueChange={(v) => {
                          const terms = [...((settings as any).terms || [])];
                          terms[index] = { ...term, type: v };
                          setSettings({ ...settings, terms } as any);
                        }}
                      >
                        <SelectTrigger className="h-8 w-28"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="semester">Semester</SelectItem>
                          <SelectItem value="year">Year</SelectItem>
                        </SelectContent>
                      </Select>
                      <Input
                        type="date"
                        value={term.start || ''}
                        className="h-8 w-36"
                        onChange={(e) => {
                          const terms = [...((settings as any).terms || [])];
                          terms[index] = { ...term, start: e.target.value };
                          setSettings({ ...settings, terms } as any);
                        }}
                      />
                      <Input
                        type="date"
                        value={term.end || ''}
                        className="h-8 w-36"
                        onChange={(e) => {
                          const terms = [...((settings as any).terms || [])];
                          terms[index] = { ...term, end: e.target.value };
                          setSettings({ ...settings, terms } as any);
                        }}
                      />
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-8 text-destructive"
                        onClick={() => {
                          const terms = ((settings as any).terms || []).filter((_: any, i: number) => i !== index);
                          setSettings({ ...settings, terms } as any);
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  ))}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const terms = [...((settings as any).terms || [])];
                      terms.push({
                        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                        name: `Semester ${terms.length + 1}`,
                        type: 'semester',
                        start: '',
                        end: '',
                      });
                      setSettings({ ...settings, terms } as any);
                    }}
                  >
                    Add period
                  </Button>
                </div>
              </div>
            </div>

            {/* Progress Grid Section */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Progress Grid</h3>
              
              {/* Icon Selection */}
              <div>
                <Label>Progress Box Shape (Icon)</Label>
                <div className="mt-2 border rounded-md p-2">
                  <IconGrid
                    value={settings.progressGridIcon}
                    onChange={(icon) => setSettings({ ...settings, progressGridIcon: icon })}
                    color={settings.progressGridColor}
                  />
                </div>
              </div>

              {/* Color Selection */}
              <div>
                <Label>Progress Box Color</Label>
                <div className="mt-2">
                  <ColorPickerGrid
                    value={settings.progressGridColor}
                    onChange={(color) => setSettings({ ...settings, progressGridColor: color })}
                    customColors={settings.customColors}
                    onAddCustomColor={handleAddCustomColor}
                    onEditCustomColor={handleEditCustomColor}
                    onDeleteCustomColor={handleDeleteCustomColor}
                  />
                </div>
              </div>

              {/* Preview */}
              <div>
                <Label>Preview</Label>
                <div className="flex gap-3 mt-2 p-4 bg-muted rounded-md justify-center items-center">
                  <div className="flex flex-col items-center gap-1">
                    <ProgressGridBox
                      icon={settings.progressGridIcon}
                      filled={false}
                      color={settings.progressGridColor}
                      size={32}
                    />
                    <span className="text-xs text-muted-foreground">Empty</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <ProgressGridBox
                      icon={settings.progressGridIcon}
                      filled={true}
                      color={settings.progressGridColor}
                      size={32}
                    />
                    <span className="text-xs text-muted-foreground">Filled</span>
                  </div>
                </div>
              </div>

              {/* Time-remaining pill colours */}
              <div>
                <Label>Due-date pill colours</Label>
                <p className="text-xs text-muted-foreground mb-2">Each band applies up to and including its day limit</p>
                {(() => {
                  const cfg = settings.dueBands || DEFAULT_DUE_BANDS;
                  const setCfg = (next: typeof cfg) => setSettings({ ...settings, dueBands: next });
                  return (
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm">
                        <input type="color" value={cfg.overdueColor} onChange={(e) => setCfg({ ...cfg, overdueColor: e.target.value })} className="h-7 w-10 rounded border" />
                        <span>Overdue</span>
                      </div>
                      {cfg.bands.map((band, i) => (
                        <div key={i} className="flex items-center gap-2 text-sm">
                          <input type="color" value={band.color} onChange={(e) => setCfg({ ...cfg, bands: cfg.bands.map((b, j) => j === i ? { ...b, color: e.target.value } : b) })} className="h-7 w-10 rounded border" />
                          {band.maxDays === null ? (
                            <span className="w-20 text-muted-foreground">and above</span>
                          ) : (
                            <Input type="number" min={0} className="h-7 w-20" value={band.maxDays} onChange={(e) => setCfg({ ...cfg, bands: cfg.bands.map((b, j) => j === i ? { ...b, maxDays: Math.max(0, parseInt(e.target.value) || 0) } : b) })} />
                          )}
                          <span className="text-muted-foreground">{band.maxDays === null ? 'days' : 'days or fewer'}</span>
                        </div>
                      ))}
                      <div className="flex items-center gap-2 text-sm">
                        <input type="color" value={cfg.noDueColor} onChange={(e) => setCfg({ ...cfg, noDueColor: e.target.value })} className="h-7 w-10 rounded border" />
                        <span>No due date</span>
                      </div>
                      <Button type="button" variant="outline" size="sm" onClick={() => setCfg(DEFAULT_DUE_BANDS)}>Reset colours</Button>
                    </div>
                  );
                })()}
              </div>

              {/* Symbol palette */}
              <div>
                <Label>Quick symbol palette</Label>
                <p className="text-xs text-muted-foreground mb-2">
                  Symbols offered as quick abbreviations for progress boxes and subtasks
                </p>
                <div className="flex flex-wrap gap-2">
                  {(settings.symbolPalette || []).map((sym, i) => (
                    <div key={`${sym}-${i}`} className="flex items-center gap-1 border rounded-md px-2 py-1">
                      <span className="text-base leading-none">{sym}</span>
                      <button
                        type="button"
                        aria-label={`Remove ${sym}`}
                        className="text-muted-foreground hover:text-destructive"
                        onClick={() =>
                          setSettings({
                            ...settings,
                            symbolPalette: (settings.symbolPalette || []).filter((_, idx) => idx !== i),
                          })
                        }
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 mt-2">
                  <Input
                    placeholder="Add symbol or emoji"
                    maxLength={4}
                    value={newSymbol}
                    onChange={(e) => setNewSymbol(e.target.value)}
                    className="w-48"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const sym = newSymbol.trim();
                      if (!sym) return;
                      setSettings({ ...settings, symbolPalette: [...(settings.symbolPalette || []), sym] });
                      setNewSymbol('');
                    }}
                  >
                    Add
                  </Button>
                </div>
              </div>

              {/* Per-task settings toggle */}
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="allowPerTaskProgressSettings">Allow per-task settings</Label>
                  <p className="text-xs text-muted-foreground">
                    Enable custom shape/color for each task
                  </p>
                </div>
                <Switch
                  id="allowPerTaskProgressSettings"
                  checked={settings.allowPerTaskProgressSettings}
                  onCheckedChange={(checked) => setSettings({ ...settings, allowPerTaskProgressSettings: checked })}
                />
              </div>

              {/* Auto-link subtasks to grid */}
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="autoLinkSubtasksToGrid">Auto-link subtasks to grid</Label>
                  <p className="text-xs text-muted-foreground">
                    Auto-link new subtasks sequentially to progress grid boxes
                  </p>
                </div>
                <Switch
                  id="autoLinkSubtasksToGrid"
                  checked={settings.autoLinkSubtasksToGrid || false}
                  onCheckedChange={(checked) => setSettings({ ...settings, autoLinkSubtasksToGrid: checked })}
                />
              </div>

              {/* Mirror display colour to progress box colour */}
              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="mirrorColorToProgressBox">Mirror event/subtask display colour to progress box colour</Label>
                  <p className="text-xs text-muted-foreground">
                    When on, subtasks use their progress box colour as their display colour
                  </p>
                </div>
                <Switch
                  id="mirrorColorToProgressBox"
                  checked={Boolean((settings as any).mirrorColorToProgressBox)}
                  onCheckedChange={(checked) =>
                    setSettings({ ...(settings as any), mirrorColorToProgressBox: checked } as AppSettings)
                  }
                />
              </div>
            </div>

            {/* Subtask Text Size */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Subtask Progress Boxes</h3>
              <p className="text-sm text-muted-foreground">
                Subtask boxes are always rounded rectangles that stretch to fit text.
              </p>
              
              <div>
                <Label>Text Size in Boxes</Label>
                <Select
                  value={settings.subtaskTextSize}
                  onValueChange={(value) => setSettings({ ...settings, subtaskTextSize: value as SubtaskTextSize })}
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select size" />
                  </SelectTrigger>
                  <SelectContent>
                    {SUBTASK_TEXT_SIZES.map((size) => (
                      <SelectItem key={size.value} value={size.value}>
                        {size.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Subtask Preview */}
              <div>
                <Label>Subtask Preview</Label>
                <div className="flex gap-3 mt-2 p-4 bg-muted rounded-md justify-center items-center">
                  <div className="flex flex-col items-center gap-1">
                    <ProgressGridBox
                      filled={false}
                      color={settings.progressGridColor}
                      size={28}
                      isSubtask={true}
                      textSize={settings.subtaskTextSize}
                    >
                      AB
                    </ProgressGridBox>
                    <span className="text-xs text-muted-foreground">Incomplete</span>
                  </div>
                  <div className="flex flex-col items-center gap-1">
                    <ProgressGridBox
                      filled={true}
                      color={settings.progressGridColor}
                      size={28}
                      isSubtask={true}
                      textSize={settings.subtaskTextSize}
                    >
                      AB
                    </ProgressGridBox>
                    <span className="text-xs text-muted-foreground">Complete</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Homepage Timetable Display */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Homepage Timetable Display</h3>
              <p className="text-sm text-muted-foreground">
                Show current timetable block above the Pomodoro timer
              </p>
              
              <div>
                <Label>Display Mode</Label>
                <Select
                  value={settings.homepageTimetableMode}
                  onValueChange={(value: 'none' | 'constant' | 'scheduled') => 
                    setSettings({ ...settings, homepageTimetableMode: value })
                  }
                >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select mode" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None (Use favorite timetables)</SelectItem>
                    <SelectItem value="constant">Single timetable</SelectItem>
                    <SelectItem value="scheduled">Scheduled (different by day/time)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Timetable selection for constant mode */}
              {settings.homepageTimetableMode === 'constant' && (
                <div>
                  <Label>Select Timetable</Label>
                  <Select
                    value={settings.homepageTimetableId || ''}
                    onValueChange={(value) => setSettings({ ...settings, homepageTimetableId: value })}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Choose a timetable" />
                    </SelectTrigger>
                    <SelectContent>
                      {(() => {
                        const timetables = readArray<any>('timetables')
                          .filter((t: any) => !t.deletedAt);
                        return timetables.length === 0 ? (
                          <SelectItem value="none" disabled>No timetables available</SelectItem>
                        ) : (
                          timetables.map((t: any) => (
                            <SelectItem key={t.id} value={t.id}>
                              {t.name} ({t.mode === 'flexible' ? 'Flexible' : 'Rigid'})
                            </SelectItem>
                          ))
                        );
                      })()}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Timer Settings</h3>

              <div className="flex items-center justify-between">
                <div>
                  <Label htmlFor="muteApp">Mute whole app</Label>
                  <p className="text-xs text-muted-foreground">Disable all TaskBurst sounds</p>
                </div>
                <Switch
                  id="muteApp"
                  checked={settings.muteApp}
                  onCheckedChange={(checked) => setSettings({ ...settings, muteApp: checked })}
                />
              </div>
              
              <div className="flex items-center justify-between">
                <Label htmlFor="soundEnabled">Play Sound on Timer End</Label>
                <Switch
                  id="soundEnabled"
                  checked={settings.soundEnabled}
                  onCheckedChange={(checked) => setSettings({ ...settings, soundEnabled: checked })}
                />
              </div>

              <div>
                <Label>Calendar week starts on</Label>
                <Select
                  value={String(settings.weekStartsOn)}
                  onValueChange={(value) => setSettings({ ...settings, weekStartsOn: Number(value) as 0 | 1 | 6 })}
                >
                  <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">Monday</SelectItem>
                    <SelectItem value="0">Sunday</SelectItem>
                    <SelectItem value="6">Saturday</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div>
                <Label htmlFor="focusDuration">Focus Duration (minutes)</Label>
                <Input
                  id="focusDuration"
                  type="number"
                  min="1"
                  max="120"
                  value={settings.focusDuration}
                  onChange={(e) => setSettings({ ...settings, focusDuration: parseInt(e.target.value) || 25 })}
                />
              </div>

              <div>
                <Label htmlFor="breakDuration">Short Break Duration (minutes)</Label>
                <Input
                  id="breakDuration"
                  type="number"
                  min="1"
                  max="60"
                  value={settings.breakDuration}
                  onChange={(e) => setSettings({ ...settings, breakDuration: parseInt(e.target.value) || 5 })}
                />
              </div>

              <div>
                <Label htmlFor="longBreakDuration">Long Break Duration (minutes)</Label>
                <Input
                  id="longBreakDuration"
                  type="number"
                  min="1"
                  max="60"
                  value={settings.longBreakDuration}
                  onChange={(e) => setSettings({ ...settings, longBreakDuration: parseInt(e.target.value) || 15 })}
                />
              </div>

              <div>
                <Label htmlFor="longBreakInterval">Long Break After (sessions)</Label>
                <Input
                  id="longBreakInterval"
                  type="number"
                  min="2"
                  max="10"
                  value={settings.longBreakInterval}
                  onChange={(e) => setSettings({ ...settings, longBreakInterval: parseInt(e.target.value) || 4 })}
                />
                <p className="text-xs text-muted-foreground mt-1">
                  Long break occurs after every {settings.longBreakInterval} focus sessions
                </p>
              </div>

              {/* Timer Mode */}
              <div className="flex items-center justify-between">
                <div>
                  <Label>Timer Mode</Label>
                  <p className="text-xs text-muted-foreground">
                    {settings.timerMode === 'countdown' ? 'Countdown (Pomodoro)' : 'Stopwatch (no limit)'}
                  </p>
                </div>
                <Select
                  value={settings.timerMode || 'countdown'}
                  onValueChange={(value: 'countdown' | 'stopwatch') => setSettings({ ...settings, timerMode: value })}
                >
                  <SelectTrigger className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="countdown">Countdown</SelectItem>
                    <SelectItem value="stopwatch">Stopwatch</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Default task time */}
              <div className="flex items-center justify-between">
                <div>
                  <Label>Default task time (minutes)</Label>
                  <p className="text-xs text-muted-foreground">Estimated time given to new tasks</p>
                </div>
                <Input
                  type="number"
                  min={0}
                  className="w-24"
                  value={settings.defaultTaskMinutes ?? 0}
                  onChange={(e) => setSettings({ ...settings, defaultTaskMinutes: Math.max(0, parseInt(e.target.value) || 0) })}
                />
              </div>
            </div>

            {/* Page Visibility & Order */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Navigation Pages</h3>
              <p className="text-sm text-muted-foreground">
                Drag to reorder, click eye icon to show/hide pages
              </p>

              <div className="flex items-center justify-between">
                <Label htmlFor="useDropdownNav">Always use dropdown navigation</Label>
                <Switch
                  id="useDropdownNav"
                  checked={settings.useDropdownNav}
                  onCheckedChange={(checked) => setSettings({ ...settings, useDropdownNav: checked })}
                />
              </div>
              
              <DragDropContext onDragEnd={handleDragEnd}>
                <Droppable droppableId="pages">
                  {(provided) => (
                    <div
                      {...provided.droppableProps}
                      ref={provided.innerRef}
                      className="space-y-2"
                    >
                      {settings.pages
                        .sort((a, b) => a.order - b.order)
                        .map((page, index) => (
                          <Draggable key={page.id} draggableId={page.id} index={index}>
                            {(provided) => (
                              <div
                                ref={provided.innerRef}
                                {...provided.draggableProps}
                                className={`flex items-center gap-2 p-2 border rounded-md bg-background ${
                                  !page.visible ? 'opacity-50' : ''
                                }`}
                              >
                                <div {...provided.dragHandleProps}>
                                  <GripVertical className="h-4 w-4 text-muted-foreground" />
                                </div>
                                <span className="flex-1">{page.name}</span>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => togglePageVisibility(page.id)}
                                >
                                  {page.visible ? (
                                    <Eye className="h-4 w-4" />
                                  ) : (
                                    <EyeOff className="h-4 w-4" />
                                  )}
                                </Button>
                              </div>
                            )}
                          </Draggable>
                        ))}
                      {provided.placeholder}
                    </div>
                  )}
                </Droppable>
              </DragDropContext>
            </div>

            {/* PIN Protection */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Security</h3>
              
              <div className="flex items-center justify-between">
                <div>
                  <Label>PIN Protection</Label>
                  <p className="text-xs text-muted-foreground">
                    Require PIN when opening TaskBurst (encrypted with bcrypt)
                  </p>
                </div>
                {settings.pinProtection ? (
                  <Button variant="destructive" size="sm" onClick={handleRemovePin}>
                    Remove PIN
                  </Button>
                ) : null}
              </div>

              {!settings.pinProtection && (
                <div className="space-y-2 p-4 border rounded-md">
                  <div>
                    <Label htmlFor="newPin">Set PIN</Label>
                    <Input
                      id="newPin"
                      type="password"
                      value={newPin}
                      onChange={(e) => setNewPin(e.target.value)}
                      placeholder="Enter new PIN (min 4 characters)"
                      maxLength={8}
                    />
                  </div>
                  <div>
                    <Label htmlFor="confirmPin">Confirm PIN</Label>
                    <Input
                      id="confirmPin"
                      type="password"
                      value={confirmPin}
                      onChange={(e) => setConfirmPin(e.target.value)}
                      placeholder="Confirm PIN"
                      maxLength={8}
                    />
                  </div>
                  <Button onClick={handleSetPin} size="sm">
                    Enable PIN Protection
                  </Button>
                </div>
              )}
            </div>

            {/* Export/Import */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold">Export/Import Settings</h3>
              <div className="flex gap-2">
                <Button variant="outline" onClick={handleExport}>
                  <Download className="h-4 w-4 mr-2" />
                  Export Settings
                </Button>
                <Button variant="outline" onClick={handleImport}>
                  <Upload className="h-4 w-4 mr-2" />
                  Import Settings
                </Button>
              </div>
            </div>

            {/* Danger zone — wipe all local app data */}
            <div className="space-y-3 border border-destructive/40 rounded-md p-4">
              <h3 className="text-lg font-semibold text-destructive">Delete All Data</h3>
              <p className="text-xs text-muted-foreground">
                Permanently removes all tasks, events, lists, projects, timetables,
                categories, sessions and settings stored on this device. Account
                sign-in is not affected. If signed in, the deletion will also
                propagate to your synced account data.
              </p>
              {!wipeOpen ? (
                <Button variant="destructive" size="sm" onClick={() => setWipeOpen(true)}>
                  <X className="h-4 w-4 mr-2" /> Delete all data
                </Button>
              ) : (
                <div className="space-y-2">
                  {settings.pinProtection && settings.pinHash ? (
                    <>
                      <Label>Enter PIN to confirm</Label>
                      <Input type="password" value={wipePin1} onChange={(e) => setWipePin1(e.target.value)} />
                      <Label>Re-enter PIN</Label>
                      <Input type="password" value={wipePin2} onChange={(e) => setWipePin2(e.target.value)} />
                    </>
                  ) : (
                    <p className="text-xs">This cannot be undone. Are you sure?</p>
                  )}
                  {user?.email && (
                    <>
                      <Label>Enter your account password</Label>
                      <Input type="password" value={wipePwd1} onChange={(e) => setWipePwd1(e.target.value)} />
                      <Label>Re-enter your account password</Label>
                      <Input type="password" value={wipePwd2} onChange={(e) => setWipePwd2(e.target.value)} />
                      <p className="text-xs text-muted-foreground">
                        You are signed in — this will also wipe your synced cloud data.
                      </p>
                    </>
                  )}
                  <div className="flex gap-2">
                    <Button variant="ghost" size="sm" onClick={() => { setWipeOpen(false); setWipePin1(''); setWipePin2(''); setWipePwd1(''); setWipePwd2(''); }} disabled={wipeBusy}>
                      Cancel
                    </Button>
                    <Button variant="destructive" size="sm" onClick={handleDeleteAllData} disabled={wipeBusy}>
                      Confirm delete
                    </Button>
                  </div>
                </div>
              )}
            </div>

            {/* Advanced: Data editor */}
            <div className="space-y-2 border rounded-md p-4">
              <h3 className="text-lg font-semibold">Advanced</h3>
              <p className="text-xs text-muted-foreground">
                Directly view and edit every piece of data this app keeps on
                your device (and in your account when signed in).
              </p>
              <Button variant="outline" size="sm" onClick={() => { onClose(); navigate('/data'); }}>
                <Database className="h-4 w-4 mr-2" /> Open data editor
              </Button>
            </div>

            <div className="flex justify-end gap-2 pt-4">
              <Button variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button onClick={handleSave}>
                Save Settings
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
};
