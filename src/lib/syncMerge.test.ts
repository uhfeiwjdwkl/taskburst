import { describe, expect, it } from 'vitest';
import { mergeSyncValue, mergeQueuedCollection } from './syncMerge';
describe('Offline collection reconciliation', () => {
 it('keeps mobile additions and different offline desktop additions together',()=>{const old=[{id:'original',title:'Original'}]; const local=[...old,{id:'desktop',title:'Offline'}]; const remote=[...old,{id:'mobile',title:'Online'}]; expect(mergeSyncValue(old,local,remote).map((i:any)=>i.id)).toEqual(['original','desktop','mobile']);});
 it('preserves intentional local deletion without dropping remote additions',()=>{expect(mergeSyncValue([{id:'a'}],[],[{id:'a'},{id:'b'}])).toEqual([{id:'b'}]);});
 it('does not resurrect an unchanged remotely deleted item',()=>{expect(mergeSyncValue([{id:'a'}],[{id:'a'}],[])).toEqual([]);});
 it('merges independent edits and nested list-item additions',()=>{const base=[{id:'l',title:'List',items:[{id:'a',completed:false}]}];const local=[{...base[0],title:'Renamed',items:[...base[0].items,{id:'offline'}]}];const remote=[{...base[0],items:[{id:'a',completed:true},{id:'online'}]}];expect(mergeSyncValue(base,local,remote)).toEqual([{id:'l',title:'Renamed',items:[{id:'a',completed:true},{id:'offline'},{id:'online'}]}]);});
 it('conservatively keeps both additions in a legacy queue with no baseline',()=>{expect(JSON.parse(mergeQueuedCollection(undefined,'[{"id":"desktop"}]',[{id:'mobile'}])!).map((i:any)=>i.id)).toEqual(['desktop','mobile']);});
});
