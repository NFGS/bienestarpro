import LoginForm from '../auth/LoginForm';
import type { SessionResponse } from '../lib/api';
import InstallPrompt from '../pwa/InstallPrompt';

interface Props {
  onAuthenticated: (result: SessionResponse) => void;
}

export default function LoginPage({ onAuthenticated }: Props) {
  return (
    <main className="auth">
      <div className="auth__card card">
        <div className="brand-bar" aria-hidden="true" />
        <h1>BienestarPro</h1>
        <LoginForm onAuthenticated={onAuthenticated} />
      </div>

      <InstallPrompt />

      <p className="auth__note muted">
        Área de Bienestar al Aprendiz — Centro de Comercio y Turismo (SENA)
      </p>
    </main>
  );
}
