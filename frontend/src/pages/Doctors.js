import React, { useEffect, useState } from 'react';
import {
  createDoctor,
  deleteDoctor,
  getDepartments,
  getDoctors,
  updateDoctor,
} from '../services/api';
import { getApiErrorMessage } from '../utils/formatters';

const EMPTY_FORM = {
  name: '',
  specialization: '',
  department_id: '',
  phone: '',
  email: '',
  password: '',
  experience: '',
  status: 'active',
};

export default function Doctors() {
  const [doctors, setDoctors] = useState([]);
  const [departments, setDepartments] = useState([]);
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

  const loadData = () => {
    setLoading(true);
    Promise.all([getDoctors(), getDepartments()])
      .then(([doctorsResponse, departmentsResponse]) => {
        setDoctors(doctorsResponse.data);
        setDepartments(departmentsResponse.data);
      })
      .catch((error) => flash(getApiErrorMessage(error, 'Failed to load doctors.'), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
  }, []);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setEditId(null);
    setShowModal(true);
  };

  const openEdit = (doctor) => {
    setForm({
      name: doctor.name || '',
      specialization: doctor.specialization || '',
      department_id: doctor.department_id || '',
      phone: doctor.phone || '',
      email: doctor.email || '',
      password: '',
      experience: doctor.experience || '',
      status: doctor.status || 'active',
    });
    setEditId(doctor.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.specialization.trim() || (!editId && !form.password)) {
      flash(editId ? 'Name and specialization are required.' : 'Name, specialization, and a secure password are required.', 'error');
      return;
    }

    try {
      if (editId) {
        await updateDoctor(editId, form);
        flash('Doctor updated successfully.');
      } else {
        await createDoctor(form);
        flash('Doctor created successfully.');
      }

      setShowModal(false);
      loadData();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to save doctor.'), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this doctor record?')) {
      return;
    }

    try {
      await deleteDoctor(id);
      flash('Doctor deleted successfully.');
      loadData();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to delete doctor.'), 'error');
    }
  };

  const filteredDoctors = doctors.filter((doctor) => {
    const term = search.toLowerCase();
    return (
      (doctor.name || '').toLowerCase().includes(term) ||
      (doctor.specialization || '').toLowerCase().includes(term)
    );
  });

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Doctors</h2>
          <p className="page-sub">Manage doctors and assign them to departments.</p>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>
          Add Doctor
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
              placeholder="Search by doctor name or specialization"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>
        </div>

        {loading ? (
          <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '32px' }}>Loading doctors...</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Doctor ID</th>
                  <th>Name</th>
                  <th>Specialization</th>
                  <th>Department</th>
                  <th>Phone</th>
                  <th>Experience</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDoctors.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', color: 'var(--muted)', padding: '32px' }}>
                      No doctors found.
                    </td>
                  </tr>
                ) : (
                  filteredDoctors.map((doctor, index) => (
                    <tr key={doctor.id}>
                      <td style={{ color: 'var(--muted)' }}>{index + 1}</td>
                      <td>
                        <span className="badge badge-info">{doctor.doctor_code}</span>
                      </td>
                      <td>
                        <strong>{doctor.name}</strong>
                      </td>
                      <td>{doctor.specialization}</td>
                      <td>{doctor.department_name || '-'}</td>
                      <td>{doctor.phone || '-'}</td>
                      <td>{doctor.experience || '-'}</td>
                      <td>
                        <span className={`badge ${doctor.status === 'active' ? 'badge-success' : 'badge-danger'}`}>
                          {doctor.status}
                        </span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button className="btn btn-outline btn-sm" onClick={() => openEdit(doctor)}>
                            Edit
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(doctor.id)}>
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
              <h3 className="modal-title">{editId ? 'Edit Doctor' : 'Add Doctor'}</h3>
              <button className="btn btn-sm" onClick={() => setShowModal(false)}>
                Close
              </button>
            </div>
            {editId ? (
              <div className="alert alert-success">Doctor ID: {doctors.find((doctor) => doctor.id === editId)?.doctor_code}</div>
            ) : (
              <div className="alert alert-success">Doctor ID will be generated automatically after save.</div>
            )}
            <div className="form-grid">
              {[
                { label: 'Full Name *', key: 'name', type: 'text' },
                { label: 'Specialization *', key: 'specialization', type: 'text' },
                { label: 'Phone', key: 'phone', type: 'tel' },
                { label: 'Email', key: 'email', type: 'email' },
                ...(!editId ? [{ label: 'Initial Login Password *', key: 'password', type: 'password' }] : []),
                { label: 'Experience (years)', key: 'experience', type: 'number' },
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
                <label>Department</label>
                <select
                  value={form.department_id}
                  onChange={(event) => setForm({ ...form, department_id: event.target.value })}
                >
                  <option value="">Select department</option>
                  {departments.map((department) => (
                    <option key={department.id} value={department.id}>
                      {department.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Status</label>
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSave}>
                {editId ? 'Update Doctor' : 'Save Doctor'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
