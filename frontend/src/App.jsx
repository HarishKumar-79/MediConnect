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
  getStaffDashboard,
  getStaffProfile,
  updateStaffProfile,
  changeStaffPassword,
  getStaffTasks,
  updateStaffTask,
  createStaffTask,
  getStaffComplaints,
  updateStaffComplaint,
  getStaffRoster,
  getStaffDirectory,
  getStaffAttendance,
  staffCheckIn,
  staffCheckOut,
  getStaffSchedule,
  getStaffLeaves,
  applyStaffLeave,
  getStaffSalary,
  getStaffNotifications,
  markNotificationRead,
  markAllNotificationsRead,
  logoutUser,
  registerPatient,
  roleLogin,
  setUnauthorizedHandler,
} from './services/api';
import ProfilePhoto from './components/ProfilePhoto';
import PersonalEmail from './components/PersonalEmail';

const USER_KEY = 'hms_rbac_user';
const TOKEN_KEY = 'hms_rbac_token';

const NAV_ITEMS = {
  Admin: [
    ['dashboard', 'Dashboard'], ['users', 'Users'], ['patients', 'Patients'], ['doctors', 'Doctors'], ['requests', 'Appointment Requests'], ['appointments', 'Appointments'],
    ['departments', 'Departments'], ['billing', 'Billing'],
    ['staff', 'Staff'], ['staff-schedule', 'Staff Schedule'], ['staff-attendance', 'Staff Attendance'], ['staff-leaves', 'Staff Leaves'], ['staff-salaries', 'Staff Salaries'],
    ['salaries', 'Doctor Salaries'],
    ['complaints', 'Doctor Complaints'],
    ['staff-complaints', 'Staff Complaints'],
    ['feedback', 'Feedback'],
    ['reports', 'Reports'],
    ['history', 'History'],
    ['profile', 'Profile'],
  ],
  Doctor: [['dashboard', 'Dashboard'], ['appointments', 'Today Appointments'], ['appointment-history', 'Appointment History'], ['prescriptions', 'Prescriptions'], ['salary', 'Salary'], ['complaints', 'Complaints'], ['history', 'History'], ['profile', 'Profile']],
  Patient: [['dashboard', 'User Dashboard'], ['appointments', 'Appointment Requests'], ['prescriptions', 'Prescriptions'], ['reports', 'Medical Reports'], ['bills', 'Bills'], ['feedback', 'Feedback'], ['history', 'History'], ['profile', 'Profile']],
  Staff: [
    ['dashboard', '🏠 Dashboard'],
    ['attendance', '📋 Attendance'],
    ['schedule', '📅 My Schedule'],
    ['leaves', '🌴 Leave Requests'],
    ['tasks', '✅ My Tasks'],
    ['salary', '💰 Salary & Payslips'],
    ['notifications', '🔔 Notifications'],
    ['complaints', '🎫 Assigned Tickets'],
    ['my-complaints', '📝 My Complaints'],
    ['roster', '👥 Duty Roster'],
    ['directory', '📞 Directory'],
    ['profile', '👤 My Profile'],
    ['history', '📜 History'],
  ],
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
    Staff: readRoleSession('Staff'),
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
        <h2>MediConnect HMS</h2>
        <span>{role} Portal</span>
      </div>
      <nav className="sidebar-nav">
        {NAV_ITEMS[role].map(([path, label]) => {
          const parts = label.split(' ');
          const hasEmoji = /\p{Extended_Pictographic}/u.test(parts[0]);
          const icon = hasEmoji ? parts[0] : label.slice(0, 2).toUpperCase();
          const text = hasEmoji ? parts.slice(1).join(' ') : label;
          return (
            <NavLink
              key={path}
              to={`/${role.toLowerCase()}/${path}`}
              end={path === 'dashboard'}
              className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
            >
              <span className="nav-icon">{icon}</span>
              <span>{text}</span>
            </NavLink>
          );
        })}
      </nav>
      <div
        style={{
          padding: '16px 20px',
          borderTop: '1px solid rgba(255,255,255,.1)',
          fontSize: '.75rem',
          color: 'rgba(255,255,255,.4)',
        }}
      >
        🔒 Secure Role Access
      </div>
    </aside>
  );
}

function Topbar({ currentUser, onLogout }) {
  const navigate = useNavigate();
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (currentUser?.role === 'Staff') {
      API.get('/staff/notifications')
        .then((r) => {
          const list = Array.isArray(r.data) ? r.data : (r.data.notifications || []);
          setUnreadCount(list.filter((n) => !n.is_read).length);
        })
        .catch(() => {});
    }
  }, [currentUser]);

  const handleConfirmLogout = () => {
    if (window.confirm('Are you sure you want to log out of your employee session?')) {
      onLogout();
    }
  };

  const today = new Date().toLocaleDateString('en-IN', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  const rolePrefix = currentUser?.role ? `/${currentUser.role.toLowerCase()}` : '';

  return (
    <div className="topbar">
      <div>
        <h1 style={{ cursor: 'pointer' }} onClick={() => navigate(`${rolePrefix}/dashboard`)}>MediConnect HMS</h1>
        <span className="topbar-date">{today}</span>
      </div>
      <div className="topbar-user" style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
        {currentUser?.role === 'Staff' && (
          <button
            type="button"
            className="btn btn-outline btn-sm"
            onClick={() => navigate('/staff/notifications')}
            style={{ position: 'relative', padding: '6px 10px', fontSize: '1.1rem' }}
            title="Notifications"
          >
            🔔
            {unreadCount > 0 && (
              <span style={{
                position: 'absolute',
                top: -4,
                right: -4,
                background: '#ef4444',
                color: '#fff',
                fontSize: '0.65rem',
                fontWeight: 700,
                borderRadius: '50%',
                width: 18,
                height: 18,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}>
                {unreadCount}
              </span>
            )}
          </button>
        )}

        <div
          style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer' }}
          onClick={() => navigate(`${rolePrefix}/profile`)}
          title="View My Profile"
        >
          <div style={{
            width: 34,
            height: 34,
            borderRadius: '50%',
            background: 'linear-gradient(135deg,#0a3d62,#1a6fa8)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 700,
            fontSize: '0.9rem',
          }}>
            {(currentUser.full_name || 'U').charAt(0)}
          </div>
          <div style={{ textAlign: 'left' }}>
            <strong style={{ fontSize: '.9rem' }}>{currentUser.full_name}</strong>
            <div style={{ color: 'var(--muted)', fontSize: '.75rem' }}>{currentUser.role} • {currentUser.email}</div>
          </div>
        </div>

        <button className="btn btn-outline btn-sm" onClick={handleConfirmLogout} title="Log out of session">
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
  const [showForgot, setShowForgot] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setLoading(true); setError('');
    try {
      const { data } = await roleLogin(role.toLowerCase(), form);
      onAuth(data.user, data.token);
      navigate(data.redirectTo, { replace: true });
    } catch (requestError) { setError(apiError(requestError, 'Login failed. Please check your email and password.')); } finally { setLoading(false); }
  };

  const copy = role === 'Admin'
    ? 'Manage hospital records, staff, salary approvals, complaints, and patient feedback.'
    : role === 'Doctor'
      ? 'Review appointments, patients, prescriptions, salary information, and complaints.'
      : role === 'Staff'
        ? 'Access your daily duty roster, attendance, schedule, leave requests, tasks, and payslips.'
        : 'Book appointments, access medical records, view bills, and manage healthcare.';

  return (
    <div className="auth-shell">
      <section className="auth-panel auth-panel-info">
        <span className="auth-brand">MediConnect HMS</span>
        <h1>{role} Portal</h1>
        <p className="auth-copy">{copy}</p>
        <div className="auth-info-card">
          <h3>Protected access</h3>
          <ul className="auth-info-list">
            <li>Role-isolated dashboards and APIs</li>
            <li>JWT sessions with encrypted passwords</li>
            <li>Personal profile and attendance tracking</li>
          </ul>
        </div>
      </section>
      <section className="auth-panel auth-panel-form">
        <form className="auth-card" onSubmit={submit}>
          <h2>Sign in</h2>
          <p className="auth-subtitle">
            {role === 'Staff'
              ? 'Enter your Employee ID or email to access your staff portal.'
              : 'Enter your email and password to continue.'}
          </p>
          {error && <div className="alert alert-error">{error}</div>}

          <div className="form-group">
            <label>{role === 'Staff' ? 'Employee ID or Email *' : 'Email *'}</label>
            <input
              type="text"
              required
              placeholder={role === 'Staff' ? 'e.g. STF-0001 or nurse@hospital.com' : 'your.email@hospital.com'}
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </div>

          <div className="form-group" style={{ marginTop: 16 }}>
            <label>Password *</label>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={form.password}
                placeholder="Enter your password"
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button
                type="button"
                className="btn btn-outline btn-sm"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? 'Hide' : 'Show'}
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 8 }}>
            <button
              type="button"
              style={{ background: 'none', border: 'none', padding: 0, color: '#2563eb', fontSize: '0.82rem', cursor: 'pointer', textDecoration: 'underline' }}
              onClick={() => setShowForgot(!showForgot)}
            >
              Forgot password?
            </button>
          </div>

          {showForgot && (
            <div style={{ marginTop: 10, padding: '10px 14px', background: '#fef3c7', borderRadius: 8, fontSize: '0.82rem', color: '#92400e', border: '1px solid #fde68a' }}>
              🔒 To reset your password, please contact the <strong>Hospital Administration & HR Department</strong> (Email: admin@hospital.com / Helpdesk Ext: 101).
            </div>
          )}

          <button className="btn btn-primary auth-submit" disabled={loading} style={{ marginTop: 16 }}>
            {loading ? 'Signing in...' : 'Sign in'}
          </button>

          {role === 'Patient' && (
            <p className="auth-footer" style={{ marginTop: 12 }}>
              New patient? <NavLink to="/patient/register">Create an account</NavLink>
            </p>
          )}

          <div style={{ marginTop: 18, paddingTop: 12, borderTop: '1px solid #e2e8f0', fontSize: '0.8rem', color: '#64748b', textAlign: 'center' }}>
            <span>Portals: </span>
            <NavLink to="/doctor/login" style={{ margin: '0 4px', color: '#2563eb' }}>Doctor</NavLink> •
            <NavLink to="/admin/login" style={{ margin: '0 4px', color: '#2563eb' }}>Admin</NavLink> •
            <NavLink to="/staff/login" style={{ margin: '0 4px', color: '#2563eb' }}>Staff</NavLink> •
            <NavLink to="/patient/login" style={{ margin: '0 4px', color: '#2563eb' }}>Patient</NavLink>
          </div>
        </form>
      </section>
    </div>
  );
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
  const [rows, setRows] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState('newest');
  const [pageSize, setPageSize] = useState(10);
  const [currentPage, setCurrentPage] = useState(1);
  const [showAll, setShowAll] = useState(false);

  const loadRef = React.useRef(load);
  loadRef.current = load;

  useEffect(() => {
    let active = true;
    let pending = false;

    const fetchRecords = async () => {
      if (pending) return;
      pending = true;

      try {
        const response = await loadRef.current();

        if (active) {
          setRows(
            Array.isArray(response.data)
              ? response.data
              : []
          );
          setError('');
        }
      } catch (e) {
        if (active) {
          setError(apiError(e));
        }
      } finally {
        pending = false;

        if (active) {
          setLoading(false);
        }
      }
    };

    setRows([]);
    setLoading(true);
    setCurrentPage(1);
    setSearch('');
    setShowAll(false);

    fetchRecords();

    const timer = setInterval(fetchRecords, 5000);

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [title]);

  const fields = rows[0]
    ? Object.keys(rows[0]).slice(0, 8)
    : [];

  const getDate = (row) => {
    const value =
      row.created_at ||
      row.updated_at ||
      row.appt_date ||
      row.payment_date ||
      row.date;

    const timestamp = Date.parse(value || '');

    return Number.isFinite(timestamp)
      ? timestamp
      : 0;
  };

  const sortedRows = [...rows].sort((a, b) => {
    const difference =
      getDate(b) - getDate(a) ||
      (Number(b.id) || 0) - (Number(a.id) || 0);

    return sortOrder === 'newest'
      ? difference
      : -difference;
  });

  const filteredRows = sortedRows.filter((row) =>
    !search.trim() ||
    fields.some((field) =>
      String(row[field] ?? '')
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
  );

  const totalRecords = filteredRows.length;

  const totalPages = Math.max(
    1,
    Math.ceil(totalRecords / pageSize)
  );

  const activePage = Math.min(
    currentPage,
    totalPages
  );

  const startIndex = (activePage - 1) * pageSize;

  const endIndex = Math.min(
    startIndex + pageSize,
    totalRecords
  );

  const visibleRows = showAll
    ? filteredRows
    : filteredRows.slice(startIndex, endIndex);

  const firstRecord = totalRecords === 0
    ? 0
    : showAll
      ? 1
      : startIndex + 1;

  const lastRecord = showAll
    ? totalRecords
    : endIndex;

  const resetPage = () => {
    setCurrentPage(1);
    setShowAll(false);
  };

  const changePage = (page) => {
    setCurrentPage(
      Math.max(1, Math.min(page, totalPages))
    );
  };

  const firstPageButton = Math.max(
    1,
    Math.min(activePage - 2, totalPages - 4)
  );

  const pageNumbers = Array.from(
    { length: Math.min(5, totalPages) },
    (_, index) => firstPageButton + index
  );

  return (
    <div className="page">

      {/* PAGE HEADER */}

      <div className="page-header">
        <div>
          <h2 className="page-title">{title}</h2>

          <p className="page-sub">
            View, search and manage your recent records.
          </p>
        </div>
      </div>

      {error && (
        <div className="alert alert-error">
          {error}
        </div>
      )}

      <div className="card" style={{ padding: 20 }}>

        {/* FILTERS */}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 16,
            marginBottom: 22
          }}
        >

          <div>
            <h3>Recent Records</h3>

            <p style={{ color: 'var(--muted)' }}>
              Browse your available history
            </p>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12
            }}
          >

            {/* SEARCH BOX */}

            <input
              type="search"
              aria-label="Search records"
              placeholder="Search records..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                resetPage();
              }}
              style={{
                width: 240,
                maxWidth: '100%'
              }}
            />

            {/* SORT ORDER */}

            <select
              aria-label="Sort records"
              value={sortOrder}
              onChange={(e) => {
                setSortOrder(e.target.value);
                resetPage();
              }}
              style={{ width: 180 }}
            >
              <option value="newest">
                Newest to Oldest
              </option>

              <option value="oldest">
                Oldest to Newest
              </option>
            </select>

            {/* RECORDS PER PAGE */}

            <select
              aria-label="Records per page"
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                resetPage();
              }}
              style={{ width: 125 }}
            >
              {[5, 10, 25, 50, 100].map((size) => (
                <option key={size} value={size}>
                  {size} Records
                </option>
              ))}
            </select>

          </div>

        </div>

        {/* HISTORY TABLE */}

        <div className="table-wrapper">

          <table>

            <thead>
              <tr>
                {fields.map((field) => (
                  <th
                    key={field}
                    style={{
                      textTransform: 'capitalize'
                    }}
                  >
                    {field.replaceAll('_', ' ')}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody>

              {loading ? (

                <tr>
                  <td
                    colSpan={Math.max(fields.length, 1)}
                    style={{
                      padding: 30,
                      textAlign: 'center'
                    }}
                  >
                    Loading records...
                  </td>
                </tr>

              ) : visibleRows.length > 0 ? (

                visibleRows.map((row, index) => (
                  <tr key={`${row.id ?? 'row'}-${index}`}>

                    {fields.map((field) => (
                      <td key={field}>
                        {String(row[field] ?? '-')}
                      </td>
                    ))}

                  </tr>
                ))

              ) : (

                <tr>
                  <td
                    colSpan={Math.max(fields.length, 1)}
                    style={{
                      padding: 30,
                      textAlign: 'center'
                    }}
                  >
                    {error
                      ? 'Unable to load records.'
                      : search.trim()
                        ? 'No matching records found.'
                        : 'No records available.'}
                  </td>
                </tr>

              )}

            </tbody>

          </table>

        </div>

        {/* RECORD COUNT AND PAGINATION */}

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 15,
            marginTop: 22,
            paddingTop: 18,
            borderTop: '1px solid #e2e8f0'
          }}
        >

          {/* RECORD COUNT */}

          <div style={{ color: 'var(--muted)' }}>

            Showing <strong>{firstRecord}</strong> to{' '}
            <strong>{lastRecord}</strong> of{' '}
            <strong>{totalRecords}</strong> records

            {search.trim() && (
              <span>
                {' '}(filtered from {rows.length} records)
              </span>
            )}

          </div>

          {/* PAGINATION BUTTONS */}

          {!showAll && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: 6
              }}
            >

              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={activePage === 1}
                onClick={() => changePage(1)}
              >
                First
              </button>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={activePage === 1}
                onClick={() =>
                  changePage(activePage - 1)
                }
              >
                Previous
              </button>

              {pageNumbers.map((page) => (
                <button
                  type="button"
                  key={page}
                  aria-current={
                    activePage === page
                      ? 'page'
                      : undefined
                  }
                  className={
                    activePage === page
                      ? 'btn btn-primary btn-sm'
                      : 'btn btn-outline btn-sm'
                  }
                  onClick={() => changePage(page)}
                >
                  {page}
                </button>
              ))}

              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={activePage >= totalPages}
                onClick={() =>
                  changePage(activePage + 1)
                }
              >
                Next
              </button>

              <button
                type="button"
                className="btn btn-outline btn-sm"
                disabled={activePage >= totalPages}
                onClick={() => changePage(totalPages)}
              >
                Last
              </button>

            </div>
          )}

        </div>

        {/* SHOW MORE AND SHOW LESS */}

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            gap: 12,
            marginTop: 20
          }}
        >

          <button
            type="button"
            className="btn btn-outline"
            disabled={!showAll}
            onClick={() => {
              setShowAll(false);
              setCurrentPage(1);
            }}
          >
            Show Less
          </button>

          <button
            type="button"
            className="btn btn-primary"
            disabled={
              showAll || totalRecords <= pageSize
            }
            onClick={() => setShowAll(true)}
          >
            Show More
          </button>

        </div>

        {!showAll && (
          <p
            style={{
              textAlign: 'center',
              marginTop: 12,
              color: 'var(--muted)',
              fontSize: '0.85rem'
            }}
          >
            Page {activePage} of {totalPages}
          </p>
        )}

      </div>

    </div>
  );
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
  const [email, setEmail] = useState('');
  const [form, setForm] = useState({ full_name: '', mobile: '', gender: '', dob: '', blood_group: '', address: '', emergency_contact: '', specialization: '', experience: '' });
  const [password, setPassword] = useState({ current_password: '', new_password: '' });
  const [message, setMessage] = useState(''); const [error, setError] = useState('');
  useEffect(() => {
    API.get(`/${role.toLowerCase()}/profile`).then(({ data }) => {
      const account = data.account || data; const record = data.doctor || data.patient || data.staff || {};
      setEmail(account.email || '');
      setForm({ full_name: account.full_name || record.name || '', mobile: account.mobile || record.phone || '', gender: account.gender || record.gender || '', dob: String(account.dob || record.dob || '').slice(0, 10), blood_group: account.blood_group || record.blood_group || '', address: account.address || record.address || '', emergency_contact: account.emergency_contact || '', specialization: record.specialization || '', experience: record.experience || '' });
    }).catch((requestError) => setError(apiError(requestError)));
  }, [role]);
  const save = async (event) => { event.preventDefault(); setError(''); try { await API.put(`/${role.toLowerCase()}/profile`, { ...form, name: form.full_name, phone: form.mobile }); setMessage('Profile updated successfully.'); } catch (requestError) { setError(apiError(requestError)); } };
  const changePassword = async (event) => { event.preventDefault(); try { await API.put(`/${role.toLowerCase()}/profile/password`, password); setMessage('Password changed. Please login again.'); setPassword({ current_password: '', new_password: '' }); } catch (requestError) { setError(apiError(requestError)); } };
  return <div className="page"><div className="page-header"><div><h2 className="page-title">My Profile</h2><p className="page-sub">Update your personal information and password securely.</p></div></div>{message && <div className="alert alert-success">{message}</div>}{error && <div className="alert alert-error">{error}</div>}<ProfilePhoto key={role} />

{role === 'Doctor' && <PersonalEmail />}

{role === 'Patient' && (
  <div
    className="card"
    style={{ padding: 24, marginBottom: 22 }}
  >
    <div className="form-group">
      <label>Email Address</label>
      <input
        type="email"
        value={email}
        readOnly
      />
    </div>
  </div>
)}<form className="card" style={{ padding: 24, marginBottom: 22 }} onSubmit={save}><div className="form-grid">{[['Full name','full_name','text'],['Mobile','mobile','tel'],['Date of birth','dob','date'],['Blood group','blood_group','text'],['Emergency contact','emergency_contact','tel'],['Address','address','text']].map(([label,key,type]) => <div className="form-group" key={key}><label>{label}</label><input type={type} value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })}/></div>)}<div className="form-group"><label>Gender</label><select value={form.gender} onChange={(e) => setForm({ ...form, gender: e.target.value })}><option value="">Select</option><option>Male</option><option>Female</option><option>Other</option></select></div>{role === 'Doctor' && <><div className="form-group"><label>Specialization</label><input value={form.specialization} onChange={(e) => setForm({ ...form, specialization: e.target.value })}/></div><div className="form-group"><label>Experience</label><input type="number" value={form.experience} onChange={(e) => setForm({ ...form, experience: e.target.value })}/></div></>}<div style={{ gridColumn: '1/-1' }}><button className="btn btn-primary">Save profile</button></div></div></form><form className="card" style={{ padding: 24 }} onSubmit={changePassword}><h3 style={{ marginBottom: 16 }}>Change Password</h3><div className="form-grid"><div className="form-group"><label>Current password</label><input required type="password" value={password.current_password} onChange={(e) => setPassword({ ...password, current_password: e.target.value })}/></div><div className="form-group"><label>New password</label><input required type="password" value={password.new_password} onChange={(e) => setPassword({ ...password, new_password: e.target.value })}/></div><div style={{ gridColumn: '1/-1' }}><button className="btn btn-primary">Change password</button></div></div></form></div>;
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
function AdminStaffComplaints() {
  const [complaints, setComplaints] = useState([]);
  const [selected, setSelected] = useState(null);
  const [filter, setFilter] = useState('All');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    status: 'Pending',
    admin_response: '',
    resolution_notes: ''
  });

  const statuses = [
    'Pending',
    'Under Review',
    'In Progress',
    'Resolved',
    'Rejected'
  ];

  const load = () =>
    API.get('/admin/staff-complaints')
      .then(r => setComplaints(r.data))
      .catch(e => setError(apiError(e)));

  usePolling(load);

  const reviewComplaint = (complaint) => {
    setSelected(complaint);
    setMessage('');
    setError('');

    setForm({
      status: complaint.status,
      admin_response: complaint.admin_response || '',
      resolution_notes: complaint.resolution_notes || ''
    });
  };

  const handleChange = (e) => {
    setForm(previous => ({
      ...previous,
      [e.target.name]: e.target.value
    }));
  };

  const saveComplaint = async (e) => {
    e.preventDefault();

    if (!selected || saving) return;

    setError('');
    setMessage('');

    if (
      ['Resolved', 'Rejected'].includes(form.status) &&
      !form.admin_response.trim()
    ) {
      setError('Admin response is required.');
      return;
    }

    setSaving(true);

    try {
      await API.put(
        `/admin/staff-complaints/${selected.id}`,
        form
      );

      setMessage('Staff complaint updated successfully.');
      setSelected(null);
      await load();

    } catch (e) {
      setError(apiError(e));

    } finally {
      setSaving(false);
    }
  };

  const statusClass = (status) => {
    if (status === 'Resolved') return 'badge-success';
    if (status === 'Rejected') return 'badge-danger';
    if (status === 'Under Review') return 'badge-info';
    if (status === 'In Progress') return 'badge-info';
    return 'badge-warning';
  };

  const filteredComplaints = complaints.filter(c =>
    filter === 'All' || c.status === filter
  );

  const statistics = [
    ['Total Complaints', complaints.length, '#1a6fa8'],
    [
      'Pending',
      complaints.filter(c => c.status === 'Pending').length,
      '#d97706'
    ],
    [
      'Under Review',
      complaints.filter(c => c.status === 'Under Review').length,
      '#2563eb'
    ],
    [
      'In Progress',
      complaints.filter(c => c.status === 'In Progress').length,
      '#7c3aed'
    ],
    [
      'Resolved',
      complaints.filter(c => c.status === 'Resolved').length,
      '#16a34a'
    ],
    [
      'Rejected',
      complaints.filter(c => c.status === 'Rejected').length,
      '#dc2626'
    ]
  ];

  return (
    <div className="page">

      <div className="page-header">
        <div>
          <h2 className="page-title">
            Staff Complaints
          </h2>
          <p className="page-sub">
            Review and manage complaints submitted
            by hospital staff.
          </p>
        </div>

        <button
          className="btn btn-outline"
          onClick={load}
        >
          Refresh
        </button>
      </div>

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

      {/* COMPLAINT STATISTICS */}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns:
            'repeat(auto-fit,minmax(150px,1fr))',
          gap: 16,
          marginBottom: 24
        }}
      >
        {statistics.map(([label, count, color]) => (
          <div
            className="card"
            key={label}
            style={{
              padding: 20,
              borderLeft: `4px solid ${color}`
            }}
          >
            <div style={{ color: 'var(--muted)' }}>
              {label}
            </div>

            <h2
              style={{
                color,
                fontSize: '2rem',
                marginTop: 10
              }}
            >
              {count}
            </h2>
          </div>
        ))}
      </div>

      {/* REVIEW COMPLAINT FORM */}

      {selected && (
        <form
          className="card"
          style={{
            padding: 24,
            marginBottom: 24
          }}
          onSubmit={saveComplaint}
        >
          <h3 style={{ marginBottom: 16 }}>
            Review Complaint SC-{selected.id}
          </h3>

          <div style={{ marginBottom: 20 }}>
            <p>
              <strong>Staff:</strong> {selected.staff_name}
            </p>

            <p>
              <strong>Title:</strong> {selected.title}
            </p>

            <p>
              <strong>Category:</strong> {selected.category}
            </p>

            <p>
              <strong>Priority:</strong> {selected.priority}
            </p>

            <p style={{ overflowWrap: 'anywhere' }}>
              <strong>Description:</strong> {selected.description}
            </p>
          </div>

          <div className="form-grid">

            <div className="form-group">
              <label>Complaint Status</label>

              <select
                name="status"
                value={form.status}
                onChange={handleChange}
              >
                {statuses.map(status => (
                  <option key={status} value={status}>
                    {status}
                  </option>
                ))}
              </select>
            </div>

            <div
              className="form-group"
              style={{ gridColumn: '1/-1' }}
            >
              <label>Admin Response</label>

              <textarea
                name="admin_response"
                value={form.admin_response}
                onChange={handleChange}
                rows={4}
                maxLength={5000}
                placeholder="Enter your response to the staff member"
              />
            </div>

            <div
              className="form-group"
              style={{ gridColumn: '1/-1' }}
            >
              <label>Resolution Notes</label>

              <textarea
                name="resolution_notes"
                value={form.resolution_notes}
                onChange={handleChange}
                rows={4}
                maxLength={5000}
                placeholder="Describe the action taken"
              />
            </div>

            <div
              style={{
                display: 'flex',
                gap: 12,
                flexWrap: 'wrap'
              }}
            >
              <button
                type="submit"
                className="btn btn-primary"
                disabled={saving}
              >
                {saving ? 'Saving...' : 'Save Response'}
              </button>

              <button
                type="button"
                className="btn btn-outline"
                disabled={saving}
                onClick={() => setSelected(null)}
              >
                Cancel
              </button>
            </div>

          </div>
        </form>
      )}

      {/* STAFF COMPLAINTS TABLE */}

      <div className="card" style={{ padding: 24 }}>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 12,
            marginBottom: 20
          }}
        >
          <h3>All Staff Complaints</h3>

          <select
            value={filter}
            onChange={e => setFilter(e.target.value)}
            style={{ padding: '10px' }}
          >
            <option value="All">All Statuses</option>

            {statuses.map(status => (
              <option key={status} value={status}>
                {status}
              </option>
            ))}
          </select>
        </div>

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Complaint ID</th>
                <th>Staff Member</th>
                <th>Department</th>
                <th>Complaint</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Submitted Date</th>
                <th>Admin Response</th>
                <th>Action</th>
              </tr>
            </thead>

            <tbody>
              {filteredComplaints.length ? (
                filteredComplaints.map(c => (
                  <tr key={c.id}>

                    <td>
                      <strong>SC-{c.id}</strong>
                    </td>

                    <td>
                      <strong>{c.staff_name}</strong>

                      <div
                        style={{
                          fontSize: '.8rem',
                          color: 'var(--muted)'
                        }}
                      >
                        {c.staff_code}
                      </div>

                      <div style={{ fontSize: '.8rem' }}>
                        {c.designation}
                      </div>
                    </td>

                    <td>{c.department_name || '-'}</td>

                    <td>
                      <strong>{c.title}</strong>

                      <div
                        style={{
                          fontSize: '.8rem',
                          color: 'var(--muted)',
                          overflowWrap: 'anywhere'
                        }}
                      >
                        {c.description}
                      </div>
                    </td>

                    <td>
                      <span className="badge badge-info">
                        {c.category}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`badge ${
                          ['High', 'Critical'].includes(c.priority)
                            ? 'badge-danger'
                            : 'badge-warning'
                        }`}
                      >
                        {c.priority}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`badge ${statusClass(c.status)}`}
                      >
                        {c.status}
                      </span>
                    </td>

                    <td>
                      {c.submitted_at
                        ? new Date(c.submitted_at)
                            .toLocaleDateString('en-IN')
                        : '-'}
                    </td>

                    <td>{c.admin_response || '-'}</td>

                    <td>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => reviewComplaint(c)}
                      >
                        Review
                      </button>
                    </td>

                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="10"
                    style={{
                      textAlign: 'center',
                      padding: 24
                    }}
                  >
                    No staff complaints found.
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
/* ================= Admin Staff (Full CRUD like Doctors) ================= */
function AdminStaff() {
  const [rows, setRows] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const emptyForm = {
    name: '', role: '', designation: '', department_id: '', shift: 'Morning (09:00 - 17:00)',
    assigned_area: '', email: '', phone: '', joining_date: '', status: 'Active', password: '',
  };
  const [form, setForm] = useState(emptyForm);

  const load = () => {
    Promise.all([API.get('/admin/staff'), API.get('/admin/departments')])
      .then(([sRes, dRes]) => { setRows(sRes.data); setDepartments(dRes.data || []); })
      .catch((requestError) => setError(apiError(requestError)));
  };
  usePolling(load);

  const openAdd = () => { setEditingId(null); setForm(emptyForm); setError(''); setShowModal(true); };
  const openEdit = (row) => {
    setEditingId(row.id);
    setForm({
      name: row.name || '',
      role: row.role || '',
      designation: row.designation || row.role || '',
      department_id: row.department_id || '',
      shift: row.shift || 'Morning (09:00 - 17:00)',
      assigned_area: row.assigned_area || '',
      email: row.email || '',
      phone: row.phone || '',
      joining_date: row.joining_date ? String(row.joining_date).slice(0, 10) : '',
      status: row.status || 'Active',
      password: '',
    });
    setError('');
    setShowModal(true);
  };

  const submit = async (event) => {
    event.preventDefault();
    setMessage(''); setError('');
    if (!form.name.trim() || !form.role.trim() || !form.email.trim()) {
      setError('Staff name, role, and email are required.');
      return;
    }
    try {
      if (editingId) {
        await API.put(`/admin/staff/${editingId}`, form);
        setMessage('Staff member updated successfully.');
      } else {
        await API.post('/admin/staff', form);
        setMessage('Staff member added successfully (portal login enabled).');
      }
      setShowModal(false);
      setForm(emptyForm);
      setEditingId(null);
      load();
    } catch (requestError) {
      setError(apiError(requestError));
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`Remove staff member "${row.name}" (${row.staff_code})?`)) return;
    try {
      await API.delete(`/admin/staff/${row.id}`);
      setMessage('Staff member removed.');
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
          <p className="page-sub">Add, edit, and manage nurses, ward boys, cleaning staff, security, and support staff.</p>
        </div>
        <button className="btn btn-primary" onClick={openAdd}>+ Add Staff</button>
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card" style={{ padding: 20 }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Name</th>
                <th>Role / Designation</th>
                <th>Department</th>
                <th>Shift</th>
                <th>Assigned Area</th>
                <th>Contact</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? rows.map((row) => (
                <tr key={row.id}>
                  <td><span className="badge badge-info">{row.staff_code}</span></td>
                  <td><strong>{row.name}</strong></td>
                  <td>
                    <div>{row.role}</div>
                    {row.designation && row.designation !== row.role && (
                      <div style={{ fontSize: '.78rem', color: 'var(--muted)' }}>{row.designation}</div>
                    )}
                  </td>
                  <td>{row.department_name || '—'}</td>
                  <td style={{ fontSize: '.85rem' }}>{row.shift || '—'}</td>
                  <td style={{ fontSize: '.85rem' }}>{row.assigned_area || '—'}</td>
                  <td style={{ fontSize: '.82rem' }}>
                    <div>{row.email || '—'}</div>
                    <div style={{ color: 'var(--muted)' }}>{row.phone || '—'}</div>
                  </td>
                  <td><span className={`badge ${row.status === 'Active' ? 'badge-success' : 'badge-danger'}`}>{row.status}</span></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-outline btn-sm" onClick={() => openEdit(row)}>Edit</button>
                      <button className="btn btn-danger btn-sm" onClick={() => remove(row)}>Delete</button>
                    </div>
                  </td>
                </tr>
              )) : (
                <tr><td colSpan="9" style={{ padding: 24, textAlign: 'center' }}>No staff members available.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3 className="modal-title">{editingId ? 'Edit Staff Member' : 'Add Staff Member'}</h3>
              <button className="btn btn-sm" onClick={() => setShowModal(false)}>Close</button>
            </div>
            {!editingId && (
              <div className="alert alert-success">Staff code & Staff Portal login will be created automatically (default password: Staff@123 if blank).</div>
            )}
            <form onSubmit={submit}>
              <div className="form-grid">
                <div className="form-group">
                  <label>Full Name *</label>
                  <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Role *</label>
                  <input required value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="e.g. Nurse, Cleaning Staff, Security Guard, Ward Boy" />
                </div>
                <div className="form-group">
                  <label>Designation</label>
                  <input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} placeholder="e.g. Head Nurse, Ward Attendant" />
                </div>
                <div className="form-group">
                  <label>Department</label>
                  <select value={form.department_id} onChange={(e) => setForm({ ...form, department_id: e.target.value })}>
                    <option value="">-- Select Department --</option>
                    {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label>Default Shift</label>
                  <input value={form.shift} onChange={(e) => setForm({ ...form, shift: e.target.value })} placeholder="Morning (08:00 - 16:00)" />
                </div>
                <div className="form-group">
                  <label>Assigned Area / Ward</label>
                  <input value={form.assigned_area} onChange={(e) => setForm({ ...form, assigned_area: e.target.value })} placeholder="e.g. ICU Block-C, Main Gate" />
                </div>
                <div className="form-group">
                  <label>Email *</label>
                  <input type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Joining Date</label>
                  <input type="date" value={form.joining_date} onChange={(e) => setForm({ ...form, joining_date: e.target.value })} />
                </div>
                <div className="form-group">
                  <label>Status</label>
                  <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                    <option value="Active">Active</option>
                    <option value="On Leave">On Leave</option>
                    <option value="Inactive">Inactive</option>
                  </select>
                </div>
                {!editingId && (
                  <div className="form-group" style={{ gridColumn: '1/-1' }}>
                    <label>Portal Password (optional, defaults to Staff@123)</label>
                    <input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Leave blank for Staff@123" />
                  </div>
                )}
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline" onClick={() => setShowModal(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingId ? 'Update Staff' : 'Save Staff'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ================= Admin Staff Schedule & Work Assignment ================= */
function AdminStaffSchedule() {
  const [tab, setTab] = useState('shifts');
  const [staffList, setStaffList] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [filterStaff, setFilterStaff] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const todayStr = new Date().toISOString().slice(0, 10);
  const [shiftForm, setShiftForm] = useState({
    id: null, staff_id: '', schedule_date: todayStr, shift_name: 'Morning Shift',
    shift_start: '08:00', shift_end: '16:00', department: '', assigned_area: '', is_day_off: false, notes: '',
  });
  const [taskForm, setTaskForm] = useState({
    id: null, staff_id: '', title: '', category: 'General Duty', priority: 'Medium',
    due_date: todayStr, status: 'Pending', description: '', completion_notes: '',
  });

  const load = () => {
    Promise.all([
      API.get('/admin/staff'),
      API.get('/admin/staff-schedules'),
      API.get('/admin/staff-tasks'),
    ])
      .then(([stRes, scRes, tkRes]) => {
        setStaffList(stRes.data || []);
        setSchedules(scRes.data || []);
        setTasks(tkRes.data || []);
      })
      .catch((e) => setError(apiError(e)));
  };
  usePolling(load);

  const saveShift = async (e) => {
    e.preventDefault(); setMsg(''); setError('');
    try {
      const payload = {
        ...shiftForm,
        shift_start: shiftForm.shift_start.length === 5 ? `${shiftForm.shift_start}:00` : shiftForm.shift_start,
        shift_end: shiftForm.shift_end.length === 5 ? `${shiftForm.shift_end}:00` : shiftForm.shift_end,
      };
      if (shiftForm.id) {
        await API.put(`/admin/staff-schedules/${shiftForm.id}`, payload);
        setMsg('Staff shift schedule updated.');
      } else {
        await API.post('/admin/staff-schedules', payload);
        setMsg('Shift schedule assigned to staff member.');
      }
      setShiftForm({ id: null, staff_id: '', schedule_date: todayStr, shift_name: 'Morning Shift', shift_start: '08:00', shift_end: '16:00', department: '', assigned_area: '', is_day_off: false, notes: '' });
      load();
    } catch (err) { setError(apiError(err)); }
  };

  const editShift = (s) => {
    setTab('shifts');
    setShiftForm({
      id: s.id,
      staff_id: s.staff_id,
      schedule_date: String(s.schedule_date).slice(0, 10),
      shift_name: s.shift_name || 'Morning Shift',
      shift_start: String(s.shift_start || '08:00:00').slice(0, 5),
      shift_end: String(s.shift_end || '16:00:00').slice(0, 5),
      department: s.department || '',
      assigned_area: s.assigned_area || '',
      is_day_off: Boolean(s.is_day_off),
      notes: s.notes || '',
    });
  };

  const deleteShift = async (id) => {
    if (!window.confirm('Delete this shift schedule?')) return;
    try { await API.delete(`/admin/staff-schedules/${id}`); setMsg('Schedule deleted.'); load(); }
    catch (err) { setError(apiError(err)); }
  };

  const saveTask = async (e) => {
    e.preventDefault(); setMsg(''); setError('');
    try {
      if (taskForm.id) {
        await API.put(`/admin/staff-tasks/${taskForm.id}`, taskForm);
        setMsg('Assigned work task updated.');
      } else {
        await API.post('/admin/staff-tasks', taskForm);
        setMsg('Work task assigned to staff member.');
      }
      setTaskForm({ id: null, staff_id: '', title: '', category: 'General Duty', priority: 'Medium', due_date: todayStr, status: 'Pending', description: '', completion_notes: '' });
      load();
    } catch (err) { setError(apiError(err)); }
  };

  const editTask = (t) => {
    setTab('work');
    setTaskForm({
      id: t.id,
      staff_id: t.staff_id,
      title: t.title || '',
      category: t.category || 'General Duty',
      priority: t.priority || 'Medium',
      due_date: t.due_date ? String(t.due_date).slice(0, 10) : todayStr,
      status: t.status || 'Pending',
      description: t.description || '',
      completion_notes: t.completion_notes || '',
    });
  };

  const deleteTask = async (id) => {
    if (!window.confirm('Delete this assigned work task?')) return;
    try { await API.delete(`/admin/staff-tasks/${id}`); setMsg('Work task deleted.'); load(); }
    catch (err) { setError(apiError(err)); }
  };

  const filteredSchedules = filterStaff ? schedules.filter((s) => String(s.staff_id) === String(filterStaff)) : schedules;
  const filteredTasks = filterStaff ? tasks.filter((t) => String(t.staff_id) === String(filterStaff)) : tasks;

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Staff Schedule & Work Assignment</h2>
          <p className="page-sub">Assign daily shifts, wards, and work tasks to every hospital staff member.</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <select value={filterStaff} onChange={(e) => setFilterStaff(e.target.value)} style={{ padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)' }}>
            <option value="">All Staff Members</option>
            {staffList.map((st) => <option key={st.id} value={st.id}>{st.name} ({st.role})</option>)}
          </select>
          <button className={`btn ${tab === 'shifts' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('shifts')}>Shift Schedules ({filteredSchedules.length})</button>
          <button className={`btn ${tab === 'work' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab('work')}>Assign Work / Tasks ({filteredTasks.length})</button>
        </div>
      </div>
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {tab === 'shifts' ? (
        <>
          <form className="card" style={{ padding: 22, marginBottom: 24 }} onSubmit={saveShift}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3>{shiftForm.id ? 'Edit Staff Shift Schedule' : 'Assign Shift Schedule to Staff'}</h3>
              {shiftForm.id && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setShiftForm({ id: null, staff_id: '', schedule_date: todayStr, shift_name: 'Morning Shift', shift_start: '08:00', shift_end: '16:00', department: '', assigned_area: '', is_day_off: false, notes: '' })}>Cancel Edit</button>
              )}
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label>Staff Member *</label>
                <select required disabled={Boolean(shiftForm.id)} value={shiftForm.staff_id} onChange={(e) => {
                  const st = staffList.find((x) => String(x.id) === e.target.value);
                  setShiftForm({ ...shiftForm, staff_id: e.target.value, assigned_area: st?.assigned_area || shiftForm.assigned_area });
                }}>
                  <option value="">-- Select Staff --</option>
                  {staffList.map((st) => <option key={st.id} value={st.id}>{st.staff_code} - {st.name} ({st.role})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Schedule Date *</label>
                <input type="date" required disabled={Boolean(shiftForm.id)} value={shiftForm.schedule_date} onChange={(e) => setShiftForm({ ...shiftForm, schedule_date: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Shift Name</label>
                <select value={shiftForm.shift_name} onChange={(e) => setShiftForm({ ...shiftForm, shift_name: e.target.value })}>
                  {['Morning Shift', 'Evening Shift', 'Night Shift', 'General Shift', 'Day Off'].map((n) => <option key={n}>{n}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Start Time</label>
                <input type="time" value={shiftForm.shift_start} onChange={(e) => setShiftForm({ ...shiftForm, shift_start: e.target.value })} />
              </div>
              <div className="form-group">
                <label>End Time</label>
                <input type="time" value={shiftForm.shift_end} onChange={(e) => setShiftForm({ ...shiftForm, shift_end: e.target.value })} />
              </div>
              <div className="form-group">
                <label>Department</label>
                <input value={shiftForm.department} onChange={(e) => setShiftForm({ ...shiftForm, department: e.target.value })} placeholder="e.g. Emergency, ICU, Housekeeping" />
              </div>
              <div className="form-group">
                <label>Assigned Area / Ward</label>
                <input value={shiftForm.assigned_area} onChange={(e) => setShiftForm({ ...shiftForm, assigned_area: e.target.value })} placeholder="e.g. Ward 3, Main Gate" />
              </div>
              <div className="form-group">
                <label>Weekly Day Off?</label>
                <select value={shiftForm.is_day_off ? '1' : '0'} onChange={(e) => setShiftForm({ ...shiftForm, is_day_off: e.target.value === '1' })}>
                  <option value="0">Working Shift</option>
                  <option value="1">Day Off</option>
                </select>
              </div>
              <div className="form-group" style={{ gridColumn: '1/-1' }}>
                <label>Work Instructions / Notes</label>
                <input value={shiftForm.notes} onChange={(e) => setShiftForm({ ...shiftForm, notes: e.target.value })} placeholder="Special shift instructions..." />
              </div>
              <div><button className="btn btn-primary">{shiftForm.id ? 'Update Schedule' : 'Assign Schedule'}</button></div>
            </div>
          </form>

          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ marginBottom: 14 }}>All Staff Shift Schedules</h3>
            <div className="table-wrapper">
              <table>
                <thead><tr><th>Date</th><th>Staff</th><th>Role</th><th>Shift</th><th>Timing</th><th>Department / Area</th><th>Type</th><th>Actions</th></tr></thead>
                <tbody>
                  {filteredSchedules.length ? filteredSchedules.map((s) => (
                    <tr key={s.id}>
                      <td><strong>{fmt(s.schedule_date)}</strong></td>
                      <td><strong>{s.staff_name}</strong> <span className="badge badge-info" style={{ fontSize: '.7rem' }}>{s.staff_code}</span></td>
                      <td>{s.staff_role}</td>
                      <td>{s.shift_name}</td>
                      <td>{fmtTime(s.shift_start)} – {fmtTime(s.shift_end)}</td>
                      <td>{s.department || '—'} / {s.assigned_area || '—'}</td>
                      <td>{s.is_day_off ? <span className="badge badge-success">Day Off</span> : <span className="badge badge-info">Working</span>}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-outline btn-sm" onClick={() => editShift(s)}>Edit</button>
                          <button className="btn btn-danger btn-sm" onClick={() => deleteShift(s.id)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  )) : <tr><td colSpan="8" style={{ textAlign: 'center', padding: 20 }}>No schedules found.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        <>
          <form className="card" style={{ padding: 22, marginBottom: 24 }} onSubmit={saveTask}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <h3>{taskForm.id ? 'Edit Assigned Work Task' : 'Assign New Work / Duty to Staff'}</h3>
              {taskForm.id && (
                <button type="button" className="btn btn-outline btn-sm" onClick={() => setTaskForm({ id: null, staff_id: '', title: '', category: 'General Duty', priority: 'Medium', due_date: todayStr, status: 'Pending', description: '', completion_notes: '' })}>Cancel Edit</button>
              )}
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label>Assign To Staff *</label>
                <select required value={taskForm.staff_id} onChange={(e) => setTaskForm({ ...taskForm, staff_id: e.target.value })}>
                  <option value="">-- Select Staff --</option>
                  {staffList.map((st) => <option key={st.id} value={st.id}>{st.staff_code} - {st.name} ({st.role})</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Work / Duty Title *</label>
                <input required value={taskForm.title} onChange={(e) => setTaskForm({ ...taskForm, title: e.target.value })} placeholder="e.g. ICU Ward Sanitization, Gate Security Check" />
              </div>
              <div className="form-group">
                <label>Category</label>
                <select value={taskForm.category} onChange={(e) => setTaskForm({ ...taskForm, category: e.target.value })}>
                  {['Patient Care', 'Sanitization', 'Patient Transport', 'Security & Access', 'Equipment Supply', 'Bio-Waste', 'General Duty'].map((c) => <option key={c}>{c}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Priority</label>
                <select value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}>
                  {['Low', 'Medium', 'High', 'Urgent'].map((p) => <option key={p}>{p}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label>Due Date</label>
                <input type="date" value={taskForm.due_date} onChange={(e) => setTaskForm({ ...taskForm, due_date: e.target.value })} />
              </div>
              {taskForm.id && (
                <div className="form-group">
                  <label>Status</label>
                  <select value={taskForm.status} onChange={(e) => setTaskForm({ ...taskForm, status: e.target.value })}>
                    {['Pending', 'In Progress', 'Completed'].map((s) => <option key={s}>{s}</option>)}
                  </select>
                </div>
              )}
              <div className="form-group" style={{ gridColumn: '1/-1' }}>
                <label>Description / Instructions</label>
                <textarea rows="2" value={taskForm.description} onChange={(e) => setTaskForm({ ...taskForm, description: e.target.value })} placeholder="Detailed instructions for the staff member..." />
              </div>
              <div><button className="btn btn-primary">{taskForm.id ? 'Update Task' : 'Assign Work'}</button></div>
            </div>
          </form>

          <div className="card" style={{ padding: 20 }}>
            <h3 style={{ marginBottom: 14 }}>All Assigned Staff Work</h3>
            <div className="table-wrapper">
              <table>
                <thead><tr><th>Staff</th><th>Work Title</th><th>Category</th><th>Priority</th><th>Due Date</th><th>Status</th><th>Notes</th><th>Actions</th></tr></thead>
                <tbody>
                  {filteredTasks.length ? filteredTasks.map((t) => (
                    <tr key={t.id}>
                      <td><strong>{t.staff_name}</strong><div style={{ fontSize: '.75rem', color: 'var(--muted)' }}>{t.staff_role}</div></td>
                      <td><strong>{t.title}</strong>{t.description && <div style={{ fontSize: '.78rem', color: 'var(--muted)' }}>{t.description}</div>}</td>
                      <td><span className="badge badge-info">{t.category}</span></td>
                      <td><span className={`badge ${t.priority === 'Urgent' ? 'badge-danger' : t.priority === 'High' ? 'badge-warning' : 'badge-info'}`}>{t.priority}</span></td>
                      <td>{t.due_date ? fmt(t.due_date) : '—'}</td>
                      <td>{statusBadge(t.status)}</td>
                      <td style={{ fontSize: '.82rem', color: 'var(--muted)' }}>{t.completion_notes || '—'}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-outline btn-sm" onClick={() => editTask(t)}>Edit</button>
                          <button className="btn btn-danger btn-sm" onClick={() => deleteTask(t.id)}>Delete</button>
                        </div>
                      </td>
                    </tr>
                  )) : <tr><td colSpan="8" style={{ textAlign: 'center', padding: 20 }}>No tasks assigned.</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

/* ================= Admin Staff Attendance ================= */
function AdminStaffAttendance() {
  const [rows, setRows] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [form, setForm] = useState({ staff_id: '', attendance_date: new Date().toISOString().slice(0, 10), status: 'Present', working_hours: 8, notes: '' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    Promise.all([API.get('/admin/staff-attendance'), API.get('/admin/staff')])
      .then(([aRes, sRes]) => { setRows(aRes.data || []); setStaffList(sRes.data || []); })
      .catch((e) => setError(apiError(e)));
  };
  usePolling(load);

  const addAttendance = async (e) => {
    e.preventDefault(); setMsg(''); setError('');
    try { await API.post('/admin/staff-attendance', form); setMsg('Staff attendance saved.'); load(); }
    catch (err) { setError(apiError(err)); }
  };

  const updateRow = async (row) => {
    const d = drafts[row.id] || {};
    try {
      await API.put(`/admin/staff-attendance/${row.id}`, {
        status: d.status ?? row.status,
        working_hours: d.working_hours ?? row.working_hours,
        notes: d.notes ?? row.notes,
      });
      setMsg(`Updated attendance for ${row.staff_name}.`);
      load();
    } catch (err) { setError(apiError(err)); }
  };

  return (
    <div className="page">
      <div className="page-header"><div><h2 className="page-title">Staff Attendance</h2><p className="page-sub">View and edit daily attendance records for all hospital staff.</p></div></div>
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <form className="card" style={{ padding: 22, marginBottom: 24 }} onSubmit={addAttendance}>
        <h3 style={{ marginBottom: 14 }}>Mark / Record Attendance</h3>
        <div className="form-grid">
          <div className="form-group">
            <label>Staff Member *</label>
            <select required value={form.staff_id} onChange={(e) => setForm({ ...form, staff_id: e.target.value })}>
              <option value="">-- Select Staff --</option>
              {staffList.map((st) => <option key={st.id} value={st.id}>{st.staff_code} - {st.name} ({st.role})</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Date *</label>
            <input type="date" required value={form.attendance_date} onChange={(e) => setForm({ ...form, attendance_date: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Status</label>
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              {['Present', 'Absent', 'Leave', 'Half Day'].map((s) => <option key={s}>{s}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Working Hours</label>
            <input type="number" step="0.5" min="0" max="24" value={form.working_hours} onChange={(e) => setForm({ ...form, working_hours: e.target.value })} />
          </div>
          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label>Notes</label>
            <input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} placeholder="Optional remarks" />
          </div>
          <div><button className="btn btn-primary">Save Attendance</button></div>
        </div>
      </form>

      <div className="card" style={{ padding: 20 }}>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Date</th><th>Staff</th><th>Role</th><th>Check In</th><th>Check Out</th><th>Hours</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              {rows.length ? rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{fmt(r.attendance_date)}</strong></td>
                  <td><strong>{r.staff_name}</strong> <span className="badge badge-info" style={{ fontSize: '.7rem' }}>{r.staff_code}</span></td>
                  <td>{r.staff_role}</td>
                  <td>{r.check_in_time ? fmtDateTime(r.check_in_time) : '—'}</td>
                  <td>{r.check_out_time ? fmtDateTime(r.check_out_time) : '—'}</td>
                  <td><input type="number" step="0.5" style={{ width: 70 }} value={drafts[r.id]?.working_hours ?? r.working_hours ?? 0} onChange={(e) => setDrafts({ ...drafts, [r.id]: { ...drafts[r.id], working_hours: e.target.value } })} /></td>
                  <td>
                    <select value={drafts[r.id]?.status ?? r.status} onChange={(e) => setDrafts({ ...drafts, [r.id]: { ...drafts[r.id], status: e.target.value } })}>
                      {['Present', 'Absent', 'Leave', 'Half Day'].map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td><button className="btn btn-primary btn-sm" onClick={() => updateRow(r)}>Save</button></td>
                </tr>
              )) : <tr><td colSpan="8" style={{ textAlign: 'center', padding: 20 }}>No attendance records.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ================= Admin Staff Leaves ================= */
function AdminStaffLeaves() {
  const [rows, setRows] = useState([]);
  const [remarks, setRemarks] = useState({});
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => API.get('/admin/staff-leaves').then((r) => setRows(r.data || [])).catch((e) => setError(apiError(e)));
  usePolling(load);

  const act = async (row, status) => {
    setMsg(''); setError('');
    try {
      await API.put(`/admin/staff-leaves/${row.id}`, { status, admin_remarks: remarks[row.id] ?? row.admin_remarks ?? '' });
      setMsg(`Leave request for ${row.staff_name} marked as ${status}.`);
      load();
    } catch (err) { setError(apiError(err)); }
  };

  return (
    <div className="page">
      <div className="page-header"><div><h2 className="page-title">Staff Leave Requests</h2><p className="page-sub">Review, approve, or reject leave requests from hospital staff.</p></div></div>
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}
      <div className="card" style={{ padding: 20 }}>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Staff</th><th>Type</th><th>Dates</th><th>Days</th><th>Reason</th><th>Status</th><th>Admin Remarks</th><th>Action</th></tr></thead>
            <tbody>
              {rows.length ? rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.staff_name}</strong><div style={{ fontSize: '.75rem', color: 'var(--muted)' }}>{r.staff_role} • Bal: C:{r.casual_leave_balance} S:{r.sick_leave_balance} E:{r.emergency_leave_balance}</div></td>
                  <td><span className="badge badge-info">{r.leave_type}</span></td>
                  <td style={{ fontSize: '.85rem' }}>{fmt(r.start_date)} → {fmt(r.end_date)}</td>
                  <td><strong>{r.total_days}</strong></td>
                  <td style={{ maxWidth: 180, fontSize: '.85rem' }}>{r.reason}</td>
                  <td>{statusBadge(r.status)}</td>
                  <td><input value={remarks[r.id] ?? r.admin_remarks ?? ''} onChange={(e) => setRemarks({ ...remarks, [r.id]: e.target.value })} placeholder="Remarks..." /></td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-primary btn-sm" onClick={() => act(r, 'Approved')}>Approve</button>
                      <button className="btn btn-danger btn-sm" onClick={() => act(r, 'Rejected')}>Reject</button>
                    </div>
                  </td>
                </tr>
              )) : <tr><td colSpan="8" style={{ textAlign: 'center', padding: 20 }}>No leave requests yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ================= Admin Staff Salaries ================= */
function AdminStaffSalaries() {
  const [rows, setRows] = useState([]);
  const [staffList, setStaffList] = useState([]);
  const [form, setForm] = useState({
    staff_id: '', month: new Date().toISOString().slice(0, 7),
    basic_salary: 20000, hra: 4000, transport_allowance: 1500, medical_allowance: 1000,
    pf_deduction: 1800, tax_deduction: 0, other_deductions: 0, payment_status: 'Pending', payment_date: '',
  });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => {
    Promise.all([API.get('/admin/staff-salaries'), API.get('/admin/staff')])
      .then(([salRes, stRes]) => { setRows(salRes.data || []); setStaffList(stRes.data || []); })
      .catch((e) => setError(apiError(e)));
  };
  usePolling(load);

  const netPreview = Math.max(0,
    Number(form.basic_salary || 0) + Number(form.hra || 0) + Number(form.transport_allowance || 0) + Number(form.medical_allowance || 0)
    - (Number(form.pf_deduction || 0) + Number(form.tax_deduction || 0) + Number(form.other_deductions || 0))
  );

  const save = async (e) => {
    e.preventDefault(); setMsg(''); setError('');
    try { await API.post('/admin/staff-salaries', form); setMsg('Staff salary / payslip saved.'); load(); }
    catch (err) { setError(apiError(err)); }
  };

  const markPaid = async (row) => {
    try {
      await API.put(`/admin/staff-salaries/${row.id}`, { ...row, payment_status: 'Paid', payment_date: new Date().toISOString().slice(0, 10) });
      setMsg(`Marked ${row.staff_name} (${row.month}) as Paid.`);
      load();
    } catch (err) { setError(apiError(err)); }
  };

  const loadIntoForm = (r) => {
    setForm({
      staff_id: r.staff_id,
      month: r.month,
      basic_salary: r.basic_salary,
      hra: r.hra,
      transport_allowance: r.transport_allowance,
      medical_allowance: r.medical_allowance,
      pf_deduction: r.pf_deduction,
      tax_deduction: r.tax_deduction,
      other_deductions: r.other_deductions,
      payment_status: r.payment_status,
      payment_date: r.payment_date ? String(r.payment_date).slice(0, 10) : '',
    });
  };

  return (
    <div className="page">
      <div className="page-header"><div><h2 className="page-title">Staff Salaries & Payslips</h2><p className="page-sub">Manage monthly salary breakdowns and payment status for hospital staff.</p></div></div>
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <form className="card" style={{ padding: 22, marginBottom: 24 }} onSubmit={save}>
        <h3 style={{ marginBottom: 14 }}>Create / Edit Staff Payslip</h3>
        <div className="form-grid">
          <div className="form-group">
            <label>Staff Member *</label>
            <select required value={form.staff_id} onChange={(e) => setForm({ ...form, staff_id: e.target.value })}>
              <option value="">-- Select Staff --</option>
              {staffList.map((st) => <option key={st.id} value={st.id}>{st.staff_code} - {st.name} ({st.role})</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Month (YYYY-MM) *</label>
            <input type="month" required value={form.month} onChange={(e) => setForm({ ...form, month: e.target.value })} />
          </div>
          <div className="form-group"><label>Basic Salary</label><input type="number" value={form.basic_salary} onChange={(e) => setForm({ ...form, basic_salary: e.target.value })} /></div>
          <div className="form-group"><label>HRA</label><input type="number" value={form.hra} onChange={(e) => setForm({ ...form, hra: e.target.value })} /></div>
          <div className="form-group"><label>Transport Allowance</label><input type="number" value={form.transport_allowance} onChange={(e) => setForm({ ...form, transport_allowance: e.target.value })} /></div>
          <div className="form-group"><label>Medical Allowance</label><input type="number" value={form.medical_allowance} onChange={(e) => setForm({ ...form, medical_allowance: e.target.value })} /></div>
          <div className="form-group"><label>PF Deduction</label><input type="number" value={form.pf_deduction} onChange={(e) => setForm({ ...form, pf_deduction: e.target.value })} /></div>
          <div className="form-group"><label>Tax Deduction</label><input type="number" value={form.tax_deduction} onChange={(e) => setForm({ ...form, tax_deduction: e.target.value })} /></div>
          <div className="form-group"><label>Other Deductions</label><input type="number" value={form.other_deductions} onChange={(e) => setForm({ ...form, other_deductions: e.target.value })} /></div>
          <div className="form-group">
            <label>Payment Status</label>
            <select value={form.payment_status} onChange={(e) => setForm({ ...form, payment_status: e.target.value })}>
              <option value="Pending">Pending</option>
              <option value="Paid">Paid</option>
            </select>
          </div>
          <div style={{ gridColumn: '1/-1', background: '#eff6ff', padding: '10px 14px', borderRadius: 8, fontWeight: 600, color: '#1e40af' }}>
            Calculated Net Salary: ₹{netPreview.toLocaleString('en-IN')}
          </div>
          <div><button className="btn btn-primary">Save Payslip</button></div>
        </div>
      </form>

      <div className="card" style={{ padding: 20 }}>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Month</th><th>Staff</th><th>Role</th><th>Basic</th><th>Allowances</th><th>Deductions</th><th>Net Salary</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {rows.length ? rows.map((r) => (
                <tr key={r.id}>
                  <td><strong>{r.month}</strong></td>
                  <td><strong>{r.staff_name}</strong></td>
                  <td>{r.staff_role}</td>
                  <td>₹{Number(r.basic_salary || 0).toLocaleString('en-IN')}</td>
                  <td>₹{Number((r.hra || 0) + (r.transport_allowance || 0) + (r.medical_allowance || 0)).toLocaleString('en-IN')}</td>
                  <td>₹{Number((r.pf_deduction || 0) + (r.tax_deduction || 0) + (r.other_deductions || 0)).toLocaleString('en-IN')}</td>
                  <td><strong>₹{Number(r.net_salary || 0).toLocaleString('en-IN')}</strong></td>
                  <td>{statusBadge(r.payment_status)}</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button className="btn btn-outline btn-sm" onClick={() => loadIntoForm(r)}>Edit</button>
                      {r.payment_status !== 'Paid' && (
                        <button className="btn btn-primary btn-sm" onClick={() => markPaid(r)}>Mark Paid</button>
                      )}
                    </div>
                  </td>
                </tr>
              )) : <tr><td colSpan="9" style={{ textAlign: 'center', padding: 20 }}>No salary records yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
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


// ═══════════════════════════════════════════════════════════════
//  STAFF EMPLOYEE PORTAL COMPONENTS
// ═══════════════════════════════════════════════════════════════

// ── Shared helpers ──────────────────────────────────────────────
function fmt(dateStr) { return dateStr ? String(dateStr).slice(0,10) : '-'; }
function fmtTime(t) { return t ? String(t).slice(0,5) : '-'; }
function fmtDateTime(d) { if (!d) return '-'; const dt = new Date(d); return dt.toLocaleString('en-IN', { day:'2-digit', month:'short', hour:'2-digit', minute:'2-digit' }); }
function statusBadge(status) {
  const map = { Present:'badge-success', Absent:'badge-danger', Leave:'badge-warning', 'Half Day':'badge-info', Approved:'badge-success', Rejected:'badge-danger', Pending:'badge-warning', Paid:'badge-success', Completed:'badge-success', 'In Progress':'badge-info', Urgent:'badge-danger', High:'badge-warning', Medium:'badge-info', Low:'badge-success' };
  return <span className={`badge ${map[status]||'badge-info'}`}>{status}</span>;
}

// ── STAFF DASHBOARD ─────────────────────────────────────────────
function StaffDashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [checkinMsg, setCheckinMsg] = useState('');
  const navigate = useNavigate();

  const load = () => API.get('/staff/dashboard').then((r) => setData(r.data)).catch((e) => setError(apiError(e)));
  usePolling(load);

  const handleCheckIn = async () => {
    try {
      const r = await API.post('/staff/attendance/check-in');
      setCheckinMsg(r.data.message);
      load();
    } catch (e) { setCheckinMsg(apiError(e)); }
  };
  const handleCheckOut = async () => {
    try {
      const r = await API.post('/staff/attendance/check-out');
      setCheckinMsg(r.data.message);
      load();
    } catch (e) { setCheckinMsg(apiError(e)); }
  };

  const staff = data?.staff || {};
  const cards = data?.cards || {};
  const att = data?.attendance;
  const sched = data?.todaySchedule;
  const bal = data?.leaveBalance || {};
  const today = new Date().toLocaleDateString('en-IN', { weekday:'long', year:'numeric', month:'long', day:'numeric' });

  return (
    <div className="page">
      {/* Welcome Banner */}
      <div className="card" style={{ padding:'28px 32px', marginBottom:24, background:'linear-gradient(135deg,#0a3d62 0%,#1a6fa8 100%)', color:'#fff', display:'flex', flexWrap:'wrap', gap:20, alignItems:'center', justifyContent:'space-between' }}>
        <div>
          <div style={{ fontSize:'.85rem', color:'rgba(255,255,255,.7)', marginBottom:4 }}>{today}</div>
          <h2 style={{ fontSize:'1.8rem', color:'#fff', margin:'4px 0 8px' }}>Welcome, {staff.name || 'Staff Member'}! 👋</h2>
          <div style={{ display:'flex', flexWrap:'wrap', gap:12, fontSize:'.88rem', color:'rgba(255,255,255,.85)' }}>
            <span>🪪 {staff.staff_code || 'STF'}</span>
            <span>• 🏷️ {staff.role || 'Staff'}</span>
            <span>• 🏥 {staff.assigned_area || 'General Ward'}</span>
            <span>• 📌 {staff.designation || 'Staff Member'}</span>
          </div>
        </div>
        <div style={{ display:'flex', gap:10 }}>
          {!att?.check_in_time && (
            <button className="btn" style={{ background:'#2ec4b6', color:'#fff', fontWeight:600 }} onClick={handleCheckIn}>✅ Check In</button>
          )}
          {att?.check_in_time && !att?.check_out_time && (
            <button className="btn" style={{ background:'#e74c3c', color:'#fff', fontWeight:600 }} onClick={handleCheckOut}>🚪 Check Out</button>
          )}
          {att?.check_in_time && att?.check_out_time && (
            <div style={{ background:'rgba(255,255,255,.15)', borderRadius:10, padding:'10px 18px', fontSize:'.88rem', fontWeight:600 }}>✓ Shift Completed ({att.working_hours}h)</div>
          )}
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}
      {checkinMsg && <div className="alert alert-success">{checkinMsg}</div>}

      {/* Stats Cards */}
      <div className="stats-grid" style={{ marginBottom:24 }}>
        {[
          { label:'Total Duties', value:cards.totalDuties||0, bg:'#dbeafe', icon:'📋' },
          { label:'Pending Duties', value:cards.pendingDuties||0, bg:'#fef3c7', icon:'⏳' },
          { label:'Completed Duties', value:cards.completedDuties||0, bg:'#d1fae5', icon:'✅' },
          { label:'Pending Leaves', value:cards.pendingLeaves||0, bg:'#ede9fe', icon:'🌴' },
          { label:'Unread Notifications', value:cards.unreadNotifications||0, bg:'#fee2e2', icon:'🔔' },
          { label:'Assigned Tickets', value:cards.assignedTickets||0, bg:'#e0f2fe', icon:'🎫' },
        ].map(c => (
          <div className="stat-card" key={c.label}>
            <div className="stat-icon" style={{ background:c.bg, fontSize:'1.5rem' }}>{c.icon}</div>
            <div className="stat-info"><h3>{c.value}</h3><p>{c.label}</p></div>
          </div>
        ))}
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(300px,1fr))', gap:24 }}>
        {/* Today Attendance */}
        <div className="card" style={{ padding:22 }}>
          <h3 style={{ marginBottom:14, color:'var(--primary)' }}>📋 Today's Attendance</h3>
          {att ? (
            <div style={{ display:'grid', gap:10 }}>
              <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ color:'var(--muted)' }}>Status</span>{statusBadge(att.status)}</div>
              <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ color:'var(--muted)' }}>Check In</span><strong>{att.check_in_time ? fmtDateTime(att.check_in_time) : 'Not checked in'}</strong></div>
              <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ color:'var(--muted)' }}>Check Out</span><strong>{att.check_out_time ? fmtDateTime(att.check_out_time) : 'Not checked out'}</strong></div>
              <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ color:'var(--muted)' }}>Working Hours</span><strong>{att.working_hours || 0} hrs</strong></div>
            </div>
          ) : (
            <div style={{ textAlign:'center', padding:'16px 0', color:'var(--muted)' }}>
              <div style={{ fontSize:'2rem', marginBottom:8 }}>📍</div>
              <p>Not checked in yet. Click <strong>Check In</strong> above to start your shift.</p>
            </div>
          )}
          <button className="btn btn-outline btn-sm" style={{ marginTop:14, width:'100%' }} onClick={() => navigate('/staff/attendance')}>View Full Attendance →</button>
        </div>

        {/* Today's Schedule */}
        <div className="card" style={{ padding:22 }}>
          <h3 style={{ marginBottom:14, color:'var(--primary)' }}>📅 Today's Shift</h3>
          {sched ? (
            sched.is_day_off ? (
              <div style={{ textAlign:'center', padding:16, background:'#f0fdf4', borderRadius:10 }}>
                <div style={{ fontSize:'2rem' }}>🌴</div>
                <p style={{ fontWeight:600, color:'#065f46', marginTop:8 }}>Day Off</p>
                <p style={{ fontSize:'.85rem', color:'var(--muted)' }}>Enjoy your day off!</p>
              </div>
            ) : (
              <div style={{ display:'grid', gap:10 }}>
                <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ color:'var(--muted)' }}>Shift</span><strong>{sched.shift_name}</strong></div>
                <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ color:'var(--muted)' }}>Start Time</span><strong>{fmtTime(sched.shift_start)}</strong></div>
                <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ color:'var(--muted)' }}>End Time</span><strong>{fmtTime(sched.shift_end)}</strong></div>
                <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ color:'var(--muted)' }}>Department</span><strong>{sched.department || '-'}</strong></div>
                <div style={{ display:'flex', justifyContent:'space-between' }}><span style={{ color:'var(--muted)' }}>Area</span><strong>{sched.assigned_area || '-'}</strong></div>
              </div>
            )
          ) : (
            <p style={{ color:'var(--muted)', textAlign:'center', padding:16 }}>No shift scheduled for today.</p>
          )}
          <button className="btn btn-outline btn-sm" style={{ marginTop:14, width:'100%' }} onClick={() => navigate('/staff/schedule')}>View Full Schedule →</button>
        </div>

        {/* Leave Balance */}
        <div className="card" style={{ padding:22 }}>
          <h3 style={{ marginBottom:14, color:'var(--primary)' }}>🌴 Leave Balance</h3>
          <div style={{ display:'grid', gap:12 }}>
            {[
              { label:'Casual Leave', value:bal.casual_leave_balance||12, total:12, color:'#3b82f6' },
              { label:'Sick Leave', value:bal.sick_leave_balance||10, total:10, color:'#10b981' },
              { label:'Emergency Leave', value:bal.emergency_leave_balance||5, total:5, color:'#f59e0b' },
            ].map(l => (
              <div key={l.label}>
                <div style={{ display:'flex', justifyContent:'space-between', marginBottom:4 }}>
                  <span style={{ fontSize:'.88rem' }}>{l.label}</span>
                  <span style={{ fontWeight:700, color:l.color }}>{l.value} / {l.total}</span>
                </div>
                <div style={{ background:'#e2e8f0', borderRadius:4, height:6 }}>
                  <div style={{ width:`${(l.value/l.total)*100}%`, background:l.color, height:6, borderRadius:4, transition:'.3s' }} />
                </div>
              </div>
            ))}
          </div>
          <button className="btn btn-outline btn-sm" style={{ marginTop:14, width:'100%' }} onClick={() => navigate('/staff/leaves')}>Apply for Leave →</button>
        </div>

        {/* Quick Links */}
        <div className="card" style={{ padding:22 }}>
          <h3 style={{ marginBottom:14, color:'var(--primary)' }}>⚡ Quick Access</h3>
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
            {[
              { label:'My Tasks', path:'/staff/tasks', icon:'✅', bg:'#dbeafe' },
              { label:'Leave Request', path:'/staff/leaves', icon:'🌴', bg:'#d1fae5' },
              { label:'My Salary', path:'/staff/salary', icon:'💰', bg:'#fef3c7' },
              { label:'Notifications', path:'/staff/notifications', icon:'🔔', bg:'#fee2e2' },
              { label:'Duty Roster', path:'/staff/roster', icon:'👥', bg:'#ede9fe' },
              { label:'My Profile', path:'/staff/profile', icon:'👤', bg:'#e0f2fe' },
            ].map(item => (
              <button key={item.path} className="btn" style={{ background:item.bg, color:'var(--text)', justifyContent:'center', flexDirection:'column', gap:4, padding:'14px 10px', fontSize:'.82rem', fontWeight:600 }} onClick={() => navigate(item.path)}>
                <span style={{ fontSize:'1.3rem' }}>{item.icon}</span>
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── STAFF ATTENDANCE ────────────────────────────────────────────
function StaffAttendance() {
  const [data, setData] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => API.get('/staff/attendance').then(r => setData(r.data)).catch(e => setError(apiError(e)));
  usePolling(load);

  const checkIn = async () => {
    try { const r = await API.post('/staff/attendance/check-in'); setMsg(r.data.message); load(); }
    catch (e) { setError(apiError(e)); }
  };
  const checkOut = async () => {
    try { const r = await API.post('/staff/attendance/check-out'); setMsg(r.data.message); load(); }
    catch (e) { setError(apiError(e)); }
  };

  const today = data?.today;
  const monthly = data?.monthly || {};
  const history = data?.history || [];

  return (
    <div className="page">
      <div className="page-header">
        <div><h2 className="page-title">My Attendance</h2><p className="page-sub">Track your daily check-in, check-out, and monthly summary.</p></div>
      </div>
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {/* Today's status + action */}
      <div className="card" style={{ padding:24, marginBottom:24 }}>
        <h3 style={{ marginBottom:16 }}>Today's Status</h3>
        <div style={{ display:'flex', flexWrap:'wrap', gap:20, alignItems:'center' }}>
          <div style={{ flex:1, minWidth:200 }}>
            <div style={{ display:'grid', gap:10 }}>
              <div style={{ display:'flex', gap:16 }}><span style={{ color:'var(--muted)', minWidth:100 }}>Date</span><strong>{new Date().toLocaleDateString('en-IN')}</strong></div>
              <div style={{ display:'flex', gap:16 }}><span style={{ color:'var(--muted)', minWidth:100 }}>Status</span>{today ? statusBadge(today.status) : <span className="badge badge-warning">Not Recorded</span>}</div>
              <div style={{ display:'flex', gap:16 }}><span style={{ color:'var(--muted)', minWidth:100 }}>Check In</span><strong>{today?.check_in_time ? fmtDateTime(today.check_in_time) : '—'}</strong></div>
              <div style={{ display:'flex', gap:16 }}><span style={{ color:'var(--muted)', minWidth:100 }}>Check Out</span><strong>{today?.check_out_time ? fmtDateTime(today.check_out_time) : '—'}</strong></div>
              <div style={{ display:'flex', gap:16 }}><span style={{ color:'var(--muted)', minWidth:100 }}>Working Hrs</span><strong>{today?.working_hours || 0} hrs</strong></div>
            </div>
          </div>
          <div style={{ display:'flex', flexDirection:'column', gap:12 }}>
            {(!today?.check_in_time) && (
              <button className="btn btn-primary" style={{ padding:'14px 28px', fontSize:'1rem' }} onClick={checkIn}>✅ Check In</button>
            )}
            {today?.check_in_time && !today?.check_out_time && (
              <button className="btn btn-danger" style={{ padding:'14px 28px', fontSize:'1rem' }} onClick={checkOut}>🚪 Check Out</button>
            )}
            {today?.check_in_time && today?.check_out_time && (
              <div style={{ padding:'14px 28px', background:'#d1fae5', borderRadius:10, color:'#065f46', fontWeight:600 }}>✓ Shift Complete</div>
            )}
          </div>
        </div>
      </div>

      {/* Monthly Summary */}
      <div className="stats-grid" style={{ marginBottom:24 }}>
        {[
          { label:'Total Days', value:monthly.total_days||0, icon:'📅', bg:'#dbeafe' },
          { label:'Present Days', value:monthly.present_days||0, icon:'✅', bg:'#d1fae5' },
          { label:'Absent Days', value:monthly.absent_days||0, icon:'❌', bg:'#fee2e2' },
          { label:'Leave Days', value:monthly.leave_days||0, icon:'🌴', bg:'#fef3c7' },
          { label:'Avg Hours/Day', value:`${monthly.avg_hours||0}h`, icon:'⏱️', bg:'#ede9fe' },
        ].map(c => (
          <div className="stat-card" key={c.label}>
            <div className="stat-icon" style={{ background:c.bg, fontSize:'1.4rem' }}>{c.icon}</div>
            <div className="stat-info"><h3>{c.value}</h3><p>{c.label}</p></div>
          </div>
        ))}
      </div>

      {/* History Table */}
      <div className="card" style={{ padding:20 }}>
        <h3 style={{ marginBottom:14 }}>Attendance History</h3>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Date</th><th>Check In</th><th>Check Out</th><th>Working Hrs</th><th>Status</th></tr></thead>
            <tbody>
              {history.length ? history.map(h => (
                <tr key={h.id}>
                  <td><strong>{fmt(h.attendance_date)}</strong></td>
                  <td>{h.check_in_time ? fmtDateTime(h.check_in_time) : '—'}</td>
                  <td>{h.check_out_time ? fmtDateTime(h.check_out_time) : '—'}</td>
                  <td>{h.working_hours || 0} hrs</td>
                  <td>{statusBadge(h.status)}</td>
                </tr>
              )) : <tr><td colSpan="5" style={{ textAlign:'center', padding:20 }}>No attendance records yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── STAFF SCHEDULE ──────────────────────────────────────────────
function StaffSchedule() {
  const [data, setData] = useState({ upcoming:[], thisWeek:[] });
  const [error, setError] = useState('');
  usePolling(() => API.get('/staff/schedule').then(r => setData(r.data)).catch(e => setError(apiError(e))));

  const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  const week = data.thisWeek || [];

  return (
    <div className="page">
      <div className="page-header"><div><h2 className="page-title">My Schedule</h2><p className="page-sub">Your weekly shift schedule and upcoming duty assignments.</p></div></div>
      {error && <div className="alert alert-error">{error}</div>}

      {/* This Week Calendar */}
      <div className="card" style={{ padding:22, marginBottom:24 }}>
        <h3 style={{ marginBottom:16 }}>This Week's Shifts</h3>
        <div style={{ display:'grid', gridTemplateColumns:'repeat(7,1fr)', gap:8 }}>
          {week.length ? week.map((s, i) => (
            <div key={s.id || i} style={{ padding:12, borderRadius:10, background: s.is_day_off ? '#f0fdf4' : '#eff6ff', border:`1px solid ${s.is_day_off ? '#bbf7d0' : '#bfdbfe'}`, textAlign:'center', minHeight:90 }}>
              <div style={{ fontSize:'.72rem', fontWeight:700, color:'var(--muted)', textTransform:'uppercase', marginBottom:4 }}>
                {new Date(s.schedule_date).toLocaleDateString('en-IN', { weekday:'short' })}
              </div>
              <div style={{ fontSize:'.8rem', fontWeight:600, color:'var(--primary)', marginBottom:2 }}>
                {new Date(s.schedule_date).getDate()}
              </div>
              {s.is_day_off ? (
                <div style={{ fontSize:'.78rem', color:'#065f46', fontWeight:600, marginTop:4 }}>🌴 Day Off</div>
              ) : (
                <>
                  <div style={{ fontSize:'.72rem', fontWeight:600, color:'#1e40af', marginTop:4 }}>{s.shift_name}</div>
                  <div style={{ fontSize:'.7rem', color:'var(--muted)', marginTop:2 }}>{fmtTime(s.shift_start)} – {fmtTime(s.shift_end)}</div>
                  <div style={{ fontSize:'.68rem', color:'var(--muted)', marginTop:2 }}>{s.assigned_area || ''}</div>
                </>
              )}
            </div>
          )) : days.map(d => (
            <div key={d} style={{ padding:12, borderRadius:10, background:'#f8fafc', border:'1px solid var(--border)', textAlign:'center', minHeight:90 }}>
              <div style={{ fontSize:'.72rem', fontWeight:700, color:'var(--muted)' }}>{d}</div>
              <div style={{ fontSize:'.78rem', color:'var(--muted)', marginTop:8 }}>—</div>
            </div>
          ))}
        </div>
      </div>

      {/* Upcoming Shifts */}
      <div className="card" style={{ padding:20 }}>
        <h3 style={{ marginBottom:14 }}>Upcoming Shifts (Next 14 Days)</h3>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Date</th><th>Day</th><th>Shift</th><th>Start</th><th>End</th><th>Department</th><th>Area</th><th>Type</th></tr></thead>
            <tbody>
              {data.upcoming?.length ? data.upcoming.map(s => (
                <tr key={s.id}>
                  <td><strong>{fmt(s.schedule_date)}</strong></td>
                  <td>{new Date(s.schedule_date).toLocaleDateString('en-IN', { weekday:'long' })}</td>
                  <td>{s.shift_name}</td>
                  <td>{fmtTime(s.shift_start)}</td>
                  <td>{fmtTime(s.shift_end)}</td>
                  <td>{s.department || '—'}</td>
                  <td>{s.assigned_area || '—'}</td>
                  <td>{s.is_day_off ? <span className="badge badge-success">Day Off</span> : <span className="badge badge-info">Working</span>}</td>
                </tr>
              )) : <tr><td colSpan="8" style={{ textAlign:'center', padding:20 }}>No upcoming schedules.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── STAFF LEAVES ────────────────────────────────────────────────
function StaffLeaves() {
  const [data, setData] = useState({ leaves:[], balance:{} });
  const [form, setForm] = useState({ leave_type:'Casual', start_date:'', end_date:'', reason:'' });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => API.get('/staff/leaves').then(r => setData(r.data)).catch(e => setError(apiError(e)));
  usePolling(load);

  const submit = async (e) => {
    e.preventDefault(); setMsg(''); setError('');
    try {
      await API.post('/staff/leaves', form);
      setMsg('Leave request submitted successfully! Waiting for admin approval.');
      setForm({ leave_type:'Casual', start_date:'', end_date:'', reason:'' });
      load();
    } catch (err) { setError(apiError(err)); }
  };

  const bal = data.balance || {};

  return (
    <div className="page">
      <div className="page-header"><div><h2 className="page-title">Leave Requests</h2><p className="page-sub">Apply for leave and track your request status.</p></div></div>
      {msg && <div className="alert alert-success">{msg}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      {/* Leave Balance Cards */}
      <div className="stats-grid" style={{ marginBottom:24 }}>
        {[
          { label:'Casual Leave Available', value:bal.casual_leave_balance??12, total:12, icon:'🗓️', bg:'#dbeafe' },
          { label:'Sick Leave Available', value:bal.sick_leave_balance??10, total:10, icon:'🏥', bg:'#d1fae5' },
          { label:'Emergency Leave Available', value:bal.emergency_leave_balance??5, total:5, icon:'🚨', bg:'#fef3c7' },
        ].map(c => (
          <div className="stat-card" key={c.label}>
            <div className="stat-icon" style={{ background:c.bg, fontSize:'1.4rem' }}>{c.icon}</div>
            <div className="stat-info"><h3>{c.value}<span style={{ fontSize:'.9rem', color:'var(--muted)' }}>/{c.total}</span></h3><p>{c.label}</p></div>
          </div>
        ))}
      </div>

      {/* Apply Form */}
      <form className="card" style={{ padding:24, marginBottom:24 }} onSubmit={submit}>
        <h3 style={{ marginBottom:16 }}>Apply for Leave</h3>
        <div className="form-grid">
          <div className="form-group">
            <label>Leave Type *</label>
            <select value={form.leave_type} onChange={e => setForm({ ...form, leave_type:e.target.value })}>
              {['Casual','Sick','Emergency','Other'].map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label>Start Date *</label>
            <input type="date" required value={form.start_date} onChange={e => setForm({ ...form, start_date:e.target.value })} />
          </div>
          <div className="form-group">
            <label>End Date *</label>
            <input type="date" required value={form.end_date} onChange={e => setForm({ ...form, end_date:e.target.value })} min={form.start_date} />
          </div>
          <div className="form-group" style={{ gridColumn:'1/-1' }}>
            <label>Reason *</label>
            <textarea required rows="3" placeholder="Describe the reason for your leave request..." value={form.reason} onChange={e => setForm({ ...form, reason:e.target.value })} />
          </div>
          {form.start_date && form.end_date && (
            <div style={{ gridColumn:'1/-1', background:'#eff6ff', borderRadius:8, padding:'10px 14px', fontSize:'.88rem', color:'#1e40af' }}>
              📅 Duration: <strong>{Math.ceil((new Date(form.end_date)-new Date(form.start_date))/(1000*60*60*24))+1} day(s)</strong>
            </div>
          )}
          <div><button className="btn btn-primary">Submit Leave Request</button></div>
        </div>
      </form>

      {/* Leave History */}
      <div className="card" style={{ padding:20 }}>
        <h3 style={{ marginBottom:14 }}>Leave Request History</h3>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Type</th><th>From</th><th>To</th><th>Days</th><th>Reason</th><th>Status</th><th>Admin Remarks</th><th>Applied On</th></tr></thead>
            <tbody>
              {data.leaves?.length ? data.leaves.map(l => (
                <tr key={l.id}>
                  <td><span className="badge badge-info">{l.leave_type}</span></td>
                  <td>{fmt(l.start_date)}</td>
                  <td>{fmt(l.end_date)}</td>
                  <td><strong>{l.total_days}</strong></td>
                  <td style={{ maxWidth:180, fontSize:'.85rem' }}>{l.reason}</td>
                  <td>{statusBadge(l.status)}</td>
                  <td style={{ fontSize:'.85rem', color:'var(--muted)' }}>{l.admin_remarks || '—'}</td>
                  <td style={{ fontSize:'.82rem' }}>{fmt(l.applied_at)}</td>
                </tr>
              )) : <tr><td colSpan="8" style={{ textAlign:'center', padding:20 }}>No leave requests yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── STAFF SALARY ────────────────────────────────────────────────
function StaffSalary() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { API.get('/staff/salary').then(r => setData(r.data)).catch(e => setError(apiError(e))); }, []);

  const cur = data?.current;
  const history = data?.history || [];

  return (
    <div className="page">
      <div className="page-header"><div><h2 className="page-title">Salary & Payslips</h2><p className="page-sub">View your salary details and payment history. Contact Admin for changes.</p></div></div>
      {error && <div className="alert alert-error">{error}</div>}

      {cur ? (
        <>
          {/* Current Month Payslip */}
          <div className="card printable-payslip" style={{ padding:28, marginBottom:24 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom:20, flexWrap:'wrap', gap:12 }}>
              <div>
                <h3 style={{ fontSize:'1.2rem', color:'var(--primary)' }}>Current Month Payslip</h3>
                <p style={{ color:'var(--muted)', fontSize:'.85rem' }}>Period: {cur.month} • MediConnect Hospital Management</p>
              </div>
              <div style={{ textAlign:'right', display:'flex', flexDirection:'column', alignItems:'flex-end', gap:6 }}>
                <div>{statusBadge(cur.payment_status)}</div>
                {cur.payment_date && <div style={{ fontSize:'.82rem', color:'var(--muted)' }}>Paid on: {fmt(cur.payment_date)}</div>}
                <button
                  type="button"
                  className="btn btn-outline btn-sm no-print"
                  onClick={() => window.print()}
                  style={{ marginTop:4, display:'inline-flex', alignItems:'center', gap:6 }}
                  title="Download or Print Payslip"
                >
                  🖨️ Download / Print Payslip
                </button>
              </div>
            </div>

            <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit,minmax(220px,1fr))', gap:16, marginBottom:20 }}>
              <div style={{ background:'#f0f9ff', borderRadius:10, padding:16 }}>
                <h4 style={{ color:'#0369a1', marginBottom:12, fontSize:'.9rem', textTransform:'uppercase', letterSpacing:'.05em' }}>Earnings</h4>
                {[['Basic Salary', cur.basic_salary], ['HRA', cur.hra], ['Transport Allowance', cur.transport_allowance], ['Medical Allowance', cur.medical_allowance]].map(([k,v]) => (
                  <div key={k} style={{ display:'flex', justifyContent:'space-between', marginBottom:8, fontSize:'.9rem' }}>
                    <span style={{ color:'var(--muted)' }}>{k}</span><strong>₹{Number(v||0).toLocaleString('en-IN')}</strong>
                  </div>
                ))}
                <div style={{ borderTop:'1px solid #bae6fd', paddingTop:8, marginTop:4, display:'flex', justifyContent:'space-between', fontWeight:700, color:'#0369a1' }}>
                  <span>Total Earnings</span>
                  <span>₹{Number((cur.basic_salary||0)+(cur.hra||0)+(cur.transport_allowance||0)+(cur.medical_allowance||0)).toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div style={{ background:'#fff7f0', borderRadius:10, padding:16 }}>
                <h4 style={{ color:'#c2410c', marginBottom:12, fontSize:'.9rem', textTransform:'uppercase', letterSpacing:'.05em' }}>Deductions</h4>
                {[['PF Deduction', cur.pf_deduction], ['Tax Deduction', cur.tax_deduction], ['Other Deductions', cur.other_deductions]].map(([k,v]) => (
                  <div key={k} style={{ display:'flex', justifyContent:'space-between', marginBottom:8, fontSize:'.9rem' }}>
                    <span style={{ color:'var(--muted)' }}>{k}</span><strong style={{ color:'#c2410c' }}>₹{Number(v||0).toLocaleString('en-IN')}</strong>
                  </div>
                ))}
                <div style={{ borderTop:'1px solid #fed7aa', paddingTop:8, marginTop:4, display:'flex', justifyContent:'space-between', fontWeight:700, color:'#c2410c' }}>
                  <span>Total Deductions</span>
                  <span>₹{Number((cur.pf_deduction||0)+(cur.tax_deduction||0)+(cur.other_deductions||0)).toLocaleString('en-IN')}</span>
                </div>
              </div>

              <div style={{ background:'linear-gradient(135deg,#0a3d62,#1a6fa8)', borderRadius:10, padding:20, color:'#fff', display:'flex', flexDirection:'column', justifyContent:'center', alignItems:'center' }}>
                <div style={{ fontSize:'.85rem', color:'rgba(255,255,255,.75)', marginBottom:6 }}>Net Salary</div>
                <div style={{ fontSize:'2.2rem', fontWeight:700, fontFamily:'DM Serif Display,serif' }}>₹{Number(cur.net_salary||0).toLocaleString('en-IN')}</div>
                <div style={{ fontSize:'.8rem', color:'rgba(255,255,255,.65)', marginTop:4 }}>Take-home pay</div>
              </div>
            </div>
          </div>
        </>
      ) : (
        <div className="card" style={{ padding:32, textAlign:'center', marginBottom:24 }}>
          <div style={{ fontSize:'3rem', marginBottom:12 }}>💰</div>
          <p style={{ color:'var(--muted)' }}>No salary record found for the current month. Please contact HR/Admin.</p>
        </div>
      )}

      {/* Salary History */}
      <div className="card" style={{ padding:20 }}>
        <h3 style={{ marginBottom:14 }}>Payment History</h3>
        <div className="table-wrapper">
          <table>
            <thead><tr><th>Month</th><th>Basic</th><th>HRA</th><th>Allowances</th><th>Deductions</th><th>Net Salary</th><th>Payment Date</th><th>Status</th></tr></thead>
            <tbody>
              {history.length ? history.map(h => (
                <tr key={h.id}>
                  <td><strong>{h.month}</strong></td>
                  <td>₹{Number(h.basic_salary||0).toLocaleString('en-IN')}</td>
                  <td>₹{Number(h.hra||0).toLocaleString('en-IN')}</td>
                  <td>₹{Number((h.transport_allowance||0)+(h.medical_allowance||0)).toLocaleString('en-IN')}</td>
                  <td>₹{Number((h.pf_deduction||0)+(h.tax_deduction||0)+(h.other_deductions||0)).toLocaleString('en-IN')}</td>
                  <td><strong>₹{Number(h.net_salary||0).toLocaleString('en-IN')}</strong></td>
                  <td>{h.payment_date ? fmt(h.payment_date) : '—'}</td>
                  <td>{statusBadge(h.payment_status)}</td>
                </tr>
              )) : <tr><td colSpan="8" style={{ textAlign:'center', padding:20 }}>No salary records found.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ── STAFF NOTIFICATIONS ─────────────────────────────────────────
function StaffNotifications() {
  const [notifs, setNotifs] = useState([]);
  const [error, setError] = useState('');

  const load = () => API.get('/staff/notifications').then(r => setNotifs(r.data)).catch(e => setError(apiError(e)));
  usePolling(load);

  const markRead = async (id) => {
    try { await API.put(`/staff/notifications/${id}/read`); load(); } catch (e) { setError(apiError(e)); }
  };
  const markAll = async () => {
    try { await API.put('/staff/notifications/read-all'); load(); } catch (e) { setError(apiError(e)); }
  };

  const unread = notifs.filter(n => !n.is_read).length;
  const typeIcon = { shift:'📅', leave:'🌴', task:'✅', attendance:'📋', announcement:'📢', general:'🔔' };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Notifications</h2>
          <p className="page-sub">{unread} unread notification{unread !== 1 ? 's' : ''}</p>
        </div>
        {unread > 0 && <button className="btn btn-outline" onClick={markAll}>✓ Mark All Read</button>}
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      <div style={{ display:'grid', gap:12 }}>
        {notifs.length ? notifs.map(n => (
          <div key={n.id} className="card" style={{ padding:'16px 20px', display:'flex', gap:14, alignItems:'flex-start', borderLeft:`4px solid ${n.is_read ? 'var(--border)' : 'var(--accent)'}`, opacity: n.is_read ? 0.75 : 1 }}>
            <div style={{ fontSize:'1.5rem', flexShrink:0 }}>{typeIcon[n.type] || '🔔'}</div>
            <div style={{ flex:1 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', gap:8 }}>
                <strong style={{ color: n.is_read ? 'var(--muted)' : 'var(--text)' }}>{n.title}</strong>
                <span style={{ fontSize:'.78rem', color:'var(--muted)', whiteSpace:'nowrap' }}>{fmtDateTime(n.created_at)}</span>
              </div>
              <p style={{ fontSize:'.88rem', color:'var(--muted)', marginTop:4 }}>{n.message}</p>
              {!n.is_read && <span className="badge badge-info" style={{ marginTop:6, fontSize:'.72rem' }}>New</span>}
            </div>
            {!n.is_read && (
              <button className="btn btn-outline btn-sm" onClick={() => markRead(n.id)} style={{ flexShrink:0 }}>Mark Read</button>
            )}
          </div>
        )) : (
          <div className="card" style={{ padding:40, textAlign:'center' }}>
            <div style={{ fontSize:'3rem', marginBottom:12 }}>🔔</div>
            <p style={{ color:'var(--muted)' }}>No notifications yet.</p>
          </div>
        )}
      </div>
    </div>
  );
}

// ── STAFF PROFILE (enhanced) ────────────────────────────────────
function StaffProfile() {
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({
    full_name: '',
    gender: '',
    dob: '',
    blood_group: '',
    mobile: '',
    emergency_contact: '',
    address: ''
  });

  const [password, setPassword] = useState({
    current_password: '',
    new_password: '',
    confirm_password: ''
  });

  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  const profileForm = (p) => ({
    full_name: p.full_name || p.name || '',
    gender: p.gender || '',
    dob: p.dob ? String(p.dob).slice(0, 10) : '',
    blood_group: p.blood_group || '',
    mobile: p.mobile || p.phone || '',
    emergency_contact: p.emergency_contact || '',
    address: p.address || ''
  });

  const loadProfile = async () => {
    const { data } = await API.get('/staff/profile');

    const account = data.account || {};
    const staff = data.staff || {};

    const combined = {
      ...account,
      ...staff
    };

    setProfile(combined);
    setForm(profileForm(combined));
  };

  useEffect(() => {
    loadProfile().catch(e => setError(apiError(e)));
  }, []);

  const handleChange = (e) => {
    setForm(previous => ({
      ...previous,
      [e.target.name]: e.target.value
    }));
  };

  const startEditing = () => {
    setForm(profileForm(profile));
    setEditing(true);
    setMsg('');
    setError('');
  };

  const cancelEditing = () => {
    setForm(profileForm(profile));
    setEditing(false);
    setError('');
  };

  const save = async (e) => {
    e.preventDefault();

    if (saving) return;

    setMsg('');
    setError('');
    setSaving(true);

    try {
      await API.put('/staff/profile', form);

      setEditing(false);

      try {
        await loadProfile();
        setMsg('Profile updated successfully.');
      } catch (e) {
        setMsg('Profile saved. Refresh the page to view changes.');
      }

    } catch (e) {
      setError(apiError(e));

    } finally {
      setSaving(false);
    }
  };

  const changePwd = async (e) => {
    e.preventDefault();
    setMsg('');
    setError('');

    if (password.new_password !== password.confirm_password) {
      setError('New password and confirm password do not match.');
      return;
    }

    if (
      password.new_password.length < 8 ||
      !/[A-Z]/.test(password.new_password) ||
      !/[a-z]/.test(password.new_password) ||
      !/[0-9]/.test(password.new_password)
    ) {
      setError(
        'Password must contain at least 8 characters, uppercase, lowercase and a number.'
      );
      return;
    }

    try {
      const r = await API.put(
        '/staff/profile/password',
        password
      );

      setMsg(r.data.message);

      setPassword({
        current_password: '',
        new_password: '',
        confirm_password: ''
      });

    } catch (e) {
      setError(apiError(e));
    }
  };

  const p = profile || {};

  const personalDetails = [
    ['Full Name', p.full_name || p.name],
    ['Gender', p.gender],
    ['Date of Birth', p.dob ? fmt(p.dob) : ''],
    ['Blood Group', p.blood_group],
    ['Email', p.email],
    ['Mobile Number', p.mobile || p.phone],
    ['Emergency Contact', p.emergency_contact],
    ['Address', p.address]
  ];

  const employeeDetails = [
    ['Employee ID', p.staff_code || p.user_code],
    ['Designation', p.designation || p.role],
    ['Department', p.department_name || p.department_id],
    ['Shift', p.shift],
    ['Assigned Area', p.assigned_area],
    ['Joining Date', p.joining_date ? fmt(p.joining_date) : ''],
    ['Employment Status', p.status]
  ];

  const detailGrid = (details) => (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns:
          'repeat(auto-fit,minmax(220px,1fr))',
        gap: 20
      }}
    >
      {details.map(([label, value]) => (
        <div key={label}>
          <div
            style={{
              fontSize: '.78rem',
              fontWeight: 600,
              color: 'var(--muted)',
              textTransform: 'uppercase',
              marginBottom: 6
            }}
          >
            {label}
          </div>

          <div
            style={{
              fontWeight: 500,
              overflowWrap: 'anywhere'
            }}
          >
            {value || 'Not specified'}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="page">

      <div className="page-header">
        <div>
          <h2 className="page-title">My Profile</h2>
          <p className="page-sub">
            Manage your personal information and account security.
          </p>
        </div>

        {!editing && profile && (
          <button
            className="btn btn-primary"
            onClick={startEditing}
          >
            Edit Profile
          </button>
        )}
      </div>

      {msg && (
        <div className="alert alert-success">{msg}</div>
      )}

      {error && (
        <div className="alert alert-error">{error}</div>
      )}

      {!profile && !error && (
        <div className="card" style={{ padding: 24 }}>
          Loading profile...
        </div>
      )}

      {profile && (
        <>
          <ProfilePhoto />
          <PersonalEmail />

          {/* PROFILE HEADER */}

          <div
            className="card"
            style={{
              padding: 28,
              marginBottom: 24,
              display: 'flex',
              flexWrap: 'wrap',
              gap: 24,
              alignItems: 'center'
            }}
          >

            <div
              style={{
                width: 90,
                height: 90,
                borderRadius: '50%',
                background:
                  'linear-gradient(135deg,#0a3d62,#1a6fa8)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '2.5rem',
                color: '#fff',
                flexShrink: 0
              }}
            >
              {(p.full_name || p.name || 'S')
                .charAt(0)
                .toUpperCase()}
            </div>

            <div>
              <h3
                style={{
                  fontSize: '1.5rem',
                  color: 'var(--primary)',
                  marginBottom: 8
                }}
              >
                {p.full_name || p.name || 'Staff Member'}
              </h3>

              <p style={{ color: 'var(--muted)' }}>
                {p.designation || p.role || 'Staff'}
              </p>

              <p style={{ marginTop: 6 }}>
                {p.staff_code || p.user_code || '-'}
              </p>

              <p style={{ marginTop: 6 }}>
                {p.email || '-'}
              </p>

              <span
                className={`badge ${
                  p.status === 'Active'
                    ? 'badge-success'
                    : 'badge-warning'
                }`}
                style={{ marginTop: 10 }}
              >
                {p.status || 'Unknown'}
              </span>
            </div>

          </div>

          {/* PERSONAL INFORMATION */}

          <div
            className="card"
            style={{ padding: 24, marginBottom: 24 }}
          >
            <h3 style={{ marginBottom: 20 }}>
              Personal Information
            </h3>

            {detailGrid(personalDetails)}
          </div>

          {/* EMPLOYEE INFORMATION */}

          <div
            className="card"
            style={{ padding: 24, marginBottom: 24 }}
          >
            <h3 style={{ marginBottom: 8 }}>
              Employee Information
            </h3>

            <p
              style={{
                color: 'var(--muted)',
                marginBottom: 20
              }}
            >
              Employment details are managed by Hospital Administration.
            </p>

            {detailGrid(employeeDetails)}
          </div>

          {/* EDIT PROFILE FORM */}

          {editing && (
            <form
              className="card"
              style={{ padding: 24, marginBottom: 24 }}
              onSubmit={save}
            >
              <h3 style={{ marginBottom: 20 }}>
                Edit Personal Information
              </h3>

              <div className="form-grid">

                <div className="form-group">
                  <label>Full Name</label>
                  <input
                    type="text"
                    name="full_name"
                    value={form.full_name}
                    onChange={handleChange}
                    maxLength={120}
                    required
                  />
                </div>

                <div className="form-group">
                  <label>Gender</label>
                  <select
                    name="gender"
                    value={form.gender}
                    onChange={handleChange}
                  >
                    <option value="">Select Gender</option>
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div className="form-group">
                  <label>Date of Birth</label>
                  <input
                    type="date"
                    name="dob"
                    value={form.dob}
                    onChange={handleChange}
                    max={new Date().toISOString().slice(0, 10)}
                  />
                </div>

                <div className="form-group">
                  <label>Blood Group</label>
                  <select
                    name="blood_group"
                    value={form.blood_group}
                    onChange={handleChange}
                  >
                    <option value="">Select Blood Group</option>

                    {[
                      'A+', 'A-', 'B+', 'B-',
                      'AB+', 'AB-', 'O+', 'O-'
                    ].map(group => (
                      <option key={group} value={group}>
                        {group}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="form-group">
                  <label>Email (Read Only)</label>
                  <input
                    type="email"
                    value={p.email || ''}
                    readOnly
                    disabled
                  />
                </div>

                <div className="form-group">
                  <label>Mobile Number</label>
                  <input
                    type="tel"
                    name="mobile"
                    value={form.mobile}
                    onChange={handleChange}
                    maxLength={20}
                    placeholder="Enter mobile number"
                  />
                </div>

                <div className="form-group">
                  <label>Emergency Contact</label>
                  <input
                    type="tel"
                    name="emergency_contact"
                    value={form.emergency_contact}
                    onChange={handleChange}
                    maxLength={100}
                    placeholder="Enter emergency contact"
                  />
                </div>

                <div
                  className="form-group"
                  style={{ gridColumn: '1/-1' }}
                >
                  <label>Residential Address</label>
                  <textarea
                    name="address"
                    value={form.address}
                    onChange={handleChange}
                    rows={4}
                    placeholder="Enter residential address"
                  />
                </div>

                <div
                  style={{
                    display: 'flex',
                    gap: 12,
                    flexWrap: 'wrap'
                  }}
                >
                  <button
                    type="submit"
                    className="btn btn-primary"
                    disabled={saving}
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>

                  <button
                    type="button"
                    className="btn btn-outline"
                    onClick={cancelEditing}
                    disabled={saving}
                  >
                    Cancel
                  </button>
                </div>

              </div>
            </form>
          )}

          {/* CHANGE PASSWORD */}

          <form
            className="card"
            style={{ padding: 24 }}
            onSubmit={changePwd}
          >
            <h3 style={{ marginBottom: 8 }}>
              Change Password
            </h3>

            <p
              style={{
                color: 'var(--muted)',
                marginBottom: 20
              }}
            >
              Keep your account secure with a strong password.
            </p>

            <div className="form-grid">

              <div className="form-group">
                <label>Current Password</label>
                <input
                  required
                  type={showPass ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password.current_password}
                  onChange={e =>
                    setPassword({
                      ...password,
                      current_password: e.target.value
                    })
                  }
                />
              </div>

              <div className="form-group">
                <label>New Password</label>
                <input
                  required
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  value={password.new_password}
                  onChange={e =>
                    setPassword({
                      ...password,
                      new_password: e.target.value
                    })
                  }
                  placeholder="Minimum 8 characters"
                />
              </div>

              <div className="form-group">
                <label>Confirm New Password</label>
                <input
                  required
                  type={showPass ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={password.confirm_password}
                  onChange={e =>
                    setPassword({
                      ...password,
                      confirm_password: e.target.value
                    })
                  }
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: 12,
                  alignItems: 'center',
                  flexWrap: 'wrap'
                }}
              >
                <button
                  type="submit"
                  className="btn btn-primary"
                >
                  Update Password
                </button>

                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setShowPass(!showPass)}
                >
                  {showPass ? 'Hide' : 'Show'} Passwords
                </button>
              </div>

            </div>
          </form>
        </>
      )}
    </div>
  );
}
function StaffTasks() {
  const [tasks, setTasks] = useState([]);
  const [filter, setFilter] = useState('All');
  const [form, setForm] = useState({
    title: '',
    category: 'General Duty',
    priority: 'Medium',
    due_date: new Date().toISOString().split('T')[0],
    description: '',
  });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => getStaffTasks().then((r) => setTasks(r.data)).catch((e) => setError(apiError(e)));
  usePolling(load);

  const updateStatus = async (task, newStatus) => {
    let notes = task.completion_notes || '';
    if (newStatus === 'Completed') {
      const input = window.prompt('Enter completion notes / observations:', notes || 'Duty task completed successfully.');
      if (input === null) return;
      notes = input;
    }
    try {
      await updateStaffTask(task.id, { status: newStatus, completion_notes: notes });
      setMessage(`Task "${task.title}" updated to ${newStatus}.`);
      load();
    } catch (e) {
      setError(apiError(e));
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setMessage(''); setError('');
    try {
      await createStaffTask(form);
      setMessage('Duty task logged successfully.');
      setForm({
        title: '',
        category: 'General Duty',
        priority: 'Medium',
        due_date: new Date().toISOString().split('T')[0],
        description: '',
      });
      load();
    } catch (err) {
      setError(apiError(err));
    }
  };

  const filtered = filter === 'All' ? tasks : tasks.filter((t) => t.status === filter);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">My Duties & Tasks</h2>
          <p className="page-sub">Track daily ward assignments, care duties, sanitization, and security logs.</p>
        </div>
      </div>

      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <form className="card" style={{ padding: '22px', marginBottom: '24px' }} onSubmit={submit}>
        <h3 style={{ marginBottom: '16px' }}>Log New Duty / Task</h3>
        <div className="form-grid">
          <div className="form-group">
            <label>Duty Title *</label>
            <input required placeholder="e.g. Ward 4 Sanitization, Patient vitals check..." value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          </div>
          <div className="form-group">
            <label>Category</label>
            <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {['Patient Care', 'Sanitization', 'Patient Transport', 'Security & Access', 'Equipment Supply', 'Bio-Waste', 'General Duty'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Priority</label>
            <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
              {['Low', 'Medium', 'High', 'Urgent'].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </div>
          <div className="form-group">
            <label>Due Date</label>
            <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
          </div>
          <div className="form-group" style={{ gridColumn: '1/-1' }}>
            <label>Notes / Description</label>
            <textarea rows="2" placeholder="Details or special instructions..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </div>
          <div>
            <button className="btn btn-primary">Add Duty Log</button>
          </div>
        </div>
      </form>

      <div className="card" style={{ padding: '20px' }}>
        <div style={{ marginBottom: '16px', display: 'flex', gap: '8px' }}>
          {['All', 'Pending', 'In Progress', 'Completed'].map((s) => (
            <button key={s} className={`btn btn-sm ${filter === s ? 'btn-primary' : 'btn-outline'}`} onClick={() => setFilter(s)}>
              {s}
            </button>
          ))}
        </div>

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Title & Description</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Due Date</th>
                <th>Status</th>
                <th>Observations / Notes</th>
                <th>Update Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length ? (
                filtered.map((t) => (
                  <tr key={t.id}>
                    <td>
                      <strong>{t.title}</strong>
                      {t.description && <div style={{ fontSize: '.8rem', color: 'var(--muted)', marginTop: 2 }}>{t.description}</div>}
                    </td>
                    <td><span className="badge badge-info">{t.category}</span></td>
                    <td>
                      <span className={`badge ${t.priority === 'Urgent' ? 'badge-danger' : t.priority === 'High' ? 'badge-warning' : 'badge-info'}`}>
                        {t.priority}
                      </span>
                    </td>
                    <td style={{ fontSize: '.85rem' }}>{t.due_date ? fmt(t.due_date) : '—'}</td>
                    <td>{statusBadge(t.status)}</td>
                    <td style={{ fontSize: '.82rem', color: 'var(--muted)' }}>{t.completion_notes || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                        {t.status !== 'Pending' && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ fontSize: '.72rem', padding: '3px 8px' }}
                            onClick={() => updateStatus(t, 'Pending')}
                          >
                            Pending
                          </button>
                        )}
                        {t.status !== 'In Progress' && (
                          <button
                            type="button"
                            className="btn btn-outline btn-sm"
                            style={{ fontSize: '.72rem', padding: '3px 8px' }}
                            onClick={() => updateStatus(t, 'In Progress')}
                          >
                            In Progress
                          </button>
                        )}
                        {t.status !== 'Completed' && (
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            style={{ fontSize: '.72rem', padding: '3px 8px' }}
                            onClick={() => updateStatus(t, 'Completed')}
                          >
                            Complete
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '24px' }}>No duties matching this status.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StaffComplaints() {
  const [complaints, setComplaints] = useState([]);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const load = () => getStaffComplaints().then((r) => setComplaints(r.data)).catch((e) => setError(apiError(e)));
  usePolling(load);

  const resolve = async (c) => {
    const notes = window.prompt('Enter action taken / resolution notes:', c.resolution_notes || 'Resolved.');
    if (notes === null) return;
    try {
      await updateStaffComplaint(c.id, { status: 'Resolved', resolution_notes: notes });
      setMessage(`Ticket #${c.complaint_number || c.id} marked as Resolved.`);
      load();
    } catch (e) {
      setError(apiError(e));
    }
  };

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Assigned Tickets & Complaints</h2>
          <p className="page-sub">Work orders and complaints assigned to you by Hospital Administration.</p>
        </div>
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ padding: '20px' }}>
        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Ticket #</th>
                <th>Doctor</th>
                <th>Title</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Action Taken</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {complaints.length ? (
                complaints.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.complaint_number || `#${c.id}`}</strong></td>
                    <td>{c.doctor_name}</td>
                    <td>
                      <strong>{c.title}</strong>
                      <div style={{ fontSize: '.8rem', color: 'var(--muted)' }}>{c.description}</div>
                    </td>
                    <td><span className="badge badge-info">{c.category}</span></td>
                    <td><span className={`badge ${c.priority === 'Critical' ? 'badge-danger' : 'badge-warning'}`}>{c.priority}</span></td>
                    <td><span className={`badge ${c.status === 'Resolved' ? 'badge-success' : 'badge-warning'}`}>{c.status}</span></td>
                    <td>{c.resolution_notes || c.admin_response || '-'}</td>
                    <td>
                      {c.status !== 'Resolved' ? (
                        <button className="btn btn-primary btn-sm" onClick={() => resolve(c)}>
                          Resolve
                        </button>
                      ) : (
                        <span style={{ color: 'var(--success)', fontWeight: 600 }}>Resolved</span>
                      )}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '24px' }}>No pending tickets assigned to you.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
function StaffMyComplaints() {
  const initialForm = {
    title: '',
    category: 'Salary Issue',
    priority: 'Medium',
    description: ''
  };

  const [complaints, setComplaints] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const categories = [
    'Salary Issue',
    'Leave Issue',
    'HR Complaint',
    'Workplace Issue',
    'Equipment Issue',
    'Management Issue',
    'Other'
  ];

  const priorities = [
    'Low',
    'Medium',
    'High',
    'Critical'
  ];

  const load = () =>
    API.get('/staff/my-complaints')
      .then((r) => setComplaints(r.data))
      .catch((e) => setError(apiError(e)));

  usePolling(load);

  const handleChange = (e) => {
    setForm((previous) => ({
      ...previous,
      [e.target.name]: e.target.value
    }));
  };

  const submitComplaint = async (e) => {
    e.preventDefault();

    if (submitting) return;

    setMessage('');
    setError('');
    setSubmitting(true);

    try {
      await API.post('/staff/my-complaints', form);

      setMessage('Complaint submitted successfully.');
      setForm(initialForm);
      await load();

    } catch (e) {
      setError(apiError(e));

    } finally {
      setSubmitting(false);
    }
  };

  const statusClass = (status) => {
    if (status === 'Resolved') return 'badge-success';
    if (status === 'Rejected') return 'badge-danger';
    if (status === 'In Progress') return 'badge-info';
    if (status === 'Under Review') return 'badge-info';
    return 'badge-warning';
  };

  return (
    <div className="page">

      <div className="page-header">
        <div>
          <h2 className="page-title">My Complaints</h2>
          <p className="page-sub">
            Submit complaints and track responses from
            Hospital Administration.
          </p>
        </div>
      </div>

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

      <div
        className="card"
        style={{ padding: '24px', marginBottom: '24px' }}
      >
        <h3 style={{ marginBottom: '20px' }}>
          Submit New Complaint
        </h3>

        <form onSubmit={submitComplaint}>

          <div style={{ marginBottom: '16px' }}>
            <label>Complaint Title</label>
            <input
              className="form-control"
              type="text"
              name="title"
              value={form.title}
              onChange={handleChange}
              placeholder="Enter complaint title"
              maxLength={180}
              required
              style={{ width: '100%' }}
            />
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns:
                'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '16px',
              marginBottom: '16px'
            }}
          >

            <div>
              <label>Category</label>
              <select
                className="form-control"
                name="category"
                value={form.category}
                onChange={handleChange}
                style={{ width: '100%' }}
              >
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label>Priority</label>
              <select
                className="form-control"
                name="priority"
                value={form.priority}
                onChange={handleChange}
                style={{ width: '100%' }}
              >
                {priorities.map((priority) => (
                  <option key={priority} value={priority}>
                    {priority}
                  </option>
                ))}
              </select>
            </div>

          </div>

          <div style={{ marginBottom: '20px' }}>
            <label>Description</label>
            <textarea
              className="form-control"
              name="description"
              value={form.description}
              onChange={handleChange}
              placeholder="Describe your complaint in detail"
              rows={5}
              maxLength={5000}
              required
              style={{ width: '100%', resize: 'vertical' }}
            />
          </div>

          <button
            type="submit"
            className="btn btn-primary"
            disabled={submitting}
          >
            {submitting
              ? 'Submitting...'
              : 'Submit Complaint'}
          </button>

        </form>
      </div>

      <div className="card" style={{ padding: '20px' }}>

        <h3 style={{ marginBottom: '20px' }}>
          My Complaint History
        </h3>

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Complaint ID</th>
                <th>Title</th>
                <th>Category</th>
                <th>Priority</th>
                <th>Status</th>
                <th>Submitted Date</th>
                <th>Admin Response</th>
                <th>Resolution Notes</th>
              </tr>
            </thead>

            <tbody>
              {complaints.length ? (
                complaints.map((c) => (
                  <tr key={c.id}>

                    <td>
                      <strong>SC-{c.id}</strong>
                    </td>

                    <td>
                      <strong>{c.title}</strong>
                      <div
                        style={{
                          fontSize: '.8rem',
                          color: 'var(--muted)',
                          overflowWrap: 'anywhere'
                        }}
                      >
                        {c.description}
                      </div>
                    </td>

                    <td>
                      <span className="badge badge-info">
                        {c.category}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`badge ${
                          ['Critical', 'High'].includes(c.priority)
                            ? 'badge-danger'
                            : 'badge-warning'
                        }`}
                      >
                        {c.priority}
                      </span>
                    </td>

                    <td>
                      <span
                        className={`badge ${statusClass(c.status)}`}
                      >
                        {c.status}
                      </span>
                    </td>

                    <td>
                      {c.submitted_at
                        ? new Date(c.submitted_at)
                            .toLocaleDateString('en-IN')
                        : '-'}
                    </td>

                    <td>
                      {c.admin_response || 'Awaiting response'}
                    </td>

                    <td>
                      {c.resolution_notes || '-'}
                    </td>

                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    colSpan="8"
                    style={{
                      textAlign: 'center',
                      padding: '24px'
                    }}
                  >
                    No complaints submitted yet.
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
function StaffRoster() {
  const [roster, setRoster] = useState([]);
  const [filter, setFilter] = useState('All');
  const [error, setError] = useState('');

  usePolling(() => getStaffRoster().then((r) => setRoster(r.data)).catch((e) => setError(apiError(e))));

  const roles = ['All', 'Nurse', 'Cleaning Staff', 'Security Guard', 'Ward Boy'];
  const filtered = filter === 'All' ? roster : roster.filter((s) => s.role === filter);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Hospital Duty Roster</h2>
          <p className="page-sub">Duty schedules, shifts, and assigned hospital wards across all staff.</p>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      <div className="card" style={{ padding: '20px' }}>
        <div style={{ marginBottom: '16px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          {roles.map((r) => (
            <button key={r} className={`btn btn-sm ${filter === r ? 'btn-primary' : 'btn-outline'}`} onClick={() => setFilter(r)}>
              {r}
            </button>
          ))}
        </div>

        <div className="table-wrapper">
          <table>
            <thead>
              <tr>
                <th>Code</th>
                <th>Staff Name</th>
                <th>Role</th>
                <th>Shift</th>
                <th>Assigned Ward / Area</th>
                <th>Phone</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td><strong>{s.staff_code}</strong></td>
                  <td><strong>{s.name}</strong></td>
                  <td>
                    <span className="badge badge-info" style={{ fontWeight: 600 }}>
                      {s.role}
                    </span>
                  </td>
                  <td>{s.shift || 'Standard'}</td>
                  <td>{s.assigned_area || '-'}</td>
                  <td>{s.phone || '-'}</td>
                  <td>
                    <span className={`badge ${s.status === 'Active' ? 'badge-success' : 'badge-danger'}`}>
                      {s.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function StaffDirectory() {
  const [data, setData] = useState({ doctors: [], departments: [] });
  const [error, setError] = useState('');

  usePolling(() => getStaffDirectory().then((r) => setData(r.data)).catch((e) => setError(apiError(e))));

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Hospital Directory</h2>
          <p className="page-sub">Doctor on-call numbers and department extensions for fast coordination.</p>
        </div>
      </div>
      {error && <div className="alert alert-error">{error}</div>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '24px' }}>
        <div className="card" style={{ padding: '20px' }}>
          <h3 style={{ marginBottom: '16px' }}>On-Duty Doctors</h3>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Doctor</th>
                  <th>Specialization</th>
                  <th>Department</th>
                  <th>Contact</th>
                </tr>
              </thead>
              <tbody>
                {data.doctors.map((d) => (
                  <tr key={d.id}>
                    <td><strong>{d.name}</strong></td>
                    <td>{d.specialization}</td>
                    <td>{d.department_name}</td>
                    <td><strong>{d.phone || '-'}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ padding: '20px' }}>
          <h3 style={{ marginBottom: '16px' }}>Department Extensions</h3>
          <div className="table-wrapper">
            <table>
              <thead>
                <tr>
                  <th>Department</th>
                  <th>Head</th>
                  <th>Phone / Ext</th>
                </tr>
              </thead>
              <tbody>
                {data.departments.map((dept) => (
                  <tr key={dept.id}>
                    <td><strong>{dept.name}</strong></td>
                    <td>{dept.head_name || '-'}</td>
                    <td><strong>{dept.phone || '-'}</strong></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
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
  const staff = (child) => <Protected role="Staff" sessions={sessions} onLogout={handleLogout}>{child}</Protected>;

  const path = window.location.pathname;
  let activeRole = 'Patient';
  if (path.startsWith('/admin')) activeRole = 'Admin';
  else if (path.startsWith('/doctor')) activeRole = 'Doctor';
  else if (path.startsWith('/staff')) activeRole = 'Staff';
  const activeSession = sessions[activeRole] || sessions.Admin || sessions.Doctor || sessions.Staff || sessions.Patient;
  const home = activeSession?.user ? `/${activeSession.user.role.toLowerCase()}/dashboard` : '/patient/login';

  return <Routes>
    <Route path="/" element={<Navigate to={home} replace />} />
    <Route path="/login" element={<Navigate to="/patient/login" replace />} />
    <Route path="/register" element={<Navigate to="/patient/register" replace />} />
    <Route path="/admin/login" element={<LoginPage role="Admin" onAuth={handleAuth} />} />
    <Route path="/doctor/login" element={<LoginPage role="Doctor" onAuth={handleAuth} />} />
    <Route path="/patient/login" element={<LoginPage role="Patient" onAuth={handleAuth} />} />
    <Route path="/staff/login" element={<LoginPage role="Staff" onAuth={handleAuth} />} />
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
    <Route path="/admin/staff-schedule" element={admin(<AdminStaffSchedule />)} />
    <Route path="/admin/staff-attendance" element={admin(<AdminStaffAttendance />)} />
    <Route path="/admin/staff-leaves" element={admin(<AdminStaffLeaves />)} />
    <Route path="/admin/staff-salaries" element={admin(<AdminStaffSalaries />)} />
    <Route path="/admin/salaries" element={admin(<AdminSalaries />)} />
    <Route path="/admin/complaints" element={admin(<AdminComplaints />)} />
    <Route path="/admin/staff-complaints" element={admin(<AdminStaffComplaints />)} />    <Route path="/admin/feedback" element={admin(<AdminFeedback />)} />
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
    <Route path="/staff/dashboard" element={staff(<StaffDashboard />)} />
    <Route path="/staff/attendance" element={staff(<StaffAttendance />)} />
    <Route path="/staff/schedule" element={staff(<StaffSchedule />)} />
    <Route path="/staff/leaves" element={staff(<StaffLeaves />)} />
    <Route path="/staff/tasks" element={staff(<StaffTasks />)} />
    <Route path="/staff/salary" element={staff(<StaffSalary />)} />
    <Route path="/staff/notifications" element={staff(<StaffNotifications />)} />
    <Route path="/staff/complaints" element={staff(<StaffComplaints />)} />
    <Route path="/staff/my-complaints" element={staff(<StaffMyComplaints />)} />
    <Route path="/staff/roster" element={staff(<StaffRoster />)} />
    <Route path="/staff/directory" element={staff(<StaffDirectory />)} />
    <Route path="/staff/profile" element={staff(<StaffProfile />)} />
    <Route path="/staff/history" element={staff(<HistoryPage role="Staff" />)} />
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
