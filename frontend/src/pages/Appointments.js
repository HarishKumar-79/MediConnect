import React, { useEffect, useState } from 'react';
import {
  createAppointment,
  deleteAppointment,
  getAppointments,
  getDoctors,
  getPatients,
  updateAppointment,
} from '../services/api';
import { formatDate, formatTime, getApiErrorMessage } from '../utils/formatters';

const EMPTY_FORM = {
  patient_id: '',
  doctor_id: '',
  appt_date: '',
  appt_time: '',
  reason: '',
  status: 'Scheduled',
  notes: '',
};

export default function Appointments() {
  const [appointments, setAppointments] = useState([]);
  const [patients, setPatients] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editId, setEditId] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [filterStatus, setFilterStatus] = useState('All');
  const [message, setMessage] = useState({ text: '', type: '' });
  const [loading, setLoading] = useState(true);

  const flash = (text, type = 'success') => {
    setMessage({ text, type });
    window.setTimeout(() => setMessage({ text: '', type: '' }), 3000);
  };

  const loadData = () => {
    setLoading(true);
    Promise.all([getAppointments(), getPatients(), getDoctors()])
      .then(([appointmentsResponse, patientsResponse, doctorsResponse]) => {
        setAppointments(appointmentsResponse.data);
        setPatients(patientsResponse.data);
        setDoctors(doctorsResponse.data);
      })
      .catch((error) => flash(getApiErrorMessage(error, 'Failed to load appointments.'), 'error'))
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

  const openEdit = (appointment) => {
    setForm({
      patient_id: appointment.patient_id,
      doctor_id: appointment.doctor_id,
      appt_date: appointment.appt_date ? appointment.appt_date.split('T')[0] : '',
      appt_time: appointment.appt_time ? String(appointment.appt_time).slice(0, 5) : '',
      reason: appointment.reason || '',
      status: appointment.status || 'Scheduled',
      notes: appointment.notes || '',
    });
    setEditId(appointment.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.patient_id || !form.doctor_id || !form.appt_date || !form.appt_time) {
      flash('Patient, doctor, date, and time are required.', 'error');
      return;
    }

    try {
      if (editId) {
        await updateAppointment(editId, form);
        flash('Appointment updated successfully.');
      } else {
        await createAppointment(form);
        flash('Appointment created successfully.');
      }

      setShowModal(false);
      loadData();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to save appointment.'), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this appointment?')) {
      return;
    }

    try {
      await deleteAppointment(id);
      flash('Appointment deleted successfully.');
      loadData();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to delete appointment.'), 'error');
    }
  };

  const badgeClass = (status) => {
    if (status === 'Scheduled') {
      return 'badge badge-info';
    }

    if (status === 'Completed') {
      return 'badge badge-success';
    }

    return 'badge badge-danger';
  };

  const filteredAppointments =
    filterStatus === 'All'
      ? appointments
      : appointments.filter((appointment) => appointment.status === filterStatus);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Appointments</h2>
          <p className="page-sub">Schedule, update, and track patient appointments.</p>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>
          Book Appointment
        </button>
      </div>

      {message.text && (
        <div className={`alert alert-${message.type === 'error' ? 'error' : 'success'}`}>{message.text}</div>
      )}

      <div className="card" style={{ padding: '20px' }}>
        <div style={{ marginBottom: '16px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {['All', 'Scheduled', 'Completed', 'Cancelled'].map((status) => (
            <button
              key={status}
              className={`btn btn-sm ${filterStatus === status ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setFilterStatus(status)}
            >
              {status}
            </button>
          ))}
          <span style={{ marginLeft: 'auto', color: 'var(--muted)', fontSize: '.85rem', alignSelf: 'center' }}>
            {filteredAppointments.length} record(s)
          </span>
        </div>

        {loading ? (
          <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '32px' }}>Loading appointments...</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Patient</th>
                  <th>Doctor</th>
                  <th>Date</th>
                  <th>Time</th>
                  <th>Reason</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredAppointments.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', color: 'var(--muted)', padding: '32px' }}>
                      No appointments found.
                    </td>
                  </tr>
                ) : (
                  filteredAppointments.map((appointment, index) => (
                    <tr key={appointment.id}>
                      <td style={{ color: 'var(--muted)' }}>{index + 1}</td>
                      <td>
                        <strong>{appointment.patient_name}</strong>
                      </td>
                      <td>
                        {appointment.doctor_name}
                        <br />
                        <small style={{ color: 'var(--muted)' }}>{appointment.specialization}</small>
                      </td>
                      <td>{formatDate(appointment.appt_date)}</td>
                      <td>{formatTime(appointment.appt_time)}</td>
                      <td style={{ maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {appointment.reason || '-'}
                      </td>
                      <td>
                        <span className={badgeClass(appointment.status)}>{appointment.status}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button className="btn btn-outline btn-sm" onClick={() => openEdit(appointment)}>
                            Edit
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(appointment.id)}>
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
              <h3 className="modal-title">{editId ? 'Edit Appointment' : 'Book Appointment'}</h3>
              <button className="btn btn-sm" onClick={() => setShowModal(false)}>
                Close
              </button>
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label>Patient *</label>
                <select value={form.patient_id} onChange={(event) => setForm({ ...form, patient_id: event.target.value })}>
                  <option value="">Select patient</option>
                  {patients.map((patient) => (
                    <option key={patient.id} value={patient.id}>
                      {patient.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Doctor *</label>
                <select value={form.doctor_id} onChange={(event) => setForm({ ...form, doctor_id: event.target.value })}>
                  <option value="">Select doctor</option>
                  {doctors.map((doctor) => (
                    <option key={doctor.id} value={doctor.id}>
                      {doctor.name} ({doctor.specialization})
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Date *</label>
                <input
                  type="date"
                  value={form.appt_date}
                  onChange={(event) => setForm({ ...form, appt_date: event.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Time *</label>
                <input
                  type="time"
                  value={form.appt_time}
                  onChange={(event) => setForm({ ...form, appt_time: event.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Status</label>
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  <option value="Scheduled">Scheduled</option>
                  <option value="Completed">Completed</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              <div className="form-group" style={{ gridColumn: '1/-1' }}>
                <label>Reason</label>
                <input
                  type="text"
                  value={form.reason}
                  onChange={(event) => setForm({ ...form, reason: event.target.value })}
                />
              </div>
              <div className="form-group" style={{ gridColumn: '1/-1' }}>
                <label>Notes</label>
                <textarea
                  rows={3}
                  value={form.notes}
                  onChange={(event) => setForm({ ...form, notes: event.target.value })}
                  style={{ resize: 'vertical' }}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-outline" onClick={() => setShowModal(false)}>
                Cancel
              </button>
              <button className="btn btn-primary" onClick={handleSave}>
                {editId ? 'Update Appointment' : 'Save Appointment'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
