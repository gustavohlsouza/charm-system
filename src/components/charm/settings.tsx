import { type FormEvent } from "react";
import { Save, RotateCcw, ShieldCheck, Sprout } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useCharm } from "@/features/charm/store";
import { PageHeading, Field } from "./shared";
export function SettingsPage() {
  const { data, update, confirm, reset, ready } = useCharm();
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
          <h2 className="text-base font-medium">Seus dados, neste navegador</h2>
        </div>
        <p className="max-w-lg text-xs leading-7 text-muted-foreground">
          Esta versão utiliza dados fictícios. Suas alterações ficam salvas somente neste navegador,
          neste dispositivo. Limpar o armazenamento do navegador remove essas informações. Não há
          login nem compartilhamento de dados entre dispositivos.
        </p>
      </section>
      <section className="settings-section">
        <h2 className="text-base font-medium">Recomeçar a demonstração</h2>
        <p className="mb-5 mt-2 text-xs leading-relaxed text-muted-foreground">
          Restaure os cadastros e agendamentos de exemplo. Suas alterações locais serão apagadas.
        </p>
        <Button
          variant="outline"
          onClick={() =>
            confirm({
              title: "Restaurar dados de demonstração?",
              description:
                "Todos os seus cadastros, agendamentos, lançamentos e configurações locais serão substituídos pelos exemplos originais. Esta ação não pode ser desfeita.",
              action: "Restaurar demonstração",
              destructive: true,
              onConfirm: reset,
            })
          }
        >
          <RotateCcw />
          Restaurar dados de demonstração
        </Button>
      </section>
    </>
  );
}
