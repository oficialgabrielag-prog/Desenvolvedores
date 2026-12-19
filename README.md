# MEDLINK Angola

Aplicativo Android nativo com Expo Router, React Native e TypeScript. Backend e dados operacionais em Supabase; agente conversacional de voz e texto em LiveKit.

## Funcionalidades
- Registo, autenticação e sessão persistente.
- Directório de unidades de saúde e profissionais activos e verificados.
- Feed de Saúde com publicações, comentários e conversas privadas de apoio.
- MEDLINK Brain com agente LiveKit, voz e texto, contexto de perfil público e consulta à biblioteca documental.
- Recomendações de profissionais verificados na mesma província e município do utilizador, quando a localização pública está preenchida.
- Detector de possíveis pedidos SOS no servidor, com alertas privados para profissionais activos e verificados da mesma localidade.
- Pedido de apoio voluntário de 3.000 Kz antes da conversa com a IA, por Express ou Unitel Money para +244 976 848 444. A doação não é obrigatória e nunca bloqueia SOS ou orientação urgente.

## Configuração
1. Instale Node.js 22.13+ e npm.
2. Execute `npm ci` (ou `npm install` se ainda não existir lockfile).
3. Copie `.env.example` para `.env`.
4. Defina `EXPO_PUBLIC_SUPABASE_URL` e `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
5. Execute `npx expo start`.

Nunca coloque `service_role`, tokens privados ou segredos em variáveis `EXPO_PUBLIC_*`.

## MEDLINK Brain
O aplicativo obtém um token LiveKit através da Edge Function autenticada `medlink-livekit-token`. A função valida a sessão Supabase e inclui no metadata do agente apenas contexto público: nome, função pública, província, município, directório local de profissionais verificados e sinalizações SOS relevantes.

A biblioteca MEDLINK contém resumos temáticos de fontes oficiais. Fontes ainda pendentes de revisão clínica servem apenas para literacia em saúde e prevenção; não podem sustentar diagnósticos, decisões de triagem, protocolos terapêuticos ou doses. O MEDLINK não diagnostica, não prescreve e não substitui avaliação presencial.

## Detector SOS no Feed de Saúde
O detector corre no PostgreSQL quando uma publicação é criada ou editada. Regras conservadoras sinalizam linguagem compatível com possível emergência, risco de autoagressão/suicídio, perigo materno ou pediátrico. A sinalização não é diagnóstico nem confirmação de emergência.

Os eventos e correspondências ficam em tabelas privadas, sem leitura directa por utilizadores comuns. Profissionais só são notificados quando estão activos, verificados e têm município e província iguais aos do autor da publicação. A IA só recebe excertos de publicações SOS quando a sessão pertence a um profissional verificado; para os restantes utilizadores recebe apenas a contagem local. O detector não substitui moderação nem resposta de emergência.

## Privacidade e segurança
- O contexto da IA não inclui email, telefone pessoal ou passaporte de saúde.
- O contexto é derivado do utilizador autenticado através de `auth.uid()`; não aceita IDs de terceiros enviados pelo cliente.
- As tabelas privadas SOS e funções administrativas não concedem acesso a `anon` ou `authenticated`.
- Mensagens do chat não são persistidas automaticamente pelo ecrã.
- Em emergência, a orientação imediata e o acesso ao SOS não dependem de doação.

## APK
O perfil EAS `preview` produz APK Android para instalação interna. Android applicationId: `ao.medlink.app`.

## Evolução MEDLINK 1.0.4

- MEDLINK Brain mantém o agente LiveKit de voz e texto, sem renderização nem subscrição de vídeo/avatar.
- Perfis públicos permitem carregar fotografias da galeria para o bucket público `medlink-avatars`; o utilizador só pode inserir, actualizar ou remover os seus próprios objectos.
- Nomes de autores, comentadores, membros, profissionais, participantes de conversas e autores de notificações abrem os respectivos perfis públicos.
- Links HTTP, HTTPS, `www` e domínios reconhecíveis são apresentados como links seguros no feed, comentários e mensagens.
- Tema partilhado actualizado para azul vibrante, branco e turquesa.
- O Feed reúne publicações MEDLINK com publicações KONECTA explicitamente partilhadas, públicas e aprovadas. A leitura KONECTA é feita por RPC público limitado a campos públicos e apenas a imagens; não expõe credenciais de serviço.
- A partilha KONECTA é opcional por publicação e vem desactivada por omissão. O MEDLINK não recebe publicações privadas nem pendentes de moderação.

Versão Android: `1.0.4` · `versionCode 5` · EAS profile: `preview`.
