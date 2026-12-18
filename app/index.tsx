import { useEffect, useState } from 'react';
import { Image, Text, View } from 'react-native';
import { Redirect } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';

export default function Index() {
  const [path, setPath] = useState<string | null>(null);
  const [splashReady, setSplashReady] = useState(false);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => { if (active) setSplashReady(true); }, 1300);
    if (!supabase) {
      setPath('/(auth)/welcome');
    } else {
      supabase.auth.getSession().then(({ data }) => {
        if (active) setPath(data.session ? '/(tabs)' : '/(auth)/welcome');
      });
      const { data } = supabase.auth.onAuthStateChange((_event, session) => {
        if (active) setPath(session ? '/(tabs)' : '/(auth)/welcome');
      });
      return () => { active = false; clearTimeout(timer); data.subscription.unsubscribe(); };
    }
    return () => { active = false; clearTimeout(timer); };
  }, []);

  if (path && splashReady) return <Redirect href={path as any} />;
  return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFFFFF' }}>
    <Image source={require('../assets/medlink-icon.png')} style={{ width: 124, height: 124, borderRadius: 28 }} resizeMode="contain"/>
    <Text style={{ fontSize: 27, fontWeight: '900', letterSpacing: 2, color: theme.colors.navy, marginTop: 16 }}>MEDLINK</Text>
    <Text style={{ fontSize: 13, fontWeight: '800', letterSpacing: 1, color: theme.colors.blue, marginTop: 5 }}>from KONECTA</Text>
  </View>;
}
