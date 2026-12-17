import { site } from '@/lib/site';
import { LoginForm } from './LoginForm';

export const metadata = {
  title: `Sign in to ${site.name}`,
  description: `Sign in to your ${site.name} workspace.`,
  robots: {
    index: false,
    follow: false,
  },
};

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <LoginForm />
    </main>
  );
}
