import {describe,it,expect,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
function worker(){
 const listeners:Record<string,(e:any)=>void>={};const showNotification=vi.fn().mockResolvedValue(undefined);const postMessage=vi.fn();const navigate=vi.fn().mockResolvedValue(undefined);const focus=vi.fn().mockResolvedValue(undefined);const openWindow=vi.fn();
 const self={location:{origin:'https://task-burst.lovable.app'},registration:{showNotification},addEventListener:(name:string,fn:(e:any)=>void)=>listeners[name]=fn,clients:{matchAll:vi.fn().mockResolvedValue([{url:'https://task-burst.lovable.app/',postMessage,navigate,focus}]),openWindow}};
 runInNewContext(readFileSync('public/taskburst-push-sw.js','utf8'),{self,URL});return {listeners,showNotification,postMessage,navigate,focus,openWindow};
}
describe('Push notification actions',()=>{
 it('shows a Go to item action and informs the open app when delivered',async()=>{const w=worker();let work:Promise<void>;const data={title:'Read',body:'urgent · Chapter 1',tag:'reminder:r',linked:true,path:'/?item=subtask%3As'};w.listeners.push({data:{json:()=>data},waitUntil:(p:Promise<void>)=>work=p});await work!;expect(w.showNotification).toHaveBeenCalledWith('Read',expect.objectContaining({body:'urgent · Chapter 1',actions:[{action:'open-item',title:'Go to item'}],data:{path:'/?item=subtask%3As'}}));expect(w.postMessage).toHaveBeenCalledWith(expect.objectContaining({type:'taskburst-push',path:'/?item=subtask%3As'}));});
 it('clicking an alert opens and focuses its linked item',async()=>{const w=worker();let work:Promise<void>;w.listeners.notificationclick({notification:{close:vi.fn(),data:{path:'/?item=subtask%3As'}},waitUntil:(p:Promise<void>)=>work=p});await work!;expect(w.navigate).toHaveBeenCalledWith('https://task-burst.lovable.app/?item=subtask%3As');expect(w.focus).toHaveBeenCalledOnce();});
 it('does not navigate to an external notification link',()=>{const w=worker();const waitUntil=vi.fn();w.listeners.notificationclick({notification:{close:vi.fn(),data:{path:'https://example.com/'}},waitUntil});expect(waitUntil).not.toHaveBeenCalled();});
});
