# MEDLINK Angola

Aplicativo Android nativo com Expo Router, React Native e TypeScript. Backend separado em Supabase.

## Funcionalidades disponíveis
- Boas-vindas, registo, login e sessão persistente.
- Página inicial e acesso rápido.
- Directório de unidades de saúde, apresentando apenas unidades activas e verificadas.
- Directório de profissionais, apresentando apenas perfis verificados.
- Consultas: neste momento, ecrã informativo; agendamento real ainda não está implementado.
- Perfil básico e encerramento de sessão.
- MEDLINK AI: interface experimental nativa com verificação do servidor e pedido de continuação de texto.

## Configuração
1. Instale Node.js 22.13+ e npm.
2. Execute `npm ci` (ou `npm install` se ainda não existir lockfile).
3. Copie `.env.example` para `.env`.
4. Defina `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
5. Para o laboratório de IA, defina `EXPO_PUBLIC_MEDLINK_AI_URL` com a URL HTTPS do servidor real MEDLINK Brain.
6. Execute `npx expo start`.

Nunca coloque `service_role`, tokens privados ou segredos em variáveis `EXPO_PUBLIC_*`.

## MEDLINK AI — estado experimental
O ecrã de chat chama `GET /health` e `POST /complete` do serviço de investigação. O servidor só responde se tiver um checkpoint válido carregado. Sem URL, servidor ou checkpoint, o aplicativo apresenta o estado offline e não inventa respostas.

O modelo actual é um protótipo de continuação de texto, não um chatbot instruído. Não tem validação clínica e não deve ser usado para diagnóstico, prescrição ou decisões de saúde. As mensagens permanecem apenas na memória do ecrã e não são gravadas no Supabase. Não introduza dados pessoais ou clínicos identificáveis.

## Supabase
As migrações existentes criam perfis e directórios controlados por RLS. Esta integração do chat não altera o schema, não guarda conversas e não adiciona tabelas.

## APK
O perfil EAS `preview` produz APK Android para instalação interna. Execute `eas build --platform android --profile preview` depois de configurar o projecto e o endpoint. Android applicationId: `ao.medlink.app`.

## Segurança clínica
O MEDLINK não diagnostica, não prescreve e não substitui profissionais nem serviços de emergência. Dados clínicos exigem consentimento explícito, minimização, controlo de acesso, auditoria e validação clínica e jurídica antes de produção.
