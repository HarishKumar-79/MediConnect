import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_BASE_URL || 'http://localhost:5000/api';

const API = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 30000,
  withCredentials: true,
});

API.interceptors.request.use((config) => {
  if (config.headers?.Authorization) {
    return config;
  }

  const url = config.url || '';
  const currentPath = window.location.pathname || '';

  let role = null;
  if (url.includes('/admin') || currentPath.startsWith('/admin')) {
    role = 'admin';
  } else if (url.includes('/doctor') || currentPath.startsWith('/doctor')) {
    role = 'doctor';
  } else if (url.includes('/patient') || currentPath.startsWith('/patient')) {
    role = 'patient';
  } else if (url.includes('/staff') || currentPath.startsWith('/staff')) {
    role = 'staff';
  }

  let token = role ? window.localStorage.getItem(`hms_${role}_token`) : null;
  if (!token) {
    const globalUserStr = window.localStorage.getItem('hms_rbac_user');
    if (globalUserStr) {
      try {
        const globalUser = JSON.parse(globalUserStr);
        if (!role || globalUser?.role?.toLowerCase() === role) {
          token = window.localStorage.getItem('hms_rbac_token');
        }
      } catch (_) {}
    }
  }

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let onUnauthorizedHandler = null;

export function setUnauthorizedHandler(handler) {
  onUnauthorizedHandler = handler;
}

API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      const url = error.config?.url || '';
      const currentPath = window.location.pathname || '';

      let role = null;
      if (url.includes('/admin') || currentPath.startsWith('/admin')) role = 'Admin';
      else if (url.includes('/doctor') || currentPath.startsWith('/doctor')) role = 'Doctor';
      else if (url.includes('/patient') || currentPath.startsWith('/patient')) role = 'Patient';
      else if (url.includes('/staff') || currentPath.startsWith('/staff')) role = 'Staff';

      if (role) {
        const roleKey = role.toLowerCase();
        window.localStorage.removeItem(`hms_${roleKey}_user`);
        window.localStorage.removeItem(`hms_${roleKey}_token`);
        if (onUnauthorizedHandler) {
          onUnauthorizedHandler(role);
        }
      }
    }
    return Promise.reject(error);
  }
);

export const getPatients = () => API.get('/patients');
export const getPatient = (id) => API.get(`/patients/${id}`);
export const createPatient = (data) => API.post('/patients', data);
export const updatePatient = (id, data) => API.put(`/patients/${id}`, data);
export const deletePatient = (id) => API.delete(`/patients/${id}`);

export const getDoctors = () => API.get('/doctors');
export const getDoctor = (id) => API.get(`/doctors/${id}`);
export const createDoctor = (data) => API.post('/admin/doctors', data);
export const updateDoctor = (id, data) => API.put(`/admin/doctors/${id}`, data);
export const deleteDoctor = (id) => API.delete(`/admin/doctors/${id}`);

export const getAppointments = () => API.get('/appointments');
export const getAppointment = (id) => API.get(`/appointments/${id}`);
export const createAppointment = (data) => API.post('/appointments', data);
export const updateAppointment = (id, data) => API.put(`/appointments/${id}`, data);
export const deleteAppointment = (id) => API.delete(`/appointments/${id}`);

export const getDepartments = () => API.get('/departments');
export const getDepartment = (id) => API.get(`/departments/${id}`);
export const createDepartment = (data) => API.post('/departments', data);
export const updateDepartment = (id, data) => API.put(`/departments/${id}`, data);
export const deleteDepartment = (id) => API.delete(`/departments/${id}`);

export const getBills = () => API.get('/billing');
export const getBill = (id) => API.get(`/billing/${id}`);
export const createBill = (data) => API.post('/billing', data);
export const updateBill = (id, data) => API.put(`/billing/${id}`, data);
export const deleteBill = (id) => API.delete(`/billing/${id}`);

export const roleLogin = (role, data) => API.post(`/auth/${role}/login`, data);
export const registerPatient = (data) => API.post('/auth/patient/register', data);
export const logoutUser = () => API.post('/auth/logout');
export const getMe = (token) => {
  if (token) {
    return API.get('/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
  }
  return API.get('/auth/me');
};

export const getAdminDashboard = () => API.get('/admin/dashboard');
export const getAdminResource = (resource) => API.get(`/admin/${resource}`);
export const createAdminResource = (resource, data) => API.post(`/admin/${resource}`, data);
export const updateAdminResource = (resource, id, data) => API.put(`/admin/${resource}/${id}`, data);
export const deleteAdminResource = (resource, id) => API.delete(`/admin/${resource}/${id}`);

export const getDoctorDashboard = () => API.get('/doctor/dashboard');
export const getDoctorProfile = () => API.get('/doctor/profile');
export const updateDoctorProfile = (data) => API.put('/doctor/profile', data);
export const getDoctorAppointmentsToday = () => API.get('/doctor/appointments/today');
export const getDoctorAppointmentHistory = () => API.get('/doctor/appointments/history');
export const completeDoctorAppointment = (id) => API.put(`/doctor/appointments/${id}/complete`);
export const getDoctorSalary = () => API.get('/doctor/salary');
export const getDoctorComplaints = () => API.get('/doctor/complaints');
export const createDoctorComplaint = (data) => API.post('/doctor/complaints', data);
export const createPrescription = (data) => API.post('/doctor/prescriptions', data);

export const getPatientDashboard = () => API.get('/patient/dashboard');
export const getPatientProfile = () => API.get('/patient/profile');
export const updatePatientProfile = (data) => API.put('/patient/profile', data);
export const getPatientDoctors = () => API.get('/patient/doctors');
export const getPatientAppointments = () => API.get('/patient/appointments');
export const createPatientAppointment = (data) => API.post('/patient/appointments', data);
export const getPatientPrescriptions = () => API.get('/patient/prescriptions');
export const getPatientReports = () => API.get('/patient/medical-reports');
export const getPatientBills = () => API.get('/patient/bills');
export const payPatientBill = (id) => API.put(`/patient/bills/${id}/pay`);
export const getPatientFeedback = () => API.get('/patient/feedback');
export const createPatientFeedback = (data) => API.post('/patient/feedback', data);

export const getStaffDashboard = () => API.get('/staff/dashboard');
export const getStaffProfile = () => API.get('/staff/profile');
export const updateStaffProfile = (data) => API.put('/staff/profile', data);
export const changeStaffPassword = (data) => API.put('/staff/profile/password', data);
export const getStaffTasks = () => API.get('/staff/tasks');
export const updateStaffTask = (id, data) => API.put(`/staff/tasks/${id}`, data);
export const createStaffTask = (data) => API.post('/staff/tasks', data);
export const getStaffComplaints = () => API.get('/staff/complaints');
export const updateStaffComplaint = (id, data) => API.put(`/staff/complaints/${id}`, data);
export const getStaffRoster = () => API.get('/staff/roster');
export const getStaffDirectory = () => API.get('/staff/directory');
export const getStaffAttendance = () => API.get('/staff/attendance');
export const staffCheckIn = () => API.post('/staff/attendance/check-in');
export const staffCheckOut = () => API.post('/staff/attendance/check-out');
export const getStaffSchedule = () => API.get('/staff/schedule');
export const getStaffLeaves = () => API.get('/staff/leaves');
export const applyStaffLeave = (data) => API.post('/staff/leaves', data);
export const getStaffSalary = () => API.get('/staff/salary');
export const getStaffNotifications = () => API.get('/staff/notifications');
export const markNotificationRead = (id) => API.put(`/staff/notifications/${id}/read`);
export const markAllNotificationsRead = () => API.put('/staff/notifications/read-all');


export const registerUser = registerPatient;
export const loginUser = (data) => roleLogin('patient', data);

export default API;
