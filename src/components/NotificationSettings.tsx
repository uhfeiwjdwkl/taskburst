import { useState, useEffect } from 'react';
import { Bell, ChevronDown } from 'lucide-react';
import { Button } from './ui/button';
import { Switch } from './ui/switch';
import { Input } from './ui/input';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from './ui/collapsible';
import { NOTIFICATION_KINDS } from '@/lib/notificationRules';
import { readPushPreferences, writePushPreferences, enableWebPush, disableWebPush, pushConfigured, pushApi, pushDeviceId, loadPushConfiguration } from '@/lib/webPush';
import { useKommenszlapfAuth } from '@/lib/kommenszlapfAuth';
import { toast } from 'sonner';
export const PUSH_STATUS_COPY:Record<string,string>={
 'open-in-new-tab':'Open TaskBurst in its own tab or use the published app to allow notifications.',
 'not-configured':'Save the VAPID key pair in Supabase to activate background delivery.',
 unsupported:'This browser does not support push. On iPhone or iPad (iOS 16.4+), add TaskBurst to your Home Screen and open it there.',
 denied:'Notifications were not allowed. Change notification permission in your browser’s site settings, then try again.',
 registered:'Notifications enabled on this device.'
};
export function NotificationSettings({initialOpen=false}:{initialOpen?:boolean}) {
 const {user}=useKommenszlapfAuth(); const [prefs,setPrefs]=useState(readPushPreferences);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [configured,setConfigured]=useState(pushConfigured);
 useEffect(()=>{loadPushConfiguration().then(setConfigured);const reload=()=>setPrefs(readPushPreferences());window.addEventListener('pushPreferencesUpdated',reload);return()=>window.removeEventListener('pushPreferencesUpdated',reload);},[]);
 const save=async(next:typeof prefs)=>{if(prefs.enabled){try {await pushApi({action:'preferences',device_id:pushDeviceId(),preferences:next});}catch {toast.error('Could not save notification preferences. Try again.');return;}}setPrefs(next);writePushPreferences(next);};
 const toggle=async()=>{if(!user){setMessage('Sign in to register this device and save reminders.');return;}setBusy(true);try {if(prefs.enabled){await disableWebPush();setMessage('Notifications disabled only on this device.');}else{const status=await enableWebPush();setMessage(PUSH_STATUS_COPY[status]);if(status==='registered')toast.success(PUSH_STATUS_COPY[status]);}}catch{setMessage('Could not register notifications. Check your connection and try again.');}finally{setBusy(false);}};
 return <Collapsible defaultOpen={initialOpen} className="border rounded-lg p-3 space-y-3">
  <CollapsibleTrigger className="flex items-center gap-2 w-full text-left font-semibold"><Bell className="h-4 w-4"/>Notifications<ChevronDown className="h-4 w-4 ml-auto"/></CollapsibleTrigger>
  <CollapsibleContent className="space-y-4">
   <p className="text-sm text-muted-foreground">These settings apply only to this device. Other signed-in devices keep their own on/off choices.</p>
   <Button onClick={toggle} disabled={busy}>{busy?'Please wait…':prefs.enabled?'Turn notifications off':'Turn notifications on'}</Button>
   {message&&<p role="status" className="text-sm">{message}</p>}
   {!configured&&<p className="text-sm text-muted-foreground">Background delivery needs the VAPID key pair in Supabase. No Firebase connection is needed.</p>}
   <p className="text-xs text-muted-foreground">iPhone/iPad: iOS 16.4 or later, add to Home Screen and open from its icon. Windows: use a browser with push support, such as Edge or Chrome. Permission must be granted in a separate tab, not the embedded preview.</p>
   <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">{Object.entries(NOTIFICATION_KINDS).map(([kind,label])=><label key={kind} className="flex items-center justify-between gap-2 text-sm">{label}<Switch aria-label={`${label} notifications`} checked={prefs.kinds[kind]} onCheckedChange={value=>save({...prefs,kinds:{...prefs.kinds,[kind]:value}})}/></label>)}</div>
   <label className="block text-sm space-y-1"><span>Default alert times (minutes before start)</span><Input aria-label="Default alert times" defaultValue={(prefs.offsets||[prefs.leadMinutes]).join(', ')} onBlur={e=>{const offsets=e.target.value.split(',').map(s=>Number(s.trim()));if(offsets.some(n=>!Number.isInteger(n)||n<0||n>10080)||offsets.length>10){toast.error('Enter up to 10 minute offsets, separated by commas (0 means start time).');return;}save({...prefs,offsets:[...new Set(offsets)]});}}/><span className="text-xs text-muted-foreground">Example: 0, 5, 30 alerts at start, 5 minutes before and 30 minutes before.</span></label>
   <label className="block text-sm space-y-1"><span>Time for items without a start time</span><Input aria-label="All-day alert time" type="time" value={prefs.allDayTime} onChange={e=>e.target.value&&save({...prefs,allDayTime:e.target.value})}/></label>
  </CollapsibleContent>
 </Collapsible>;
}
