import { useState } from 'react';
import { Switch } from './ui/switch';
import { useScreenAwake } from '@/hooks/useScreenAwake';
export function ScreenAwakeToggle({ running = true, remember = false }: { running?: boolean; remember?: boolean }) {
  const [enabled, setEnabled] = useState(() => {
    if (!remember) return true;
    try { return localStorage.getItem('taskburst-device:screen-awake') !== 'false'; } catch { return true; }
  });
  const { active, supported } = useScreenAwake(enabled && running);
  return <label className="inline-flex items-center gap-2 text-xs flex-wrap" title={!supported ? 'This browser does not support keeping the screen awake.' : active ? 'Screen is being kept awake' : 'Works while this page is visible; battery saving may override it'}>
    <Switch aria-label="Keep screen awake" checked={enabled} onCheckedChange={value => { setEnabled(value); if (remember) localStorage.setItem('taskburst-device:screen-awake', String(value)); }} />
    <span>Keep screen awake{!supported ? ' (unavailable)' : active ? ' · active' : ''}</span>
  </label>;
}
