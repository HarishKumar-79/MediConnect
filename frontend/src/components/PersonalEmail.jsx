import React, { useEffect, useState } from 'react';
import API from '../services/api';

export default function PersonalEmail() {
  const [officialEmail, setOfficialEmail] = useState('');
  const [personalEmail, setPersonalEmail] = useState('');
  const [savedEmail, setSavedEmail] = useState('');
  const [verified, setVerified] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    API.get('/profile/personal-email')
      .then(({ data }) => {
        setOfficialEmail(data.official_email || '');
        setPersonalEmail(data.personal_email || '');
        setSavedEmail(data.personal_email || '');
        setVerified(Boolean(data.personal_email_verified));
      })
      .catch((err) => {
        setError(
          err.response?.data?.error ||
          'Unable to load personal email.'
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const saveEmail = async (event) => {
    event.preventDefault();

    setMessage('');
    setError('');
    setSaving(true);

    try {
      const { data } = await API.put(
        '/profile/personal-email',
        {
          personal_email: personalEmail.trim()
        }
      );

      setPersonalEmail(data.personal_email);
      setSavedEmail(data.personal_email);
      setVerified(Boolean(data.personal_email_verified));
      setMessage(data.message);

    } catch (err) {
      setError(
        err.response?.data?.error ||
        'Unable to save personal email.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="card"
      style={{
        padding: 24,
        marginBottom: 22
      }}
    >
      <h3 style={{ marginBottom: 8 }}>
        Personal Email
      </h3>

      <p
        style={{
          color: 'var(--muted)',
          marginBottom: 20
        }}
      >
        Add your personal email address for future
        account recovery.
      </p>

      {message && (
        <div className="alert alert-success">
          {message}
        </div>
      )}

      {error && (
        <div className="alert alert-error">
          {error}
        </div>
      )}

      {loading ? (
        <p>Loading email details...</p>
      ) : (
        <form onSubmit={saveEmail}>

          <div className="form-grid">

            <div className="form-group">
              <label>Official Login Email</label>

              <input
                type="email"
                value={officialEmail}
                readOnly
                style={{
                  background: '#f1f5f9',
                  cursor: 'not-allowed'
                }}
              />
            </div>

            <div className="form-group">
              <label>Personal Email</label>

              <input
                type="email"
                required
                maxLength={150}
                value={personalEmail}
                placeholder="Enter your personal email"
                onChange={(e) =>
                  setPersonalEmail(e.target.value)
                }
              />
            </div>

          </div>

          <div style={{ marginTop: 16 }}>

            <strong>Verification Status: </strong>

            <span
              style={{
                color:
                  verified && personalEmail === savedEmail
                    ? '#16a34a'
                    : '#d97706',
                fontWeight: 600
              }}
            >
              {verified && personalEmail === savedEmail
                ? 'Verified'
                : 'Not Verified'}
            </span>

          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving}
            style={{ marginTop: 20 }}
          >
            {saving ? 'Saving...' : 'Save Personal Email'}
          </button>

        </form>
      )}
    </div>
  );
}