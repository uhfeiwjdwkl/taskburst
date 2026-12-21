import { FileText } from 'lucide-react';
export function DescriptionIndicator({text,description}:{text?:string;description?:string}) {
  const value=text ?? description;
  if (typeof value!=='string' || !value.replace(/<[^>]*>/g,'').replace(/&nbsp;/gi,' ').trim()) return null;
  return <span title="Has description" aria-label="Has description" className="inline-flex shrink-0 text-muted-foreground"><FileText aria-hidden="true" className="h-3.5 w-3.5" /></span>;
}
