'use client';

import { useId, useState } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { Package, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import Link from 'next/link';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const router = useRouter();
  const uid = useId();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await signIn('credentials', {
        email, password, redirect: false,
      });
      if (res?.error) {
        setError('Invalid email or password');
      } else {
        router.replace('/');
      }
    } catch {
      setError('Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen mesh-bg flex items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-[18px] text-white mb-4 bg-gradient-to-br from-teal-400 to-teal-600 [box-shadow:inset_0_1px_0_rgba(255,255,255,0.5),0_14px_28px_-14px_hsl(var(--primary)/0.9)]">
            <Package className="w-7 h-7" />
          </div>
          <h1 className="text-2xl font-display font-bold tracking-tight text-foreground">Collection Manager</h1>
          <p className="text-muted-foreground mt-1">Sign in to manage your collections</p>
        </div>
        <form onSubmit={handleSubmit} className="glass-panel p-6 space-y-4">
          {error && <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-2xl">{error}</div>}
          <div>
            <label htmlFor={`${uid}-email`} className="text-sm font-medium text-foreground mb-1.5 block">Email</label>
            <div className="relative">
              <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                id={`${uid}-email`}
                type="email" value={email} onChange={e => setEmail(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 rounded-full glass-field text-foreground focus:ring-2 focus:ring-ring/40 focus:border-ring outline-none transition"
                placeholder="Enter your email" required
              />
            </div>
          </div>
          <div>
            <label htmlFor={`${uid}-password`} className="text-sm font-medium text-foreground mb-1.5 block">Password</label>
            <div className="relative">
              <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <input
                id={`${uid}-password`}
                type={showPw ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 rounded-full glass-field text-foreground focus:ring-2 focus:ring-ring/40 focus:border-ring outline-none transition"
                placeholder="Enter your password" required
              />
              <button type="button" onClick={() => setShowPw(!showPw)} aria-label={showPw ? 'Hide password' : 'Show password'} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                {showPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          <button type="submit" disabled={loading}
            className="w-full py-2.5 rounded-full font-medium text-primary-foreground border border-white/30 [background-image:linear-gradient(to_bottom,hsl(var(--primary)),hsl(var(--primary)/0.88))] [box-shadow:inset_0_1px_0_rgba(255,255,255,0.42),0_8px_18px_-10px_hsl(var(--primary)/0.9)] hover:-translate-y-px transition disabled:opacity-50">
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
          <div className="flex items-center justify-between text-sm">
            <Link href="/forgot-password" className="text-primary hover:underline font-medium">Forgot password?</Link>
            <span className="text-muted-foreground">
              Don&apos;t have an account?{' '}
              <Link href="/signup" className="text-primary hover:underline font-medium">Sign up</Link>
            </span>
          </div>
        </form>
      </div>
    </div>
  );
}
