import { readArray, asArray } from './safeStore';
export const REMINDER_URGENCIES = ['low', 'normal', 'high', 'urgent'] as const;
export type Reminder = { id:string; title:string; description:string; entity_key?:string; urgency:typeof REMINDER_URGENCIES[number]; alert_times:string[] };
export type InboxNotification = {id:string;title:string;description:string;entity_key:string;linked_entity_key?:string;reminder_id?:string;urgency:string;alert_at:string;read_at?:string};
export function itemPath(key:string) { return `/?item=${encodeURIComponent(key)}`; }
export function resolveReminderItem(key?:string) {
 if(!key)return null;
 const colon=key.indexOf(':'); const kind=key.slice(0,colon);const id=key.slice(colon+1);
 const tasks=[...readArray('tasks'),...readArray('archivedTasks')];const lists=readArray('lists');
 let item:any, parent:any;
 if(kind==='subtask'){parent=tasks.find(t=>asArray(t.subtasks).some(s=>s.id===id));item=asArray(parent?.subtasks).find(s=>s.id===id);}
 else if(kind==='listItem'){parent=lists.find(l=>asArray(l.items).some(i=>i.id===id));item=asArray(parent?.items).find(i=>i.id===id);}
 else {const table=({task:tasks,event:readArray('calendarEvents'),recurring:readArray('calendarEvents'),list:lists,partial:readArray('partialScheduleSlots'),session:readArray('scheduledItems'),assessment:readArray('assessments'),project:readArray('projects'),timetable:readArray('flexibleTimetableEvents')} as Record<string,any[]>)[kind];item=table?.find(i=>i.id===id);}
 if(!item)return null;
 return {kind,item,parent,title:item.name||item.title||item.itemTitle||'Scheduled session',description:item.description||item.notes||item.note||'',page:kind==='list'||kind==='listItem'?'/lists':kind==='project'?'/projects':kind==='assessment'?'/results':kind==='timetable'?'/timetable':'/calendar'};
}
