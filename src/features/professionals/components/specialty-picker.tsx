import { useQuery } from "@tanstack/react-query";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { queryRetry } from "@/features/auth/error-codes";
import { listSpecialtiesFn } from "../functions/specialties-fns";
import { SPECIALTIES_KEY } from "../query-keys";
import { MAX_SPECIALTIES } from "../schemas";

type Props = {
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
};

/** Mostra as ativas e, se já vinculadas, as desativadas (pra poderem ser retiradas). */
export function SpecialtyPicker({ value, onChange, disabled }: Props) {
  const { data, isPending, isError, refetch } = useQuery({
    queryKey: SPECIALTIES_KEY,
    queryFn: () => listSpecialtiesFn(),
    retry: queryRetry,
  });

  if (isPending) {
    return (
      <Skeleton role="status" aria-label="Carregando especialidades" className="h-24 w-full" />
    );
  }
  if (isError) {
    return (
      <p role="alert" className="text-sm">
        Não foi possível carregar as especialidades.{" "}
        <button type="button" className="underline underline-offset-4" onClick={() => refetch()}>
          Tentar de novo
        </button>
      </p>
    );
  }

  const options = data.filter((s) => s.active || value.includes(s.id));
  if (options.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Nenhuma especialidade cadastrada. Um administrador pode criar na tela de profissionais.
      </p>
    );
  }

  const atLimit = value.length >= MAX_SPECIALTIES;
  const toggle = (id: string, checked: boolean) =>
    onChange(checked ? [...value, id] : value.filter((v) => v !== id));

  return (
    <ul className="grid gap-x-4 sm:grid-cols-2">
      {options.map((s) => {
        const checked = value.includes(s.id);
        const inputId = `specialty-${s.id}`;
        return (
          <li key={s.id}>
            <label
              htmlFor={inputId}
              className="flex min-h-11 cursor-pointer items-center gap-3 text-sm"
            >
              <Checkbox
                id={inputId}
                checked={checked}
                disabled={disabled || (!checked && atLimit)}
                onCheckedChange={(next) => toggle(s.id, next === true)}
              />
              <span>
                {s.label}
                {!s.active && <span className="text-muted-foreground"> (desativada)</span>}
              </span>
            </label>
          </li>
        );
      })}
    </ul>
  );
}
