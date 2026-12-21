import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { registerUser } from '../services/api';
import { getApiErrorMessage } from '../utils/formatters';

export default function Register({ onAuthSuccess }) {
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: '',
  });
  const [message, setMessage] = useState({ text: '', type: '' });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setMessage({ text: '', type: '' });

    if (form.password !== form.confirmPassword) {
      setMessage({ text: 'Passwords do not match.', type: 'error' });
      return;
    }

    setSubmitting(true);

    try {
      const response = await registerUser({
        name: form.name,
        email: form.email,
        password: form.password,
      });
      onAuthSuccess(response.data);
    } catch (error) {
      setMessage({ text: getApiErrorMessage(error, 'Unable to register account.'), type: 'error' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <div className="auth-panel auth-panel-info">
        <div className="auth-brand">MediCare HMS</div>
        <h1>Create your account</h1>
        <p className="auth-copy">
          Register once to start using the hospital management dashboard with your own saved login.
        </p>
        <div className="auth-info-card">
          <h3>Register page basics</h3>
          <ul className="auth-info-list">
            <li>Registration writes your details into the MySQL `users` table automatically.</li>
            <li>Password is stored as a secure hash, not plain text.</li>
            <li>After registration you are signed in and taken to the dashboard.</li>
          </ul>
        </div>
      </div>

      <div className="auth-panel auth-panel-form">
        <form className="auth-card" onSubmit={handleSubmit}>
          <h2>Register</h2>
          <p className="auth-subtitle">Create a staff account for this system.</p>

          {message.text && <div className="alert alert-error">{message.text}</div>}

          <div className="form-group">
            <label>Full Name</label>
            <input
              type="text"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
          </div>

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
              minLength={6}
              required
            />
          </div>

          <div className="form-group">
            <label>Confirm Password</label>
            <input
              type="password"
              value={form.confirmPassword}
              onChange={(event) => setForm({ ...form, confirmPassword: event.target.value })}
              minLength={6}
              required
            />
          </div>

          <button className="btn btn-primary auth-submit" type="submit" disabled={submitting}>
            {submitting ? 'Creating account...' : 'Register'}
          </button>

          <p className="auth-footer">
            Already registered? <Link to="/login">Login here</Link>
          </p>
        </form>
      </div>
    </div>
  );
}
