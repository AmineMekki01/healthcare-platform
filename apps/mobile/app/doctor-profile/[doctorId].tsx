import { Redirect, useLocalSearchParams } from 'expo-router';

export default function DoctorProfileRouteRedirect() {
  const { doctorId } = useLocalSearchParams<{ doctorId?: string }>();

  return <Redirect href={{ pathname: '/(tabs)/doctor-profile/[doctorId]', params: { doctorId: String(doctorId || '') } }} />;
}
