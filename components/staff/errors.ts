/** Spanish text for staff action error codes. */
const MSG: Record<string, string> = {
  invalid_input: "Revisa los datos marcados.",
  duplicate: "Ya existe un registro con ese nombre o identificador.",
  in_use: "No se puede eliminar porque está en uso. Puedes ocultarlo o archivarlo.",
  forbidden: "No tienes permiso para esta acción.",
  not_found: "El registro ya no existe.",
  unexpected_error: "No se pudo guardar. Intenta de nuevo.",
  capacity_exceeded: "No hay cupo suficiente en ese horario.",
  hard_capacity_limit: "Se superaría el límite máximo de seguridad del espacio.",
  slot_blocked: "Ese horario está bloqueado.",
  private_event: "Ese horario está reservado para un evento privado.",
  resource_in_use: "El espacio ya está ocupado en ese horario.",
  outside_opening_hours: "El horario está fuera del horario de atención.",
  date_in_past: "La fecha ya pasó.",
  too_soon: "Falta muy poco tiempo para ese horario.",
  too_far: "La fecha está demasiado lejos.",
  invalid_duration: "Duración no permitida para este tipo de reserva.",
  invalid_transition: "Ese cambio de estado no está permitido.",
  reason_required: "Escribe un motivo.",
  too_early_for_no_show: "Aún es temprano para marcar que no asistió.",
  invalid_phone: "Revisa el teléfono.",
  invalid_email: "Revisa el correo.",
  invalid_name: "Revisa el nombre.",
  invalid_party: "Revisa la cantidad de personas.",
  invalid_children: "Revisa la cantidad de niños.",
  invalid_adults: "Revisa la cantidad de adultos.",
  reservations_disabled: "Las reservaciones están desactivadas en Configuración.",
  block_owned_by_event: "Este bloqueo pertenece a un evento. Cámbialo desde el evento.",
  booking_type_inactive: "Ese tipo de reserva está inactivo.",
};
export function staffError(code?: string): string {
  return (code && MSG[code]) || MSG.unexpected_error;
}
