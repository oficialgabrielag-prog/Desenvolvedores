import { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Redirect } from 'expo-router';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
export default function Index() { const [path, setPath] = useState<string | null>(null); useEffect(() => { let active = true; if (!supabase) { setPath('/(auth)/welcome'); return; } supabase.auth.getSession().then(({ data }) => { if (active) setPath(data.session ? '/(tabs)' : '/(auth)/welcome'); }); const { data } = supabase.auth.onAuthStateChange((_event, session) => { if (active) setPath(session ? '/(tabs)' : '/(auth)/welcome'); }); return () => { active = false; data.subscription.unsubscribe(); }; }, []); return path ? <Redirect href={path as any} /> : <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: theme.colors.background }}><ActivityIndicator color={theme.colors.blue} size="large" /></View>; }
