import { useState } from "react";
import { ClipboardCopy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { dateLabel } from "@/features/charm/logic";

export function BookingReceptionRequest({ client, date, time, professional, services }: {
  client: string; date: string; time: string; professional: string; services: string[];
}) {
  const [preview, setPreview] = useState(false);
  const [message, setMessage] = useState("");
  const text = [
    "Solicitação de agendamento para a recepção",
    `Cliente: ${client.trim()}`,
    date ? `Data: ${dateLabel(date)}` : "",
    time ? `Horário: ${time}` : "",
    professional ? `Profissional: ${professional}` : "",
    services.length ? `Serviços: ${services.join(", ")}` : "",
    "Por favor, confira o cadastro e confirme o agendamento.",
  ].filter(Boolean).join("\n");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Pedido copiado. Envie à recepção pelo canal habitual.");
    } catch {
      setMessage("Selecione e copie o texto abaixo para enviar à recepção.");
    }
  };
  const share = async () => {
    try { await navigator.share({ title: "Pedido de agendamento", text }); }
    catch { /* The share sheet may have been dismissed. */ }
  };
  return <section className="grid gap-3 rounded-lg border border-border bg-muted/30 p-3 text-sm">
    <div>
      <strong>Cliente não encontrada?</strong>
      <p className="mt-1 text-muted-foreground">Prepare um pedido para a recepção conferir o cadastro e agendar.</p>
    </div>
    {!preview ? <Button type="button" variant="outline" onClick={() => setPreview(true)}>Preparar pedido à recepção</Button> :
      <>
        <textarea aria-label="Pedido para a recepção" readOnly value={text} rows={7}
          className="w-full min-w-0 rounded-md border border-border bg-background p-3 text-sm" />
        <div className="flex flex-wrap gap-2">
          {typeof navigator.share === "function" && <Button type="button" variant="outline" onClick={() => void share()}><Share2 /> Compartilhar</Button>}
          <Button type="button" variant="outline" onClick={() => void copy()}><ClipboardCopy /> Copiar pedido</Button>
        </div>
        {message && <p role="status" className="text-xs text-muted-foreground">{message}</p>}
      </>}
  </section>;
}
