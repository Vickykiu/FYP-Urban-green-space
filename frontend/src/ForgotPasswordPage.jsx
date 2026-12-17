import { useState } from 'react';
import sproutLogo from './assets/sprout-logo.png';
import Icon from './components/Icon.jsx';
import WordReveal from './components/WordReveal.jsx';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState(false);
  const [fieldError, setFieldError] = useState('');

  async function submit(event) {
    event.preventDefault();
    setMessage('');
    setError(false);
    const emailInput = event.currentTarget.elements.email;
    if (!email.trim()) {
      setFieldError('Please enter your email address.');
      emailInput.focus();
      return;
    }
    if (!emailInput.validity.valid) {
      setFieldError('Enter a valid email address.');
      emailInput.focus();
      return;
    }
    setFieldError('');
    if (import.meta.env.MODE === 'ui-test') {
      setMessage('Preview only. This synthetic UI does not send password-reset emails.');
      return;
    }
    setBusy(true);
    try {
      const csrfResponse = await fetch('/api/public/csrf/', { cache: 'no-store', credentials: 'same-origin' });
      if (!csrfResponse.ok) throw new Error('The password-reset service is unavailable. Start Django and try again.');
      const { csrf_token: csrfToken } = await csrfResponse.json();
      if (typeof csrfToken !== 'string' || !csrfToken) throw new Error('Could not secure the password-reset request. Refresh and try again.');
      const response = await fetch('/account/password-reset/', {
        method: 'POST', cache: 'no-store', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-CSRFToken': csrfToken },
        body: new URLSearchParams({ email: email.trim() }),
      });
      if (!response.ok) throw new Error('The password-reset service could not accept this request. Try again.');
      if (!response.url.includes('/account/password-reset/sent/')) throw new Error('The password-reset service returned an unexpected response. Try again.');
      setMessage('If an eligible administrator account uses that email address, reset instructions have been sent. Check your inbox and spam folder.');
    } catch (problem) {
      setError(true);
      setMessage(problem.message || 'The password-reset service is unavailable. Try again later.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="forgot-password-screen" id="map-content" tabIndex={-1}>
    <section className="forgot-brand-panel" aria-label="Urban Green Planning GIS">
      <a className="forgot-brand" href="/" aria-label="Urban Green Planning GIS home">
        <span className="forgot-brand-mark"><img src={sproutLogo} alt="" /></span>
        <span>URBAN GREEN PLANNING GIS</span>
      </a>
      <div className="forgot-brand-copy">
        <h1><WordReveal>Plan greener, more accessible cities.</WordReveal></h1>
        <p>Secure administrator access for dataset validation,<br className="forgot-wide-break" /> green-space record management, and planning reports.</p>
        <div className="forgot-functions">
          <h2>ADMINISTRATOR FUNCTIONS</h2>
          <p><Icon name="download" size={15} />Upload and validate CSV datasets</p>
          <p><Icon name="map" size={15} />Maintain authoritative green-space records</p>
          <p><Icon name="report" size={15} />Generate planning-support reports</p>
        </div>
      </div>
    </section>
    <section className="forgot-form-panel" aria-label="Administrator password reset">
      <div className="forgot-password-card" aria-labelledby="forgot-password-title">
        <span className="forgot-portal-pill"><i aria-hidden="true" />ADMIN PORTAL</span>
        <h2 id="forgot-password-title"><WordReveal>Forgot password?</WordReveal></h2>
        <p className="forgot-intro"><WordReveal>Enter your administrator email to receive password reset instructions.</WordReveal></p>
        <form onSubmit={submit} noValidate>
          <label htmlFor="reset-email">EMAIL ADDRESS</label>
          <input id="reset-email" name="email" type="email" autoComplete="email" maxLength={254} required
            className={fieldError ? 'has-error' : ''} aria-invalid={Boolean(fieldError)} aria-describedby={fieldError ? 'reset-email-error' : undefined}
            value={email} onChange={event => {
              const value = event.target.value;
              setEmail(value);
              if (!value.trim()) setFieldError('');
              else if (event.target.validity.valid) setFieldError('');
            }} />
          {fieldError && <p className="forgot-field-error" id="reset-email-error" role="alert">{fieldError}</p>}
          <button className="forgot-submit" type="submit" disabled={busy}>
            <Icon name="refresh" size={16} />{busy ? 'Sending…' : 'Reset password'}
          </button>
        </form>
        <div className="forgot-info"><span aria-hidden="true">i</span><p>Reset instructions are sent only to eligible administrator accounts.</p></div>
        {message && <p className={`forgot-password-message ${error ? 'error' : ''}`} role={error ? 'alert' : 'status'}>{message}</p>}
        <div className="forgot-footer"><a href="/">Return to public dashboard <span aria-hidden="true">→</span></a></div>
      </div>
    </section>
  </main>;
}
