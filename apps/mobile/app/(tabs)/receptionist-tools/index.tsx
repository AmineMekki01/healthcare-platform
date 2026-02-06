import React from 'react';

import { useAuth } from '@/shared/auth';

import JobOffersScreen from '@/features/receptionist/screens/JobOffersScreen';
import ReceptionistDashboardScreen from '@/features/receptionist/screens/ReceptionistDashboardScreen';

export default function ReceptionistToolsIndex() {
  const { user } = useAuth();
  const isReceptionist = user?.userType === 'receptionist';
  const isAssigned = Boolean(user?.assignedDoctorId);

  if (isReceptionist && isAssigned) {
    return <ReceptionistDashboardScreen />;
  }

  return <JobOffersScreen />;
}
