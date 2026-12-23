import {useEffect,useState} from 'react';
import {Bell,X} from 'lucide-react';
import {Button} from './ui/button';
import {NotificationSettings} from './NotificationSettings';
import {readPushPreferences,pushConfigured,pushApi,pushDeviceId,listenForPush,loadPushConfiguration} from '@/lib/webPush';
import {collectNotificationAlerts,NOTIFICATION_DATA_KEYS,notificationFingerprint,readItemAlertRules} from '@/lib/notificationRules';
import {readArray} from '@/lib/safeStore';
import {useKommenszlapfAuth} from '@/lib/kommenszlapfAuth';
import {toast} from 'sonner';
export function NotificationManager(){
 const {user}=useKommenszlapfAuth();const [show,setShow]=useState(()=>localStorage.getItem('taskburst-push:prompt')!=='dismissed'&&!readPushPreferences().enabled);const [settings,setSettings]=useState(false);
 useEffect(()=>{const fn=()=>{if(readPushPreferences().enabled)setShow(false);};window.addEventListener('pushPreferencesUpdated',fn);return()=>window.removeEventListener('pushPreferencesUpdated',fn);},[]);
 useEffect(()=>{
  if(!user)return;let stopped=false;let fingerprint='';let sending=false;
  const refresh=async()=>{
   const prefs=readPushPreferences();if(!prefs.enabled||sending)return;if(!pushConfigured()&&!await loadPushConfiguration())return;
   const snapshot=Object.fromEntries(NOTIFICATION_DATA_KEYS.map(k=>[k,readArray(k)]));const value=notificationFingerprint(snapshot)+JSON.stringify(prefs)+JSON.stringify(readItemAlertRules());
   if(value===fingerprint)return;sending=true;
   try{await pushApi({action:'sync',device_id:pushDeviceId(),preferences:prefs,items:collectNotificationAlerts(snapshot,prefs)});if(!stopped)fingerprint=value;}catch{/* Keep the last successful queue. Retry on next change/15 minute check. */}finally{sending=false;}
  };
  const reminderRefresh=()=>{fingerprint='';refresh();};
  const events=['storage','calendarEventsUpdated','partialScheduleUpdated','listItemsUpdated','pushPreferencesUpdated','itemAlertRulesUpdated','tasksUpdated','listsUpdated','assessmentsUpdated','projectsUpdated'];
  events.forEach(e=>window.addEventListener(e,refresh));window.addEventListener('remindersUpdated',reminderRefresh);window.addEventListener('focus',refresh);
  const rollover=setInterval(reminderRefresh,15*60000);refresh();
  let unsubscribe=()=>{};listenForPush(title=>{window.dispatchEvent(new Event('notificationInboxUpdated'));toast(title,{icon:<Bell className="h-4 w-4"/>});}).then(fn=>{if(stopped)fn();else unsubscribe=fn;});
  return()=>{stopped=true;clearInterval(rollover);events.forEach(e=>window.removeEventListener(e,refresh));window.removeEventListener('remindersUpdated',reminderRefresh);window.removeEventListener('focus',refresh);unsubscribe();};
 },[user?.id]);
 if(!show)return null;
 return <aside className="mx-auto max-w-6xl px-4 mt-3"><div className="border rounded-lg bg-card p-3 text-sm"><div className="flex flex-wrap items-center gap-2"><Bell className="h-4 w-4"/><span className="flex-1">Want reminders for your tasks and events on this device?</span><Button size="sm" variant="outline" onClick={()=>setSettings(!settings)}>Set up notifications</Button><Button size="icon" variant="ghost" aria-label="Dismiss notification suggestion" onClick={()=>{localStorage.setItem('taskburst-push:prompt','dismissed');setShow(false);}}><X className="h-4 w-4"/></Button></div>{settings&&<div className="mt-3"><NotificationSettings initialOpen/></div>}</div></aside>;
}
