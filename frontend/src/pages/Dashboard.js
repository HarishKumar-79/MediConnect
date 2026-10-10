import React, { useEffect, useState } from 'react';
import { getAppointments, getBills, getDoctors, getPatients } from '../services/api';
import { formatCurrency, formatDate, formatTime } from '../utils/formatters';

export default function Dashboard() {
  const [stats, setStats] = useState({ patients: 0, doctors: 0, appointments: 0, revenue: 0 });
  const [recentAppointments, setRecentAppointments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([getPatients(), getDoctors(), getAppointments(), getBills()])
      .then(([patientsResponse, doctorsResponse, appointmentsResponse, billsResponse]) => {
        const paidBills = billsResponse.data.filter((bill) => bill.status === 'Paid');
        const revenue = paidBills.reduce((sum, bill) => sum + Number(bill.amount), 0);

        setStats({
          patients: patientsResponse.data.length,
          doctors: doctorsResponse.data.length,
          appointments: appointmentsResponse.data.length,
          revenue,
        });
        setRecentAppointments(appointmentsResponse.data.slice(0, 5));
      })
      .catch((error) => {
        console.error(error);
      })
      .finally(() => setLoading(false));
  }, []);

  const statusBadge = (status) => {
    if (status === 'Scheduled') {
      return 'badge badge-info';
    }

    if (status === 'Completed') {
      return 'badge badge-success';
    }

    return 'badge badge-danger';
  };

  const cards = [
    { label: 'Total Patients', value: stats.patients, icon: 'PT', color: '#dbeafe' },
    { label: 'Doctors', value: stats.doctors, icon: 'DR', color: '#d1fae5' },
    { label: 'Appointments', value: stats.appointments, icon: 'AP', color: '#fef3c7' },
    { label: 'Revenue Collected', value: formatCurrency(stats.revenue), icon: 'INR', color: '#ede9fe' },
  ];

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h2 className="page-title">Dashboard</h2>
          <p className="page-sub">Overview of patients, doctors, appointments, and billing.</p>
        </div>
      </div>

      {loading ? (
        <p style={{ color: 'var(--muted)' }}>Loading dashboard...</p>
      ) : (
        <>
          <div className="stats-grid">
            {cards.map((card) => (
              <div className="stat-card" key={card.label}>
                <div className="stat-icon" style={{ background: card.color }}>
                  <span style={{ fontSize: '1rem', fontWeight: 700 }}>{card.icon}</span>
                </div>
                <div className="stat-info">
                  <h3>{card.value}</h3>
                  <p>{card.label}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="card" style={{ padding: '24px' }}>
            <h3 style={{ marginBottom: '16px', fontSize: '1.1rem' }}>Recent Appointments</h3>
            {recentAppointments.length === 0 ? (
              <p style={{ color: 'var(--muted)', textAlign: 'center', padding: '24px' }}>No appointments available.</p>
            ) : (
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      <th>Patient</th>
                      <th>Doctor</th>
                      <th>Date</th>
                      <th>Time</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentAppointments.map((appointment) => (
                      <tr key={appointment.id}>
                        <td>
                          <strong>{appointment.patient_name}</strong>
                        </td>
                        <td>{appointment.doctor_name}</td>
                        <td>{formatDate(appointment.appt_date)}</td>
                        <td>{formatTime(appointment.appt_time)}</td>
                        <td>
                          <span className={statusBadge(appointment.status)}>{appointment.status}</span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
