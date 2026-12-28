# Notificações do Charm

O aplicativo Android programa lembretes locais 15 minutos antes dos atendimentos sincronizados. Eles permanecem no dispositivo quando o app é fechado. O Android pode atrasar lembretes conforme suas regras de economia de bateria.

Os avisos remotos usam Firebase Cloud Messaging e a função `charm-notify` do Supabase. O site e o aplicativo solicitam o envio após salvar uma alteração. O recebimento remoto exige internet, permissão de notificações no Android e ativação dos alertas no aplicativo.

## Ativação do envio remoto

1. No projeto Firebase correspondente ao `google-services.json` do aplicativo, obtenha a conta de serviço para envio de mensagens.
2. No painel do Supabase, em Edge Functions → Secrets, configure `FIREBASE_SERVICE_ACCOUNT_JSON` com o JSON dessa conta de serviço. Guarde o arquivo apenas no ambiente de execução.
3. Publique `supabase/functions/charm-notify/index.ts` no projeto Supabase utilizado pelo salão. Com a CLI vinculada ao projeto, execute `supabase functions deploy charm-notify`.
4. Instale o APK atualizado, entre no app e ative os alertas no celular pelo sino de notificações. Teste criando um agendamento pelo site com outra conta ou dispositivo.

O arquivo `google-services.json` é a configuração do aplicativo Android e precisa estar em `android/app/` para compilar o APK. Ele não substitui a conta de serviço usada pelo servidor.

## Sincronização

Com conexão, o Charm acompanha alterações em tempo real e faz uma consulta de contingência a cada oito segundos enquanto a tela está ativa. Ao retornar ao app ou recuperar a conexão, ele atualiza os dados. Sem conexão, os dados já carregados ficam disponíveis para consulta e os lembretes já programados permanecem ativos. Alterações exigem conexão.

O envio remoto é solicitado pelo dispositivo que salvou a alteração. Se ele fechar ou perder a conexão imediatamente após salvar, o aviso remoto pode não ser enviado. Uma fila persistente no servidor seria necessária para garantir novas tentativas independentes do dispositivo.
