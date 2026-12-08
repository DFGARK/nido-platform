# Decisiones pendientes

Preguntas que necesitan respuesta del propietario antes de producción. Mientras tanto se usan valores
provisionales claramente marcados como demostración.

## Información oficial del negocio (bloquea producción)

1. Dirección exacta, enlace de Google Maps y referencias de llegada.
2. Teléfono, número de WhatsApp oficial, correo y redes sociales.
3. Horario real por día y cierres festivos.
4. Precios reales: playroom (por hora, fin de semana, adultos adicionales, hermanos), menú completo,
   paquetes de cumpleaños, extras y talleres.
5. Capacidad real del playroom (niños, adultos, límite de seguridad) y del salón.
6. Políticas: edades, acompañante, calcetines, alimentos externos, cancelación, llegada tarde, anticipo de
   eventos y reembolsos. Textos legales de privacidad y términos revisados.
7. Fotos propias autorizadas (sin menores identificables) y logotipo definitivo en alta resolución.
8. Testimonios reales con autorización por escrito (hoy no se muestra ninguno inventado).

## Operación

9. ¿Pedidos QR con mesa abierta por el mesero o autoservicio con aprobación del primer pedido?
10. ¿Se aceptan propinas en caja? ¿Porcentaje sugerido?
11. Métodos de pago aceptados (efectivo, tarjeta, transferencia, otros) y si se necesita factura electrónica
    FEL (no implementada; hoy el comprobante es interno).
12. ¿Reservas web quedan pendientes hasta confirmar por WhatsApp (actual) o se confirman automáticamente?
    ¿Cuánto dura la retención (actual: 30 min)?
13. ¿Las promociones y cupones deben aplicarse automáticamente en caja y en el pedido QR? Hoy se administran
    y el cajero aplica descuentos manuales con motivo.

## Tecnología y servicios (requieren autorización; pueden generar costos)

14. Crear el proyecto Supabase de NIDO (plan, región) y quién será el propietario de la cuenta.
15. Hosting y dominio (por ejemplo Vercel + dominio propio).
16. Subida de imágenes a Supabase Storage desde la administración (hoy la galería usa recursos del proyecto).
17. Verificación en dos pasos obligatoria para propietario/administración: la opción se guarda por persona,
    pero se exigirá al conectar Supabase Auth (requiere pantalla de registro del segundo factor).
18. WhatsApp Business API para mensajes automáticos (hoy solo enlaces `wa.me`; no se afirma que se envíen).
19. Pagos en línea (pasarela) para anticipos: desactivado.
20. Registro histórico de cambios de consentimiento de marketing por cliente (hoy se guarda el estado actual
    y el consentimiento de políticas al reservar).
21. Copias de seguridad: frecuencia y responsable de la prueba de restauración.
