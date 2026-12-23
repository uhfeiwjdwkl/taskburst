import { eventOccursOnDate } from './eventUtils';
export const NOTIFICATION_KINDS = { task: 'Tasks', subtask: 'Subtasks', event: 'Events', recurring: 'Recurring events', assessment: 'Assessments', list: 'Lists', listItem: 'List items', partial: 'Partial sessions', timetable: 'Timetable entries', project: 'Projects', reminder: 'Reminders' };
export type NotificationKind = keyof typeof NOTIFICATION_KINDS;
export type NotificationPreferences = { enabled: boolean; leadMinutes: number; offsets?: number[]; allDayTime: string; kinds: Record<NotificationKind, boolean> };
export const defaultNotificationPreferences: NotificationPreferences = { enabled: false, leadMinutes: 0, offsets: [0], allDayTime: '09:00', kinds: Object.fromEntries(Object.keys(NOTIFICATION_KINDS).map(k => [k,k==='reminder'])) as Record<NotificationKind,boolean> };
export type ItemAlertRule = { mode: 'default' | 'off' | 'offsets' | 'custom'; offsets: number[]; custom: string[] };
export function readItemAlertRules(): Record<string,ItemAlertRule> {
 try { const p=JSON.parse(localStorage.getItem('itemNotificationRules')||'{}');return p&&typeof p==='object'&&!Array.isArray(p)?p:{}; } catch{return {};}
}
export function saveItemAlertRule(key:string,rule:ItemAlertRule) { localStorage.setItem('itemNotificationRules',JSON.stringify({...readItemAlertRules(),[key]:rule}));window.dispatchEvent(new Event('itemAlertRulesUpdated')); }
export type AlertItem = { entity_key: string; kind: NotificationKind; title: string; alert_at: string };
export type NotificationSnapshot = Record<string, any[]>;
export const NOTIFICATION_DATA_KEYS = ['tasks','calendarEvents','assessments','lists','projects','partialScheduleSlots','scheduledItems','timetables','flexibleTimetableEvents'];
export function notificationFingerprint(snapshot: NotificationSnapshot): string {
  return JSON.stringify(snapshot, (key,value) => ['spentMinutes','timerState','updatedAt'].includes(key) ? undefined : value);
}
export function collectNotificationAlerts(snapshot: NotificationSnapshot, prefs: NotificationPreferences, now = new Date()): AlertItem[] {
  if (!prefs.enabled) return [];
  const rules=readItemAlertRules();
  const alerts: AlertItem[] = []; const seen = new Set<string>();
  const live = (item: any) => item && !item.completed && !item.deletedAt && !item.archivedAt;
  const array = (v: any) => Array.isArray(v) ? v.filter(Boolean) : [];
  const add = (kind: NotificationKind, id: string, title: string, date?: string, time?: string) => {
    if (!prefs.kinds[kind] || !date) return;
    const parsed = date.includes('T') && !time ? new Date(date) : new Date(`${date.slice(0,10)}T${time || prefs.allDayTime}:00`);
    const rule=rules[`${kind}:${id}`] || (kind==='recurring' ? rules[`event:${id}`] : undefined);
    if(rule?.mode==='off')return;
    const times=rule?.mode==='custom' ? rule.custom.map(t=>new Date(t)) : (rule?.mode==='offsets' ? rule.offsets : prefs.offsets || [prefs.leadMinutes]).map(offset=>new Date(parsed.getTime()-offset*60000));
    for(const at of times){
      if (!Number.isFinite(at.getTime()) || at <= now) continue;
      const key = `${kind}:${id}:${at.toISOString()}`;
      if (seen.has(key)) continue; seen.add(key);
      alerts.push({entity_key: `${kind}:${id}`,kind,title: String(title || 'TaskBurst alert').slice(0,200),alert_at:at.toISOString()});
    }
  };
  const tasks = array(snapshot.tasks).filter(live);
  tasks.forEach(t => {
    add('task',t.id,t.name,t.scheduledDate || t.dueDate,t.scheduledTime);
    array(t.subtasks).filter(live).forEach(s => add('subtask',s.id,s.title,s.dueDate,s.scheduledTime));
  });
  array(snapshot.scheduledItems).filter(live).forEach(s => {
    const t = tasks.find(t => t.id===s.taskId); if (!t) return;
    const child = array(t.subtasks).find(c => c.id===s.subtaskId);
    if (s.subtaskId && !live(child)) return;
    add(child ? 'subtask':'task',child?.id || t.id,child?.title || t.name,s.scheduledDate,s.scheduledTime);
  });
  array(snapshot.partialScheduleSlots).filter(live).forEach(s => add('partial',s.id,s.itemTitle || 'Partial session',s.date,s.time));
  array(snapshot.calendarEvents).filter(live).forEach(e => {
    if (!e.recurring?.enabled) add('event',e.id,e.title,e.date,e.time);
    else for (let day=0;day<30;day++) {
      const d = new Date(now); d.setDate(d.getDate()+day); d.setHours(12,0,0,0);
      if (eventOccursOnDate(e,d)) { const date = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; add('recurring',e.id,e.title,date,e.time); }
    }
  });
  array(snapshot.assessments).filter(live).forEach(a => add('assessment',a.id,a.name,a.dueDate));
  array(snapshot.projects).filter(live).forEach(p => add('project',p.id,p.name || p.title,p.dueDate || p.deadline));
  array(snapshot.lists).filter(live).forEach(l => { add('list',l.id,l.title,l.dueDateTime); array(l.items).filter(live).forEach(i => add('listItem',i.id,i.title,i.dateTime)); });
  for (let day=0;day<30;day++) {
    const d = new Date(now); d.setDate(d.getDate()+day); const dow=(d.getDay()+6)%7;
    const date=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    array(snapshot.timetables).filter(live).forEach(t => {
      const names=['mon','tue','wed','thu','fri','sat','sun']; const col=array(t.columns).findIndex(c=>String(c).toLowerCase().startsWith(names[dow])); if(col<0)return;
      let week=1;
      if(t.type==='fortnightly' && t.fortnightStartDate) { const start=new Date(`${t.fortnightStartDate.slice(0,10)}T12:00:00`); const diff=Math.round((new Date(`${date}T12:00:00`).getTime()-start.getTime())/86400000); week=((Math.floor(diff/7)%2)+2)%2+1; }
      array(snapshot.flexibleTimetableEvents).filter(e=>e.timetableId===t.id && e.dayIndex===col && (!e.week||e.week===week)).forEach(e=>add('timetable',e.id,e.title,date,e.startTime));
      if(t.mode==='rigid') array(t.rows).forEach((r,index)=> { const c=t.cells?.[`${index}-${col}`]; if(c && !c.hidden && (!c.week||c.week===week)) { const title=array(c.fields).join(' · '); if(title.trim())add('timetable',`${t.id}-${index}-${col}`,title,date,r.startTime || r.time); } });
    });
  }
  return alerts.sort((a,b)=>a.alert_at.localeCompare(b.alert_at)).slice(0,2000);
}
