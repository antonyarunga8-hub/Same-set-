import { collection, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import {
  Bell,
  CalendarDays,
  CreditCard,
  Disc3,
  GraduationCap,
  Headphones,
  House,
  LogOut,
  MessageCircle,
  Moon,
  PenLine,
  SlidersHorizontal,
  Shield,
  Sun,
  Users,
  UsersRound,
  WalletCards,
  CircleHelp,
  Settings as Cog,
  Menu,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { signOut } from 'firebase/auth';
import { Link, Navigate, NavLink, Outlet, useLocation } from 'react-router';
import { auth, db, useAuth, useMe, type Me } from './lib';
import { Lockup, Splash } from './brand';
import { Avatar, Modal, Problem } from './ui';

export const Logo = () => (
  <Link to="/" className="flex min-h-11 items-center" aria-label="Same Set home">
    <span className="sm:hidden">
      <Lockup height={30} />
    </span>
    <span className="hidden sm:block">
      <Lockup height={36} />
    </span>
  </Link>
);
const stored = () => {
  try {
    return localStorage.getItem('theme');
  } catch {
    return null;
  }
};
export function applyTheme(t = stored() ?? 'dark') {
  document.documentElement.dataset.theme = t;
}
export function ThemeButton() {
  const [t, set] = useState(document.documentElement.dataset.theme);
  const n = t === 'dark' ? 'light' : 'dark';
  return (
    <button
      className="grid size-11 place-items-center rounded-full hover:bg-raise"
      aria-label={`Use ${n} theme`}
      onClick={() => {
        try {
          localStorage.setItem('theme', n);
        } catch {
          /* private mode */
        }
        applyTheme(n);
        set(n);
      }}
    >
      {t === 'dark' ? <Sun size={20} /> : <Moon size={20} />}
    </button>
  );
}
function Scroll() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}
const Skip = () => (
  <a href="#main" className="btn btn-main fixed left-4 top-3 z-50 -translate-y-24 focus:translate-y-0">
    Skip to content
  </a>
);

const PUBLIC = [
  ['/events', 'Concerts'],
  ['/artists', 'Artists'],
  ['/stories', 'Stories'],
  ['/verify', 'Verify an autograph'],
] as const;
export function PublicShell() {
  const { user } = useAuth();
  const [open, set] = useState(false);
  const loc = useLocation();
  useEffect(() => set(false), [loc.pathname]);
  return (
    <>
      <Skip />
      <Scroll />
      <header className="glass sticky top-0 z-40">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Main" className="hidden gap-7 lg:flex">
            {PUBLIC.map(([to, l]) => (
              <NavLink
                key={to}
                to={to}
                className={({ isActive }) => `py-2 font-medium ${isActive ? '' : 'text-dim hover:text-ink'}`}
              >
                {l}
              </NavLink>
            ))}
          </nav>
          <div className="flex items-center gap-1">
            <span className="max-[359px]:hidden">
              <ThemeButton />
            </span>
            {user ? (
              <Link to="/app" className="btn btn-main !hidden sm:!inline-flex">
                Open wallet
              </Link>
            ) : (
              <>
                <Link to="/login" className="btn btn-text !hidden sm:!inline-flex">
                  Sign in
                </Link>
                <Link to="/register" className="btn btn-main">
                  Join
                </Link>
              </>
            )}
            <button
              className="grid size-11 place-items-center lg:hidden"
              aria-label="Menu"
              aria-expanded={open}
              onClick={() => set(!open)}
            >
              <Menu />
            </button>
          </div>
        </div>
        {open && (
          <nav aria-label="Menu" className="grid border-t border-line px-4 py-2 lg:hidden">
            {[...PUBLIC, ['/help', 'Help'], user ? ['/app', 'Open wallet'] : ['/login', 'Sign in']].map(([to, l]) => (
              <Link key={to} to={to!} className="py-3 font-medium">
                {l}
              </Link>
            ))}
          </nav>
        )}
      </header>
      <main id="main" className="mx-auto min-h-[70dvh] max-w-6xl px-4 py-10 sm:px-6">
        <Outlet />
      </main>
      <footer className="mt-16 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-4 py-8 text-dim sm:px-6">
          <div className="grid gap-2 text-ink">
            <Lockup height={30} />
            <span className="text-dim">Your music. Your people. Your history.</span>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2">
            {[
              ['/help', 'Help'],
              ['/help/privacy-and-your-data', 'Privacy'],
              ['/studio/apply', 'For artists'],
              ['/help/terms', 'Terms'],
            ].map(([to, l]) => (
              <Link key={to} to={to!} className="hover:text-ink">
                {l}
              </Link>
            ))}
          </nav>
        </div>
      </footer>
    </>
  );
}

export function Gate({ children }: { children: (me: Me) => ReactNode }) {
  const { ready, user } = useAuth();
  const me = useMe();
  const loc = useLocation();
  if (!ready) return <Splash />;
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (me.error?.code === 'no_profile')
    return <Navigate to={`/welcome?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
  if (me.error && !me.data)
    return (
      <div className="mx-auto max-w-2xl p-8">
        <Problem error={me.error} retry={() => void me.refetch()} />
        <div className="mt-4 text-center">
          <button className="btn btn-text" onClick={() => void signOut(auth)}>
            Sign out
          </button>
        </div>
      </div>
    );
  return me.data ? <>{children(me.data)}</> : <Splash />;
}
function useUnread(uid: string) {
  const [n, set] = useState(0);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, 'notifications'), where('uid', '==', uid), orderBy('at', 'desc'), limit(50)),
        (s) => set(s.docs.filter((d) => !d.data().read).length),
        () => set(0),
      ),
    [uid],
  );
  return n;
}
const TABS = [
  ['/app', 'Home', House],
  ['/app/wallet', 'Wallet', WalletCards],
  ['/app/people', 'People', Users],
  ['/app/messages', 'Messages', MessageCircle],
  ['/app/community', 'Community', UsersRound],
] as const;
export function AppShell() {
  return <Gate>{(me) => <Inner me={me} />}</Gate>;
}
function Inner({ me }: { me: Me }) {
  const unread = useUnread(me.uid);
  const [menu, setMenu] = useState(false);
  const loc = useLocation();
  useEffect(() => setMenu(false), [loc.pathname]);
  const more = [
    ['/app/music', 'My Music', Headphones],
    ['/app/academy', 'Academy', GraduationCap],
    ['/app/dj', 'DJ Studio', SlidersHorizontal],
    ['/app/pay', 'Same Set Wallet', CreditCard],
    ['/events', 'Concerts', CalendarDays],
    ['/artists', 'Artists', Disc3],
    ...(me.artists.length ? [['/studio', 'Artist studio', PenLine] as const] : []),
    ...(me.permissions.length ? [['/admin', 'Admin', Shield] as const] : []),
    ['/help', 'Help', CircleHelp],
    ['/app/settings', 'Settings', Cog],
  ] as const;
  const item = ([to, l, I]: readonly [string, string, typeof House]) => (
    <NavLink
      key={to}
      to={to}
      end={to === '/app'}
      className={({ isActive }) =>
        `flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium ${isActive ? 'bg-raise' : 'text-dim hover:text-ink'}`
      }
    >
      <I size={20} aria-hidden />
      {l}
    </NavLink>
  );
  return (
    <>
      <Skip />
      <Scroll />
      <div className="lg:grid lg:grid-cols-[15.5rem_1fr]">
        <aside className="sticky top-0 hidden h-[calc(100dvh-var(--strip,0px))] flex-col overflow-y-auto border-r border-line px-3 py-5 lg:flex">
          <div className="mb-7 px-3">
            <Logo />
          </div>
          <nav aria-label="App" className="grid gap-1">
            {TABS.map(item)}
          </nav>
          <nav aria-label="More" className="mt-6 grid gap-1 border-t border-line pt-6">
            {more.map(item)}
          </nav>
          <div className="mt-auto flex items-center gap-3 px-3">
            <Link to="/app/profile" className="flex min-w-0 flex-1 items-center gap-3">
              <Avatar p={me.profile} size={38} />
              <span className="truncate font-medium">{me.profile.displayName}</span>
            </Link>
            <button
              className="grid size-10 place-items-center text-dim hover:text-ink"
              aria-label="Sign out"
              onClick={() => void signOut(auth)}
            >
              <LogOut size={18} />
            </button>
          </div>
        </aside>
        <div className="min-w-0">
          <div className="glass sticky top-0 z-30 flex h-16 items-center justify-between px-4 lg:static lg:h-auto lg:justify-end lg:bg-transparent lg:px-8 lg:pt-5 lg:backdrop-blur-none">
            <div className="lg:hidden">
              <Logo />
            </div>
            <div className="flex items-center">
              <ThemeButton />
              <Link
                to="/app/notifications"
                className="relative grid size-11 place-items-center rounded-full hover:bg-raise"
                aria-label={`Notifications, ${unread} unread`}
              >
                <Bell size={20} />
                {unread > 0 && (
                  <span className="absolute right-1 top-1 grid min-w-5 place-items-center rounded-full bg-blue px-1 text-xs font-bold text-on-blue">
                    {unread > 9 ? '9+' : unread}
                  </span>
                )}
              </Link>
              <button
                className="grid size-11 place-items-center lg:hidden"
                aria-label="More"
                onClick={() => setMenu(true)}
              >
                <Menu />
              </button>
            </div>
          </div>
          {!me.emailVerified && <VerifyBanner />}
          <main id="main" className="mx-auto max-w-5xl px-4 pb-28 pt-6 sm:px-8 lg:pb-16 lg:pt-4">
            <Outlet context={me} />
          </main>
        </div>
      </div>
      <nav
        aria-label="Tabs"
        className="fixed inset-x-0 bottom-0 bg-bg z-30 grid grid-cols-5 border-t border-line pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {TABS.map(([to, l, I]) => (
          <NavLink
            key={to}
            to={to}
            end={to === '/app'}
            className={({ isActive }) =>
              `grid min-h-15 place-items-center content-center gap-0.5 text-[0.8rem] font-medium ${isActive ? 'text-ink' : 'text-dim'}`
            }
          >
            {({ isActive }) => (
              <>
                <I size={22} strokeWidth={isActive ? 2.6 : 1.9} aria-hidden />
                {l}
              </>
            )}
          </NavLink>
        ))}
      </nav>
      {menu && (
        <Modal title="More" close={() => setMenu(false)}>
          <nav className="grid gap-1" aria-label="More">
            {[['/app/profile', 'Your profile', Users] as const, ...more].map(item)}
            <button
              className="flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium text-dim"
              onClick={() => void signOut(auth)}
            >
              <LogOut size={20} />
              Sign out
            </button>
          </nav>
        </Modal>
      )}
    </>
  );
}
function VerifyBanner() {
  const [s, set] = useState('');
  return (
    <div className="bg-raise px-4 py-3 text-center">
      Confirm your email to message, connect and request autographs.{' '}
      <button
        className="link"
        onClick={async () => {
          const { sendEmailVerification } = await import('firebase/auth');
          try {
            await sendEmailVerification(auth.currentUser!);
            set('Sent. Check your inbox, then refresh.');
          } catch {
            set('Could not send yet. Wait a minute and try again.');
          }
        }}
      >
        Send the link again
      </button>{' '}
      <button
        className="link"
        onClick={async () => {
          await auth.currentUser!.reload();
          await auth.currentUser!.getIdToken(true);
          location.reload();
        }}
      >
        I have confirmed it
      </button>{' '}
      <span role="status">{s}</span>
    </div>
  );
}
