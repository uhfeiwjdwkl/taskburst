import { initializeApp, getApps } from 'firebase/app';
import { getMessaging, getToken, deleteToken, isSupported, onMessage } from 'firebase/messaging';
import { supabase } from '@/integrations/supabase/client';
import { defaultNotificationPreferences, NotificationPreferences } from './notificationRules';
const PREFIX='taskburst-push:';
export function readPushPreferences(): NotificationPreferences {
  try { const p=JSON.parse(localStorage.getItem(`${PREFIX}preferences`)||'{}'); return {...defaultNotificationPreferences,...p,kinds:{...defaultNotificationPreferences.kinds,...p.kinds}}; } catch {return defaultNotificationPreferences;}
}
export function writePushPreferences(p: NotificationPreferences) {localStorage.setItem(`${PREFIX}preferences`,JSON.stringify(p));window.dispatchEvent(new Event('pushPreferencesUpdated'));}
export function pushDeviceId() {let id=localStorage.getItem(`${PREFIX}device`);if(!id){id=crypto.randomUUID();localStorage.setItem(`${PREFIX}device`,id);}return id;}
const appId=import.meta.env.VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_APP_ID;
const vapidKey=import.meta.env.VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_VAPID_KEY;
const config={apiKey:import.meta.env.VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_WEB_API_KEY,projectId:import.meta.env.VITE_LOVABLE_CONNECTOR_FIREBASE_MESSAGING_PROJECT_ID,appId,messagingSenderId:appId?.split(':')[1]||''};
export const pushConfigured=()=>Boolean(config.apiKey&&config.projectId&&appId&&vapidKey&&config.messagingSenderId);
const messaging=()=>getMessaging(getApps().find(a=>a.name==='taskburst-push')||initializeApp(config,'taskburst-push'));
export async function pushApi(body: Record<string,unknown>) {
 const {data,error}=await supabase.functions.invoke('taskburst-notifications',{body});
 if(error){const details=error.context instanceof Response ? await error.context.text():error.message;throw new Error(details);}
 if(data?.error)throw new Error(data.error);return data;
}
export async function enableWebPush(): Promise<string> {
 if(window.top!==window.self)return 'open-in-new-tab';
 if(!pushConfigured())return 'not-configured';
 if(!('Notification' in window)||!(await isSupported()))return 'unsupported';
 const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
 if(permission!=='granted')return 'denied';
 const registration=await navigator.serviceWorker.register(`/firebase-messaging-sw.js?${new URLSearchParams(config).toString()}`);
 const token=await getToken(messaging(),{vapidKey,serviceWorkerRegistration:registration});
 if(!token)return 'denied';
 await pushApi({action:'register',device_id:pushDeviceId(),token,preferences:{...readPushPreferences(),enabled:true},origin:location.origin});
 writePushPreferences({...readPushPreferences(),enabled:true});
 return 'registered';
}
export async function disableWebPush() {
 // Disable remotely first: otherwise background delivery would continue after a failed save.
 await pushApi({action:'disable',device_id:pushDeviceId()});
 if(pushConfigured()&&await isSupported())await deleteToken(messaging()).catch(()=>{});
 writePushPreferences({...readPushPreferences(),enabled:false});
}
export async function listenForPush(callback: (title:string)=>void) {
 if(!pushConfigured()||!await isSupported())return ()=>{};
 return onMessage(messaging(),payload=>callback(payload.notification?.title||'TaskBurst reminder'));
}
