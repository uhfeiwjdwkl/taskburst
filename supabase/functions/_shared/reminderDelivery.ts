export function shouldDeliver(device:{enabled:boolean;preferences?:{enabled?:boolean;kinds?:Record<string,boolean>}},kind:string){return device.enabled&&device.preferences?.enabled===true&&device.preferences?.kinds?.[kind]!==false;}
export function reminderPayload(sourceKey:string,reminder?:{entity_key?:string;description?:string;urgency?:string}|null){
 const linked=Boolean(reminder?.entity_key);const entityKey=reminder?.entity_key||sourceKey;
 return {entityKey,linked,description:reminder?.description||'',urgency:reminder?.urgency||'normal',path:linked?`/?item=${encodeURIComponent(entityKey)}`:`/?notification=${encodeURIComponent(sourceKey)}`};
}
export function invalidPastAlert(times:string[],previous:string[],now:number){return times.some(t=>Date.parse(t)<=now&&!previous.includes(t));}
