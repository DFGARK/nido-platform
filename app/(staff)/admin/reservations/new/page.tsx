import { StaffBookingForm } from "@/components/staff/reservations/StaffBookingForm";
import { PageHeader } from "@/components/staff/ui";
import { staffBookingTypes } from "@/features/admin/reservations";
import { dbContext, requireStaff } from "@/lib/auth/session";
import { localDay } from "@/lib/dates";

export const metadata = { title: "Nueva reserva" };

export default async function NewReservationPage() {
  const s = await requireStaff("reservations.manage", "/admin/reservations/new");
  const types = await staffBookingTypes(dbContext(s), s.staff.business_id);
  return (
    <>
      <PageHeader back={{ href: "/admin/reservations", label: "Reservaciones" }} title="Nueva reserva"
        subtitle="Para reservas por teléfono, WhatsApp o en recepción. Se aplican las mismas reglas de cupo que en la web." />
      <StaffBookingForm types={types} today={localDay()} />
    </>
  );
}
