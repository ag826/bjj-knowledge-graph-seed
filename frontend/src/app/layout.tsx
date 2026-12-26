import './style.css';
import type { Metadata } from 'next';
export const metadata: Metadata = { title: 'Grappling Graph', description: 'Explore the connected knowledge of Brazilian Jiu-Jitsu.' };
export default function Layout({children}: {children: React.ReactNode}) {
  return <html lang="en"><body>{children}</body></html>;
}
