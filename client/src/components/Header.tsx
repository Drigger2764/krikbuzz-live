import { useTheme } from '../hooks/useTheme';
import { useAuth } from '../hooks/useAuth';
import type { ConnectionState } from '../api/types';
import { ConnectionPill } from './ConnectionPill';
import { ArrowLeftIcon, MoonIcon, SunIcon, VolumeIcon, VolumeOffIcon } from './Icons';
import styles from './Header.module.css';

interface HeaderProps {
  onHome?: () => void;
  showBack?: boolean;
  connState?: ConnectionState;
  recoveringCount?: number;
  onOpenAuth: () => void;
}

export function Header({ onHome, showBack, connState, recoveringCount, onOpenAuth }: HeaderProps) {
  const { theme, toggleTheme, muteEffects, toggleMuteEffects } = useTheme();
  const { user, logout } = useAuth();

  return (
    <header className={styles.bar}>
      <div className={`container ${styles.inner}`}>
        <div className={styles.left}>
          {showBack && onHome && (
            <button
              type="button"
              className={styles.iconBtn}
              onClick={onHome}
              aria-label="Back to matches"
              title="All matches"
            >
              <ArrowLeftIcon size={15} />
            </button>
          )}
          <a
            href="/"
            className={styles.brand}
            onClick={(e) => {
              if (onHome) {
                e.preventDefault();
                onHome();
              }
            }}
          >
            <span className={styles.brandMark} aria-hidden="true" />
            <span>
              Krikbuzz <span className={styles.brandSub}>Live</span>
            </span>
          </a>
          {connState && (
            <ConnectionPill state={connState} recoveringCount={recoveringCount ?? 0} />
          )}
        </div>

        <div className={styles.right}>
          <button
            type="button"
            className={styles.iconBtn}
            onClick={toggleMuteEffects}
            aria-label={muteEffects ? 'Unmute celebration effects' : 'Mute celebration effects'}
            title={muteEffects ? 'Effects muted' : 'Mute boundary/wicket effects'}
          >
            {muteEffects ? <VolumeOffIcon size={15} /> : <VolumeIcon size={15} />}
          </button>

          <button
            type="button"
            className={styles.iconBtn}
            onClick={toggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
          >
            {theme === 'dark' ? <SunIcon size={15} /> : <MoonIcon size={15} />}
          </button>

          {user ? (
            <div className={styles.userChip}>
              <span className={styles.userName}>{user.name}</span>
              {user.role === 'admin' && <span className={styles.roleTag}>Admin</span>}
              <button
                type="button"
                className="btn-ghost"
                style={{ fontSize: 11, color: 'var(--ink-muted)', marginLeft: 4 }}
                onClick={logout}
              >
                Sign out
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-primary btn-sm" onClick={onOpenAuth}>
              Sign in
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
