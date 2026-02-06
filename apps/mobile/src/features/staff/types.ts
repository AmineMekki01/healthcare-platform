export type ReceptionistStaff = {
  receptionistId: string;
  firstName?: string;
  firstNameAr?: string;
  lastName?: string;
  lastNameAr?: string;
  email?: string;
  phoneNumber?: string | null;
  profilePictureUrl?: string;
  location?: string;
  locationAr?: string;
  locationFr?: string;
  assignedDoctorId?: string | null;
  isActive?: boolean;
  experienceYears?: number;
};

export type ReceptionistExperience = {
  experienceId: string;
  receptionistId: string;
  organizationName: string;
  positionTitle: string;
  location?: string | null;
  startDate: string;
  endDate?: string | null;
  description?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

export type ReceptionistProfile = {
  receptionistId: string;
  username?: string;
  firstName?: string;
  firstNameAr?: string;
  lastName?: string;
  lastNameAr?: string;
  sex?: string;
  email?: string;
  phoneNumber?: string | null;
  streetAddress?: string;
  streetAddressAr?: string;
  streetAddressFr?: string;
  cityName?: string;
  cityNameAr?: string;
  cityNameFr?: string;
  stateName?: string;
  stateNameAr?: string;
  stateNameFr?: string;
  zipCode?: string;
  countryName?: string;
  countryNameAr?: string;
  countryNameFr?: string;
  location?: string;
  locationAr?: string;
  locationFr?: string;
  birthDate?: string | null;
  bio?: string;
  bioAr?: string;
  profilePictureUrl?: string | null;
  assignedDoctorId?: string | null;
  isActive?: boolean;
  emailVerified?: boolean;
  experiences?: ReceptionistExperience[];
  experienceYears?: number;
  createdAt?: string;
  updatedAt?: string;
};

export type DoctorHiringProposal = {
  proposalId: string;
  receptionistId: string;
  receptionistName?: string;
  receptionistNameAr?: string;
  status?: string;
  initialMessage?: string | null;
  createdAt?: string;
  updatedAt?: string;
  profilePictureUrl?: string | null;
};

export type EmploymentHistoryItem = {
  employmentId: string;
  receptionistId: string;
  receptionistName?: string;
  receptionistNameAr?: string;
  startedAt?: string;
  endedAt?: string | null;
  dismissedReason?: string | null;
  dismissedBy?: string | null;
  profilePictureUrl?: string | null;
};
