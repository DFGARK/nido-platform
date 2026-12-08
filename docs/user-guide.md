# Manual administrativo

Guía para el equipo de NIDO. Todas las pantallas internas están en español. En la demostración los datos
son ficticios y los cambios no afectan a nadie.

## Iniciar sesión

1. Abre `/login`.
2. Producción: correo y contraseña de la invitación recibida. Demo: elige el botón del rol (Propietario,
   Administrador, Cocina, Mesero, Caja, Recepción o Editor de contenido).
3. Cada rol entra a su pantalla: cocina a `/kitchen`, mesero a `/service`, caja a `/pos`, recepción a
   `/reception`, propietario y administración a `/admin`. El menú lateral solo muestra lo que tu rol permite.

## Menú

**Crear productos.** *Admin → Menú* → elige la categoría → *Nuevo producto*. Completa nombre en español
(el inglés es opcional; si falta, aparece "Falta inglés" y el sitio muestra el texto en español), precio,
estación de preparación, alérgenos (Contiene / Puede contener / No contiene), grupos de modificadores y
horarios de disponibilidad. *Guardar*.

**Modificar precios.** Abre el producto, cambia *Precio (Q)* y guarda. Los pedidos ya hechos conservan el
precio con que se pidieron; un cliente con el carrito abierto verá el aviso de cambio de precio antes de pedir.

**Marcar agotados.** En *Admin → Menú* usa el interruptor *Agotado* (también disponible para cocina y
meseros). El producto deja de poder pedirse al instante y se muestra como agotado en el menú público.

**Modificadores.** *Admin → Menú → Modificadores*: grupos (por ejemplo "Tipo de leche") con mínimo y máximo
de selección, y opciones con su precio adicional.

## Mesas y QR

**Crear mesas.** *Admin → Mesas* → *Agregar área* (opcional) → *Agregar mesa* con nombre y capacidad.

**Descargar QR.** En cada mesa: *PNG* o *SVG*, o *Imprimir* todas desde la vista de impresión. *Probar*
abre la página que verá el cliente. *Nuevo QR* invalida el anterior (útil si se fotografió o se dañó).

## Pedidos

- Meseros abren la mesa en `/service` (opcionalmente con código de acceso o aprobación del primer pedido).
- Los pedidos por QR y los manuales llegan a cocina (`/kitchen`) en tiempo real, separados por estación.
- Cocina cambia el estado de cada ítem; servicio marca *entregado*.
- *Admin → Pedidos* permite filtrar, ver el detalle e historial, aceptar, rechazar o cancelar con motivo.

## Reservaciones

**Confirmar.** `/reception` (hoy) o *Admin → Reservaciones* → abre la reserva → *Confirmar*. Desde ahí
también *Escribir por WhatsApp* con el mensaje ya preparado (abrir WhatsApp no significa que se envió).
Las reservas web quedan *pendientes* y retienen el cupo durante el tiempo configurado.

**Crear por teléfono o WhatsApp.** *Admin → Reservaciones → Nueva*: elige origen, horario libre y datos.

**Reprogramar.** En la reserva: fecha, hora, duración y número de niños/adultos → *Guardar cambio*. El
sistema verifica cupo antes de aceptar.

**Bloquear horarios.** *Admin → Reservaciones → Bloqueos* → espacio (o todo el negocio), desde/hasta,
tipo, efecto (*cerrar* o *Solo reducir cupo*) y motivo → *Crear bloqueo*.

## Recepción: visitantes

En `/reception`: *Registrar llegada* de una reserva, *Ingreso sin reservación* para visitas presenciales
(verifica cupo), tiempo transcurrido de cada niño, extender tiempo, *Salida* y *No asistió*. El panel
*Playroom ahora* muestra la ocupación actual.

## Cumpleaños y eventos

*Admin → Eventos*: solicitudes recibidas desde el cotizador público. En cada solicitud:
revisa y ajusta la cotización, envía *WhatsApp con cotización*, registra pagos (*Anticipo*, saldo o
*Reembolso* con nota), agrega tareas con responsable y avanza el estado. Al *confirmar*, el sistema revisa
conflictos con reservaciones y otros eventos y bloquea el espacio; *Cancelar evento* (con motivo) lo libera.
*Paquetes* y *Talleres* se administran en las pestañas del mismo módulo.

## Pagos y caja

En `/pos`: *Abrir caja* con el fondo inicial → elige la mesa o crea una venta de mostrador → *Cobrar* con uno
o varios métodos (efectivo, tarjeta, transferencia) y propina si está activa. Se permiten pagos parciales.
*Anular* y devoluciones requieren permiso y motivo. *Cerrar caja*: cuenta el efectivo; si hay diferencia
debes explicarla y el propietario recibe una notificación. El comprobante es interno y no es factura.

## Inventario

*Admin → Inventario*: insumos con unidad, mínimo y costo; movimientos (compra, ajuste, merma, devolución)
con motivo; recetas por producto para descontar insumos automáticamente al preparar pedidos.

## Reportes

*Admin → Reportes*: elige el rango de fechas. Ventas, ticket promedio, métodos de pago, productos más
vendidos, horas pico, reservaciones y eventos. *Exportar CSV* (ventas, pagos, reservaciones) requiere el
permiso de exportación; los archivos no incluyen datos de contacto de clientes.

## Personal

*Admin → Personal* (propietario): *Invitar persona* con correo y roles (requiere Supabase conectado; en la
demo está desactivado). Edita roles, nombre visible o desactiva a alguien. En *Roles y permisos* puedes
crear un *Nuevo rol* personalizado. Nadie puede cambiar sus propios roles.

## Contenido del sitio

*Admin → Contenido*: cada sección del sitio tiene borrador y versión publicada. *Editar borrador* →
*Guardar borrador* → revisa → *Publicar*. Puedes restaurar revisiones anteriores. También: preguntas
frecuentes, testimonios (solo se publican con autorización registrada), galería (sin fotos de menores
identificables), avisos/banners con fechas y mensajes de contacto recibidos.

## Configuración

*Admin → Configuración* (propietario): datos y contacto del negocio (WhatsApp, dirección, redes), políticas
del playroom, horario semanal y cierres especiales, capacidad y tarifas, reglas de pedidos y módulos
opcionales (talleres, caja, propinas, inventario, etc.). Cada cambio queda en la auditoría.

## Auditoría y notificaciones

*Admin → Auditoría* muestra quién cambió qué y cuándo (no se puede editar ni borrar). *Notificaciones*
reúne avisos de reservas nuevas, eventos, diferencias de caja y mesas abiertas por QR.
