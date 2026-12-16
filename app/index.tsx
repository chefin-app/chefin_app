import { Redirect } from 'expo-router';

export default function Index() {
  //console.log("Supabase URL:", process.env.EXPO_PUBLIC_SUPABASE_URL)
  //console.log("Supabase Key:", process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.slice(0, 6) + "...")

  const initialRoute = process.env.EXPO_PUBLIC_START_ROUTE || '/(user)/(tabs)/home';

  return <Redirect href={initialRoute} />;
}
