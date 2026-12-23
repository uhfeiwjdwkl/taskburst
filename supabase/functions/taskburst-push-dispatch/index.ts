import { shouldDeliver, reminderPayload } from '../_shared/reminderDelivery.ts';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import webpush from 'npm:web-push@3.6.7';
const reply=(data:unknown,status=200)=>new Response(JSON.stringify(data),{status,headers:{...corsHeaders,'Content-Type':'application/json'}});
const subscriptionSchema=z.object({endpoint:z.string().url(),keys:z.object({p256dh:z.string().min(1).max(200),auth:z.string().min(1).max(200)})});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
 if(req.method!=='POST')return reply({error:'Method not allowed'},405);
 // The connected-project cron uses its publishable key. It can only trigger due work,
 // never choose an account, subscription, notification payload or return private rows.
 if(!req.headers.get('apikey')||req.headers.get('apikey')!==Deno.env.get('SUPABASE_ANON_KEY'))return reply({error:'Invalid scheduler key'},401);
 const input=z.object({action:z.literal('dispatch')}).strict().safeParse(await req.json().catch(()=>null));
 if(!input.success)return reply({error:'Invalid request'},400);
 const publicKey=Deno.env.get('WEB_PUSH_VAPID_PUBLIC_KEY'),privateKey=Deno.env.get('WEB_PUSH_VAPID_PRIVATE_KEY');
 if(!publicKey||!privateKey)return reply({error:'Push keys are not configured'},503);
 const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
 try {
  const now=new Date().toISOString();
  const {data:rows,error}=await db.from('taskburst_push_queue').select('id,user_id,device_id,entity_key,kind,title,path,attempts,alert_at').is('sent_at',null).lte('alert_at',now).lte('next_attempt_at',now).lt('attempts',5).order('alert_at').limit(100);
  if(error)throw error;
  for(const row of rows||[]){
   // Claim with optimistic concurrency; overlapping invocations cannot send the same row.
   const claim=await db.from('taskburst_push_queue').update({attempts:row.attempts+1,next_attempt_at:new Date(Date.now()+10*60000).toISOString()}).eq('id',row.id).eq('attempts',row.attempts).is('sent_at',null).lte('next_attempt_at',now).select('id').maybeSingle();
   if(claim.error||!claim.data)continue;
   const {data:device,error:deviceError}=await db.from('taskburst_push_devices').select('token,enabled,preferences,origin').eq('id',row.device_id).single();
   if(deviceError)continue;
   if(!shouldDeliver(device,row.kind)||Date.now()-new Date(row.alert_at).getTime()>24*3600000){await db.from('taskburst_push_queue').update({sent_at:now}).eq('id',row.id);continue;}
   try{
    const reminderId=row.kind==='reminder'?row.entity_key.slice('reminder:'.length):null;
    const reminder=reminderId?(await db.from('taskburst_reminders').select('entity_key,description,urgency').eq('id',reminderId).eq('user_id',row.user_id).maybeSingle()).data:null;
    if(reminderId&&!reminder){await db.from('taskburst_push_queue').update({sent_at:now}).eq('id',row.id);continue;}
    const payload=reminderPayload(row.entity_key,reminder);
    const {entityKey,path}=payload;
    const inbox=await db.from('taskburst_notifications').upsert({user_id:row.user_id,entity_key:row.entity_key,linked_entity_key:reminder?.entity_key||null,reminder_id:reminderId,title:row.title,description:reminder?.description||'',urgency:reminder?.urgency||'normal',alert_at:row.alert_at},{onConflict:'user_id,entity_key,alert_at',ignoreDuplicates:true});
    if(inbox.error)throw inbox.error;
    const subscription=subscriptionSchema.parse(JSON.parse(device.token));
    const endpoint=new URL(subscription.endpoint);
    if(endpoint.protocol!=='https:'||!(['fcm.googleapis.com','updates.push.services.mozilla.com','web.push.apple.com'].includes(endpoint.hostname)||endpoint.hostname.endsWith('.notify.windows.com')))throw new Error('Unsupported subscription');
    await webpush.sendNotification(subscription,JSON.stringify({title:row.title,body:`${payload.urgency} · ${payload.description.replace(/<[^>]*>/g,'')||'TaskBurst reminder'}`,tag:`${row.entity_key}:${row.alert_at}`,path,entityKey,urgency:reminder?.urgency||'normal',linked:Boolean(reminder?.entity_key)}),{vapidDetails:{subject:'https://task-burst.lovable.app',publicKey,privateKey},TTL:3600,urgency:payload.urgency==='urgent'?'high':payload.urgency==='low'?'low':'normal',timeout:10000});
    await db.from('taskburst_push_queue').update({sent_at:new Date().toISOString()}).eq('id',row.id);
   }catch(e){
    const status=(e as {statusCode?:number}).statusCode;
    if(status===404||status===410){await db.from('taskburst_push_devices').update({enabled:false}).eq('id',row.device_id);await db.from('taskburst_push_queue').update({sent_at:now}).eq('id',row.id);}
    else await db.from('taskburst_push_queue').update({next_attempt_at:new Date(Date.now()+5*60000).toISOString()}).eq('id',row.id);
   }
  }
  await db.rpc('taskburst_disarm_dispatch');
  return reply({ok:true});
 }catch{return reply({error:'Could not process due alerts'},500);}
});
