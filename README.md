# MEDLINK Angola

Aplicativo Android nativo com Expo Router, React Native e TypeScript. Backend separado em Supabase.

## Funcionalidades disponíveis
- Boas-vindas, registo, login e sessão persistente.
- Página inicial e acesso rápido.
- Directório de unidades de saúde, apresentando apenas unidades activas e verificadas.
- Directório de profissionais, apresentando apenas perfis verificados.
- Consultas: neste momento, ecrã informativo; agendamento real ainda não está implementado.
- Perfil básico e encerramento de sessão.
- MEDLINK AI: interface experimental nativa, com autenticação Supabase e gateway Edge Function.

## Configuração
1. Instale Node.js 22.13+ e npm.
2. Execute \`npm ci\` (ou \`npm install\` se ainda não existir lockfile).
3. Copie \`.env.example\` para \`.env\`.
4. Defina \`EXPO_PUBLIC_SUPABASE_URL\` e \`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY\`.
5. Execute \`npx expo start\`.

Nunca coloque \`service_role\`, tokens privados ou segredos em variáveis \`EXPO_PUBLIC_*\`.

## MEDLINK AI — estado experimental
O aplicativo chama a Edge Function autenticada \`medlink-ai-gateway\`. A função valida a sessão do utilizador e encaminha pedidos para o servidor MEDLINK Brain, usando apenas segredos guardados no ambiente Supabase: \`MEDLINK_BRAIN_URL\` e \`MEDLINK_BRAIN_API_KEY\`.

Sem esses segredos, sem servidor acessível ou sem checkpoint válido, o chat apresenta o estado offline e não inventa respostas. O motor actual é um protótipo de continuação de texto, não um chatbot instruído. Não tem validação clínica e não deve ser usado para diagnóstico, prescrição ou decisões de saúde.

As mensagens permanecem apenas na memória do ecrã e não são gravadas no Supabase. Não introduza dados pessoais ou clínicos identificáveis.

## Supabase
As migrações existentes criam perfis e directórios controlados por RLS. O gateway do chat não cria tabelas nem grava conversas. A função exige JWT válido e não usa a chave service_role.

## APK
O perfil EAS \`preview\` produz APK Android para instalação interna. Android applicationId: \`ao.medlink.app\`.

## Segurança clínica
O MEDLINK não diagnostica, não prescreve e não substitui profissionais nem serviços de emergência. Dados clínicos exigem consentimento explícito, minimização, controlo de acesso, auditoria e validação clínica e jurídica antes de produção.
