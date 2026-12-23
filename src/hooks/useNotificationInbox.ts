import { useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useKommenszlapfAuth } from '@/lib/kommenszlapfAuth';
import { pushApi } from '@/lib/webPush';
import { InboxNotification, Reminder } from '@/lib/reminderLinks';
export function useReminders(){
 const {user}=useKommenszlapfAuth(); const client=useQueryClient();
 const query=useQuery({queryKey:['reminders',user?.id],enabled:!!user,queryFn:async()=>(await pushApi({action:'list-reminders'})).reminders as Reminder[]});
 useEffect(()=>{const refresh=()=>client.invalidateQueries({queryKey:['reminders']});window.addEventListener('remindersUpdated',refresh);return()=>window.removeEventListener('remindersUpdated',refresh);},[client]);
 return {...query,reminders:query.data||[],signedIn:!!user};
}
export function useNotificationInbox(){
 const {user}=useKommenszlapfAuth(); const client=useQueryClient();
 const query=useQuery({queryKey:['notification-inbox',user?.id],enabled:!!user,refetchInterval:30000,queryFn:async()=>await pushApi({action:'inbox'}) as {notifications:InboxNotification[];unread:number}});
 useEffect(()=>{const refresh=()=>client.invalidateQueries({queryKey:['notification-inbox']});window.addEventListener('notificationInboxUpdated',refresh);return()=>window.removeEventListener('notificationInboxUpdated',refresh);},[client]);
 const markRead=async(ids?:string[])=>{await pushApi({action:'read-notifications',ids});await client.invalidateQueries({queryKey:['notification-inbox']});};
 return {...query,notifications:query.data?.notifications||[],unread:query.data?.unread||0,markRead,signedIn:!!user};
}
