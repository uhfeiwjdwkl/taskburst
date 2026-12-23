import {beforeEach,describe,it,expect} from 'vitest';
import {resolveReminderItem,itemPath} from './reminderLinks';
import {shouldDeliver,reminderPayload,invalidPastAlert} from '../../supabase/functions/_shared/reminderDelivery';
beforeEach(()=>localStorage.clear());
describe('Reminder rules',()=>{
 it('targets every enabled device, not just the creating device',()=>{const devices=[{enabled:true,preferences:{enabled:true,kinds:{reminder:true}}},{enabled:true,preferences:{enabled:true,kinds:{reminder:true}}},{enabled:false,preferences:{enabled:true}},{enabled:true,preferences:{enabled:false}}];expect(devices.filter(d=>shouldDeliver(d,'reminder'))).toHaveLength(2);});
 it('respects a device reminder opt-out',()=>expect(shouldDeliver({enabled:true,preferences:{enabled:true,kinds:{reminder:false}}},'reminder')).toBe(false));
 it('notification action links directly to the item and retains urgency and description',()=>expect(reminderPayload('reminder:r',{entity_key:'subtask:s',description:'Bring notes',urgency:'urgent'})).toEqual({entityKey:'subtask:s',linked:true,description:'Bring notes',urgency:'urgent',path:'/?item=subtask%3As'}));
 it('unlinked alert opens reminder management',()=>expect(reminderPayload('reminder:r').path).toBe('/?notification=reminder%3Ar'));
 it('can edit a delivered reminder without recreating a past alert',()=>{const old='2020-01-01T10:00:00Z';expect(invalidPastAlert([old],[old],Date.now())).toBe(false);expect(invalidPastAlert([old],[],Date.now())).toBe(true);});
 it('resolves a real subtask and its parent',()=>{localStorage.setItem('tasks',JSON.stringify([{id:'t',name:'Study',subtasks:[{id:'s',title:'Read',description:'Chapter 1'}]}]));expect(resolveReminderItem('subtask:s')).toMatchObject({title:'Read',description:'Chapter 1',parent:{id:'t'}});expect(itemPath('subtask:s')).toBe('/?item=subtask%3As');});
 it('resolves list items and partial sessions',()=>{localStorage.setItem('lists',JSON.stringify([{id:'l',items:[{id:'i',title:'Buy',notes:'Milk'}]}]));localStorage.setItem('partialScheduleSlots',JSON.stringify([{id:'p',itemTitle:'Read session',note:'Pages 1–4'}]));expect(resolveReminderItem('listItem:i')).toMatchObject({description:'Milk',page:'/lists'});expect(resolveReminderItem('partial:p')).toMatchObject({title:'Read session',description:'Pages 1–4'});});
 it('does not invent missing items',()=>expect(resolveReminderItem('task:missing')).toBeNull());
});
