# Banco do Charm no Supabase

## Criar as estruturas

1. Abra o projeto correto no Supabase e vá para **SQL Editor**.
2. Abra [`supabase-schema.sql`](./supabase-schema.sql), copie o arquivo inteiro e execute como uma única consulta.
3. Confira se o editor terminou sem erro. As tabelas ficam no schema `public`.

O script cria `salons`, `salon_members` e `salon_workspace`, habilita RLS, bloqueia acesso anônimo e disponibiliza duas funções RPC:

- `create_salon_workspace(payload)`: cria o salão e define o usuário autenticado como proprietário.
- `save_salon_workspace(salon_id, expected_version, payload)`: salva o estado Charm inteiro de forma atômica e rejeita gravações feitas sobre uma versão desatualizada.

O payload segue o formato `CharmData` já validado em `src/features/charm/storage.ts`. Esta primeira etapa mantém o estado agregado em JSONB para preservar juntas as alterações de agenda, caixa, estoque e financeiro. Não é uma migração de dados antigos nem uma estrutura analítica com uma tabela por cadastro.

## Segurança e estado atual do aplicativo

As políticas usam `auth.uid()` e não permitem que visitantes anônimos leiam ou alterem os dados. Por isso, **não habilite políticas públicas para fazer o app funcionar sem login** e nunca coloque a chave `service_role` no navegador.

O aplicativo ainda usa `localRepository` no navegador. O script prepara a camada de dados, mas a tela de login, a seleção/criação do salão e o adaptador Supabase ainda precisam ser implementados antes que as alterações do aplicativo sejam sincronizadas com o banco. Até lá, o Charm continua operando localmente e os dados do navegador não são enviados ao Supabase.

O campo `role` já reserva `owner`, `admin`, `reception`, `professional` e `finance`. Como todo o estado do salão fica em um único documento JSON, esta versão do esquema dá acesso ao documento inteiro a cada membro autenticado. Mantenha somente o proprietário como membro até implementarmos permissões por função e por área. Não convide a equipe para este workspace ainda.

## Próxima etapa para conectar

Depois de executar o SQL, será preciso implementar autenticação Supabase, buscar os salões em que `auth.uid()` é membro, oferecer criação do primeiro salão usando os dados locais atuais e persistir as alterações via RPC com `version`. A chave pública do projeto pode ser configurada como variável de ambiente do frontend; a chave `service_role` nunca deve ser compartilhada ou incluída no projeto.
