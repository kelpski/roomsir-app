import { Link } from 'react-router-dom';
import { MapPinOff } from 'lucide-react';
import { buttonVariants } from '@/components/ui/button';
import { Empty } from '@/components/ui/misc';
export default function NotFound() {
  return <Empty icon={MapPinOff} title="This page doesn’t exist" action={<Link to="/" className={buttonVariants()}>Go to Roomsir</Link>}>The link may be old or mistyped.</Empty>;
}
