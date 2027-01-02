import '@fontsource-variable/anybody/standard.css';
import '@fontsource-variable/familjen-grotesk';
import './styles.css';
import { QueryClientProvider } from '@tanstack/react-query';
import { Component, lazy, StrictMode, Suspense, type ComponentType, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Route, Routes } from 'react-router';
import { EMULATED, queries } from './lib';
import { AppShell, applyTheme, PublicShell } from './shell';
import { Loading, Toasts } from './ui';
import { Login, Register, Welcome } from './pages/auth';
import * as P from './pages/public';

applyTheme();
const from =
  <M extends Record<string, unknown>>(load: () => Promise<M>) =>
  (name: keyof M) => {
    const C = lazy(async () => ({ default: (await load())[name] as ComponentType }));
    return <C />;
  };
const fan = from(() => import('./pages/fan')),
  studio = from(() => import('./pages/studio')),
  admin = from(() => import('./pages/admin'));
class Boundary extends Component<{ children: ReactNode }, { bad: boolean }> {
  state = { bad: false };
  static getDerivedStateFromError() {
    return { bad: true };
  }
  render() {
    return this.state.bad ? (
      <main className="mx-auto max-w-lg p-10 text-center">
        <h1>Something broke on this page</h1>
        <p className="my-5">Reload to try again. Anything you saved is safe.</p>
        <button className="btn btn-main" onClick={() => location.reload()}>
          Reload
        </button>
      </main>
    ) : (
      this.props.children
    );
  }
}

// The test strip sits above the app, so the sidebar gives up its height.
if (EMULATED) document.documentElement.style.setProperty('--strip', '1.75rem');
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Boundary>
      {EMULATED && (
        <p className="bg-[#ffc069] px-4 py-1 text-center text-sm font-semibold text-[#1a1000]">
          Test environment. All people, artists and events here are synthetic.
        </p>
      )}
      <QueryClientProvider client={queries}>
        <Toasts>
          <BrowserRouter>
            <Suspense
              fallback={
                <div className="p-10">
                  <Loading />
                </div>
              }
            >
              <Routes>
                <Route element={<PublicShell />}>
                  <Route index element={<P.Home />} />
                  <Route path="events" element={<P.Events />} />
                  <Route path="events/:id" element={<P.EventPage />} />
                  <Route path="artists" element={<P.Artists />} />
                  <Route path="artists/:slug" element={<P.ArtistPage />} />
                  <Route path="stories" element={<P.Stories />} />
                  <Route path="stories/:slug" element={<P.Story />} />
                  <Route path="verify" element={<P.Verify />} />
                  <Route path="verify/:id" element={<P.VerifyResult />} />
                  <Route path="cards/:id" element={<P.PublicCard />} />
                  <Route path="help" element={<P.Help />} />
                  <Route path="help/:slug" element={<P.Guide />} />
                  <Route path="*" element={<P.NotFound />} />
                </Route>
                <Route path="login" element={<Login />} />
                <Route path="register" element={<Register />} />
                <Route path="welcome" element={<Welcome />} />
                <Route element={<AppShell />}>
                  <Route path="app">
                    <Route index element={fan('Dashboard')} />
                    <Route path="wallet" element={fan('Wallet')} />
                    <Route path="wallet/new" element={fan('CardEditor')} />
                    <Route path="wallet/:id" element={fan('CardPage')} />
                    <Route path="wallet/:id/edit" element={fan('CardEditor')} />
                    <Route path="people" element={fan('People')} />
                    <Route path="u/:handle" element={fan('PersonPage')} />
                    <Route path="messages" element={fan('Messages')} />
                    <Route path="messages/:uid" element={fan('Messages')} />
                    <Route path="community" element={fan('Community')} />
                    <Route path="notifications" element={fan('Notifications')} />
                    <Route path="profile" element={fan('ProfileEdit')} />
                    <Route path="settings" element={fan('SettingsPage')} />
                    <Route path="support" element={fan('Support')} />
                  </Route>
                  <Route path="sign/:id" element={fan('Sign')} />
                  <Route path="studio/apply" element={studio('Apply')} />
                  <Route path="studio" element={studio('StudioShell')} />
                  <Route path="studio/:aid" element={studio('StudioShell')}>
                    <Route index element={studio('StudioHome')} />
                    <Route path="events" element={studio('StudioEvents')} />
                    <Route path="signing" element={studio('Signing')} />
                    <Route path="signing/:sid" element={studio('Station')} />
                    <Route path="requests" element={studio('Requests')} />
                    <Route path="issued" element={studio('Issued')} />
                    <Route path="news" element={studio('News')} />
                    <Route path="team" element={studio('Team')} />
                    <Route path="profile" element={studio('StudioProfile')} />
                  </Route>
                  <Route path="admin" element={admin('AdminShell')}>
                    <Route index element={admin('AdminHome')} />
                    <Route path="r/:res" element={admin('Records')} />
                    <Route path="verification" element={admin('Verification')} />
                    <Route path="autographs" element={admin('Oversight')} />
                    <Route path="moderation" element={admin('Moderation')} />
                    <Route path="people" element={admin('Members')} />
                    <Route path="runs" element={admin('Runs')} />
                    <Route path="audit" element={admin('Audit')} />
                    <Route path="media" element={admin('MediaLibrary')} />
                    <Route path="ai" element={admin('AiTeam')} />
                  </Route>
                </Route>
              </Routes>
            </Suspense>
          </BrowserRouter>
        </Toasts>
      </QueryClientProvider>
    </Boundary>
  </StrictMode>,
);
if ('serviceWorker' in navigator && import.meta.env.PROD && !EMULATED) void navigator.serviceWorker.register('/sw.js');
