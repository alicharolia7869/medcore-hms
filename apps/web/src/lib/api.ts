'use client';

import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { api, apiCall, API_URL, extractApiError } from './store';

export { API_URL, api, apiCall, extractApiError, toast };

const useListHook = <T,>(
  key: readonly unknown[],
  fetcher: (signal?: AbortSignal) => Promise<T>,
  opts?: { enabled?: boolean },
) =>
  useQuery<T>({
    queryKey: key,
    queryFn: ({ signal }) => fetcher(signal),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    enabled: opts?.enabled !== false,
  });

/** Download a binary file (CSV/PDF) using the authenticated axios instance (includes Bearer token). */
export async function downloadFile(path: string, filename: string, openInTab = false) {
  const res = await api.get(path, { responseType: 'blob' });
  const blob = new Blob([res.data], { type: String(res.headers['content-type'] || 'application/octet-stream') });
  const url = URL.createObjectURL(blob);
  if (openInTab) {
    window.open(url, '_blank', 'noopener,noreferrer');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/* ------------------------------------------------------------------ */
/* Patients                                                            */
/* ------------------------------------------------------------------ */
export const usePatientsList = (q?: string, enabled = true) =>
  useListHook(['patients', q], () => api.get('/patients', { params: { search: q, pageSize: 50 } }).then((r) => r.data), { enabled });
export const usePatientDetail = (id: string) =>
  useListHook(['patient', id], () => api.get(`/patients/${id}`).then((r) => r.data), { enabled: Boolean(id) });
export const usePatientOptions = (search?: string, enabled = true) =>
  useListHook(['patient-options', search], () => api.get('/patients/options', { params: { search } }).then((r) => r.data), { enabled });

/* ------------------------------------------------------------------ */
/* Doctors / Departments / Rooms                                       */
/* ------------------------------------------------------------------ */
export const useDoctors = (q?: string, enabled = true) =>
  useListHook(['doctors', q], () => api.get('/doctors', { params: { search: q, pageSize: 100 } }).then((r) => r.data), { enabled });
export const useDoctorDetail = (id: string) =>
  useListHook(['doctor', id], () => api.get(`/doctors/${id}`).then((r) => r.data), { enabled: Boolean(id) });
export const useDepartments = (q?: string, enabled = true) =>
  useListHook(['departments', q], () => api.get('/departments', { params: { search: q, pageSize: 100 } }).then((r) => r.data), { enabled });
export const useRooms = (q?: string, enabled = true) =>
  useListHook(['rooms', q], () => api.get('/rooms', { params: { search: q, pageSize: 100 } }).then((r) => r.data), { enabled });

/* ------------------------------------------------------------------ */
/* Appointments                                                        */
/* ------------------------------------------------------------------ */
export const useAppointments = (q?: string, status?: string, page = 1, enabled = true) =>
  useListHook(
    ['appointments', q, status, page],
    () => api.get('/appointments', { params: { search: q || undefined, status: status || undefined, page, pageSize: 25 } }).then((r) => r.data),
    { enabled },
  );
export const useAppointmentDetail = (id: string) =>
  useListHook(['appointment', id], () => api.get(`/appointments/${id}`).then((r) => r.data), { enabled: Boolean(id) });
export const useTodayAppointments = (enabled = true) =>
  useListHook(['appointments-today'], () => api.get('/appointments/today', { params: { pageSize: 100 } }).then((r) => r.data), { enabled });

/* ------------------------------------------------------------------ */
/* Medical Records / Prescriptions                                     */
/* ------------------------------------------------------------------ */
export const useMedicalRecords = (patientId?: string, q?: string, enabled = true) =>
  useListHook(['medical-records', patientId, q], () => api.get('/medical-records', { params: { patientId: patientId || undefined, search: q || undefined, pageSize: 100 } }).then((r) => r.data), { enabled });
export const usePrescriptions = (patientId?: string, q?: string, page = 1, enabled = true) =>
  useListHook(['prescriptions', patientId, q, page], () => api.get('/prescriptions', { params: { patientId: patientId || undefined, search: q || undefined, page, pageSize: 25 } }).then((r) => r.data), { enabled });
export const usePatientPrescriptions = (patientId?: string, enabled = true) =>
  useListHook(['prescriptions-detail', patientId], () => api.get('/prescriptions', { params: { patientId } }).then((r) => r.data), { enabled: enabled && Boolean(patientId) });
export const usePatientRecords = (patientId?: string, enabled = true) =>
  useListHook(['medical-records-detail', patientId], () => api.get('/medical-records', { params: { patientId } }).then((r) => r.data), { enabled: enabled && Boolean(patientId) });
export const usePrescriptionDetail = (id: string) =>
  useListHook(['prescription', id], () => api.get(`/prescriptions/${id}`).then((r) => r.data), { enabled: Boolean(id) });

/* ------------------------------------------------------------------ */
/* Pharmacy                                                            */
/* ------------------------------------------------------------------ */
export const usePharmacyStats = (h?: string, enabled = true) =>
  useListHook(['pharmacy', h], () => api.get('/pharmacy/stats', { params: { hospitalId: h } }).then((r) => r.data), { enabled });
export const useMedicines = (q?: string, enabled = true) =>
  useListHook(['pharmacy-medicines', q], () => api.get('/pharmacy/medicines', { params: { search: q || undefined, pageSize: 100 } }).then((r) => r.data), { enabled });
export const useMedicineDetail = (id: string) =>
  useListHook(['medicine', id], () => api.get(`/pharmacy/medicines/${id}`).then((r) => r.data), { enabled: Boolean(id) });
export const useMedicineOptions = (search?: string, enabled = true) =>
  useListHook(['medicine-options', search], () => api.get('/pharmacy/medicines/options', { params: { search } }).then((r) => r.data), { enabled });
export const usePharmacyBatches = (q?: string, enabled = true) =>
  useListHook(['pharmacy-batches', q], () => api.get('/pharmacy/batches', { params: { search: q || undefined, pageSize: 100 } }).then((r) => r.data), { enabled });
export const usePharmacyTransactions = (q?: string, enabled = true) =>
  useListHook(['pharmacy-tx', q], () => api.get('/pharmacy/transactions', { params: { search: q || undefined, pageSize: 100 } }).then((r) => r.data), { enabled });
export const usePharmacyAlerts = (enabled = true) =>
  useListHook(['pharmacy-alerts'], () => api.get('/pharmacy/alerts').then((r) => r.data), { enabled });

/* ------------------------------------------------------------------ */
/* Laboratory                                                          */
/* ------------------------------------------------------------------ */
export const useLabTests = (q?: string, enabled = true) =>
  useListHook(['lab-tests', q], () => api.get('/laboratory/tests', { params: { search: q || undefined, pageSize: 100 } }).then((r) => r.data), { enabled });
export const useLabOrders = (q?: string, page = 1, enabled = true) =>
  useListHook(['laboratory', q, page], () => api.get('/laboratory/orders', { params: { search: q || undefined, page, pageSize: 25 } }).then((r) => r.data), { enabled });
export const useLaboratoryStats = (enabled = true) =>
  useListHook(['labs-stats'], () => api.get('/laboratory/stats').then((r) => r.data), { enabled });

/* ------------------------------------------------------------------ */
/* Billing & Payments                                                  */
/* ------------------------------------------------------------------ */
export const useInvoices = (q?: string, page = 1, enabled = true) =>
  useListHook(['invoices', q, page], () => api.get('/billing/invoices', { params: { search: q || undefined, page, pageSize: 25 } }).then((r) => r.data), { enabled });
export const useInvoiceDetail = (id: string) =>
  useListHook(['invoice', id], () => api.get(`/billing/invoices/${id}`).then((r) => r.data), { enabled: Boolean(id) });
export const useInvoiceSummary = (h?: string, enabled = true) =>
  useListHook(['invoice-summary', h], () => api.get('/billing/summary', { params: { hospitalId: h } }).then((r) => r.data), { enabled });
export const usePayments = (q?: string, page = 1, enabled = true) =>
  useListHook(['payments', q, page], () => api.get('/payments', { params: { search: q || undefined, page, pageSize: 25 } }).then((r) => r.data), { enabled });
export const usePaymentDetail = (id: string) =>
  useListHook(['payment', id], () => api.get(`/payments/${id}`).then((r) => r.data), { enabled: Boolean(id) });
export const useGatewayStatus = () =>
  useListHook(['gateway-status'], () => api.get('/payments/gateway/status').then((r) => r.data));

/* ------------------------------------------------------------------ */
/* Analytics                                                           */
/* ------------------------------------------------------------------ */
export const useAnalytics = (path: string, params?: Record<string, string | number | undefined>, enabled = true) =>
  useListHook(['analytics', path, JSON.stringify(params)], () => api.get(`/analytics/${path}`, { params }).then((r) => r.data), { enabled });

/* ------------------------------------------------------------------ */
/* Ops & Admin                                                         */
/* ------------------------------------------------------------------ */
export const useNotifications = (h?: string, enabled = true) =>
  useListHook(['notifications', h], () => api.get('/notifications', { params: { hospitalId: h, pageSize: 100 } }).then((r) => r.data), { enabled });
export const useUnreadNotificationsCount = (enabled = true) =>
  useListHook(['notifications-unread'], () => api.get('/notifications/unread-count').then((r) => r.data), { enabled });
export const useSettings = (h?: string) =>
  useListHook(['settings', h], () => api.get('/settings', { params: { hospitalId: h } }).then((r) => r.data));
export const useAuditLogs = (q?: string, enabled = true) =>
  useListHook(['audit-logs', q], () => api.get('/audit-logs', { params: { search: q || undefined, pageSize: 100 } }).then((r) => r.data), { enabled });
export const useUsers = (q?: string, h?: string, enabled = true) =>
  useListHook(['users', q, h], () => api.get('/users', { params: { search: q || undefined, hospitalId: h, pageSize: 200 } }).then((r) => r.data), { enabled });
export const useHospitals = (enabled = true) =>
  useListHook(['hospitals'], () => api.get('/settings/hospitals', { params: { pageSize: 100 } }).then((r) => r.data), { enabled });

/* ------------------------------------------------------------------ */
/* Mutations helper                                                    */
/* ------------------------------------------------------------------ */
export function mutationErrorMessage(error: any): string {
  if (Array.isArray(error?.issues)) return error.issues[0]?.message;
  return extractApiError(error, 'Something went wrong');
}
