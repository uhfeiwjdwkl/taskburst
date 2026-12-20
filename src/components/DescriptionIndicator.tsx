import { StickyNote } from 'lucide-react';
export function DescriptionIndicator({description}: {description?:string}) {
 const text=typeof description==='string'?description.replace(/<[^>]*>/g,' ').replace(/&nbsp;/g,' ').trim():'';
 if(!text)return null;
 return <span className="inline-flex shrink-0 text-muted-foreground" title={text} aria-label={`Description: ${text}`}><StickyNote className="h-3.5 w-3.5" /></span>;
}
