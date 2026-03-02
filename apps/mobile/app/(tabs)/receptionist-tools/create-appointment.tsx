import { Redirect } from 'expo-router';

export default function ReceptionistCreateAppointmentRedirect() {
  return <Redirect href="/(tabs)/appointments" />;
}
