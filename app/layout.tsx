import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'SparkSync — Zero-Signup Peer-to-Peer Watch Party & Video Chat',
  description:
    'Watch together, miles apart. Free peer-to-peer watch party with built-in WebRTC video chat, Any OTT sync, YouTube sync, local file drift-sync, and screen share.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="dark h-full antialiased">
      <body className="min-h-full bg-[#09090b] text-zinc-100 font-sans flex flex-col">
        {children}
      </body>
    </html>
  );
}
