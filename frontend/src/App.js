import React, { useEffect, useState } from 'react';
import { BrowserRouter as Router, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import './index.css';

import Appointments from './pages/Appointments';
import Billing from './pages/Billing';
import Departments from './pages/Departments';
import Doctors from './pages/Doctors';
import Patients from './pages/Patients';
import API, {
  createDoctorComplaint,
  createPatientAppointment,
  createPatientFeedback,
  completeDoctorAppointment,
  getAdminDashboard,
  getAdminResource,
  getDoctorAppointmentsToday,
  getDoctorAppointmentHistory,
  getDoctorComplaints,
  getDoctorDashboard,
  getDoctorSalary,
  getMe,
  getPatientAppointments,
  getPatientBills,
  payPatientBill,
  getPatientDashboard,
  getPatientDoctors,
  getPatientFeedback,
  getPatientPrescriptions,
  getPatientReports,
  logoutUser,
  registerPatient,
  roleLogin,
  setUnauthorizedHandler,
} from './services/api';

const USER_KEY = 'hms_rbac_user';
const TOKEN_KEY = 'hms_rbac_token';

const NAV_ITEMS = {
  Admin: [
    ['dashboard', 'Dashboard'], ['users', 'Users'], ['patients', 'Patients'], ['doctors', 'Doctors'], ['requests', 'Appointment Requests'], ['appointments', 'Appointments'],
    ['departments', 'Departments'], ['billing', 'Billing'], ['staff', 'Staff'], ['salaries', 'Salaries'],
    ['complaints', 'Complaints'], ['feedback', 'Feedback'], ['reports', 'Reports'], ['history', 'History'], ['profile', 'Profile'],
  ],
  Doctor: [['dashboard', 'Dashboard'], ['appointments', 'Today Appointments'], ['appointment-history', 'Appointment History'], ['prescriptions', 'Prescriptions'], ['salary', 'Salary'], ['complaints', 'Complaints'], ['history', 'History'], ['profile', 'Profile']],
  Patient: [['dashboard', 'User Dashboard'], ['appointments', 'Appointment Requests'], ['prescriptions', 'Prescriptions'], ['reports', 'Medical Reports'], ['bills', 'Bills'], ['feedback', 'Feedback'], ['history', 'History'], ['profile', 'Profile']],
};

function readRoleSession(role) {
  const roleKey = role.toLowerCase();
  try {
    const userStr = window.localStorage.getItem(`hms_${roleKey}_user`);
    const token = window.localStorage.getItem(`hms_${roleKey}_token`);
    if (userStr && token) {
      const user = JSON.parse(userStr);
      if (user && user.role === role) return { user, token };
    }
  } catch (_) {}
  try {
    const userStr = window.localStorage.getItem(USER_KEY);
    const token = window.localStorage.getItem(TOKEN_KEY);
    if (userStr && token) {
      const user = JSON.parse(userStr);
      if (user && user.role === role) return { user, token };
    }
  } catch (_) {}
  return null;
}

function readAllSessions() {
  return {
    Admin: readRoleSession('Admin'),
    Doctor: readRoleSession('Doctor'),
    Patient: readRoleSession('Patient'),
  };
}

function apiError(error, fallback = 'Request failed. Please try again.') {
  if (typeof error?.response?.data === 'string' && error.response.data.trim()) {
    return error.response.data;
  }
  return error?.response?.data?.error || error?.response?.data?.message || error?.message || fallback;
}

function usePolling(load, interval = 5000) {
  useEffect(() => {
    load();
    const timer = window.setInterval(load, interval);
    return () => window.clearInterval(timer);
  }, []);
}

function Sidebar({ role }) {
  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <h2>MediCare HMS</h2>
        <span>{role} workspace</span>
      </div>
      <nav className="sidebar-nav">
        {NAV_ITEMS[role].map(([path, label]) => (
          <NavLink
            key={path}
            to={`/${role.toLowerCase()}/${path}`}
            end={path === 'dashboard'}
            className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
          >
            <span className="nav-icon">{label.slice(0, 2).toUpperCase()}</span>
            {label}
          </NavLink>
        ))}
      </nav>
      <div
        style={{
          padding: '16px 20px',
          borderTop: '1px solid rgba(255,255,255,.1)',
          fontSize: '.75rem',
          color: 'rgba(255,255,255,.4)',
        }}
      >
        Secure role access
      </div>
    </aside>
  );
}

function Topbar({ currentUser, onLogout }) {
  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="topbar">
      <div>
        <h1>Hospital Management System</h1>
        <span className="topbar-date">{today}</span>
      </div>
      <div className="topbar-user">
        <div>
          <strong>{currentUser.full_name}</strong>
          <div style={{ color: 'var(--muted)', fontSize: '.8rem' }}>{currentUser.email}</div>
        </div>
        <button className="btn btn-outline btn-sm" onClick={onLogout}>
          Logout
        </button>
      </div>
    </div>
  );
}

function RoleLayout({ role, user, onLogout, children }) {
  return (
    <div className="layout">
      <Sidebar role={role} />
      <div className="main">
        <Topbar currentUser={user} onLogout={onLogout} />
        {children}
      </div>
    </div>
  );
}

function LoginPage({ role, onAuth }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true); setError('');
    try {
      const { data } = await roleLogin(role.toLowerCase(), form);
      onAuth(data.user, data.token);
      navigate(data.redirectTo, { replace: true });
    } catch (requestError) { setError(apiError(requestError, 'Login failed.')); } finally { setLoading(false); }
  };

  const copy = role === 'Admin'
    ? 'Manage hospital records, staff, salary approvals, complaints, and patient feedback.'
    : role === 'Doctor'
      ? 'Review appointments, patients, prescriptions, salary information, and complaints.'
      : 'Book appointments, access medical records, view bills, and share feedback.';

  return <div className="auth-shell"><section className="auth-panel auth-panel-info"><span className="auth-brand">MediCare HMS</span><h1>{role} portal</h1><p className="auth-copy">{copy}</p><div className="auth-info-card"><h3>Protected access</h3><ul className="auth-info-list"><li>Role-isolated dashboards and APIs</li><li>JWT sessions with encrypted passwords</li><li>Personal profile and activity controls</li></ul></div></section><section className="auth-panel auth-panel-form"><form className="auth-card" onSubmit={submit}><h2>Sign in</h2><p className="auth-subtitle">Use your {role.toLowerCase()} account.</p>{error && <div className="alert alert-error">{error}</div>}<div className="form-group"><label>Email</label><input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div><div className="form-group" style={{ marginTop: 16 }}><label>Password</label><div style={{ display: 'flex', gap: 8 }}><input type={showPassword ? 'text' : 'password'} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><button type="button" className="btn btn-outline btn-sm" onClick={() => setShowPassword(!showPassword)}>{showPassword ? 'Hide' : 'Show'}</button></div></div><button className="btn btn-primary auth-submit" disabled={loading}>{loading ? 'Signing in...' : `Sign in as ${role}`}</button>{role === 'Patient' && <p className="auth-footer">New patient? <NavLink to="/patient/register">Create an account</NavLink></p>}</form></section></div>;
}

function PatientRegister({ onAuth }) {
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', phone: '', dob: '', gender: 'Male', blood_group: '', address: '' });
  const [error, setError] = useState('');
  const submit = async (event) => {
    event.preventDefault(); setError('');
    try { const { data } = await registerPatient(form); onAuth(data.user, data.token); navigate('/patient/dashboard', { replace: true }); } catch (requestError) { setError(apiError(requestError, 'Registration failed.')); }
  };
  return <div className="auth-shell"><section className="auth-panel auth-panel-info"><span className="auth-brand">MediCare HMS</span><h1>Patient registration</h1><p className="auth-copy">Create your patient account to book appointments and view your healthcare information securely.</p></section><section className="auth-panel auth-panel-form"><form className="auth-card" onSubmit={submit}><h2>Create account</h2>{error && <div className="alert alert-error">{error}</div>}<div className="form-grid">{[['Full name','name','text'],['Email','email','email'],['Password','password','password'],['Mobile','phone','tel'],['Date of birth','dob','date'],['Blood group','blood_group','text'],['Address','address','text']].map(([label,key,type]) => <div className="form-group" key={key}><label>{label}</label><input type={type} required={['name','email','password'].includes(key)} value={form[key]} onChange={(e) => setForm({...form,[key]:e.target.value})}/></div>)}<div className="form-group"><label>Gender</label><select value={form.gender} onChange={(e) => setForm({...form,gender:e.target.value})}><option>Male</option><option>Female</option><option>Other</option></select></div></div><button className="btn btn-primary auth-submit">Create patient account</button><p className="auth-footer"><NavLink to="/patient/login">Back to patient login</NavLink></p></form></section></div>;
}

function Cards({ cards }) {
  return <div className="stats-grid">{Object.entries(cards || {}).map(([key, value]) => <div className="stat-card" key={key}><div className="stat-icon" style={{ background: '#dbeafe' }}>{key.slice(0, 2).toUpperCase()}</div><div className="stat-info"><h3>{key.toLowerCase().includes('revenue') || key.toLowerCase().includes('salary') ? `INR ${value}` : value}</h3><p>{key.replace(/([A-Z])/g, ' $1')}</p></div></div>)}</div>;
}

function DashboardPage({ role }) {
  const [data, setData] = useState(null);
  const load = role === 'Admin' ? getAdminDashboard : role === 'Doctor' ? getDoctorDashboard : getPatientDashboard;
  usePolling(() => load().then((response) => setData(response.data)).catch(() => setData({ cards: {} })));
  return <div className="page"><div className="page-header"><div><h2 className="page-title">{role} Dashboard</h2><p className="page-sub">Live hospital information relevant to your access level.</p></div></div>{data ? <Cards cards={data.cards} /> : <p>Loading dashboard...</p>}</div>;
}

function ResourceTable({ title, load }) {
  const [rows, setRows] = useState([]); const [error, setError] = useState('');
  usePolling(() => load().then((r) => setRows(Array.isArray(r.data) ? r.data : [])).catch((e) => setError(apiError(e))));
  const fields = rows[0] ? Object.keys(rows[0]).slice(0, 8) : [];
  return <div className="page"><div className="page-header"><div><h2 className="page-title">{title}</h2><p className="page-sub">Secure {title.toLowerCase()} records.</p></div></div>{error && <div className="alert alert-error">{error}</div>}<div className="card" style={{ padding: 20 }}><div className="table-wrapper"><table><thead><tr>{fields.map((field) => <th key={field}>{field.replaceAll('_', ' ')}</th>)}</tr></thead><tbody>{rows.length ? rows.map((row, index) => <tr key={row.id || index}>{fields.map((field) => <td key={field}>{String(row[field] ?? '-')}</td>)}</tr>) : <tr><td colSpan={Math.max(fields.length, 1)} style={{ padding: 24, textAlign: 'center' }}>No records available.</td></tr>}</tbody></table></div></div></div>;
}

function HistoryPage({ role }) {
  return <ResourceTable title={`${role} History`} load={() => API.get(`/${role.toLowerCase()}/history`)} />;
}

function DoctorWorkspace({ section }) {
  if (section === 'salary') return <DoctorSalary />;
  if (section === 'complaints') return <DoctorComplaints />;
  if (section === 'prescriptions') return <DoctorPrescriptions />;
  return <DoctorAppointments />;
}

function DoctorAppointments() {
  const [rows, setRows] = useState([]); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  const load = () => getDoctorAppointmentsToday().then((response) => setRows(response.data)).catch((requestError) => setError(apiError(requestError)));
  usePolling(load);
  const complete = async (appointment) => {
    if (!window.confirm(`Mark ${appointment.patient_name}'s treatment as completed?`)) return;
    try { await completeDoctorAppointment(appointment.id); setMessage('Appointment completed. The patient can now submit feedback and is available for prescription.'); load(); }
    catch (requestError) { setError(apiError(requestError)); }
  };
  return <div className="page"><div className="page-header"><div><h2 className="page-title">Today's Appointments</h2><p className="page-sub">Complete treatment to enable prescription and patient feedback.</p></div></div>{message && <div className="alert alert-success">{message}</div>}{error && <div className="alert alert-error">{error}</div>}<div className="card" style={{ padding: 20 }}><div className="table-wrapper"><table><thead><tr><th>Patient</th><th>Time</th><th>Problem</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.length ? rows.map((appointment) => <tr key={appointment.id}><td>{appointment.patient_name}</td><td>{String(appointment.appt_time || '').slice(0, 5)}</td><td>{appointment.reason || '-'}</td><td>{appointment.status}</td><td>{appointment.status === 'Scheduled' ? <button className="btn btn-primary btn-sm" onClick={() => complete(appointment)}>Mark Completed</button> : 'Completed'}</td></tr>) : <tr><td colSpan="5" style={{ padding: 20, textAlign: 'center' }}>No appointments scheduled for today.</td></tr>}</tbody></table></div></div></div>;
}

function PatientWorkspace({ section }) {
  const loaders = { appointments: getPatientAppointments, prescriptions: getPatientPrescriptions, reports: getPatientReports, bills: getPatientBills, feedback: getPatientFeedback };
  if (section === 'appointments') return <PatientAppointments />;
  if (section === 'feedback') return <UserFeedback />;
  if (section === 'bills') return <PatientBills />;
  return <ResourceTable title={section === 'reports' ? 'Medical Reports' : section[0].toUpperCase() + section.slice(1)} load={loaders[section]} />;
}

function PatientBills() {
  const [bills, setBills] = useState([]); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  const load = () => getPatientBills().then((response) => setBills(response.data)).catch((requestError) => setError(apiError(requestError)));
  usePolling(load);
  const pay = async (bill) => { if (!window.confirm(`Record payment of INR ${bill.amount}?`)) return; try { await payPatientBill(bill.id); setMessage('Payment recorded successfully.'); load(); } catch (requestError) { setError(apiError(requestError)); } };
  return <div className="page"><div className="page-header"><div><h2 className="page-title">My Bills</h2><p className="page-sub">Review pending bills and record payment.</p></div></div>{message && <div className="alert alert-success">{message}</div>}{error && <div className="alert alert-error">{error}</div>}<div className="card" style={{ padding: 20 }}><div className="table-wrapper"><table><thead><tr><th>Transaction ID</th><th>Description</th><th>Amount</th><th>Status</th><th>Action</th></tr></thead><tbody>{bills.length ? bills.map((bill) => <tr key={bill.id}><td>{bill.transaction_id}</td><td>{bill.description || '-'}</td><td>INR {bill.amount}</td><td>{bill.status}</td><td>{bill.status === 'Pending' ? <button className="btn btn-primary btn-sm" onClick={() => pay(bill)}>Pay Bill</button> : 'Paid'}</td></tr>) : <tr><td colSpan="5" style={{ padding: 20, textAlign: 'center' }}>No bills available.</td></tr>}</tbody></table></div></div></div>;
}

function PatientAppointments() {
  const [appointments, setAppointments] = useState([]);
  const [form, setForm] = useState({ requester_name: '', problem: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const load = () => getPatientAppointments().then((response) => setAppointments(response.data)).catch((requestError) => setError(apiError(requestError)));
  usePolling(load);
  const submit = async (event) => {
    event.preventDefault(); setMessage(''); setError('');
    try { await createPatientAppointment(form); setMessage('Appointment request sent. Admin will assign your doctor and time slot.'); setForm({ requester_name: '', problem: '' }); load(); }
    catch (requestError) { setError(apiError(requestError, 'Could not book the appointment.')); }
  };
  return <div className="page"><div className="page-header"><div><h2 className="page-title">Appointment Requests</h2><p className="page-sub">Send your name and problem. Admin assigns the doctor and time slot.</p></div></div>{message && <div className="alert alert-success">{message}</div>}{error && <div className="alert alert-error">{error}</div>}<div className="card" style={{ padding: 22, marginBottom: 22 }}><h3 style={{ marginBottom: 16 }}>Request an appointment</h3><form className="form-grid" onSubmit={submit}><div className="form-group"><label>Your name</label><input required value={form.requester_name} onChange={(e) => setForm({ ...form, requester_name: e.target.value })}/></div><div className="form-group"><label>Problem / reason</label><input required value={form.problem} onChange={(e) => setForm({ ...form, problem: e.target.value })} placeholder="Describe your problem"/></div><div style={{ gridColumn: '1/-1' }}><button className="btn btn-primary">Send request</button></div></form></div><div className="card" style={{ padding: 22 }}><h3 style={{ marginBottom: 16 }}>My requests</h3><div className="table-wrapper"><table><thead><tr><th>Doctor</th><th>Date</th><th>Time</th><th>Problem</th><th>Status</th></tr></thead><tbody>{appointments.length ? appointments.map((appointment) => <tr key={appointment.id}><td>{appointment.doctor_name || 'Awaiting Admin assignment'}</td><td>{appointment.appt_date ? String(appointment.appt_date).slice(0, 10) : '-'}</td><td>{appointment.appt_time ? String(appointment.appt_time).slice(0, 5) : '-'}</td><td>{appointment.reason || '-'}</td><td><span className="badge badge-info">{appointment.status}</span></td></tr>) : <tr><td colSpan="5" style={{ textAlign: 'center', padding: 20 }}>No appointment requests yet.</td></tr>}</tbody></table></div></div></div>;
}

function DoctorPrescriptions() {
  const [appointments, setAppointments] = useState([]);
  const [form, setForm] = useState({ appointment_id: '', diagnosis: '', medicines: '', instructions: '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () =>
    getDoctorAppointmentHistory()
      .then((response) =>
        setAppointments(
          (response.data || []).filter((item) => item.status === 'Completed' || item.status === 'Scheduled')
        )
      )
      .catch((requestError) => setError(apiError(requestError)));

  usePolling(load);

  const submit = async (event) => {
    event.preventDefault();
    const appointment = appointments.find((item) => String(item.id) === String(form.appointment_id));
    if (!appointment) return;
    try {
      await API.post('/doctor/prescriptions', { ...form, patient_id: appointment.patient_id });
      setMessage('Prescription saved for the patient checkup.');
      setForm({ appointment_id: '', diagnosis: '', medicines: '', instructions: '' });
    } catch (requestError) {
      setError(apiError(requestError));
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Prescriptions</h2>
          <p className="page-sub">Add a prescription for assigned patient checkups.</p>
        </div>
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}
      <form className="card" style={{ padding: 22 }} onSubmit={submit}>
        <div className="form-grid">
          <div className="form-group">
            <label>Patient checkup</label>
            <select
              required
              value={form.appointment_id}
              onChange={(e) => setForm({ ...form, appointment_id: e.target.value })}
            >
              <option value="">Select patient checkup</option>
              {appointments.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.patient_name || item.requester_name || 'Patient'} - {item.appt_date ? String(item.appt_date).slice(0, 10) : 'Today'} ({item.status})
                </option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Diagnosis</label>
            <input value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} />
          </div>
          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label>Medicines</label>
            <textarea required rows="3" value={form.medicines} onChange={(e) => setForm({ ...form, medicines: e.target.value })} />
          </div>
          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label>Instructions</label>
            <textarea rows="2" value={form.instructions} onChange={(e) => setForm({ ...form, instructions: e.target.value })} />
          </div>
          <div>
            <button className="btn btn-primary">Save prescription</button>
          </div>
        </div>
      </form>
    </div>
  );
}

function UserFeedback() {
  const [appointments, setAppointments] = useState([]); const [rows, setRows] = useState([]); const [form, setForm] = useState({ appointment_id: '', rating: 5, experience: '', overall_comments: '' }); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  const load = () => Promise.all([getPatientAppointments(), getPatientFeedback()]).then(([appointmentResponse, feedbackResponse]) => { setAppointments(appointmentResponse.data.filter((item) => item.status === 'Completed')); setRows(feedbackResponse.data); }).catch((requestError) => setError(apiError(requestError)));
  usePolling(load);
  const submit = async (event) => { event.preventDefault(); const appointment = appointments.find((item) => String(item.id) === String(form.appointment_id)); if (!appointment) return; try { await createPatientFeedback({ ...form, doctor_id: appointment.doctor_id }); setMessage('Feedback submitted. You can edit it until Admin reviews it.'); setForm({ appointment_id: '', rating: 5, experience: '', overall_comments: '' }); load(); } catch (requestError) { setError(apiError(requestError)); } };
  const editFeedback = async (row) => { const rating = window.prompt('Rating (1 to 5)', row.rating); const comments = window.prompt('Overall comments', row.overall_comments || ''); if (!rating || Number(rating) < 1 || Number(rating) > 5) return; try { await API.put(`/patient/feedback/${row.id}`, { ...row, rating, overall_comments: comments || '' }); setMessage('Feedback updated.'); load(); } catch (requestError) { setError(apiError(requestError)); } };
  return <div className="page"><div className="page-header"><div><h2 className="page-title">Feedback</h2><p className="page-sub">Share feedback after a completed appointment.</p></div></div>{message && <div className="alert alert-success">{message}</div>}{error && <div className="alert alert-error">{error}</div>}<form className="card" style={{ padding: 22, marginBottom: 22 }} onSubmit={submit}><div className="form-grid"><div className="form-group"><label>Completed appointment</label><select required value={form.appointment_id} onChange={(e) => setForm({ ...form, appointment_id: e.target.value })}><option value="">Select appointment</option>{appointments.map((item) => <option key={item.id} value={item.id}>{item.doctor_name} - {String(item.appt_date).slice(0, 10)}</option>)}</select></div><div className="form-group"><label>Rating</label><select value={form.rating} onChange={(e) => setForm({ ...form, rating: e.target.value })}>{[1,2,3,4,5].map((item) => <option key={item} value={item}>{item} star(s)</option>)}</select></div><div className="form-group"><label>Experience</label><input value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })}/></div><div className="form-group"><label>Comments</label><input value={form.overall_comments} onChange={(e) => setForm({ ...form, overall_comments: e.target.value })}/></div><div><button className="btn btn-primary">Submit feedback</button></div></div></form><div className="card" style={{ padding: 20 }}><div className="table-wrapper"><table><thead><tr><th>Doctor</th><th>Rating</th><th>Status</th><th>Comments</th><th>Action</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.doctor_name}</td><td>{row.rating}</td><td>{row.status}</td><td>{row.overall_comments || '-'}</td><td>{row.status === 'Submitted' ? <button className="btn btn-outline btn-sm" onClick={() => editFeedback(row)}>Edit</button> : 'Locked after review'}</td></tr>)}</tbody></table></div></div></div>;
}

function AdminRequests() {
  const [requests, setRequests] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [drafts, setDrafts] = useState({});

  const load = () =>
    Promise.all([API.get('/admin/appointments'), API.get('/admin/doctors')])
      .then(([appointmentResponse, doctorResponse]) => {
        setRequests(appointmentResponse.data.filter((item) => item.status === 'Requested'));
        setDoctors(doctorResponse.data.filter((item) => item.status === 'active'));
      })
      .catch((requestError) => setError(apiError(requestError)));

  usePolling(load);

  const assign = async (row) => {
    const draft = drafts[row.id] || {};
    const doctor_id = draft.doctor_id !== undefined ? draft.doctor_id : row.doctor_id;
    const appt_date = draft.appt_date !== undefined ? draft.appt_date : (row.appt_date ? String(row.appt_date).slice(0, 10) : '');
    const appt_time = draft.appt_time !== undefined ? draft.appt_time : (row.appt_time ? String(row.appt_time).slice(0, 5) : '');

    if (!doctor_id || !appt_date || !appt_time) {
      setError('Please select a doctor, appointment date, and time slot before clicking Assign.');
      return;
    }
    setError('');
    setMessage('');
    try {
      await API.put(`/admin/appointment-requests/${row.id}`, { ...row, doctor_id, appt_date, appt_time });
      setMessage(`Appointment #${row.id} assigned successfully to doctor!`);
      setDrafts(prev => { const next = {...prev}; delete next[row.id]; return next; });
      load();
    } catch (requestError) {
      setError(apiError(requestError));
    }
  };

  const handleDraftChange = (id, field, value) => {
    setDrafts(prev => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Appointment Requests</h2>
          <p className="page-sub">Assign the doctor, date, and time slot for each user request.</p>
        </div>
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card" style={{ padding: 20 }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>User / Patient Name</th>
                <th>Problem / Reason</th>
                <th>Assign Doctor</th>
                <th>Date</th>
                <th>Time</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {requests.length ? (
                requests.map((row) => {
                  const draft = drafts[row.id] || {};
                  return (
                  <tr key={row.id}>
                    <td><strong>{row.requester_name || row.patient_name || 'Patient'}</strong></td>
                    <td>{row.reason || '-'}</td>
                    <td>
                      <select
                        value={draft.doctor_id !== undefined ? draft.doctor_id : (row.doctor_id || '')}
                        onChange={(e) => handleDraftChange(row.id, 'doctor_id', e.target.value)}
                      >
                        <option value="">Select doctor</option>
                        {doctors.map((doctor) => (
                          <option key={doctor.id} value={doctor.id}>
                            {doctor.name} ({doctor.specialization})
                          </option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <input
                        type="date"
                        value={draft.appt_date !== undefined ? draft.appt_date : (row.appt_date ? String(row.appt_date).slice(0, 10) : '')}
                        onChange={(e) => handleDraftChange(row.id, 'appt_date', e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="time"
                        value={draft.appt_time !== undefined ? draft.appt_time : (row.appt_time ? String(row.appt_time).slice(0, 5) : '')}
                        onChange={(e) => handleDraftChange(row.id, 'appt_time', e.target.value)}
                      />
                    </td>
                    <td>
                      <button className="btn btn-primary btn-sm" onClick={() => assign(row)}>
                        Assign
                      </button>
                    </td>
                  </tr>
                )})
              ) : (
                <tr>
                  <td colSpan="6" style={{ padding: 24, textAlign: 'center' }}>
                    No pending appointment requests.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ProfilePage({ role }) {
  const [form, setForm] = useState({ full_name: '', mobile: '', gender: '', dob: '', blood_group: '', address: '', emergency_contact: '', specialization: '', experience: '' });
  const [password, setPassword] = useState({ current_password: '', new_password: '' });
  const [message, setMessage] = useState(''); const [error, setError] = useState('');
  useEffect(() => {
    API.get(`/${role.toLowerCase()}/profile`).then(({ data }) => {
      const account = data.account || data; const record = data.doctor || data.patient || {};
      setForm({ full_name: account.full_name || record.name || '', mobile: account.mobile || record.phone || '', gender: account.gender || record.gender || '', dob: String(account.dob || record.dob || '').slice(0, 10), blood_group: account.blood_group || record.blood_group || '', address: account.address || record.address || '', emergency_contact: account.emergency_contact || '', specialization: record.specialization || '', experience: record.experience || '' });
    }).catch((requestError) => setError(apiError(requestError)));
  }, [role]);
  const save = async (event) => { event.preventDefault(); setError(''); try { await API.put(`/${role.toLowerCase()}/profile`, { ...form, name: form.full_name, phone: form.mobile }); setMessage('Profile updated successfully.'); } catch (requestError) { setError(apiError(requestError)); } };
  const changePassword = async (event) => { event.preventDefault(); try { await API.put(`/${role.toLowerCase()}/profile/password`, password); setMessage('Password changed. Please login again.'); setPassword({ current_password: '', new_password: '' }); } catch (requestError) { setError(apiError(requestError)); } };
  return <div className="page"><div className="page-header"><div><h2 className="page-title">My Profile</h2><p className="page-sub">Update your personal information and password securely.</p></div></div>{message && <div className="alert alert-success">{message}</div>}{error && <div className="alert alert-error">{error}</div>}<form className="card" style={{ padding: 24, marginBottom: 22 }} onSubmit={save}><div className="form-grid">{[['Full name','full_name','text'],['Mobile','mobile','tel'],['Date of birth','dob','date'],['Blood group','blood_group','text'],['Emergency contact','emergency_contact','tel'],['Address','address','text']].map(([label,key,type]) => <div className="form-group" key={key}><label>{label}</label><input type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}/></div>)}<div className="form-group"><label>Gender</label><select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option value="">Select</option><option>Male</option><option>Female</option><option>Other</option></select></div>{role === 'Doctor' && <><div className="form-group"><label>Specialization</label><input value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })}/></div><div className="form-group"><label>Experience</label><input type="number" value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })}/></div></>}<div style={{ gridColumn: '1/-1' }}><button className="btn btn-primary">Save profile</button></div></div></form><form className="card" style={{ padding: 24 }} onSubmit={changePassword}><h3 style={{ marginBottom: 16 }}>Change Password</h3><div className="form-grid"><div className="form-group"><label>Current password</label><input required type="password" value={password.current_password} onChange={(e) => setPassword({ ...password, current_password: e.target.value })}/></div><div className="form-group"><label>New password</label><input required type="password" value={password.new_password} onChange={(e) => setPassword({ ...password, new_password: e.target.value })}/></div><div style={{ gridColumn: '1/-1' }}><button className="btn btn-primary">Change password</button></div></div></form></div>;
}

function DoctorSalary() {
  const [data, setData] = useState(null); const [error, setError] = useState('');
  useEffect(() => { getDoctorSalary().then((response) => setData(response.data)).catch((requestError) => setError(apiError(requestError))); }, []);
  const current = data?.current || {};
  return <div className="page"><div className="page-header"><div><h2 className="page-title">Salary</h2><p className="page-sub">Your salary is view-only. Contact Admin for changes.</p></div></div>{error && <div className="alert alert-error">{error}</div>}<Cards cards={{ basicPay: current.basic_pay || 0, bonus: current.bonus || 0, allowances: current.allowances || 0, deductions: current.deductions || 0, netSalary: current.net_salary || 0 }} /><ResourceTable title="Salary History" load={() => Promise.resolve({ data: data?.history || [] })} /></div>;
}

function DoctorComplaints() {
  const [rows, setRows] = useState([]); const [form, setForm] = useState({ title: '', category: 'Salary Issue', priority: 'Medium', description: '' }); const [editingId, setEditingId] = useState(null); const [message, setMessage] = useState(''); const [error, setError] = useState('');
  const load = () => getDoctorComplaints().then((response) => setRows(response.data)).catch((requestError) => setError(apiError(requestError)));
  usePolling(load);
  const submit = async (event) => { event.preventDefault(); try { if (editingId) await API.put(`/doctor/complaints/${editingId}`, form); else await createDoctorComplaint(form); setMessage(editingId ? 'Complaint updated successfully.' : 'Complaint submitted successfully.'); setEditingId(null); setForm({ title: '', category: 'Salary Issue', priority: 'Medium', description: '' }); load(); } catch (requestError) { setError(apiError(requestError)); } };
  const edit = (row) => { setEditingId(row.id); setForm({ title: row.title, category: row.category, priority: row.priority, description: row.description }); };
  return <div className="page"><div className="page-header"><div><h2 className="page-title">Complaint Portal</h2><p className="page-sub">Submit and track workplace concerns.</p></div></div>{message && <div className="alert alert-success">{message}</div>}{error && <div className="alert alert-error">{error}</div>}<form className="card" style={{ padding: 22, marginBottom: 22 }} onSubmit={submit}><div className="form-grid"><div className="form-group"><label>Title</label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })}/></div><div className="form-group"><label>Category</label><select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>{['Salary Issue','Leave Issue','HR Complaint','Equipment Issue','System Error','Hospital Facility','Management','Other'].map((item) => <option key={item}>{item}</option>)}</select></div><div className="form-group"><label>Priority</label><select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>{['Low','Medium','High','Critical'].map((item) => <option key={item}>{item}</option>)}</select></div><div className="form-group" style={{ gridColumn: '1/-1' }}><label>Description</label><textarea required rows="3" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })}/></div><div><button className="btn btn-primary">{editingId ? 'Save complaint' : 'Submit complaint'}</button>{editingId && <button type="button" className="btn btn-outline" style={{ marginLeft: 8 }} onClick={() => { setEditingId(null); setForm({ title: '', category: 'Salary Issue', priority: 'Medium', description: '' }); }}>Cancel</button>}</div></div></form><div className="card" style={{ padding: 20 }}><div className="table-wrapper"><table><thead><tr><th>Number</th><th>Title</th><th>Status</th><th>Updated</th><th>Action</th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td>{row.complaint_number}</td><td>{row.title}</td><td>{row.status}</td><td>{String(row.updated_at).slice(0, 10)}</td><td>{row.status === 'Pending' ? <button className="btn btn-outline btn-sm" onClick={() => edit(row)}>Edit</button> : 'Locked after review'}</td></tr>)}</tbody></table></div></div></div>;
}

function AdminSalaries() {
  const [rows, setRows] = useState([]); const [error, setError] = useState(''); const [message, setMessage] = useState('');
  const [drafts, setDrafts] = useState({});
  const load = () => API.get('/admin/salaries').then((response) => setRows(response.data)).catch((requestError) => setError(apiError(requestError)));
  usePolling(load);
  const save = async (row) => { try { const dataToSave = { ...row, ...(drafts[row.doctor_id] || {}) }; await API.put(`/admin/salaries/${row.doctor_id}`, dataToSave); setMessage('Salary saved successfully.'); setDrafts(prev => { const next = {...prev}; delete next[row.doctor_id]; return next; }); load(); } catch (requestError) { setError(apiError(requestError)); } };
  return <div className="page"><div className="page-header"><div><h2 className="page-title">Doctor Salaries</h2><p className="page-sub">Enter an amount and use Create Salary for a new doctor, or Save for an existing salary.</p></div></div>{message && <div className="alert alert-success">{message}</div>}{error && <div className="alert alert-error">{error}</div>}<div className="card" style={{ padding: 20 }}><div className="table-wrapper"><table><thead><tr><th>Doctor</th><th>Basic Pay</th><th>Bonus</th><th>Allowances</th><th>Deductions</th><th>Net Salary</th><th>Action</th></tr></thead><tbody>{rows.map((row) => { const draft = drafts[row.doctor_id] || {}; const getVal = (field) => draft[field] !== undefined ? draft[field] : (row[field] || 0); const basic = Number(getVal('basic_pay')); const bonus = Number(getVal('bonus')); const allow = Number(getVal('allowances')); const ded = Number(getVal('deductions')); return <tr key={row.doctor_id}><td>{row.doctor_name}</td>{['basic_pay','bonus','allowances','deductions'].map((field) => <td key={field}><input type="number" value={getVal(field)} onChange={(e) => setDrafts(prev => ({...prev, [row.doctor_id]: {...(prev[row.doctor_id] || {}), [field]: e.target.value}}))} style={{ width: 100 }} /></td>)}<td><strong>INR {basic + bonus + allow - ded}</strong></td><td><button className="btn btn-primary btn-sm" onClick={() => save(row)}>{row.id ? 'Save' : 'Create Salary'}</button></td></tr>})}</tbody></table></div></div></div>;
}

function AdminComplaints() {
  const [rows, setRows] = useState([]); const [error, setError] = useState(''); const [message, setMessage] = useState('');
  const [drafts, setDrafts] = useState({});
  const load = () => API.get('/admin/complaints').then((response) => setRows(response.data)).catch((requestError) => setError(apiError(requestError)));
  usePolling(load);
  const save = async (row) => { try { const dataToSave = { ...row, ...(drafts[row.id] || {}) }; await API.put(`/admin/complaints/${row.id}`, dataToSave); setMessage('Complaint updated successfully.'); setDrafts(prev => { const next = {...prev}; delete next[row.id]; return next; }); load(); } catch (requestError) { setError(apiError(requestError)); } };
  return <div className="page"><div className="page-header"><div><h2 className="page-title">Doctor Complaints</h2><p className="page-sub">Review, respond to, and update complaint status.</p></div></div>{message && <div className="alert alert-success">{message}</div>}{error && <div className="alert alert-error">{error}</div>}<div className="card" style={{ padding: 20 }}><div className="table-wrapper"><table><thead><tr><th>Doctor</th><th>Title</th><th>Status</th><th>Admin Response</th><th>Resolution Notes</th><th>Action</th></tr></thead><tbody>{rows.length ? rows.map((row) => { const draft = drafts[row.id] || {}; const getVal = (field, fallback) => draft[field] !== undefined ? draft[field] : (row[field] || fallback); return <tr key={row.id}><td>{row.doctor_name}</td><td>{row.title}</td><td><select value={getVal('status', row.status)} onChange={(e) => setDrafts(prev => ({...prev, [row.id]: {...(prev[row.id]||{}), status: e.target.value}}))}>{['Pending','Under Review','Assigned','In Progress','Resolved','Rejected'].map((item) => <option key={item}>{item}</option>)}</select></td><td><input value={getVal('admin_response', '')} onChange={(e) => setDrafts(prev => ({...prev, [row.id]: {...(prev[row.id]||{}), admin_response: e.target.value}}))}/></td><td><input value={getVal('resolution_notes', '')} onChange={(e) => setDrafts(prev => ({...prev, [row.id]: {...(prev[row.id]||{}), resolution_notes: e.target.value}}))}/></td><td><button className="btn btn-primary btn-sm" onClick={() => save(row)}>Save</button></td></tr>}) : <tr><td colSpan="6" style={{ padding: 20, textAlign: 'center' }}>No complaints available.</td></tr>}</tbody></table></div></div></div>;
}

/* ================= FIXED: Admin Staff with full CRUD ================= */
function AdminStaff() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({ name: '', role: '', email: '', phone: '', status: 'Active' });

  const load = () => API.get('/admin/staff').then((response) => setRows(response.data)).catch((requestError) => setError(apiError(requestError)));
  usePolling(load);

  const submit = async (event) => {
    event.preventDefault();
    if (!form.name.trim() || !form.role.trim()) {
      setError('Staff name and role are required.');
      return;
    }
    try {
      await API.post('/admin/staff', form);
      setMessage('Staff member added successfully.');
      setShowModal(false);
      setForm({ name: '', role: '', email: '', phone: '', status: 'Active' });
      load();
    } catch (requestError) {
      setError(apiError(requestError));
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Hospital Staff</h2>
          <p className="page-sub">Manage non-doctor hospital staff members.</p>
        </div>
        <button className="btn btn-primary" onClick={() => { setForm({ name: '', role: '', email: '', phone: '', status: 'Active' }); setShowModal(true); }}>
          Add Staff
        </button>
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card" style={{ padding: 20 }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Staff Code</th>
                <th>Name</th>
                <th>Role</th>
                <th>Email</th>
                <th>Phone</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? rows.map((row, index) => (
                <tr key={row.id}>
                  <td style={{ color: 'var(--muted)' }}>{index + 1}</td>
                  <td><span className="badge badge-info">{row.staff_code}</span></td>
                  <td><strong>{row.name}</strong></td>
                  <td>{row.role}</td>
                  <td>{row.email || '-'}</td>
                  <td>{row.phone || '-'}</td>
                  <td><span className={`badge ${row.status === 'Active' ? 'badge-success' : 'badge-danger'}`}>{row.status}</span></td>
                </tr>
              )) : (
                <tr><td colSpan="7" style={{ padding: 24, textAlign: 'center' }}>No staff members available.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">Add Staff Member</h3>
              <button className="btn btn-sm" onClick={() => setShowModal(false)}>Close</button>
            </div>
            <div className="alert alert-success">Staff code will be generated automatically after save.</div>
            <form onSubmit={submit}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Full Name *</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Role *</label>
                  <input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="e.g. Nurse, Receptionist, Technician" />
                </div>
                <div className="form-group">
                  <label>Email</label>
                  <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="Active">Active</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Staff</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= FIXED: Admin Feedback with manage capability ================= */
function AdminFeedback() {
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [drafts, setDrafts] = useState({});

  const load = () => API.get('/admin/feedback').then((response) => setRows(response.data)).catch((requestError) => setError(apiError(requestError)));
  usePolling(load);

  const save = async (row) => {
    try {
      const draft = drafts[row.id] || {};
      const status = draft.status !== undefined ? draft.status : row.status;
      const reply = draft._reply !== undefined ? draft._reply : (row._reply || '');
      await API.put(`/admin/feedback/${row.id}`, { status, reply });
      setMessage('Feedback updated successfully.');
      setDrafts(prev => { const next = {...prev}; delete next[row.id]; return next; });
      load();
    } catch (requestError) {
      setError(apiError(requestError));
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Patient Feedback</h2>
          <p className="page-sub">Review patient feedback, update status, and respond.</p>
        </div>
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card" style={{ padding: 20 }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Patient</th>
                <th>Doctor</th>
                <th>Department</th>
                <th>Rating</th>
                <th>Comments</th>
                <th>Status</th>
                <th>Reply</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? rows.map((row) => {
                const draft = drafts[row.id] || {};
                return (
                <tr key={row.id}>
                  <td>{row.anonymous ? 'Anonymous' : row.patient_name}</td>
                  <td>{row.doctor_name}</td>
                  <td>{row.department_name || '-'}</td>
                  <td>
                    <span className={`badge ${row.rating >= 4 ? 'badge-success' : row.rating >= 3 ? 'badge-warning' : 'badge-danger'}`}>
                      {'★'.repeat(row.rating)}{'☆'.repeat(5 - row.rating)}
                    </span>
                  </td>
                  <td style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {row.overall_comments || row.experience || '-'}
                  </td>
                  <td>
                    <select value={draft.status !== undefined ? draft.status : row.status} onChange={(e) => setDrafts(prev => ({...prev, [row.id]: {...(prev[row.id]||{}), status: e.target.value}}))}>
                      {['Submitted', 'Reviewed', 'Action Taken', 'Closed'].map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td>
                    <input
                      placeholder="Admin reply..."
                      value={draft._reply !== undefined ? draft._reply : (row._reply || '')}
                      onChange={(e) => setDrafts(prev => ({...prev, [row.id]: {...(prev[row.id]||{}), _reply: e.target.value}}))}
                      style={{ minWidth: 120 }}
                    />
                  </td>
                  <td>
                    <button className="btn btn-primary btn-sm" onClick={() => save(row)}>Save</button>
                  </td>
                </tr>
              )}) : (
                <tr><td colSpan="8" style={{ padding: 24, textAlign: 'center' }}>No feedback available.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ================= FIXED: Admin Reports with proper data display ================= */
function AdminReports() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    API.get('/admin/reports/summary')
      .then((response) => setData(response.data))
      .catch((requestError) => setError(apiError(requestError)));
  }, []);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Reports & Summary</h2>
          <p className="page-sub">Hospital-wide appointment and department statistics.</p>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}
      {!data ? (
        <p style={{ color: 'var(--muted)' }}>Loading reports...</p>
      ) : (
        <>
          {/* Appointment Status Summary */}
          <div className="card" style={{ padding: 24, marginBottom: 24 }}>
            <h3 style={{ marginBottom: 16, fontSize: '1.1rem' }}>Appointment Status Summary</h3>
            {data.appointments && data.appointments.length > 0 ? (
              <>
                <div className="stats-grid" style={{ marginBottom: 16 }}>
                  {data.appointments.map((item) => (
                    <div className="stat-card" key={item.status}>
                      <div className="stat-icon" style={{
                        background: item.status === 'Completed' ? '#d1fae5' :
                                   item.status === 'Scheduled' ? '#dbeafe' :
                                   item.status === 'Requested' ? '#fef3c7' :
                                   '#fee2e2'
                      }}>
                        {item.status.slice(0, 2).toUpperCase()}
                      </div>
                      <div className="stat-info">
                        <h3>{item.total}</h3>
                        <p>{item.status}</p>
                      </div>
                    </div>
                  ))}
                </div>
                <div className="table-wrapper">
                  <table>
                    <thead>
                      <tr>
                        <th>Status</th>
                        <th>Count</th>
                        <th>Percentage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(() => {
                        const total = data.appointments.reduce((sum, item) => sum + item.total, 0);
                        return data.appointments.map((item) => (
                          <tr key={item.status}>
                            <td>
                              <span className={`badge ${item.status === 'Completed' ? 'badge-success' : item.status === 'Scheduled' ? 'badge-info' : item.status === 'Cancelled' ? 'badge-danger' : 'badge-warning'}`}>
                                {item.status}
                              </span>
                            </td>
                            <td><strong>{item.total}</strong></td>
                            <td>{total > 0 ? `${((item.total / total) * 100).toFixed(1)}%` : '0%'}</td>
                          </tr>
                        ));
                      })()}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              <p style={{ color: 'var(--muted)', textAlign: 'center', padding: 16 }}>No appointment data available.</p>
            )}
          </div>

          {/* Department Summary */}
          <div className="card" style={{ padding: 24, marginBottom: 24 }}>
            <h3 style={{ marginBottom: 16, fontSize: '1.1rem' }}>Department Doctor Distribution</h3>
            {data.departments && data.departments.length > 0 ? (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Department</th>
                      <th>Doctors</th>
                      <th>Distribution</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(() => {
                      const maxDoctors = Math.max(...data.departments.map((d) => d.doctors), 1);
                      return data.departments.map((dept, index) => (
                        <tr key={dept.name}>
                          <td style={{ color: 'var(--muted)' }}>{index + 1}</td>
                          <td><strong>{dept.name}</strong></td>
                          <td><span className="badge badge-info">{dept.doctors} doctor(s)</span></td>
                          <td style={{ width: '40%' }}>
                            <div style={{ background: 'var(--border)', borderRadius: 6, height: 24, overflow: 'hidden' }}>
                              <div style={{
                                width: `${(dept.doctors / maxDoctors) * 100}%`,
                                background: 'linear-gradient(90deg, var(--primary), var(--accent))',
                                height: '100%',
                                borderRadius: 6,
                                minWidth: dept.doctors > 0 ? 24 : 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                color: '#fff',
                                fontSize: '.75rem',
                                fontWeight: 600,
                              }}>
                                {dept.doctors > 0 ? dept.doctors : ''}
                              </div>
                            </div>
                          </td>
                        </tr>
                      ));
                    })()}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ color: 'var(--muted)', textAlign: 'center', padding: 16 }}>No department data available.</p>
            )}
          </div>

          {/* Generated timestamp */}
          <p style={{ color: 'var(--muted)', fontSize: '.82rem', textAlign: 'right' }}>
            Report generated: {new Date(data.generatedAt).toLocaleString('en-IN')}
          </p>
        </>
      )}
    </div>
  );
}

function Protected({ role, sessions, onLogout, children }) {
  const session = sessions[role];
  if (!session || !session.user || session.user.role !== role) {
    return <Navigate to={`/${role.toLowerCase()}/login`} replace />;
  }
  return <RoleLayout role={role} user={session.user} onLogout={() => onLogout(role)}>{children}</RoleLayout>;
}

function AppShell() {
  const [sessions, setSessions] = useState(readAllSessions);

  useEffect(() => {
    setUnauthorizedHandler((unauthorizedRole) => {
      setSessions((prev) => ({
        ...prev,
        [unauthorizedRole]: null,
      }));
    });

    Object.keys(sessions).forEach((role) => {
      const session = sessions[role];
      if (!session || !session.token) return;
      getMe(session.token).then((response) => {
        if (response.data.user && response.data.user.role === role) {
          const roleKey = role.toLowerCase();
          window.localStorage.setItem(`hms_${roleKey}_user`, JSON.stringify(response.data.user));
          setSessions((prev) => ({
            ...prev,
            [role]: { ...prev[role], user: response.data.user },
          }));
        }
      }).catch((err) => {
        if (err?.response?.status === 401) {
          const roleKey = role.toLowerCase();
          window.localStorage.removeItem(`hms_${roleKey}_user`);
          window.localStorage.removeItem(`hms_${roleKey}_token`);
          setSessions((prev) => ({
            ...prev,
            [role]: null,
          }));
        }
      });
    });
  }, []);

  const handleAuth = (nextUser, token) => {
    const roleKey = nextUser.role.toLowerCase();
    window.localStorage.setItem(`hms_${roleKey}_user`, JSON.stringify(nextUser));
    window.localStorage.setItem(`hms_${roleKey}_token`, token);
    window.localStorage.setItem(USER_KEY, JSON.stringify(nextUser));
    window.localStorage.setItem(TOKEN_KEY, token);

    setSessions((prev) => ({
      ...prev,
      [nextUser.role]: { user: nextUser, token },
    }));
  };

  const handleLogout = async (role) => {
    try { await logoutUser(); } catch (_) { /* local logout */ }
    const roleKey = role.toLowerCase();
    window.localStorage.removeItem(`hms_${roleKey}_user`);
    window.localStorage.removeItem(`hms_${roleKey}_token`);

    try {
      const currentGlobal = JSON.parse(window.localStorage.getItem(USER_KEY) || 'null');
      if (currentGlobal?.role === role) {
        window.localStorage.removeItem(USER_KEY);
        window.localStorage.removeItem(TOKEN_KEY);
      }
    } catch (_) {}

    setSessions((prev) => ({
      ...prev,
      [role]: null,
    }));
  };

  const admin = (child) => <Protected role="Admin" sessions={sessions} onLogout={handleLogout}>{child}</Protected>;
  const doctor = (child) => <Protected role="Doctor" sessions={sessions} onLogout={handleLogout}>{child}</Protected>;
  const patient = (child) => <Protected role="Patient" sessions={sessions} onLogout={handleLogout}>{child}</Protected>;

  const path = window.location.pathname;
  let activeRole = 'Patient';
  if (path.startsWith('/admin')) activeRole = 'Admin';
  else if (path.startsWith('/doctor')) activeRole = 'Doctor';
  const activeSession = sessions[activeRole] || sessions.Admin || sessions.Doctor || sessions.Patient;
  const home = activeSession?.user ? `/${activeSession.user.role.toLowerCase()}/dashboard` : '/patient/login';

  return <Routes>
    <Route path="/" element={<Navigate to={home} replace />} />
    <Route path="/admin/login" element={<LoginPage role="Admin" onAuth={handleAuth} />} />
    <Route path="/doctor/login" element={<LoginPage role="Doctor" onAuth={handleAuth} />} />
    <Route path="/patient/login" element={<LoginPage role="Patient" onAuth={handleAuth} />} />
    <Route path="/patient/register" element={<PatientRegister onAuth={handleAuth} />} />
    <Route path="/admin/dashboard" element={admin(<DashboardPage role="Admin" />)} />
    <Route path="/admin/users" element={admin(<ResourceTable title="User Accounts" load={() => getAdminResource('users')} />)} />
    <Route path="/admin/patients" element={admin(<Patients />)} />
    <Route path="/admin/doctors" element={admin(<Doctors />)} />
    <Route path="/admin/requests" element={admin(<AdminRequests />)} />
    <Route path="/admin/appointments" element={admin(<Appointments />)} />
    <Route path="/admin/departments" element={admin(<Departments />)} />
    <Route path="/admin/billing" element={admin(<Billing />)} />
    <Route path="/admin/staff" element={admin(<AdminStaff />)} />
    <Route path="/admin/salaries" element={admin(<AdminSalaries />)} />
    <Route path="/admin/complaints" element={admin(<AdminComplaints />)} />
    <Route path="/admin/feedback" element={admin(<AdminFeedback />)} />
    <Route path="/admin/reports" element={admin(<AdminReports />)} />
    <Route path="/admin/profile" element={admin(<ProfilePage role="Admin" />)} />
    <Route path="/admin/history" element={admin(<HistoryPage role="Admin" />)} />
    <Route path="/doctor/dashboard" element={doctor(<DashboardPage role="Doctor" />)} />
    <Route path="/doctor/appointments" element={doctor(<DoctorWorkspace section="appointments" />)} />
    <Route path="/doctor/appointment-history" element={doctor(<ResourceTable title="Appointment History" load={getDoctorAppointmentHistory} />)} />
    <Route path="/doctor/prescriptions" element={doctor(<DoctorWorkspace section="prescriptions" />)} />
    <Route path="/doctor/salary" element={doctor(<DoctorWorkspace section="salary" />)} />
    <Route path="/doctor/complaints" element={doctor(<DoctorWorkspace section="complaints" />)} />
    <Route path="/doctor/profile" element={doctor(<ProfilePage role="Doctor" />)} />
    <Route path="/doctor/history" element={doctor(<HistoryPage role="Doctor" />)} />
    <Route path="/patient/dashboard" element={patient(<DashboardPage role="Patient" />)} />
    {['appointments','prescriptions','reports','bills','feedback'].map((section) => <Route key={section} path={`/patient/${section}`} element={patient(<PatientWorkspace section={section} />)} />)}
    <Route path="/patient/profile" element={patient(<ProfilePage role="Patient" />)} />
    <Route path="/patient/history" element={patient(<HistoryPage role="Patient" />)} />
    <Route path="*" element={<Navigate to={home} replace />} />
  </Routes>;
}

export default function App() {
  return (
    <Router>
      <AppShell />
    </Router>
  );
}
