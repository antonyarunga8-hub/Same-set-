import {
  createUserWithEmailAndPassword,
  getMultiFactorResolver,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  TotpMultiFactorGenerator,
  type MultiFactorError,
  type MultiFactorResolver,
} from 'firebase/auth';
import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { Logo } from '../shell';
import { Symbol } from '../brand';
import { StageArt } from '../card';
import { auth, post, useAuth, useMe, useRefresh } from '../lib';
import { Button, Check, Form, Loading, Text, useAction, useToast } from '../ui';
import { useTitle } from './public';

const MSG: Record<string, string> = {
  'auth/invalid-credential': 'That email and password do not match.',
  'auth/wrong-password': 'That email and password do not match.',
  'auth/user-not-found': 'That email and password do not match.',
  'auth/email-already-in-use': 'You may already have an account. Try signing in.',
  'auth/weak-password': 'Use at least 10 characters.',
  'auth/password-does-not-meet-requirements': 'Use at least 10 characters with a mix of letters and numbers.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes.',
  'auth/network-request-failed': 'You appear to be offline.',
  'auth/invalid-verification-code': 'That code is not right. Check your authenticator app.',
  'auth/requires-recent-login': 'Sign out and in again, then retry.',
};
export const authError = (e: unknown) =>
  new Error(MSG[(e as { code?: string }).code ?? ''] ?? 'That did not work. Try again.');
export const nextPath = (p: URLSearchParams) => {
  const n = p.get('next') ?? '/app';
  return /^\/(?![/\\])/.test(n) ? n : '/app';
};
const Frame = ({ title, children }: { title: string; children: React.ReactNode }) => {
  useTitle(title);
  return (
    <div className="grid min-h-dvh md:grid-cols-[1fr_1.1fr]">
      <div className="flex flex-col px-5 py-6 sm:px-12">
        <Logo />
        <main className="m-auto w-full max-w-sm py-10">
          <h1 className="mb-7 !text-4xl">{title}</h1>
          {children}
        </main>
      </div>
      <div className="relative isolate hidden bg-[#070b1a] md:block">
        <StageArt seed="front-row-9" />
        <div className="grid h-full place-content-center justify-items-center gap-8 pb-[12%] text-white">
          <Symbol size={168} mono className="drop-shadow-[0_6px_40px_#000a]" />
          <p className="show text-center text-2xl leading-tight">
            Your music.
            <br />
            Your people.
            <br />
            Your history.
          </p>
        </div>
      </div>
    </div>
  );
};

export function Login() {
  const [p] = useSearchParams();
  const { ready, user } = useAuth();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [code, setCode] = useState('');
  const [mfa, setMfa] = useState<MultiFactorResolver | null>(null);
  const toast = useToast();
  const a = useAction(async () => {
    try {
      await signInWithEmailAndPassword(auth, email.trim(), pw);
    } catch (e) {
      if ((e as { code: string }).code === 'auth/multi-factor-auth-required') {
        setMfa(getMultiFactorResolver(auth, e as MultiFactorError));
        return;
      }
      throw authError(e);
    }
  });
  const b = useAction(async () => {
    const h = mfa!.hints.find((x) => x.factorId === TotpMultiFactorGenerator.FACTOR_ID);
    if (!h) throw new Error('This account uses a second step we do not support here.');
    try {
      await mfa!.resolveSignIn(TotpMultiFactorGenerator.assertionForSignIn(h.uid, code.trim()));
    } catch (e) {
      throw authError(e);
    }
  });
  if (ready && user) return <Navigate to={nextPath(p)} replace />;
  if (mfa)
    return (
      <Frame title="Enter your code">
        <Form on={() => b.mutate()}>
          <Text
            label="6-digit code from your authenticator app"
            value={code}
            on={setCode}
            auto="one-time-code"
            required
            max={6}
          />
          <Button type="submit" kind="main" busy={b.isPending} className="w-full">
            Continue
          </Button>
        </Form>
      </Frame>
    );
  return (
    <Frame title="Welcome back">
      <Form on={() => a.mutate()}>
        <Text label="Email" type="email" auto="email" value={email} on={setEmail} required />
        <Text label="Password" type="password" auto="current-password" value={pw} on={setPw} required />
        <Button type="submit" kind="main" busy={a.isPending} className="w-full">
          Sign in
        </Button>
      </Form>
      <div className="mt-5 flex flex-wrap justify-between gap-3">
        <button
          className="link"
          onClick={async () => {
            if (!email) return toast('Enter your email first.', true);
            await sendPasswordResetEmail(auth, email.trim()).catch(() => {});
            toast('If that address has an account, a reset link is on its way.');
          }}
        >
          Forgot password
        </button>
        <Link className="link" to={`/register?${p}`}>
          Create an account
        </Link>
      </div>
    </Frame>
  );
}
export function Register() {
  const [p] = useSearchParams();
  const { ready, user } = useAuth();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const a = useAction(async () => {
    if (pw.length < 10) throw new Error('Use at least 10 characters.');
    try {
      const c = await createUserWithEmailAndPassword(auth, email.trim(), pw);
      await sendEmailVerification(c.user).catch(() => {});
    } catch (e) {
      throw authError(e);
    }
  });
  if (ready && user) return <Navigate to={`/welcome?next=${encodeURIComponent(nextPath(p))}`} replace />;
  return (
    <Frame title="Start your wallet">
      <Form on={() => a.mutate()}>
        <Text label="Email" type="email" auto="email" value={email} on={setEmail} required />
        <Text
          label="Password"
          type="password"
          auto="new-password"
          help="At least 10 characters."
          value={pw}
          on={setPw}
          required
        />
        <Button type="submit" kind="main" busy={a.isPending} className="w-full">
          Create account
        </Button>
      </Form>
      <p className="mt-5">
        Already a member?{' '}
        <Link className="link" to={`/login?${p}`}>
          Sign in
        </Link>
      </p>
    </Frame>
  );
}
export function Welcome() {
  const [p] = useSearchParams();
  const { ready, user } = useAuth();
  const me = useMe();
  const go = useNavigate();
  const refresh = useRefresh();
  const [v, s] = useState({ displayName: '', handle: '', isAdult: false, acceptTerms: false });
  const a = useAction(() => post('/me/register', v), {
    then: async () => {
      await refresh('/me');
      go(nextPath(p));
    },
  });
  if (!ready || (user && me.isPending))
    return (
      <div className="p-10">
        <Loading />
      </div>
    );
  if (!user) return <Navigate to="/login" replace />;
  if (me.data) return <Navigate to={nextPath(p)} replace />;
  return (
    <Frame title="Who is in the crowd?">
      <Form on={() => a.mutate()}>
        <Text
          label="Name"
          help="What friends call you. You can change it later."
          value={v.displayName}
          on={(x) => s({ ...v, displayName: x })}
          required
          max={60}
        />
        <Text
          label="Handle"
          help="Letters, numbers and underscores."
          value={v.handle}
          on={(x) => s({ ...v, handle: x.toLowerCase() })}
          required
          max={24}
        />
        <Check label="I am 18 or older" value={v.isAdult} on={(x) => s({ ...v, isAdult: x })} />
        <Check
          label={
            <>
              I accept the{' '}
              <Link className="link" to="/help/terms">
                terms
              </Link>{' '}
              and have read the{' '}
              <Link className="link" to="/help/privacy-and-your-data">
                privacy guide
              </Link>
            </>
          }
          value={v.acceptTerms}
          on={(x) => s({ ...v, acceptTerms: x })}
        />
        <Button type="submit" kind="main" busy={a.isPending} className="w-full">
          Open my wallet
        </Button>
      </Form>
      <button className="link mt-5" onClick={() => void signOut(auth)}>
        Use another account
      </button>
    </Frame>
  );
}
