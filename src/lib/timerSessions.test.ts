import { beforeEach, describe, expect, it } from 'vitest';
import { commitTimerSession, itemMinutes, taskTimeParts } from './timerSessions';
import { Session } from '@/types/session';
import { Task } from '@/types/task';
const task = {id:'t',name:'Task',spentMinutes:0,subtasks:[{id:'s',title:'Child',color:'#123456'}]} as Task;
const session = {id:'one',taskId:'t',taskName:'Task',itemName:'Partial child',entityKey:'partial:p',underlyingKey:'subtask:s',duration:5,phase:'focus'} as Session;
beforeEach(()=>localStorage.clear());
describe('Item-linked focus time',()=>{
 it('counts partial time once for its exact session and underlying subtask',()=>{expect(itemMinutes([session,session],'partial:p')).toBe(5);expect(itemMinutes([session,session],'subtask:s')).toBe(5);});
 it('excludes breaks and deleted sessions',()=>{expect(itemMinutes([{...session,phase:'break'},{...session,id:'two',deletedAt:'2026-12-25'}],'subtask:s')).toBe(0);});
 it('retains separate clickable task and partial pieces with the subtask color',()=>{const parts=taskTimeParts([session,{...session,id:'two',entityKey:'task:t',underlyingKey:undefined,duration:3}],task);expect(parts.map(p=>[p.key,p.minutes])).toEqual([['partial:p',5],['task:t',3]]);expect(parts[0].color).toBe('#123456');});
 it('commits time only once when the session is saved',()=>{localStorage.setItem('tasks',JSON.stringify([task]));commitTimerSession(session);commitTimerSession(session);expect(JSON.parse(localStorage.getItem('tasks')!)[0].spentMinutes).toBe(5);expect(JSON.parse(localStorage.getItem('sessions')!)).toHaveLength(1);});
});
