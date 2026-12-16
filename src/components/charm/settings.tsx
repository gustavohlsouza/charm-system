import { type FormEvent } from "react";
import { Save, RotateCcw, ShieldCheck, Sprout, Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCharm } from "@/features/charm/store";
import { PageHeading, Field } from "./shared";
import { parseCharmData } from "@/features/charm/storage";
export function SettingsPage() {
  const { data, today, update, confirm, clearWorkspace, ready } = useCharm();
  const downloadBackup = () => {
    const contents = JSON.stringify(
      { application: "Charm", version: 1, exportedAt: new Date().toISOString(), data },
      null,
      2,
    );
    const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `charm-backup-${today}.json`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success("Backup baixado.");
  };
  const importBackup = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text()) as { data?: unknown };
      const restored = parseCharmData(
        parsed && typeof parsed === "object" && "data" in parsed ? parsed.data : parsed,
      );
      confirm({
        title: "Importar backup?",
        description:
          "Os dados deste navegador serão substituídos pelo conteúdo do arquivo. Baixe um backup atual antes de continuar se quiser guardá-lo.",
        action: "Importar dados",
        destructive: true,
        onConfirm: () => update(() => restored, "Backup importado com sucesso."),
      });
    } catch {
      toast.error("Não foi possível importar. Escolha um arquivo JSON de backup do Charm válido.");
    }
    event.target.value = "";
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const get = (name: string) => String(form.get(name) ?? "").trim();
    if (!get("name")) return;
    update(
      (current) => ({
        ...current,
        salon: {
          name: get("name"),
          phone: get("phone"),
          address: get("address"),
          tagline: get("tagline"),
        },
      }),
      "Informações do salão salvas.",
    );
  };
  return (
    <>
      <PageHeading
        title="Configurações"
        subtitle="Um espaço com a sua essência, em cada detalhe."
      />
      <form
        key={`${ready}-${JSON.stringify(data.salon)}`}
        onSubmit={save}
        className="settings-section"
      >
        <div className="mb-6 flex items-center gap-3">
          <span className="stat-icon color-terracotta">
            <Sprout />
          </span>
          <div>
            <h2 className="text-base font-medium">Sobre o salão</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              A identidade do seu espaço de beleza.
            </p>
          </div>
        </div>
        <div className="form-grid">
          <Field label="Nome do salão *">
            <Input name="name" required maxLength={40} defaultValue={data.salon.name} />
          </Field>
          <Field label="Telefone">
            <Input name="phone" type="tel" defaultValue={data.salon.phone} />
          </Field>
          <Field label="Endereço" full>
            <Input name="address" defaultValue={data.salon.address} />
          </Field>
          <Field label="Frase de apresentação" full>
            <Input name="tagline" maxLength={140} defaultValue={data.salon.tagline} />
          </Field>
        </div>
        <Button type="submit" className="mt-6">
          <Save />
          Salvar alterações
        </Button>
      </form>
      <section className="settings-section">
        <div className="mb-4 flex items-center gap-3">
          <span className="stat-icon color-sage">
            <ShieldCheck />
          </span>
          <h2 className="text-base font-medium">Dados do salão</h2>
        </div>
        <p className="max-w-lg text-xs leading-7 text-muted-foreground">
          Clientes, agenda, equipe, estoque e financeiro são sincronizados com o Supabase. O login e
          as permissões da equipe são mantidos separadamente dos cadastros do salão.
        </p>
      </section>
      <section className="settings-section">
        <div className="mb-4 flex items-center gap-3">
          <span className="stat-icon color-terracotta">
            <ShieldCheck />
          </span>
          <div>
            <h2 className="text-base font-medium">Histórico de alterações</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Até 500 ações recentes, sem armazenar valores pessoais das clientes.
            </p>
          </div>
        </div>
        {data.auditLog.length ? (
          <div className="audit-list">
            {data.auditLog.slice(0, 20).map((entry) => (
              <article className="audit-entry" key={entry.id}>
                <div>
                  <strong>{entry.action}</strong>
                  <p>{entry.areas.join(" · ") || "Sem alteração de área detectada"}</p>
                </div>
                <time dateTime={entry.at}>
                  {new Date(entry.at).toLocaleString("pt-BR", {
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </time>
              </article>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">As alterações salvas aparecerão aqui.</p>
        )}
      </section>
      <section className="settings-section">
        <div className="mb-3 flex items-center gap-3">
          <span className="stat-icon color-blue">
            <ShieldCheck />
          </span>
          <div>
            <h2 className="text-base font-medium">Backup e restauração</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Exporte seus cadastros e movimentos para guardar uma cópia ou importar em outro
              dispositivo.
            </p>
          </div>
        </div>
        <div className="backup-actions">
          <Button type="button" onClick={downloadBackup}>
            <Download /> Baixar backup
          </Button>
          <label className="backup-import-button">
            <Upload /> Importar backup
            <input
              type="file"
              accept="application/json,.json"
              onChange={(event) => void importBackup(event)}
            />
          </label>
        </div>
        <p className="mt-3 text-[11px] text-muted-foreground">
          O arquivo inclui clientes, agenda, caixa, estoque, fornecedores e financeiro. Guarde o
          arquivo em local seguro.
        </p>
      </section>
      <section className="settings-section">
        <h2 className="text-base font-medium">Limpar dados do salão</h2>
        <p className="mb-5 mt-2 text-xs leading-relaxed text-muted-foreground">
          Apague clientes, agendamentos, serviços, estoque, caixa e lançamentos para começar do
          zero. Os profissionais cadastrados e suas configurações de equipe, assim como seu login e
          acesso de gerência, serão preservados.
        </p>
        <Button
          variant="outline"
          onClick={() =>
            confirm({
              title: "Apagar todos os dados do salão?",
              description:
                "Clientes, agendamentos, serviços, estoque, caixa, fornecedores, lançamentos e dados do salão serão removidos. Os profissionais cadastrados e suas configurações de equipe, assim como seu login e acesso de gerência, serão preservados. Esta ação não pode ser desfeita; baixe um backup se quiser guardar uma cópia.",
              action: "Apagar dados do salão",
              destructive: true,
              onConfirm: clearWorkspace,
            })
          }
        >
          <RotateCcw />
          Limpar dados do salão
        </Button>
      </section>
    </>
  );
}
