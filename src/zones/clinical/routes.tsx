import { lazy } from 'react';
import { Route } from 'react-router-dom';
import { RequireAuth } from '@/routes/RequireAuth';
import { Permission, Role } from '@/types/enums';
import {
  CLINIC_ROLES,
  CLINICAL_CARE_ROLES,
  CUSTOMER_ROLES,
  EXAM_ROLES,
} from '@/types/permission-groups';

const StaffCalendarPage = lazy(() =>
  import('./pages/StaffCalendarPage').then((m) => ({ default: m.StaffCalendarPage })),
);
const QueuePage = lazy(() => import('./pages/QueuePage').then((m) => ({ default: m.QueuePage })));
const CustomersPage = lazy(() =>
  import('./pages/CustomersPage').then((m) => ({ default: m.CustomersPage })),
);
const CustomerDetailPage = lazy(() =>
  import('./pages/CustomerDetailPage').then((m) => ({ default: m.CustomerDetailPage })),
);
const PatientsSearchPage = lazy(() =>
  import('./pages/PatientsSearchPage').then((m) => ({ default: m.PatientsSearchPage })),
);
const StaffPetProfilePage = lazy(() =>
  import('./pages/StaffPetProfilePage').then((m) => ({ default: m.StaffPetProfilePage })),
);
const AppointmentsListPage = lazy(() =>
  import('./pages/AppointmentsListPage').then((m) => ({ default: m.AppointmentsListPage })),
);
const AppointmentDetailPage = lazy(() =>
  import('./pages/AppointmentDetailPage').then((m) => ({ default: m.AppointmentDetailPage })),
);
const ExamEntryPage = lazy(() =>
  import('./pages/ExamEntryPage').then((m) => ({ default: m.ExamEntryPage })),
);
const LaboratoryQueuePage = lazy(() =>
  import('./pages/LaboratoryQueuePage').then((m) => ({ default: m.LaboratoryQueuePage })),
);
const StaffMessagesPage = lazy(() =>
  import('./pages/StaffMessagesPage').then((m) => ({ default: m.StaffMessagesPage })),
);
const VaccinationDuePage = lazy(() =>
  import('./pages/VaccinationDuePage').then((m) => ({ default: m.VaccinationDuePage })),
);

export function clinicalRoutes() {
  return [
    
    <Route
      key="clinical-queue"
      element={<RequireAuth allow={CLINIC_ROLES} permissions={[Permission.QUEUE_VIEW]} />}
    >
      <Route path="/staff/queue" element={<QueuePage />} />
    </Route>,

    <Route
      key="clinical-appointments"
      element={<RequireAuth allow={CLINIC_ROLES} permissions={[Permission.APPOINTMENT_VIEW]} />}
    >
      <Route path="/staff/calendar" element={<StaffCalendarPage />} />
      <Route path="/staff/appointments" element={<AppointmentsListPage />} />
      <Route path="/staff/appointments/:id" element={<AppointmentDetailPage />} />
    </Route>,

    <Route
      key="clinical-patients"
      element={<RequireAuth allow={CLINIC_ROLES} permissions={[Permission.PET_VIEW]} />}
    >
      <Route path="/staff/patients" element={<PatientsSearchPage />} />
      <Route path="/staff/patients/:id" element={<StaffPetProfilePage />} />
    </Route>,

    <Route
      key="clinical-exam"
      element={
        <RequireAuth allow={EXAM_ROLES} permissions={[Permission.MEDICAL_RECORD_CREATE]} />
      }
    >
      <Route path="/staff/appointments/:id/exam" element={<ExamEntryPage />} />
    </Route>,

    <Route
      key="clinical-care-lab"
      element={
        <RequireAuth allow={CLINICAL_CARE_ROLES} permissions={[Permission.LABORATORY_VIEW]} />
      }
    >
      <Route path="/staff/laboratory" element={<LaboratoryQueuePage />} />
    </Route>,

    <Route
      key="clinical-care-vax"
      element={
        <RequireAuth allow={CLINICAL_CARE_ROLES} permissions={[Permission.VACCINATION_VIEW]} />
      }
    >
      <Route path="/staff/vaccinations/due" element={<VaccinationDuePage />} />
    </Route>,

    // Nhắn tin/gọi điện chỉ giữa bác sĩ và chủ nuôi - lễ tân không có cuộc trò chuyện nào.
    <Route
      key="messages"
      element={
        <RequireAuth
          allow={[Role.DOCTOR]}
          forbiddenTitle="Chỉ dành cho tài khoản Bác sĩ"
          forbiddenDescription="Mục Tin nhắn chỉ dành cho tài khoản Bác sĩ để trao đổi trực tiếp với chủ nuôi."
        />
      }
    >
      <Route path="/staff/messages" element={<StaffMessagesPage />} />
      <Route path="/staff/messages/:conversationId" element={<StaffMessagesPage />} />
    </Route>,

    <Route
      key="customers"
      element={<RequireAuth allow={CUSTOMER_ROLES} permissions={[Permission.CUSTOMER_VIEW]} />}
    >
      <Route path="/staff/customers" element={<CustomersPage />} />
      <Route path="/staff/customers/:id" element={<CustomerDetailPage />} />
    </Route>,
  ];
}
