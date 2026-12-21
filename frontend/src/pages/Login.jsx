import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { loginUser } from '../services/api';
import { getApiErrorMessage } from '../utils/formatters';

export default function Login({ onAuthSuccess }) {
  const [form, setForm] = useState({ email: '', password: '' });
  const [message, setMessage] = useState({ text: '', type: '' });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    setMessage({ text: '', type: '' });

    try {
      const response = await loginUser(form);
      onAuthSuccess(response.data);
    } catch (error) {
      setMessage({ text: getApiErrorMessage(error, 'Unable to login.'), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-panel auth-panel-info">
        <div className="auth-brand">MediCare HMS</div>
        <h1>Welcome back</h1>
        <p className="auth-copy">
          Login to access patient records, appointments, billing, and department management from one place.
        </p>
        <div className="auth-info-card">
          <h3>Login page basics</h3>
          <ul className="auth-info-list">
            <li>Use the email and password you registered with.</li>
            <li>Successful login opens the dashboard immediately.</li>
            <li>Your account data is read directly from the MySQL `users` table.</li>
          </ul>
        </div>
      </div>

      <div className="auth-panel auth-panel-form">
        <form className="auth-card" onSubmit={handleSubmit}>
          <h2>Login</h2>
          <p className="auth-subtitle">Enter your account details to continue.</p>

          {message.text && <div className="alert alert-error">{message.text}</div>}

          <div className="form-group">
            <label>Email</label>
            <input
              type="email"
              value={form.email}
              onChange={(event) => setForm({ ...form, email: event.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label>Password</label>
            <input
              type="password"
              value={form.password}
              onChange={(event) => setForm({ ...form, password: event.target.value })}
              required
            />
          </div>

          <button className="btn btn-primary auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Logging in...' : 'Login'}
          </button>

          <p className="auth-footer">
            No account yet? <Link to="/register">Create one</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
