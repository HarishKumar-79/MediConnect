import { useState, useEffect, useRef } from 'react';
import API from '../services/api';

export default function ProfilePhoto() {
  const [photo, setPhoto] = useState('');
  const [selected, setSelected] = useState(null);
  const [preview, setPreview] = useState('');
  const [camera, setCamera] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const fileRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const showError = async (e) => {
    let data = e.response?.data;

    if (data instanceof Blob) {
      try {
        data = JSON.parse(await data.text());
      } catch {
        data = null;
      }
    }

    setError(data?.error || e.message || 'Something went wrong.');
  };

  useEffect(() => {
    let active = true;
    let url = '';

    API.get('/profile/photo', {
      responseType: 'blob'
    }).then(({ data }) => {
      if (active) {
        url = URL.createObjectURL(data);
        setPhoto(url);
      }
    }).catch(e => {
      if (active && e.response?.status !== 404) {
        showError(e);
      }
    });

    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (photo) URL.revokeObjectURL(photo);
    };
  }, [photo]);

  useEffect(() => {
    if (!selected) {
      setPreview('');
      return;
    }

    const url = URL.createObjectURL(selected);
    setPreview(url);

    return () => URL.revokeObjectURL(url);
  }, [selected]);

  useEffect(() => {
    if (!camera) return;

    let active = true;

    const start = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Camera requires HTTPS or localhost.');
        }

        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user' },
          audio: false
        });

        if (!active) {
          stream.getTracks().forEach(track => track.stop());
          return;
        }

        streamRef.current = stream;

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }

      } catch (e) {
        if (active) {
          setError(e.message || 'Unable to access camera.');
          setCamera(false);
        }
      }
    };

    start();

    return () => {
      active = false;
      streamRef.current?.getTracks().forEach(track => track.stop());
      streamRef.current = null;
    };
  }, [camera]);

  const chooseFile = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';

    if (!file) return;

    setError('');
    setMessage('');

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setError('Please select a JPEG, PNG or WebP image.');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setError('Photo must be smaller than 5 MB.');
      return;
    }

    setSelected(file);
    setCamera(false);
  };

  const capturePhoto = () => {
    const video = videoRef.current;

    if (!video?.videoWidth) {
      setError('Camera is not ready yet.');
      return;
    }

    const canvas = document.createElement('canvas');

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    canvas.getContext('2d').drawImage(video, 0, 0);

    canvas.toBlob(blob => {
      if (!blob) {
        setError('Unable to capture photo.');
        return;
      }

      setSelected(blob);
      setCamera(false);
      setError('');
    }, 'image/jpeg', 0.85);
  };

  const uploadPhoto = async () => {
    if (!selected || busy) return;

    setBusy(true);
    setError('');
    setMessage('');

    try {
      const formData = new FormData();

      formData.append('photo', selected, selected.name || 'profile.jpg');

      await API.post('/profile/photo', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });

      const { data } = await API.get('/profile/photo', {
        responseType: 'blob'
      });

      setPhoto(URL.createObjectURL(data));
      setSelected(null);
      setMessage('Profile photo updated successfully.');

    } catch (e) {
      await showError(e);
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async () => {
    if (busy || !window.confirm('Remove your profile photo?')) return;

    setBusy(true);
    setError('');
    setMessage('');

    try {
      await API.delete('/profile/photo');

      setPhoto('');
      setSelected(null);
      setMessage('Profile photo removed successfully.');

    } catch (e) {
      await showError(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card" style={{
      padding: 24,
      marginBottom: 22,
      textAlign: 'center'
    }}>

      <h3>Profile Photo</h3>

      <div style={{
        width: 130,
        height: 130,
        margin: '20px auto',
        borderRadius: '50%',
        overflow: 'hidden',
        background: '#e8f1fa',
        border: '3px solid #1a6fa8',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center'
      }}>
        {preview || photo ? (
          <img
            src={preview || photo}
            alt="Profile"
            style={{
              width: '100%',
              height: '100%',
              objectFit: 'cover'
            }}
          />
        ) : (
          <span style={{ fontSize: 55 }}>👤</span>
        )}
      </div>

      {message && (
        <div className="alert alert-success">{message}</div>
      )}

      {error && (
        <div className="alert alert-error">{error}</div>
      )}

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={chooseFile}
        style={{ display: 'none' }}
      />

      {camera && (
        <div style={{ marginBottom: 20 }}>
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{
              width: '100%',
              maxWidth: 350,
              borderRadius: 12
            }}
          />

          <div style={{ marginTop: 12 }}>
            <button
              type="button"
              className="btn btn-primary"
              onClick={capturePhoto}
            >
              Capture Photo
            </button>

            <button
              type="button"
              className="btn btn-outline"
              style={{ marginLeft: 8 }}
              onClick={() => setCamera(false)}
            >
              Close Camera
            </button>
          </div>
        </div>
      )}

      <div style={{
        display: 'flex',
        justifyContent: 'center',
        flexWrap: 'wrap',
        gap: 10
      }}>

        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || camera}
          onClick={() => {
            setError('');
            setMessage('');
            setCamera(true);
          }}
        >
          📷 Take Photo
        </button>

        <button
          type="button"
          className="btn btn-outline"
          disabled={busy}
          onClick={() => fileRef.current.click()}
        >
          📁 Choose File
        </button>

        {selected && (
          <>
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy}
              onClick={uploadPhoto}
            >
              {busy ? 'Saving...' : 'Save Photo'}
            </button>

            <button
              type="button"
              className="btn btn-outline"
              disabled={busy}
              onClick={() => setSelected(null)}
            >
              Cancel
            </button>
          </>
        )}

        {photo && (
          <button
            type="button"
            className="btn btn-outline"
            disabled={busy}
            onClick={removePhoto}
            style={{ color: '#dc2626' }}
          >
            Remove Photo
          </button>
        )}
      </div>

      <p style={{
        fontSize: 13,
        color: '#64748b',
        marginTop: 15
      }}>
        JPEG, PNG or WebP | Maximum 5 MB
      </p>
    </div>
  );
}