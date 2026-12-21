import { supabase } from '@/integrations/supabase/client';
import { defaultNotificationPreferences, NotificationPreferences } from './notificationRules';
const PREFIX = 'taskburst-push:';
let publicKey = '';
export function readPushPreferences(): NotificationPreferences {
  try { const p = JSON.parse(localStorage.getItem(`${PREFIX}preferences`) || '{}'); return {...defaultNotificationPreferences, ...p, kinds: {...defaultNotificationPreferences.kinds, ...p.kinds}}; } catch { return {...defaultNotificationPreferences}; }
}
export function writePushPreferences(p: NotificationPreferences) { localStorage.setItem(`${PREFIX}preferences`, JSON.stringify(p)); window.dispatchEvent(new Event('pushPreferencesUpdated')); }
export function pushDeviceId() { let id = localStorage.getItem(`${PREFIX}device`); if (!id) { id = crypto.randomUUID(); localStorage.setItem(`${PREFIX}device`, id); } return id; }
export const pushConfigured = () => Boolean(publicKey);
export async function pushApi(body: Record<string, unknown>) {
  const {data, error} = await supabase.functions.invoke('taskburst-notifications', {body});
  if (error) throw new Error('Notification service unavailable');
  if (data?.error) throw new Error(data.error);
  return data;
}
export async function loadPushConfiguration() { try { const data = await pushApi({action:'config'}); publicKey = data.publicKey || ''; return Boolean(publicKey); } catch { return false; } }
export async function enableWebPush(): Promise<string> {
  if (window.top !== window.self) return 'open-in-new-tab';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
  // Ask only in this user-initiated click, before awaiting network work (required by iOS).
  const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
  if (permission !== 'granted') return 'denied';
  if (!await loadPushConfiguration()) return 'not-configured';
  const registration = await navigator.serviceWorker.register('/taskburst-push-sw.js');
  await navigator.serviceWorker.ready;
  const bytes = Uint8Array.from(atob(publicKey.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
  const subscription = await registration.pushManager.getSubscription() || await registration.pushManager.subscribe({userVisibleOnly:true, applicationServerKey:bytes});
  await pushApi({action:'register', device_id:pushDeviceId(), token:JSON.stringify(subscription.toJSON()), preferences:{...readPushPreferences(), enabled:true}, origin:location.origin});
  writePushPreferences({...readPushPreferences(), enabled:true});
  return 'registered';
}
export async function disableWebPush() {
  await pushApi({action:'disable', device_id:pushDeviceId()});
  const registration = await navigator.serviceWorker.getRegistration('/');
  if (registration?.active?.scriptURL.endsWith('/taskburst-push-sw.js')) await (await registration.pushManager.getSubscription())?.unsubscribe();
  writePushPreferences({...readPushPreferences(), enabled:false});
}
export async function listenForPush(callback: (title:string)=>void) {
  if (!('serviceWorker' in navigator)) return () => {};
  const listener = (e: MessageEvent) => { if (e.data?.type === 'taskburst-push') callback(e.data.title || 'TaskBurst reminder'); };
  navigator.serviceWorker.addEventListener('message', listener);
  return () => navigator.serviceWorker.removeEventListener('message', listener);
}
