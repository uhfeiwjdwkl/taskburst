import { ReminderButton } from './ReminderButton';
import { useState, useEffect } from 'react';
import { Bell, ChevronDown } from 'lucide-react';
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from './ui/collapsible';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { readPushPreferences } from '@/lib/webPush';
import { readItemAlertRules, saveItemAlertRule, ItemAlertRule } from '@/lib/notificationRules';
import { toast } from 'sonner';
export function ItemNotificationMenu({entityKey,itemTitle,itemDescription}:{entityKey:string;itemTitle?:string;itemDescription?:string}) {
 const [enabled,setEnabled]=useState(()=>readPushPreferences().enabled);
 useEffect(()=>{const reload=()=>setEnabled(readPushPreferences().enabled);window.addEventListener('pushPreferencesUpdated',reload);return()=>window.removeEventListener('pushPreferencesUpdated',reload);},[]);
 const [rule,setRule]=useState<ItemAlertRule>(()=>readItemAlertRules()[entityKey]||{mode:'default',offsets:[0],custom:[]});
 const [offsets,setOffsets]=useState(()=>rule.offsets.join(', '));
 useEffect(()=>{const next=readItemAlertRules()[entityKey]||{mode:'default' as const,offsets:[0],custom:[]};setRule(next);setOffsets(next.offsets.join(', '));},[entityKey]);

 const save=()=>{const values=offsets.split(',').map(v=>Number(v.trim()));if(rule.mode==='custom'&&(rule.custom.length===0||rule.custom.some(v=>!v||!Number.isFinite(new Date(v).getTime())))){toast.error('Add a valid custom alert time.');return;}if(rule.mode==='offsets'&&(values.length>10||values.some(v=>!Number.isInteger(v)||v<0||v>10080))){toast.error('Use up to 10 minute offsets between 0 and 10080.');return;}saveItemAlertRule(entityKey,{...rule,offsets:values,custom:rule.custom.map(d=>new Date(d).toISOString())});toast.success('Item alerts saved');};
 return <><ReminderButton entityKey={entityKey} itemTitle={itemTitle} itemDescription={itemDescription}/>{enabled && <Collapsible className="border rounded-md p-2 my-2"><CollapsibleTrigger className="flex items-center gap-2 text-sm"><Bell className="h-3.5 w-3.5"/>Item notifications<ChevronDown className="h-3.5 w-3.5"/></CollapsibleTrigger><CollapsibleContent className="space-y-2 pt-2">
  <div className="flex flex-wrap gap-1">{(['default','off','offsets','custom'] as const).map(mode=><Button key={mode} size="sm" variant={rule.mode===mode?'default':'outline'} onClick={()=>setRule({...rule,mode})}>{{default:'Use settings',off:'Off',offsets:'Before start',custom:'Custom times'}[mode]}</Button>)}</div>
  {rule.mode==='offsets'&&<Input aria-label="Item alert minutes before start" value={offsets} onChange={e=>setOffsets(e.target.value)} placeholder="0, 5, 30"/>}
  {rule.mode==='custom'&&<>{rule.custom.map((date,index)=><div key={index} className="flex gap-1"><Input aria-label={`Custom alert ${index+1}`} type="datetime-local" value={date.includes('Z')?new Date(new Date(date).getTime()-new Date(date).getTimezoneOffset()*60000).toISOString().slice(0,16):date} onChange={e=>setRule({...rule,custom:rule.custom.map((v,i)=>i===index?e.target.value:v)})}/><Button size="sm" variant="outline" onClick={()=>setRule({...rule,custom:rule.custom.filter((_,i)=>i!==index)})}>Remove</Button></div>)}<Button size="sm" variant="outline" disabled={rule.custom.length>=10} onClick={()=>setRule({...rule,custom:[...rule.custom,'']})}>Add alert time</Button></>}
  <Button size="sm" onClick={save}>Save item alerts</Button>
 </CollapsibleContent></Collapsible>}</>;
}
