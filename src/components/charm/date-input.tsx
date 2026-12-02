import { useEffect, useState, type ComponentProps } from "react";
import { Input } from "@/components/ui/input";
type DateInputProps = Omit<
  ComponentProps<typeof Input>,
  "type" | "value" | "defaultValue" | "onChange"
> & {
  value?: string;
  defaultValue?: string;
  onChange?: (event: { target: { value: string } }) => void;
};
const display = (value: string) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) ? value.split("-").reverse().join("/") : value;
export function DateInput({
  value,
  defaultValue = "",
  onChange,
  name,
  min,
  max,
  ...props
}: DateInputProps) {
  const [draft, setDraft] = useState(() => display(value ?? defaultValue));
  const [iso, setIso] = useState(value ?? defaultValue);
  useEffect(() => {
    if (value !== undefined) {
      setDraft(display(value));
      setIso(value);
    }
  }, [value]);
  return (
    <>
      <Input
        {...props}
        type="text"
        inputMode="numeric"
        placeholder="dd/mm/aaaa"
        value={draft}
        onChange={(event) => {
          const text = event.target.value;
          setDraft(text);
          const candidate = /^\d{4}-\d{2}-\d{2}$/.test(text)
            ? text
            : /^\d{2}\/\d{2}\/\d{4}$/.test(text)
              ? text.split("/").reverse().join("-")
              : "";
          const date = new Date(`${candidate}T12:00:00`);
          const valid =
            candidate &&
            !Number.isNaN(date.getTime()) &&
            date.getFullYear() === Number(candidate.slice(0, 4)) &&
            date.getMonth() + 1 === Number(candidate.slice(5, 7)) &&
            date.getDate() === Number(candidate.slice(8, 10)) &&
            (!min || candidate >= String(min)) &&
            (!max || candidate <= String(max));
          event.target.setCustomValidity(
            valid || (!text && !props.required)
              ? ""
              : "Informe uma data válida no formato dd/mm/aaaa.",
          );
          if (valid || !text) {
            setIso(candidate);
            if (onChange) onChange({ target: { value: candidate } });
            if (/^\d{4}-\d{2}-\d{2}$/.test(text)) setDraft(display(text));
          }
        }}
      />
      <input type="hidden" name={name} value={iso} />
    </>
  );
}
