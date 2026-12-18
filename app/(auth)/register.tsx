import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { router } from 'expo-router';
import { supabase, isSupabaseConfigured } from '@/lib/supabase';
import { theme } from '@/constants/theme';

type RegisterField = {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  autoCapitalize?: TextInputProps['autoCapitalize'];
  secureTextEntry?: boolean;
  keyboardType?: TextInputProps['keyboardType'];
};

export default function Register() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!name.trim() || !email.trim() || password.length < 8) {
      Alert.alert('Verifique os dados', 'Informe nome, email e palavra-passe com pelo menos 8 caracteres.');
      return;
    }
    if (!supabase || !isSupabaseConfigured) {
      Alert.alert('Configuração pendente', 'Configure as variáveis públicas do Supabase no .env.');
      return;
    }

    setBusy(true);
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim(), phone: phone.trim() } },
    });
    setBusy(false);

    if (error) {
      Alert.alert('Não foi possível criar a conta', error.message);
      return;
    }
    if (data.session) router.replace('/(tabs)');
    else Alert.alert('Confirme o email', 'Enviámos um link de confirmação. Depois, entre na sua conta.');
  }

  const fields: RegisterField[] = [
    { label: 'Nome completo', value: name, onChange: setName, placeholder: 'O seu nome', autoCapitalize: 'words' },
    { label: 'Email', value: email, onChange: setEmail, placeholder: 'nome@email.com', autoCapitalize: 'none', keyboardType: 'email-address' },
    { label: 'Telefone (opcional)', value: phone, onChange: setPhone, placeholder: '+244 9XX XXX XXX', keyboardType: 'phone-pad' },
    { label: 'Palavra-passe', value: password, onChange: setPassword, placeholder: 'Mínimo de 8 caracteres', secureTextEntry: true },
  ];

  return (
    <View style={s.page}>
      <Text style={s.brand}>MEDLINK</Text>
      <Text style={s.title}>Criar conta</Text>
      <Text style={s.sub}>Comece a organizar os seus cuidados de saúde.</Text>
      {fields.map(field => (
        <View key={field.label}>
          <Text style={s.label}>{field.label}</Text>
          <TextInput
            style={s.input}
            value={field.value}
            onChangeText={field.onChange}
            placeholder={field.placeholder}
            autoCapitalize={field.autoCapitalize ?? 'sentences'}
            secureTextEntry={field.secureTextEntry ?? false}
            keyboardType={field.keyboardType ?? 'default'}
          />
        </View>
      ))}
      <Pressable style={s.button} onPress={submit} disabled={busy}>
        <Text style={s.buttonText}>{busy ? 'A criar conta…' : 'Criar conta'}</Text>
      </Pressable>
      <Text style={s.bottom} onPress={() => router.replace('/(auth)/login')}>
        Já tem conta? <Text style={s.link}>Entrar</Text>
      </Text>
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: theme.colors.background, padding: 23, paddingTop: 38 },
  brand: { fontSize: 19, fontWeight: '900', letterSpacing: 2, color: theme.colors.blue },
  title: { fontSize: 28, fontWeight: '900', color: theme.colors.navy, marginTop: 25 },
  sub: { color: theme.colors.muted, marginTop: 6, marginBottom: 10, fontSize: 13 },
  label: { color: theme.colors.text, fontWeight: '800', fontSize: 12, marginBottom: 6, marginTop: 11 },
  input: { backgroundColor: 'white', borderWidth: 1, borderColor: theme.colors.border, borderRadius: 13, padding: 13, color: theme.colors.text },
  button: { backgroundColor: theme.colors.blue, borderRadius: 14, padding: 16, alignItems: 'center', marginTop: 22 },
  buttonText: { color: 'white', fontWeight: '900' },
  bottom: { color: theme.colors.muted, textAlign: 'center', marginTop: 17 },
  link: { color: theme.colors.blue, fontWeight: '900' },
});
