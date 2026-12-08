/** Spanish text for staff action error codes. */
const MSG: Record<string, string> = {
  invalid_input: "Revisa los datos marcados.",
  duplicate: "Ya existe un registro con ese nombre o identificador.",
  in_use: "No se puede eliminar porque está en uso. Puedes ocultarlo o archivarlo.",
  forbidden: "No tienes permiso para esta acción.",
  not_found: "El registro ya no existe.",
  unexpected_error: "No se pudo guardar. Intenta de nuevo.",
};
export function staffError(code?: string): string {
  return (code && MSG[code]) || MSG.unexpected_error;
}
