import { invalidPastAlert } from '../_shared/reminderDelivery.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
const preferences=z.object({enabled:z.boolean(),leadMinutes:z.number().int().min(0).max(1440),offsets:z.array(z.number().int().min(0).max(10080)).max(10).optional(),allDayTime:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),kinds:z.record(z.boolean())});
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('config')}),
 z.object({action:z.literal('preferences'),device_id:z.string().uuid(),preferences}),
 z.object({action:z.literal('register'),device_id:z.string().uuid(),token:z.string().min(1).max(4096),preferences,origin:z.string().url()}),
 z.object({action:z.literal('disable'),device_id:z.string().uuid()}),
 z.object({action:z.literal('sync'),device_id:z.string().uuid(),preferences,items:z.array(z.object({entity_key:z.string().min(1).max(250),kind:z.enum(['task','subtask','event','recurring','assessment','list','listItem','partial','timetable','project','reminder']),title:z.string().min(1).max(200),alert_at:z.string().datetime()})).max(2000)}),
 z.object({action:z.literal('list-reminders')}),
 z.object({action:z.literal('inbox')}),
 z.object({action:z.literal('read-notifications'),ids:z.array(z.string().uuid()).max(100).optional()}),
 z.object({action:z.literal('save-reminder'),id:z.string().uuid().optional(),title:z.string().trim().min(1).max(200),description:z.string().max(5000),urgency:z.enum(['low','normal','high','urgent']).default('normal'),entity_key:z.string().min(1).max(250).optional(),alert_times:z.array(z.string().datetime()).min(1).max(30)}),
 z.object({action:z.literal('delete-reminder'),id:z.string().uuid()})
]);
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 try {
  const raw=await req.json();
  if(raw?.action==='config')return reply({publicKey:Deno.env.get('WEB_PUSH_VAPID_PRIVATE_KEY') ? Deno.env.get('WEB_PUSH_VAPID_PUBLIC_KEY') || '' : ''});
  const auth=req.headers.get('Authorization');if(!auth?.startsWith('Bearer '))return reply({error:'Sign in required'},401);
  const userClient=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_ANON_KEY')!,{global:{headers:{Authorization:auth}}});
  const {data,error}=await userClient.auth.getClaims(auth.slice(7));if(error||!data?.claims?.sub)return reply({error:'Sign in required'},401);
  const uid=data.claims.sub;const input=schema.safeParse(raw);if(!input.success)return reply({error:input.error.flatten()},400);
  const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');if(!key)return reply({error:'Notification server is not configured'},503);
  const db=createClient(Deno.env.get('SUPABASE_URL')!,key);const b=input.data;
  const arm=async()=>{const r=await db.rpc('taskburst_arm_dispatch',{p_url:`${Deno.env.get('SUPABASE_URL')}/functions/v1/taskburst-push-dispatch`,p_key:Deno.env.get('SUPABASE_ANON_KEY')});if(r.error)throw r.error;};
  const requeue=async()=>{const r=await db.from('taskburst_reminders').select('id').eq('user_id',uid);if(r.error)throw r.error;for(const reminder of r.data||[]){const q=await db.rpc('taskburst_queue_reminder',{p_reminder:reminder.id});if(q.error)throw q.error;}await arm();};
  if(b.action==='inbox'){const r=await db.from('taskburst_notifications').select('*').eq('user_id',uid).order('alert_at',{ascending:false}).limit(10);const count=await db.from('taskburst_notifications').select('id',{count:'exact',head:true}).eq('user_id',uid).is('read_at',null);if(r.error||count.error)throw r.error||count.error;return reply({notifications:r.data,unread:count.count||0});}
  if(b.action==='read-notifications'){let q=db.from('taskburst_notifications').update({read_at:new Date().toISOString()}).eq('user_id',uid).is('read_at',null);if(b.ids)q=q.in('id',b.ids);const r=await q;if(r.error)throw r.error;return reply({ok:true});}
  if(b.action==='list-reminders'){const r=await db.from('taskburst_reminders').select('*').eq('user_id',uid).order('created_at',{ascending:false});if(r.error)throw r.error;return reply({reminders:r.data});}
  if(b.action==='save-reminder'){
   const previous=b.id?await db.from('taskburst_reminders').select('alert_times').eq('id',b.id).eq('user_id',uid).single():null;
   if(previous?.error)return reply({error:'Reminder not found'},404);
   if(invalidPastAlert(b.alert_times,previous?.data?.alert_times||[],Date.now()))return reply({error:'New alert times must be in the future'},400);
   const record={user_id:uid,title:b.title,description:b.description,urgency:b.urgency,entity_key:b.entity_key||null,alert_times:[...new Set(b.alert_times)]};
   const r=b.id?await db.from('taskburst_reminders').update(record).eq('id',b.id).eq('user_id',uid).select().single():await db.from('taskburst_reminders').insert(record).select().single();if(r.error)throw r.error;const q=await db.rpc('taskburst_queue_reminder',{p_reminder:r.data.id});if(q.error)throw q.error;await arm();return reply({reminder:r.data});
  }
  if(b.action==='delete-reminder'){const r=await db.from('taskburst_reminders').delete().eq('id',b.id).eq('user_id',uid);if(r.error)throw r.error;const q=await db.from('taskburst_push_queue').delete().eq('user_id',uid).eq('entity_key',`reminder:${b.id}`).is('sent_at',null);if(q.error)throw q.error;return reply({ok:true});}
  if(b.action==='config')return reply({error:'Invalid request'},400);
  if(b.action==='preferences'){const r=await db.from('taskburst_push_devices').update({preferences:b.preferences}).eq('user_id',uid).eq('device_id',b.device_id);if(r.error)throw r.error;await requeue();return reply({ok:true});}
  if(b.action==='register'){
   let subscription;try{subscription=JSON.parse(b.token);}catch{return reply({error:'Invalid push subscription'},400);}
   const valid=z.object({endpoint:z.string().url(),keys:z.object({p256dh:z.string().min(1).max(200),auth:z.string().min(1).max(200)})}).safeParse(subscription);
   if(!valid.success)return reply({error:'Invalid push subscription'},400);
   const endpoint=new URL(valid.data.endpoint);
   const hosts=['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'];
   if(endpoint.protocol!=='https:'||!(hosts.includes(endpoint.hostname)||endpoint.hostname.endsWith('.notify.windows.com')))return reply({error:'Unsupported push service'},400);
   const origin=new URL(b.origin);if(origin.protocol!=='https:'&&origin.hostname!=='localhost')return reply({error:'Secure app origin required'},400);
   const r=await db.from('taskburst_push_devices').upsert({user_id:uid,device_id:b.device_id,token:b.token,enabled:true,preferences:b.preferences,origin:origin.origin},{onConflict:'user_id,device_id'});if(r.error)throw r.error;await requeue();return reply({ok:true});
  }
  if(b.action==='disable'){const r=await db.from('taskburst_push_devices').update({enabled:false}).eq('user_id',uid).eq('device_id',b.device_id);if(r.error)throw r.error;await requeue();return reply({ok:true});}
  const r=await db.from('taskburst_push_devices').update({preferences:b.preferences,enabled:b.preferences.enabled}).eq('user_id',uid).eq('device_id',b.device_id).select('id').single();if(r.error)throw r.error;
  const reminders=await db.from('taskburst_reminders').select('id,title,alert_times').eq('user_id',uid);if(reminders.error)throw reminders.error;
  const items=b.items.filter(i=>b.preferences.enabled&&b.preferences.kinds[i.kind]);
  if(b.preferences.enabled&&b.preferences.kinds.reminder)for(const reminder of reminders.data||[])for(const time of reminder.alert_times)if(new Date(time)>new Date())items.push({entity_key:`reminder:${reminder.id}`,kind:'reminder',title:reminder.title,alert_at:time});
  const unique=[...new Map(items.map(i=>[`${i.entity_key}|${i.alert_at}`,i])).values()].slice(0,2000);
  const result=await db.rpc('taskburst_replace_push_queue',{p_device:r.data.id,p_items:unique});if(result.error)throw result.error;await arm();
  return reply({ok:true,count:unique.length});
 }catch(e){console.error('Notification request failed:',e instanceof Error?e.message:'Request failed');return reply({error:e instanceof Error?e.message:'Notification request failed'},500);}
});
