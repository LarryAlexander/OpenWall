import { useId, useLayoutEffect, useState } from "react";

interface FieldError {
  field: string;
  message: string;
}

export function useFieldValidation() {
  const id = useId();
  const errorId = `${id}-validation-error`;
  const [error, setError] = useState<FieldError | null>(null);

  useLayoutEffect(() => {
    if (!error || typeof document === "undefined") return;
    document.getElementById(`${id}-${error.field}`)?.focus();
  }, [error, id]);

  return {
    error,
    errorId,
    inputProps(field: string) {
      const invalid = error?.field === field;
      return {
        id: `${id}-${field}`,
        "aria-invalid": invalid || undefined,
        "aria-describedby": invalid ? errorId : undefined,
      };
    },
    showError(field: string, message: string) {
      setError({ field, message });
    },
    clearError(field?: string) {
      setError((current) => (field && current?.field !== field ? current : null));
    },
  };
}
