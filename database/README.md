# Banco do Charm no Supabase

## Planejamento e atendimento ao vivo

O painel ao vivo usa os registros de agenda existentes. Intervalos de retorno e autorizações de campanhas ficam nos cadastros. As conferências de recebimentos são gravadas em `management`. Para bancos antigos, aplique a migração de gestão `migrations/20261223_operations_workspace.sql` antes de usar a central. A conciliação é manual com o extrato e os links de confirmação abrem uma resposta no WhatsApp do salão configurado em Configurações.

## Operação, pacotes e vales

Os registros de pacotes, vales, benefícios e metas semanais ficam dentro de `management`, no workspace existente. Para bancos que ainda não receberam a atualização da gestão, execute a migração `migrations/20261223_operations_workspace.sql` indicada abaixo. As vendas e os usos de créditos são registrados pela gerência. O valor recebido na venda entra no financeiro; o uso do crédito na comanda não gera uma segunda entrada.

## Bônus semanais da equipe

Para a versão com a Central de gestão e os indicadores semanais, execute uma vez [20261223_operations_workspace.sql](./migrations/20261223_operations_workspace.sql) no SQL Editor. Essa migração inclui os bônus e a persistência de metas, contas e conferências da gestão. Ela substitui a migração de bônus anterior.

## Preparar o banco e o primeiro acesso

1. Abra o projeto correto no Supabase e vá para **SQL Editor**.
2. Abra [`supabase-schema.sql`](./supabase-schema.sql), copie o arquivo inteiro e execute.
3. Em seguida, abra [`user-permissions.sql`](./user-permissions.sql), copie o conteúdo inteiro e execute. Rode os scripts nesta ordem e confira se ambos terminaram sem erro.

   Para um banco já configurado, execute no SQL Editor as migrações necessárias uma vez: [isolamento por profissional](./migrations/20261215_professional_scope.sql), [perfil de recepcionista](./migrations/20261215_add_receptionist_role.sql) e [catálogo padrão de serviços](./migrations/20261215_seed_salon_services.sql), [cobrança pela recepção](./migrations/20261215_receptionist_command_checkout.sql). Execute a migração de cobrança depois de já ter configurado as permissões de usuários. A migração do catálogo apenas acrescenta serviços ausentes pelo identificador ou nome; ela não altera nem duplica serviços existentes. Se você já aplicou a versão anterior do catálogo, execute também [a correção de pintura e depilação nasal](./migrations/20261215_correct_polish_and_nasal_services.sql).
4. Em **Authentication → Providers**, habilite e-mail/senha. Em **URL Configuration**, defina **Site URL** como o endereço de produção do Charm (seu domínio Vercel ou domínio próprio) e adicione em **Redirect URLs** os endereços permitidos, incluindo o de produção com `/login` e, para desenvolvimento, `http://localhost:5173/login`. O link de convite usa o Site URL do Supabase; não depende do domínio do Lovable que a gerência estiver usando.
5. Crie o primeiro usuário em **Authentication → Users → Add user** (ou cadastre a conta pelo fluxo de convite que será usado depois). Esse primeiro usuário será a gerência inicial; ao entrar no app, ele cria o salão e importa os dados que já existirem neste navegador.
6. Configure as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` copiando `.env.example` para `.env.local`. Reinicie o servidor. A chave publicável/anon pode ficar no frontend; **nunca** use `service_role` aqui.
7. Publique a Edge Function de convite com o Supabase CLI, a partir da raiz do repositório. A configuração em `supabase/config.toml` desativa a verificação JWT do gateway **somente** para `invite-member`, para que requisições OPTIONS do navegador cheguem à função. Depois do deploy, a função continua validando o token com `auth.getUser()` e exige permissão de gerência via `prepare_salon_invitation` antes de criar o convite:

   ```sh
   supabase login
   supabase link --project-ref squfussuxrdmyyxjjhjv
   supabase functions deploy invite-member
   ```

   Ela precisa do segredo `SUPABASE_SERVICE_ROLE_KEY`, que o runtime das Edge Functions disponibiliza automaticamente. Nunca copie esse segredo para o app, `.env.local` ou GitHub.

   O Supabase Auth limita quantos e-mails ele dispara por minuto (Authentication → Rate limits → Email rate limit). Ao convidar várias pessoas em sequência, a função devolve o aviso "Muitos e-mails foram enviados em sequência", cancela o convite e permite tentar de novo cerca de um minuto depois. Para convidar em lote, aumente esse limite no painel do Supabase.

8. Entre no Charm com o primeiro usuário. A aba **Usuários e permissões** permite convidar usuários e ajustar seus acessos individualmente.

Os scripts criam `salons`, `salon_members`, `salon_workspace` e `salon_invites`, habilitam RLS e disponibilizam funções RPC seguras:

- `create_salon_workspace(payload)`: cria o salão e define o usuário autenticado como gerente.
- `my_salon_memberships()`, `get_salon_workspace(salon_id)` e `save_salon_workspace(salon_id, expected_version, payload)`: listam os salões, leem somente os dados permitidos e salvam alterações autorizadas com controle de versão.
- `list_salon_members`, `prepare_salon_invitation`, `update_salon_member` e `cancel_salon_invitation`: administram acessos somente para a gerência.

O payload segue o formato `CharmData` já validado em `src/features/charm/storage.ts`. Esta primeira etapa mantém o estado agregado em JSONB para preservar juntas as alterações de agenda, caixa, estoque e financeiro. Não é uma migração de dados antigos nem uma estrutura analítica com uma tabela por cadastro.

## Perfis e permissões

Os perfis iniciais são **Gerência**, **Supervisão**, **Recepcionista** e **Profissional**. A gerência vê o salão inteiro; supervisão começa com as áreas de operação; recepcionista pode consultar clientes e agendar para todas as profissionais, sem acesso financeiro, administrativo ou ao estoque por padrão; profissional começa com agenda, serviços e visão geral. A conta profissional precisa estar vinculada ao cadastro correspondente em **Usuários e permissões**. A visão geral e a agenda mostram somente os agendamentos desse cadastro; o banco também limita os dados e preserva os agendamentos das demais profissionais ao salvar. Na aba **Usuários e permissões**, a gerência pode ativar/desativar acessos individuais por área.

As políticas usam `auth.uid()` e não permitem que visitantes anônimos leiam ou alterem os dados. Não habilite políticas públicas para contornar o login e nunca coloque a chave `service_role` no navegador. A leitura para perfis sem acesso a clientes/equipe mascara dados pessoais e financeiros que não são necessários para a agenda.

O estado atual fica em um documento JSON versionado para manter agenda, comanda, caixa e estoque consistentes. A camada de sincronização filtra as coleções e, para perfil profissional, restringe os agendamentos ao profissional vinculado.

## Dados existentes e validação

O primeiro salão recebe os dados locais do navegador que iniciou a configuração. Os dados locais de outros computadores não são combinados automaticamente; faça um backup e importe-o antes de criar o salão, se esses dados precisarem ser preservados. Não foi executado SQL no seu projeto Supabase por aqui: aplique os dois scripts no SQL Editor e configure URL/chave antes do primeiro acesso.
