export type HiringDoctorInfo = {
  doctorId: string;
  firstName?: string;
  lastName?: string;
  specialtyCode?: string;
  specialty?: string;
  profilePictureUrl?: string;
  cityName?: string;
  stateName?: string;
  countryName?: string;
};

export type ReceptionistDismissalInfo = {
  doctor?: HiringDoctorInfo;
  dismissedAt?: string | null;
  reason?: string | null;
  dismissedBy?: string | null;
};

export type ReceptionistAssignmentStatus = {
  assignedDoctor?: HiringDoctorInfo;
  lastDismissal?: ReceptionistDismissalInfo;
};

export type ReceptionistHiringProposal = {
  proposalId: string;
  doctorId: string;
  receptionistId: string;
  status: string;
  initialMessage?: string | null;
  createdAt?: string;
  updatedAt?: string;
  doctor?: HiringDoctorInfo;
};

export type PatientSearchResult = {
  patientId: string;
  patientCode?: string;
  firstName: string;
  firstNameAr?: string;
  lastName: string;
  lastNameAr?: string;
  email: string;
  phoneNumber?: string | null;
  age?: number | null;
  sex?: string | null;
  profilePictureUrl?: string | null;
  lastAppointmentDate?: string | null;
  totalAppointments: number;
  completedAppointments: number;
  canceledAppointments: number;
  hasActiveAppointments: boolean;
};

export type PatientDetailedInfo = {
  patientId: string;
  patientCode?: string;
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber?: string | null;
  age?: number | null;
  sex?: string | null;
  birthDate?: string | null;
  streetAddress?: string | null;
  cityName?: string | null;
  stateName?: string | null;
  zipCode?: string | null;
  countryName?: string | null;
  bio?: string | null;
  location?: string | null;
  profilePictureUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type PatientAppointmentDetail = {
  appointmentId: string;
  doctorId: string;
  receptionistId: string;
  patientId: string;
  appointmentStart: string;
  appointmentEnd: string;
  appointmentType: string;
  status: string;
  doctorFirstName?: string;
  doctorLastName?: string;
  doctorSpecialty?: string;
  canceled?: boolean;
  canceledBy?: string | null;
  cancellationReason?: string | null;
  cancellationTimestamp?: string | null;
  createdByType?: string;
  createdAt?: string;
  notes?: string | null;
};

export type AppointmentStats = {
  totalAppointments: number;
  todayAppointments: number;
  upcomingAppointments: number;
  completedAppointments: number;
  canceledAppointments: number;
  noShowAppointments: number;
};

export type PatientStats = {
  totalPatients: number;
  newPatientsToday: number;
  newPatientsWeek: number;
  newPatientsMonth: number;
  activePatients: number;
  inactivePatients: number;
};

export type AppointmentConflict = {
  appointmentId: string;
  appointmentStart: string;
  appointmentEnd: string;
  appointmentType?: string;
  patientFirstName?: string;
  patientLastName?: string;
  patientEmail?: string;
};

export type CreatePatientInput = {
  username: string;
  firstName: string;
  lastName: string;
  email: string;
  password: string;
  phoneNumber: string;
  age: number;
  sex: string;
  birthDate: string;
  streetAddress?: string;
  cityName: string;
  stateName: string;
  zipCode?: string;
  countryName: string;
  bio?: string;
  location?: string;
  profilePictureUrl?: string;
};

export type CreateAppointmentInput = {
  patientId?: string;
  patientCode?: string;
  doctorId: string;
  appointmentStart: string;
  appointmentEnd: string;
  appointmentType: string;
  title: string;
  notes?: string;
};
