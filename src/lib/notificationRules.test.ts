import { beforeEach, describe, expect, it } from 'vitest';
import { collectNotificationAlerts, defaultNotificationPreferences, saveItemAlertRule } from './notificationRules';
const prefs={...defaultNotificationPreferences,enabled:true,kinds:{...defaultNotificationPreferences.kinds,task:true,subtask:true}};
const now=new Date('2030-01-01T00:00:00Z');
const task={id:'t',name:'Study',scheduledDate:'2030-01-02',scheduledTime:'10:00'};
beforeEach(()=>localStorage.clear());
describe('Notification timing',()=>{
 it('defaults to reminders only',()=>{expect(defaultNotificationPreferences.kinds.reminder).toBe(true);expect(Object.entries(defaultNotificationPreferences.kinds).filter(([k,v])=>k!=='reminder'&&v)).toEqual([]);});
 it('defaults to the start time',()=>{const alerts=collectNotificationAlerts({tasks:[task]},prefs,now);expect(alerts).toHaveLength(1);expect(alerts[0].alert_at).toBe(new Date('2030-01-02T10:00:00').toISOString());});
 it('supports multiple global alert offsets',()=>{const alerts=collectNotificationAlerts({tasks:[task]},{...prefs,offsets:[0,5,30]},now);expect(alerts).toHaveLength(3);expect(new Date(alerts[2].alert_at).getTime()-new Date(alerts[0].alert_at).getTime()).toBe(30*60000);});
 it('respects custom per-item times instead of global settings',()=>{saveItemAlertRule('task:t',{mode:'custom',offsets:[],custom:['2030-01-01T12:00:00Z','2030-01-01T13:00:00Z']});expect(collectNotificationAlerts({tasks:[task]},prefs,now).map(a=>a.alert_at)).toEqual(['2030-01-01T12:00:00.000Z','2030-01-01T13:00:00.000Z']);});
 it('does not alert disabled item types or disabled devices',()=>{expect(collectNotificationAlerts({tasks:[task]},{...prefs,kinds:{...prefs.kinds,task:false}},now)).toEqual([]);expect(collectNotificationAlerts({tasks:[task]},{...prefs,enabled:false},now)).toEqual([]);});
 it('does not alert completed tasks or subtasks',()=>{expect(collectNotificationAlerts({tasks:[{...task,completed:true,subtasks:[{id:'s',title:'Child',dueDate:'2030-01-02'}]}]},prefs,now)).toEqual([]);});
 it('deduplicates identical task sessions',()=>{expect(collectNotificationAlerts({tasks:[task],scheduledItems:[{taskId:'t',scheduledDate:task.scheduledDate,scheduledTime:task.scheduledTime}]},prefs,now)).toHaveLength(1);});
 it('per-item Off suppresses alerts',()=>{saveItemAlertRule('task:t',{mode:'off',offsets:[0],custom:[]});expect(collectNotificationAlerts({tasks:[task]},prefs,now)).toEqual([]);});
});
