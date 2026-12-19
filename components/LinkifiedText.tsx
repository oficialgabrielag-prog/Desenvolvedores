import { useMemo } from 'react';
import { Linking, Text, type StyleProp, type TextStyle } from 'react-native';

type Props = {
  children: string;
  style?: StyleProp<TextStyle>;
  linkStyle?: StyleProp<TextStyle>;
  numberOfLines?: number;
};

const URL_PATTERN = /(https?:\/\/[^\s<>"']+|www\.[^\s<>"']+|[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}(?:\/[^\s<>"']*)?)/gi;
const TRAILING = /[.,!?;:)}\]]+$/;

export function LinkifiedText({ children, style, linkStyle, numberOfLines }: Props) {
  const parts = useMemo(() => {
    const result: Array<{ text: string; url?: string }> = [];
    let cursor = 0;
    for (const match of children.matchAll(URL_PATTERN)) {
      const raw = match[0];
      const index = match.index ?? 0;
      const trimmed = raw.replace(TRAILING, '');
      if (index > cursor) result.push({ text: children.slice(cursor, index) });
      if (trimmed) {
        const url = /^https?:\\/\\//i.test(trimmed) ? trimmed : 'https://' + trimmed;
        try {
          const parsed = new URL(url);
          if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
            result.push({ text: trimmed, url });
          } else {
            result.push({ text: trimmed });
          }
        } catch {
          result.push({ text: trimmed });
        }
      }
      if (trimmed.length < raw.length) result.push({ text: raw.slice(trimmed.length) });
      cursor = index + raw.length;
    }
    if (cursor < children.length) result.push({ text: children.slice(cursor) });
    return result.length ? result : [{ text: children }];
  }, [children]);

  return (
    <Text style={style} numberOfLines={numberOfLines}>
      {parts.map((part, index) => part.url ? (
        <Text
          key={index}
          accessibilityRole="link"
          style={[{ color: '#1769E0', textDecorationLine: 'underline' }, linkStyle]}
          onPress={() => { void Linking.openURL(part.url!).catch(() => undefined); }}
        >{part.text}</Text>
      ) : <Text key={index}>{part.text}</Text>)}
    </Text>
  );
}
