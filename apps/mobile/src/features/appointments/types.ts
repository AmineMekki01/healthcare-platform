export type Reservation = {
  appointmentId: string;
  appointmentStart: string;
  appointmentEnd: string;
  doctorFirstName: string;
  doctorFirstNameAr: string;
  doctorLastName: string;
  doctorLastNameAr: string;
  specialty: string;
  patientFirstName: string;
  patientFirstNameAr: string;
  patientLastName: string;
  patientLastNameAr: string;
  age: number | null;
  title: string;
  notes: string | null;
  patientId: string;
  doctorId: string;
  isDoctorPatient: boolean;
  canceled: boolean;
  canceledBy: string | null;
  cancellationReason: string | null;
  cancellationTimestamp: string | null;
  reportId?: string | null;
  reportExists: boolean;
};

export type ReferralDoctor = {
  doctorId: string;
  firstName?: string | null;
  firstNameAr?: string | null;
  lastName?: string | null;
  lastNameAr?: string | null;
  specialty?: string | null;
  specialtyCode?: string | null;
};

export type CreateReservationInput = {
  appointmentStart: string;
  appointmentEnd: string;
  doctorId: string;
  patientId: string;
  title?: string;
  notes?: string;
  isDoctorPatient?: boolean;
};

export type CancelAppointmentInput = {
  appointment_id: string;
  canceled_by: 'patient' | 'doctor' | 'receptionist';
  cancellation_reason?: string;
};
