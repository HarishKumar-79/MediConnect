import React, { useEffect, useState } from 'react';
import {
  createBill,
  deleteBill,
  getAppointments,
  getBills,
  getPatients,
  updateBill,
} from '../services/api';
import { formatCurrency, formatDate, getApiErrorMessage } from '../utils/formatters';

const EMPTY_FORM = {
  patient_id: '',
  appointment_id: '',
  description: '',
  amount: '',
  status: 'Pending',
  payment_date: '',
};

export default function Billing() {
  const [bills, setBills] = useState([]);
  const [patients, setPatients] = useState([]);
  const [appointments, setAppointments] = useState([]);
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
    Promise.all([getBills(), getPatients(), getAppointments()])
      .then(([billsResponse, patientsResponse, appointmentsResponse]) => {
        setBills(billsResponse.data);
        setPatients(patientsResponse.data);
        setAppointments(appointmentsResponse.data);
      })
      .catch((error) => flash(getApiErrorMessage(error, 'Failed to load billing data.'), 'error'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadData();
    const refreshTimer = window.setInterval(loadData, 5000);
    return () => window.clearInterval(refreshTimer);
  }, []);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setEditId(null);
    setShowModal(true);
  };

  const openEdit = (bill) => {
    setForm({
      patient_id: bill.patient_id,
      appointment_id: bill.appointment_id || '',
      description: bill.description || '',
      amount: String(bill.amount),
      status: bill.status || 'Pending',
      payment_date: bill.payment_date ? bill.payment_date.split('T')[0] : '',
    });
    setEditId(bill.id);
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.patient_id || !form.amount) {
      flash('Patient and amount are required.', 'error');
      return;
    }

    try {
      if (editId) {
        await updateBill(editId, form);
        flash('Bill updated successfully.');
      } else {
        await createBill(form);
        flash('Bill created successfully.');
      }

      setShowModal(false);
      loadData();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to save bill.'), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this bill?')) {
      return;
    }

    try {
      await deleteBill(id);
      flash('Bill deleted successfully.');
      loadData();
    } catch (error) {
      flash(getApiErrorMessage(error, 'Unable to delete bill.'), 'error');
    }
  };

  const badgeClass = (status) => {
    if (status === 'Paid') {
      return 'badge badge-success';
    }

    if (status === 'Pending') {
      return 'badge badge-warning';
    }

    return 'badge badge-danger';
  };

  const filteredBills = filterStatus === 'All' ? bills : bills.filter((bill) => bill.status === filterStatus);
  const totalRevenue = bills
    .filter((bill) => bill.status === 'Paid')
    .reduce((sum, bill) => sum + Number(bill.amount), 0);
  const totalPending = bills
    .filter((bill) => bill.status === 'Pending')
    .reduce((sum, bill) => sum + Number(bill.amount), 0);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Billing</h2>
          <p className="page-sub">Track invoices, payments, and appointment-linked bills.</p>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>
          New Bill
        </button>
      </div>

      {message.text && (
        <div className={`alert alert-${message.type === 'error' ? 'error' : 'success'}`}>{message.text}</div>
      )}

      <div className="stats-grid" style={{ marginBottom: '24px' }}>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#d1fae5' }}>
            INR
          </div>
          <div className="stat-info">
            <h3>{formatCurrency(totalRevenue)}</h3>
            <p>Total Collected</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#fef3c7' }}>
            PEN
          </div>
          <div className="stat-info">
            <h3>{formatCurrency(totalPending)}</h3>
            <p>Pending Amount</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-icon" style={{ background: '#dbeafe' }}>
            CNT
          </div>
          <div className="stat-info">
            <h3>{bills.length}</h3>
            <p>Total Bills</p>
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <div style={{ marginBottom: '16px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {['All', 'Pending', 'Paid', 'Cancelled'].map((status) => (
            <button
              key={status}
              className={`btn btn-sm ${filterStatus === status ? 'btn-primary' : 'btn-outline'}`}
              onClick={() => setFilterStatus(status)}
            >
              {status}
            </button>
          ))}
        </div>

        {loading ? (
          <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '32px' }}>Loading bills...</p>
        ) : (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Transaction ID</th>
                  <th>Patient</th>
                  <th>Appointment</th>
                  <th>Description</th>
                  <th>Amount</th>
                  <th>Status</th>
                  <th>Payment Date</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredBills.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', color: 'var(--muted)', padding: '32px' }}>
                      No bills found.
                    </td>
                  </tr>
                ) : (
                  filteredBills.map((bill, index) => (
                    <tr key={bill.id}>
                      <td style={{ color: 'var(--muted)' }}>{index + 1}</td>
                      <td>
                        <span className="badge badge-info">{bill.transaction_id}</span>
                      </td>
                      <td>
                        <strong>{bill.patient_name}</strong>
                      </td>
                      <td>
                        {bill.appt_date ? formatDate(bill.appt_date) : '-'}
                        <br />
                        <small style={{ color: 'var(--muted)' }}>{bill.doctor_name || 'No linked doctor'}</small>
                      </td>
                      <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {bill.description || '-'}
                      </td>
                      <td>
                        <strong>{formatCurrency(bill.amount)}</strong>
                      </td>
                      <td>
                        <span className={badgeClass(bill.status)}>{bill.status}</span>
                      </td>
                      <td>{formatDate(bill.payment_date)}</td>
                      <td>
                        <div style={{ display: 'flex', gap: '6px' }}>
                          <button className="btn btn-outline btn-sm" onClick={() => openEdit(bill)}>
                            Edit
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => handleDelete(bill.id)}>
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
              <h3 className="modal-title">{editId ? 'Edit Bill' : 'Create Bill'}</h3>
              <button className="btn btn-sm" onClick={() => setShowModal(false)}>
                Close
              </button>
            </div>
            {editId ? (
              <div className="alert alert-success">
                Transaction ID: {bills.find((bill) => bill.id === editId)?.transaction_id}
              </div>
            ) : (
              <div className="alert alert-success">Transaction ID will be generated automatically after save.</div>
            )}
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
                <label>Appointment</label>
                <select
                  value={form.appointment_id}
                  onChange={(event) => setForm({ ...form, appointment_id: event.target.value })}
                >
                  <option value="">No linked appointment</option>
                  {appointments.map((appointment) => (
                    <option key={appointment.id} value={appointment.id}>
                      {appointment.patient_name} - {appointment.doctor_name} - {formatDate(appointment.appt_date)}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label>Amount *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.amount}
                  onChange={(event) => setForm({ ...form, amount: event.target.value })}
                />
              </div>
              <div className="form-group">
                <label>Status</label>
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                  <option value="Pending">Pending</option>
                  <option value="Paid">Paid</option>
                  <option value="Cancelled">Cancelled</option>
                </select>
              </div>
              <div className="form-group">
                <label>Payment Date</label>
                <input
                  type="date"
                  value={form.payment_date}
                  onChange={(event) => setForm({ ...form, payment_date: event.target.value })}
                />
              </div>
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
                {editId ? 'Update Bill' : 'Save Bill'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
