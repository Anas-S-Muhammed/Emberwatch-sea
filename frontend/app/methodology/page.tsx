import Link from 'next/link';
import Methodology from '@/components/Methodology';
export default function Page() {
  return <main className="standalone-method"><Link href="/" className="back-link">← Back to workspace</Link><Methodology/></main>;
}
