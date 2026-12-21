export function NotFound({ onHome }: { onHome: () => void }) {
  return (
    <main className="container" style={{ paddingTop: 64, paddingBottom: 64, textAlign: 'center' }}>
      <div className="display-num" style={{ fontSize: 72, fontWeight: 800, lineHeight: 1, color: 'var(--wicket)' }}>
        404
      </div>
      <h1 style={{ margin: '8px 0 6px', fontFamily: 'var(--font-display)', fontSize: 28 }}>
        No match at this crease
      </h1>
      <p style={{ margin: '0 0 18px', color: 'var(--ink-muted)', fontSize: 13 }}>
        The route you opened does not exist. Return to the live fixture list.
      </p>
      <button type="button" className="btn btn-primary" onClick={onHome}>
        Back to fixtures
      </button>
    </main>
  );
}
