import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Pressable, Text, View } from 'react-native';
import { registerGlobals } from '@livekit/react-native';
import { Stack, router, useNavigationContainerRef, usePathname, useRootNavigationState } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { supabase } from '@/lib/supabase';
import { theme } from '@/constants/theme';
import { registerPushDevice } from '@/lib/push';
import PermissionOnboarding from '@/components/PermissionOnboarding';

registerGlobals();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

const NOTIFICATION_ROUTES = new Set([
  '/(tabs)/appointments',
  '/(tabs)/notifications',
  '/(tabs)/people',
  '/(tabs)/feed',
  '/(tabs)/emergency-settings',
  '/(tabs)/ai',
  '/(tabs)/services',
  '/(tabs)/profile',
  '/(tabs)/health-passport',
  '/(tabs)/provider-appointments',
  '/(tabs)/admin',
  '/(tabs)/plans',
]);

function getNotificationRoute(data: Record<string, unknown> | undefined): string | null {
  const target = data?.url;
  if (typeof target === 'string' && NOTIFICATION_ROUTES.has(target)) return target;
  if (data?.type === 'appointment_status' || data?.type === 'appointment_created' || data?.type === 'appointment_confirmed' || data?.type === 'appointment_rejected') return '/(tabs)/appointments';
  if (data?.type === 'friend_request' || data?.type === 'friend_response') return '/(tabs)/people';
  if (data?.type === 'health_record' || data?.type === 'health_passport') return '/(tabs)/health-passport';
  if (data?.type === 'provider_appointment') return '/(tabs)/provider-appointments';
  if (data?.type === 'professional_verified' || data?.type === 'facility_verified') return '/(tabs)/profile';
  if (data?.type === 'test') return '/(tabs)/emergency-settings';
  if (data?.type === 'subscription_status') return '/(tabs)/plans';
  if (data?.type === 'payment_pending') return '/(tabs)/admin';
  return null;
}

export function ErrorBoundary({ error, retry }: { error: Error; retry: () => void }) {
  console.error('[MEDLINK route render error]', { message: error.message, stack: error.stack });
  return <SafeAreaProvider><View style={{flex:1,backgroundColor:theme.colors.background,justifyContent:'center',padding:24,gap:12}}>
    <Text style={{fontSize:20,fontWeight:'900',color:theme.colors.navy}}>Não foi possível abrir este ecrã</Text>
    <Text style={{fontSize:12,color:theme.colors.muted}}>{error.message}</Text>
    <Pressable onPress={retry} style={{backgroundColor:theme.colors.blue,padding:14,borderRadius:12,alignItems:'center'}}><Text style={{color:'white',fontWeight:'900'}}>Tentar novamente</Text></Pressable>
    <Pressable onPress={()=>router.replace('/(tabs)/profile' as never)} style={{padding:12,alignItems:'center'}}><Text style={{color:theme.colors.blue,fontWeight:'800'}}>Voltar ao meu perfil</Text></Pressable>
  </View></SafeAreaProvider>;
}

export default function RootLayout() {
  const [permissionOnboardingUser, setPermissionOnboardingUser] = useState<string | null>(null);
  const navigationState = useRootNavigationState();
  const pathname = usePathname();
  const navigationRef = useNavigationContainerRef();

  useEffect(() => {
    console.info('[MEDLINK navigation] route changed', { pathname });
  }, [pathname]);

  useEffect(() => {
    const unsubscribe = navigationRef.addListener('state', event => {
      console.info('[MEDLINK navigation] onStateChange', { pathname, state: event.data.state });
    });
    return unsubscribe;
  }, [navigationRef, pathname]);

  useEffect(() => {
    const originalWarn = console.warn.bind(console);
    console.warn = (...args: Parameters<typeof console.warn>) => {
      const message = args.map(value => String(value)).join(' ');
      if (message.includes('was not handled by any navigator') || message.includes('not handled')) {
        console.error('[MEDLINK navigation] action not handled', ...args);
      }
      originalWarn(...args);
    };
    return () => { console.warn = originalWarn; };
  }, []);

  useEffect(() => {
    const errorUtils = (globalThis as any).ErrorUtils;
    if (!errorUtils?.getGlobalHandler || !errorUtils?.setGlobalHandler) return;
    const previous = errorUtils.getGlobalHandler();
    const handler = (error: Error, isFatal?: boolean) => {
      console.error('[MEDLINK JS fatal error]', { message: error?.message, stack: error?.stack, isFatal: !!isFatal });
      previous?.(error, isFatal);
    };
    errorUtils.setGlobalHandler(handler);
    return () => errorUtils.setGlobalHandler(previous);
  }, []);

  useEffect(() => {
    if (!supabase) return;

    let mounted = true;
    const syncSession = (userId?: string) => {
      if (!mounted) return;
      if (!userId) {
        setPermissionOnboardingUser(null);
        return;
      }
      void registerPushDevice(userId);
      void AsyncStorage.getItem(`medlink-permission-onboarding:${userId}`).then(seen => {
        if (mounted && seen !== 'done') setPermissionOnboardingUser(userId);
      }).catch(error => console.warn('[MEDLINK permissions] onboarding state unavailable', error));
    };

    supabase.auth.getSession().then(({ data }) => {
      syncSession(data.session?.user.id);
    });

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      Promise.resolve().then(() => syncSession(session?.user.id));
    });

    return () => {
      mounted = false;
      authListener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    // Wait until Expo Router has mounted its navigation tree. This is important
    // when the app is opened from a push notification while it was terminated.
    if (!navigationState?.key) return;

    const openNotification = (data: Record<string, unknown> | undefined) => {
      if ((data?.type === 'chat_message' || data?.type === 'incoming_call') && typeof data.conversation_id === 'string') {
        const mode = data.mode === 'video' ? 'video' : 'voice';
        if (data.type === 'incoming_call') {
          router.push({ pathname: '/call/[conversationId]', params: { conversationId: data.conversation_id, mode, incoming: 'true' } } as never);
          return;
        }
        router.push({ pathname: '/chat/[conversationId]', params: { conversationId: data.conversation_id } } as never);
        return;
      }
      if (data?.type === 'feed_comment') { router.replace('/(tabs)/feed' as never); return; }
      const target = getNotificationRoute(data);
      if (target) router.replace(target as never);
    };

    const responseListener = Notifications.addNotificationResponseReceivedListener(response => {
      openNotification(response.notification.request.content.data as Record<string, unknown> | undefined);
    });

    const lastResponse = Notifications.getLastNotificationResponse();
    if (lastResponse) {
      openNotification(lastResponse.notification.request.content.data as Record<string, unknown> | undefined);
      void Notifications.clearLastNotificationResponseAsync();
    }

    return () => responseListener.remove();
  }, [navigationState?.key]);

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.background } }} />
      {permissionOnboardingUser && (
        <PermissionOnboarding
          userId={permissionOnboardingUser}
          onClose={() => {
            const userId = permissionOnboardingUser;
            setPermissionOnboardingUser(null);
            void AsyncStorage.setItem(`medlink-permission-onboarding:${userId}`, 'done');
          }}
        />
      )}
    </SafeAreaProvider>
  );
}
