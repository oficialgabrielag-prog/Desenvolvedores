import { Linking, Pressable, Text, type StyleProp, type TextStyle } from 'react-native';
import { router } from 'expo-router';

type Props = {
  name: string;
  userId?: string | null;
  externalUrl?: string | null;
  style?: StyleProp<TextStyle>;
};

export function ClickableName({ name, userId, externalUrl, style }: Props) {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={'Abrir perfil de ' + name}
      onPress={() => {
        if (externalUrl) {
          void Linking.openURL(externalUrl).catch(() => undefined);
        } else if (userId) {
          router.push({ pathname: '/user/[userId]', params: { userId } } as any);
        }
      }}
      disabled={!externalUrl && !userId}
      hitSlop={4}
    >
      <Text style={style}>{name}</Text>
    </Pressable>
  );
}
