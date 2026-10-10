import React, { useEffect, useState } from 'react';
import { createPatient, deletePatient, getPatients, updatePatient } from '../services/api';
import { formatDate, getApiErrorMessage } from '../utils/formatters';

const EMPTY_FORM = {
  name: '',
  dob: '',
  gender: 'Male',
  blood_group: '',
  phone: '',
  email: '',
  address: '',
};

export default function Patients() {
  const [patients, setPatients] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editId, setEditId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState({ text: '', type: '' });
  const [loading, setLoading] = useState(true);

  const flash = (text, type = 'success') => {
    setMessage({ text, type });
    window.setTimeout(() => setMessage({ text: '', type: '' }), 3000);
  };

  const loadPatients = () => {
    setLoading(true);
    getPatients()
      .then((response) => setPatients(response.data))
      .catch((error) => flash(getApiErrorMessage(error, 'Failed to load patients.'), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadPatients();
  }, []);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setEditId(null);
    setShowModal(true);
  };

  const openEdit = (patient) => {
    setForm({
      name: patient.name || '',
      dob: patient.dob ? patient.dob.split('T')[0] : '',
      gender: patient.gender || 'Male',
      blood_group: patient.blood_group || '',
      phone: patient.phone || '',
      email: patient.email || '',
      address: patient.address || '',
    });
    setEditId(patient.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      flash('Name is required.', 'error');
      return;
    }

    try {
      if (editId) {
        await updatePatient(editId, form);
        flash('Patient updated successfully.');
      } else {
        await createPatient(form);
        flash('Patient created successfully.');
      }

      setShowModal(false);
      loadPatients();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to save patient.'), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this patient record?')) {
      return;
    }

    try {
      await deletePatient(id);
      flash('Patient deleted successfully.');
      loadPatients();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to delete patient.'), 'error');
    }
  };

  const filteredPatients = patients.filter((patient) => {
    const name = (patient.name || '').toLowerCase();
    const phone = patient.phone || '';
    const term = search.toLowerCase();
    return name.includes(term) || phone.includes(search);
  });

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Patients</h2>
          <p className="page-sub">Create, update, and review patient records.</p>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>
          Add Patient
        </button>
      </div>

      {message.text && (
        <div className={`alert alert-${message.type === 'error' ? 'error' : 'success'}`}>{message.text}</div>
      )}

      <div className="card" style={{ padding: '20px' }}>
        <div style={{ marginBottom: '16px' }}>
          <div className="search-bar">
            <span className="search-icon">SR</span>
            <input
              placeholder="Search by patient name or phone"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '32px' }}>Loading patients...</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Name</th>
                  <th>Date of Birth</th>
                  <th>Gender</th>
                  <th>Blood Group</th>
                  <th>Phone</th>
                  <th>Email</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredPatients.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted)', padding: '32px' }}>
                      No patients found.
                    </td>
                  </tr>
                ) : (
                  filteredPatients.map((patient, index) => (
                    <tr key={patient.id}>
                      <td style={{ color: 'var(--muted)' }}>{index + 1}</td>
                      <td>
                        <strong>{patient.name}</strong>
                      </td>
                      <td>{formatDate(patient.dob)}</td>
                      <td>{patient.gender || '-'}</td>
                      <td>{patient.blood_group || '-'}</td>
                      <td>{patient.phone || '-'}</td>
                      <td>{patient.email || '-'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button className="btn btn-outline btn-sm" onClick={() => openEdit(patient)}>
                            Edit
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(patient.id)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editId ? 'Edit Patient' : 'Add Patient'}</h3>
              <button className="btn btn-sm" onClick={() => setShowModal(false)}>
                Close
              </button>
            </div>
            <div className="form-grid">
              {[
                { label: 'Full Name *', key: 'name', type: 'text' },
                { label: 'Date of Birth', key: 'dob', type: 'date' },
                { label: 'Phone', key: 'phone', type: 'tel' },
                { label: 'Email', key: 'email', type: 'email' },
                { label: 'Blood Group', key: 'blood_group', type: 'text' },
                { label: 'Address', key: 'address', type: 'text' },
              ].map((field) => (
                <div className="form-group" key={field.key}>
                  <label>{field.label}</label>
                  <input
                    type={field.type}
                    value={form[field.key]}
                    onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
                  />
                </div>
              ))}
              <div className="form-group">
                <label>Gender</label>
                <select value={form.gender} onChange={(event) => setForm({ ...form, gender: event.target.value })}>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSave}>
                {editId ? 'Update Patient' : 'Save Patient'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
