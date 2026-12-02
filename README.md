# Charm — gestão com cuidado

Sistema navegável de gestão para salão de beleza, em português do Brasil. Primeira versão com dados fictícios e persistência somente no navegador, sem login, banco remoto, pagamentos ou integrações.

## Executar localmente

Requisitos: Node.js 22+ e Bun (ou npm).

```sh
bun install
bun run dev
```

O Vite informa o endereço local. Para verificar as regras de negócio:

```sh
bun run test
```

## Telas

- Visão geral: indicadores calculados, próximos atendimentos, calendário e atalhos.
- Agenda: dia, semana e mês; filtros; criação e edição; validação de conflitos; confirmação, conclusão e cancelamento.
- Clientes: busca, cadastro, edição, perfil, histórico e total gasto.
- Equipe: profissionais, especialidades, comissão, cores e ativação sem perder histórico.
- Serviços: categorias, duração, preço, cores, busca e ativação.
- Financeiro: entradas, despesas, categorias personalizáveis, período, forma de pagamento e comissões estimadas.
- Relatórios: resultados por período, serviços, profissionais e clientes frequentes.
- Configurações: identidade do salão e restauração confirmada da demonstração.

## Armazenamento e limites

Os dados são gravados sob `charm-data-v1` em `localStorage`. Não são compartilhados entre navegadores ou dispositivos. Limpar o armazenamento remove as alterações. Os contatos usam informações fictícias e e-mails `example.com`. A demonstração é criada em relação à data local do navegador.

Concluir um atendimento oferece registrar sua entrada. O identificador do atendimento impede entradas duplicadas. As comissões são calculadas sobre atendimentos concluídos e não viram despesas automaticamente. Alterar um cadastro não modifica os valores e durações já registrados em atendimentos anteriores.

## Estrutura e evolução

- `src/routes`: páginas TanStack Start e metadados exclusivos.
- `src/components/charm`: telas, formulários, navegação e controles reutilizáveis.
- `src/features/charm/types.ts`: contratos de dados.
- `src/features/charm/logic.ts`: regras puras testadas.
- `src/features/charm/demo.ts`: exemplos determinísticos.
- `src/features/charm/storage.ts`: interface `DataRepository` e adaptador local validado.
- `src/features/charm/store.tsx`: estado compartilhado e operações.
- `src/styles.css`: tokens semânticos OKLCH e estilos responsivos.

Para conectar um backend futuramente, substitua o adaptador local por um repositório remoto e adapte as operações do provedor para chamadas assíncronas. Mantenha a validação de conflitos e a idempotência dos lançamentos também no servidor. A versão atual não implementa esse backend.

## GitHub e publicação

Conecte o repositório nas configurações do projeto Lovable, em GitHub. O código pode ser executado fora do Lovable.

### Vercel

1. Importe o repositório no painel da Vercel.
2. Selecione **Other** como framework, com instalação `bun install`.
3. Configure a variável de build `NITRO_PRESET=vercel`.
4. Use `bun run build` como comando de build; não configure uma pasta estática de saída. O Nitro gera o formato de deploy `.vercel/output` para a Vercel.
5. Publique e confira `/`, `/agenda`, `/clientes`, `/equipe`, `/servicos`, `/financeiro`, `/relatorios` e `/configuracoes`, incluindo recarregar as páginas diretamente.

O projeto usa React, TypeScript, Vite, Tailwind CSS v4 e TanStack Start. A configuração integrada do Nitro suporta o destino Vercel sem alterar o destino padrão do Lovable. Não foi feito deploy em uma conta Vercel nesta entrega; a publicação depende da conexão do seu repositório nessa conta. Não são necessárias credenciais de serviços no aplicativo.
