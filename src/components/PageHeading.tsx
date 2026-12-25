import { Home } from 'lucide-react';
import { Link } from 'react-router-dom';
import { buttonVariants } from './ui/button';
export function PageHeading({ title, description, home = true }: { title: string; description?: React.ReactNode; home?: boolean }) {
  return <div className="page-heading">
    {home && <Link to="/" className={buttonVariants({ variant: 'outline', size: 'sm' })}><Home className="mr-2 h-4 w-4" />Home</Link>}
    <div className="min-w-0"><h1 className="page-title">{title}</h1>{description && <p className="page-description">{description}</p>}</div>
  </div>;
}
