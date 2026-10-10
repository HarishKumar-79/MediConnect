import React, { useEffect, useState } from 'react';
import {
  createDepartment,
  deleteDepartment,
  getDepartments,
  updateDepartment,
} from '../services/api';
import { getApiErrorMessage } from '../utils/formatters';

const EMPTY_FORM = { name: '', description: '', head_name: '', phone: '' };
const DEPARTMENT_MARKERS = ['CD', 'OR', 'PD', 'RD', 'NR', 'EM', 'IC', 'DT'];

export default function Departments() {
  const [departments, setDepartments] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editId, setEditId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [message, setMessage] = useState({ text: '', type: '' });
  const [loading, setLoading] = useState(true);

  const flash = (text, type = 'success') => {
    setMessage({ text, type });
    window.setTimeout(() => setMessage({ text: '', type: '' }), 3000);
  };

  const loadDepartments = () => {
    setLoading(true);
    getDepartments()
      .then((response) => setDepartments(response.data))
      .catch((error) => flash(getApiErrorMessage(error, 'Failed to load departments.'), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadDepartments();
  }, []);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setEditId(null);
    setShowModal(true);
  };

  const openEdit = (department) => {
    setForm({
      name: department.name || '',
      description: department.description || '',
      head_name: department.head_name || '',
      phone: department.phone || '',
    });
    setEditId(department.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      flash('Department name is required.', 'error');
      return;
    }

    try {
      if (editId) {
        await updateDepartment(editId, form);
        flash('Department updated successfully.');
      } else {
        await createDepartment(form);
        flash('Department created successfully.');
      }

      setShowModal(false);
      loadDepartments();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to save department.'), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this department? Doctors linked to it will lose the department assignment.')) {
      return;
    }

    try {
      await deleteDepartment(id);
      flash('Department deleted successfully.');
      loadDepartments();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to delete department.'), 'error');
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Departments</h2>
          <p className="page-sub">Manage hospital departments and department heads.</p>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>
          Add Department
        </button>
      </div>

      {message.text && (
        <div className={`alert alert-${message.type === 'error' ? 'error' : 'success'}`}>{message.text}</div>
      )}

      {loading ? (
        <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '32px' }}>Loading departments...</p>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(280px,1fr))', gap: '20px' }}>
          {departments.length === 0 ? (
            <p style={{ color: 'var(--muted)', gridColumn: '1/-1', textAlign: 'center', padding: '48px' }}>
              No departments available.
            </p>
          ) : (
            departments.map((department, index) => (
              <div key={department.id} className="card" style={{ padding: '24px' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    marginBottom: '12px',
                  }}
                >
                  <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--primary)' }}>
                    {DEPARTMENT_MARKERS[index % DEPARTMENT_MARKERS.length]}
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <button className="btn btn-outline btn-sm btn-icon" onClick={() => openEdit(department)}>
                      Edit
                    </button>
                    <button className="btn btn-danger btn-sm btn-icon" onClick={() => handleDelete(department.id)}>
                      Delete
                    </button>
                  </div>
                </div>
                <h3 style={{ fontSize: '1.1rem', marginBottom: '6px' }}>{department.name}</h3>
                <div style={{ marginBottom: '10px' }}>
                  <span className="badge badge-info">{department.department_code}</span>
                  <span className="badge badge-success" style={{ marginLeft: '8px' }}>{department.incharge_id}</span>
                </div>
                <p style={{ color: 'var(--muted)', fontSize: '.85rem', marginBottom: '12px', minHeight: '36px' }}>
                  {department.description || 'No description available.'}
                </p>
                <div
                  style={{
                    borderTop: '1px solid var(--border)',
                    paddingTop: '12px',
                    fontSize: '.82rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                  }}
                >
                  {department.head_name && (
                    <span>
                      <strong>Head:</strong> {department.head_name}
                    </span>
                  )}
                  {department.phone && <span>{department.phone}</span>}
                  <span style={{ marginTop: '4px' }}>
                    <span className="badge badge-info">{department.doctor_count || 0} doctor(s)</span>
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(event) => event.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editId ? 'Edit Department' : 'Add Department'}</h3>
              <button className="btn btn-sm" onClick={() => setShowModal(false)}>
                Close
              </button>
            </div>
            {editId ? (
              <div className="alert alert-success">
                Department ID: {departments.find((department) => department.id === editId)?.department_code}
                {' | '}
                Incharge ID: {departments.find((department) => department.id === editId)?.incharge_id}
              </div>
            ) : (
              <div className="alert alert-success">Department ID and Incharge ID will be generated automatically after save.</div>
            )}
            <div className="form-grid">
              {[
                { label: 'Department Name *', key: 'name', type: 'text' },
                { label: 'Head / In-charge', key: 'head_name', type: 'text' },
                { label: 'Phone', key: 'phone', type: 'tel' },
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
              <div className="form-group" style={{ gridColumn: '1/-1' }}>
                <label>Description</label>
                <textarea
                  rows={3}
                  value={form.description}
                  onChange={(event) => setForm({ ...form, description: event.target.value })}
                  style={{ resize: 'vertical' }}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSave}>
                {editId ? 'Update Department' : 'Save Department'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
