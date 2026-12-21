# Charm para Android

## Estrutura

O aplicativo usa React, Vite e Capacitor 8. O site continua usando seu build TanStack Start. O build Android usa `vite.android.config.ts` e a entrada `android-web/`, reaproveitando as rotas, componentes e regras do site. Os arquivos são incluídos no APK e as chamadas existentes ao Supabase continuam sendo feitas pela rede.

O identificador proposto é `br.com.avorax.agendacharm` e o nome exibido é Charm. O projeto nativo fica em `android/` e o build web Android em `dist/`. Confirme o identificador antes de distribuir o aplicativo.

## Preparação no Windows

Instale Node.js compatível com o Vite do projeto, Android Studio e o SDK Android 36 com Build Tools 36. Configure o JDK usado pelo Gradle. O projeto gerado usa Java 21. Abra o terminal na raiz deste repositório.

```powershell
npm install
npm run build
npm run build:android
npx cap sync android
npx cap open android
```

Para compilar e sincronizar em um comando, use `npm run android:sync`. O build web e o Android usam entradas diferentes. Executar apenas `npm run build` não prepara os arquivos locais do aplicativo.

O aplicativo precisa das mesmas variáveis públicas do Supabase utilizadas pelo site, disponíveis durante o build Vite. Consulte a configuração existente em `database/README.md`. Não inclua chaves privadas no projeto ou no aplicativo.

## APK de teste

Depois de sincronizar, execute

```powershell
Set-Location android
.\gradlew.bat assembleDebug
```

O arquivo é criado em `android/app/build/outputs/apk/debug/app-debug.apk`. Transfira-o ao celular e abra-o para instalar, permitindo a instalação pelo aplicativo de arquivos quando o Android solicitar. Use apenas dispositivos de teste autorizados.

Para uma versão de distribuição, abra o projeto no Android Studio e use **Build > Generate Signed Bundle / APK**. É necessária uma identidade de assinatura válida, que deve ser administrada separadamente do código. Não foi gerada uma versão release assinada nesta etapa.

## Atualizações

Atualize o código, execute `npm run android:sync` e compile novamente. Para instalar uma atualização sobre uma instalação existente, mantenha o mesmo identificador e uma assinatura compatível e incremente a versão Android conforme necessário.

## Câmera e galeria

O plugin Camera está instalado e sincronizado. O helper `src/native/media.ts` oferece seleção por câmera ou galeria e retorna um Blob. O componente que usar esse helper deve tratar cancelamento e erros e encaminhar o arquivo à integração de armazenamento apropriada. Não foi identificada uma operação existente de envio de fotos de clientes para conectar ao helper. A interface de cadastro ainda não oferece upload nativo.

O Android e o plugin apresentam os fluxos nativos de seleção. Valide câmera, galeria, cancelamento e permissões em um aparelho real antes de disponibilizar o recurso.

## Notificações

O aplicativo possui uma central local com avisos de novos agendamentos, alterações, cancelamentos, finalizações e lembretes. Com o aplicativo ativo, a agenda é atualizada periodicamente e ao voltar para a tela. A central filtra os avisos por perfil e salva as preferências e o histórico no dispositivo. Sons, volume, vibração e alertas locais podem ser configurados pelo sino no topo.

Ao ativar os alertas locais, lembretes dos agendamentos já conhecidos são programados para 15 minutos antes. O Android pode ajustar o horário de entrega. Novos eventos de outros dispositivos exigem que o aplicativo esteja ativo para serem detectados. O histórico é local e não é compartilhado entre aparelhos.

O plugin Push Notifications e o helper `src/native/push.ts` estão preparados para registrar o dispositivo e receber o evento de abertura. A função recebe callbacks para envio do token ao backend e navegação. Ela ainda não é chamada pela interface.

Para ativar, registre o aplicativo Android no projeto Firebase com o identificador definido em `capacitor.config.ts`, obtenha o `google-services.json` correspondente e coloque-o em `android/app/`. A compilação aplica o plugin Google Services quando o arquivo existe. Configure também o serviço de envio e o registro de tokens por usuário no backend, e conecte os callbacks ao fluxo do aplicativo. Solicite autorização no momento apropriado e teste em dispositivo real. Sem essa configuração não há envio push funcional.

## Consulta sem conexão

O armazenamento local existente conserva a última cópia carregada. Com a sessão já aberta, o aplicativo informa a perda de conexão e bloqueia alterações enquanto o dispositivo está offline. Ao voltar a conexão, tenta recarregar os dados do salão. Não há fila persistente de alterações nem garantia de abertura offline após encerrar o aplicativo. A detecção de rede do navegador pode indicar conexão mesmo sem acesso ao servidor.

Para testar, entre com internet, abra a agenda e os clientes, desligue a rede e confirme o aviso e o bloqueio de alterações. Religue a rede e verifique a atualização. Operações financeiras e alterações concorrentes devem continuar sendo realizadas com conexão.

## Interface e validação

O aplicativo reutiliza a interface responsiva do site. Foram adicionados ajustes de área segura, rolagem de diálogos e retorno do Android. Teste teclado, navegação, agenda e comandas em telas pequenas e com rotação antes de distribuir.

Execute `npm test` para a suíte existente. Na verificação inicial, dois testes falharam por expectativas anteriores sobre catálogo vazio e horários de trabalho. A checagem TypeScript também relatou erros existentes no importador de clientes e no editor. Esses problemas precisam ser resolvidos separadamente.

O teste completo em dispositivo, o envio de fotos, o push e a abertura offline após reiniciar permanecem pendentes. Nenhum deploy ou envio ao GitHub é realizado por estes comandos.
