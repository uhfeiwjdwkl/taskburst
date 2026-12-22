import { Input } from './ui/input';
import { Label } from './ui/label';
import { printLayout } from '@/lib/printLayout';
export function PrintLayoutControls({margin,eventHeight,onChange}:{margin:number;eventHeight:number;onChange:(value:{margin:number;eventHeight:number})=>void}) {
 return <div className="flex flex-wrap gap-3"><label className="space-y-1"><Label>Page margin (mm)</Label><Input aria-label="Page margin (mm)" className="w-32" type="number" min={0} max={40} value={margin} onChange={e=>onChange(printLayout(Number(e.target.value),eventHeight))}/></label><label className="space-y-1"><Label>Event box height (px)</Label><Input aria-label="Event box height (px)" className="w-40" type="number" min={48} max={200} value={eventHeight} onChange={e=>onChange(printLayout(margin,Number(e.target.value)))}/></label></div>;
}
