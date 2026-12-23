import {useSearchParams,useNavigate} from 'react-router-dom';
import {useReminders} from '@/hooks/useNotificationInbox';
import {resolveReminderItem,itemPath} from '@/lib/reminderLinks';
import {Dialog,DialogContent,DialogHeader,DialogTitle,DialogDescription} from './ui/dialog';
import {Button} from './ui/button';
import {ReminderButton} from './ReminderButton';
import {UrgencyBadge} from './NotificationBell';
import {sanitizeHtml} from '@/lib/sanitizeHtml';
import TaskDetailsViewDialog from './TaskDetailsViewDialog';
import EventDetailsViewDialog from './EventDetailsViewDialog';
import {SubtaskFullDetailsDialog} from './SubtaskFullDetailsDialog';
import {PartialSlotDialog} from './PartialSlotDialog';
export function NotificationItemTarget(){
 const [params,setParams]=useSearchParams();const navigate=useNavigate();const {reminders,isLoading,signedIn}=useReminders();
 const key=params.get('item');const alert=params.get('notification');const reminder=reminders.find(r=>`reminder:${r.id}`===alert);const target=resolveReminderItem(key);
 const close=()=>setParams(p=>{const next=new URLSearchParams(p);next.delete('item');next.delete('notification');return next;},{replace:true});
 if(!key&&!alert)return null;
 if(target?.kind==='task')return <TaskDetailsViewDialog task={target.item} open onClose={close}/>;
 if(target?.kind==='event'||target?.kind==='recurring')return <EventDetailsViewDialog event={target.item} open onClose={close}/>;
 if(target?.kind==='subtask')return <SubtaskFullDetailsDialog subtask={target.item} parentTaskName={target.parent?.name} open onClose={close} onGoToParentTask={()=>navigate(itemPath(`task:${target.parent.id}`))}/>;
 if(target?.kind==='partial')return <PartialSlotDialog slot={target.item} open onClose={close}/>;
 return <Dialog open onOpenChange={open=>!open&&close()}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{target?.title||reminder?.title||'Reminder details'}</DialogTitle><DialogDescription>{target?'Linked item details':reminder?'Reminder alert details':alert&&isLoading?'Loading reminder…':!signedIn?'Sign in to view this reminder.':'This item is not available on this device. Sync your account or check Recently Deleted.'}</DialogDescription></DialogHeader>{(target?.description||reminder?.description)&&<div className="text-sm" dangerouslySetInnerHTML={{__html:sanitizeHtml(target?.description||reminder?.description||'')}}/>}{reminder&&<><UrgencyBadge value={reminder.urgency}/><ReminderButton reminder={reminder}/>{reminder.entity_key&&<Button onClick={()=>navigate(itemPath(reminder.entity_key!))}>Go to item</Button>}</>}{target&&<><ReminderButton entityKey={key!} itemTitle={target.title} itemDescription={target.description}/><Button variant="outline" onClick={()=>{close();navigate(target.page);}}>Open {target.kind==='listItem'?'list':target.kind} page</Button></>}</DialogContent></Dialog>;
}
