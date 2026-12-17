# MEDLINK Angola

Aplicativo Android com Expo, React Native e TypeScript. Backend separado em Supabase.

## Base criada
- Expo Router e navegação nativa por separadores.
- Boas-vindas, registo, login, início, serviços, consultas e perfil.
- Cliente Supabase configurado por variáveis de ambiente públicas.
- Migração inicial de perfil com Row Level Security.
- Android applicationId: ao.medlink.app.
- EAS profile preview configurado para APK.

## Configuração
1. Instale Node.js 22.13+ e npm.
2. Execute npm install.
3. Copie .env.example para .env.
4. Defina EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY com a URL e a chave publicável do projecto MEDLINK.
5. Execute npx expo install --fix e npx expo start.

Nunca coloque service_role ou qualquer chave secreta no aplicativo.

## Supabase
Revise e aplique supabase/migrations/202612170001_medlink_initial.sql no projecto Supabase MEDLINK. A migração cria somente perfis básicos, com RLS. Não cria registos clínicos.

## APK
Depois de instalar e configurar EAS CLI e associar o projecto ao EAS, execute: eas build --platform android --profile preview

O build só deve ser iniciado após configurar o ambiente e validar a aplicação.

## Segurança clínica
O MEDLINK não diagnostica, não prescreve e não substitui profissionais nem serviços de emergência. Dados clínicos exigem consentimento explícito, minimização, controlo de acesso, auditoria e validação clínica e jurídica antes de produção.
