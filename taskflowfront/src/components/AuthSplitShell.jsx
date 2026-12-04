import loginBgWorkspace from '../assets/login_bg_workspace.jpg';
import taskflowLogoLockup from '../assets/taskflow_logo_lockup.jpg';
import taskflowLogoMark from '../assets/taskflow_logo_mark.jpg';

export default function AuthSplitShell({ badgeText, isAdminBadge = false, children }) {
  return (
    <div className="auth-split-shell">
      <img
        src={loginBgWorkspace}
        alt="Modern dark architectural studio workspace"
        className="auth-bg-image"
      />
      <div className="auth-bg-vignette" aria-hidden="true" />

      <div className="auth-showcase">
        <div>
          <img
            src={taskflowLogoLockup}
            alt="Taskflow"
            className="auth-lockup-img"
          />
        </div>
        <div className="auth-showcase-caption">
          <span className="auth-showcase-pill">Unified Workflow Architecture</span>
          <p>From client brief to final deliverable, structured for every role.</p>
        </div>
      </div>

      <aside className="auth-glass-aside">
        <header className="auth-top-header">
          <div className="auth-brand-inline">
            <img
              src={taskflowLogoMark}
              alt="Taskflow"
              className="auth-brand-logo"
            />
            <span className="auth-brand-name">Taskflow</span>
          </div>
          <span className={`auth-pill-badge ${isAdminBadge ? 'admin' : ''}`}>
            {badgeText}
          </span>
        </header>

        <main className="auth-main-wrap">
          <section className="auth-card">{children}</section>
        </main>

        <footer className="auth-footer-bar">
          <span>Taskflow v2.4</span>
          <span>Client → Campaign → Project → Deliverable → Task</span>
        </footer>
      </aside>
    </div>
  );
}
