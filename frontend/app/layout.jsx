import './globals.css';

export const metadata = {
  title: 'LinkedIn Autopilot — AI Content & Publishing Platform',
  description: 'Manage Personal LinkedIn and Hawkative Solutions autonomously.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}
