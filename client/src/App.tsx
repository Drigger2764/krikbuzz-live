import { useEffect, useState } from 'react';
import { AuthProvider } from './hooks/useAuth';
import { ThemeProvider } from './hooks/useTheme';
import { AuthSheet } from './components/AuthSheet';
import { Header } from './components/Header';
import { MatchCentre } from './pages/MatchCentre';
import { MatchList } from './pages/MatchList';
import { NotFound } from './pages/NotFound';

function parseRoute(pathname: string): { page: 'list' } | { page: 'match'; matchId: string } | { page: '404' } {
  if (pathname === '/' || pathname === '') return { page: 'list' };
  const m = pathname.match(/^\/match\/([a-zA-Z0-9_-]+)$/);
  if (m) return { page: 'match', matchId: m[1] };
  return { page: '404' };
}

function RouterShell() {
  const [pathname, setPathname] = useState(() => window.location.pathname);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = (to: string) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
      setPathname(to);
      window.scrollTo({ top: 0 });
    }
  };

  const route = parseRoute(pathname);

  useEffect(() => {
    if (route.page === 'match') {
      document.title = `${route.matchId.toUpperCase()} · Krikbuzz Live`;
    } else if (route.page === '404') {
      document.title = '404 · Krikbuzz Live';
    } else {
      document.title = 'Krikbuzz Live — Ball-by-Ball Cricket Centre';
    }
  }, [route]);

  return (
    <>
      {route.page === 'match' ? (
        <MatchCentre
          matchId={route.matchId}
          onHome={() => navigate('/')}
          onOpenAuth={() => setAuthOpen(true)}
        />
      ) : (
        <>
          <Header
            onHome={() => navigate('/')}
            onOpenAuth={() => setAuthOpen(true)}
          />
          {route.page === 'list' ? (
            <MatchList onSelectMatch={(id) => navigate(`/match/${id}`)} />
          ) : (
            <NotFound onHome={() => navigate('/')} />
          )}
        </>
      )}
      <AuthSheet open={authOpen} onClose={() => setAuthOpen(false)} />
    </>
  );
}

export function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <RouterShell />
      </AuthProvider>
    </ThemeProvider>
  );
}
