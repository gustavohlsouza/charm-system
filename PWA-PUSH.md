# Notificações push da PWA no iPhone

O Charm registra tokens de Web Push pelo Firebase e usa a Edge Function `charm-notify` já existente para enviar as mesmas notificações de agenda e comandas.

## Configuração do Firebase

No projeto Firebase `charm-6301e`:

1. O app Web `Charm PWA` já foi registrado no Firebase.
2. A chave VAPID pública já foi gerada e os dados públicos já estão no código.
3. A **Firebase Cloud Messaging API (V1)** já estava ativada. O envio do servidor usa essa API.

Não é necessário cadastrar variáveis Firebase no Lovable/Vercel: o projeto usa as configurações públicas incluídas em `src/native/firebase-config.ts`. Overrides `VITE_FIREBASE_*` podem ser usados em ambientes separados. Não coloque uma chave privada VAPID nem uma credencial de conta de serviço no código, no `.env` do cliente ou no GitHub. O servidor continua usando `FIREBASE_SERVICE_ACCOUNT_JSON` no Supabase.

Depois de atualizar as variáveis, publique novamente o site para que a configuração pública também entre na URL do service worker.

## Ativar no iPhone

1. Atualize o iPhone para iOS 16.4 ou posterior.
2. No Safari, abra o Charm, toque em **Compartilhar → Adicionar à Tela de Início** e abra o ícone instalado.
3. Entre no Charm, abra **Notificações** e toque em **Ativar push com app fechado**. Aceite a permissão do iOS.

O botão de ativação registra este iPhone na conta ativa. Cada aparelho precisa permitir as notificações individualmente. O push do iPhone funciona na PWA instalada na Tela de Início.
