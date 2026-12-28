<picture><source media="(max-width: 999px)" srcset=".github/readme/portada-movil.svg"><img src=".github/readme/portada.svg" width="100%" alt="Facturas. Las compras de una constructora, de la orden al pago: qué se pidió, qué llegó y cuánto cobran, con cada papel al lado de sus datos. Hecho con JavaScript, IndexedDB, Supabase, Claude API y Playwright. En la imagen, se toca una factura en la lista y se abre su papel junto a los datos que la app sacó de él."></picture>

En una obra, las facturas llegan en papel, en fotos por WhatsApp y como factura electrónica. Alguien tiene que ordenarlas por proyecto, comprobar el NCF y el RNC, juntarles el conduce y la orden de compra firmada, y presentar cada pago con su relación. Esta app hace ese recorrido de punta a punta desde el teléfono de quien compra, y le da a la oficina y al dueño la misma información sin pedirla por mensaje.

Este repositorio es el código. El recorrido por la app, pantalla por pantalla, está en **[Facturas-showcase](https://github.com/AngelixVrobles/Facturas-showcase)**, y cada función, explicada, en el **[manual de uso](docs/manual.md)**.

## Lo que hace

- **Factura electrónica (e-CF):** lee el QR de la DGII —e-NCF, RNC del emisor y del comprador, fecha y monto— e importa el XML con el ITBIS, sin IA y sin costo. Cada factura enlaza a la verificación oficial de la DGII.
- **Facturas de papel:** con una clave de la API de Claude, lee proveedor, RNC, NCF, ITBIS, total, obra y orden de compra, y detecta los artículos tachados.
- **Validaciones fiscales:** factura de consumo que no sirve para crédito fiscal, NCF vencido o incompleto, dígito verificador del RNC, factura a nombre de otro RNC, posibles repetidas y notas de crédito.
- **Órdenes de compra** en el formato de la empresa, con un QR: cuando llega la foto de la orden firmada, la app la reconoce y la adjunta sola.
- **Orden, conduce y factura:** avisa si una factura cobra más de lo que suman sus conduces o si llegó más material del que pidió la orden.
- **Pagos:** PDF para presentar —portada, totales por proyecto y por proveedor, firmas, y cada factura con sus conduces y su orden firmada— y un Excel detallado con varias hojas y filtros.
- **Nómina de la obra:** sale del pase de lista, con los trabajos aparte y la foto de la visita, los avances de cada maestro contra lo acordado y los pagos fijos. El dueño la aprueba, cada persona firma en la pantalla al cobrar, el efectivo se cuadra y, al cerrarla, ya no se puede cambiar.
- **La obra completa:** presupuesto contra lo gastado, traslados de materiales entre obras con su hoja firmada y las cuentas entre obras, pase de lista quincenal de los obreros e informe quincenal para el jefe.
- **Equipo (opcional):** nube con Supabase que sincroniza el teléfono, la computadora y el teléfono del dueño, que aprueba los pagos y la nómina desde el suyo.
- **Seguridad y respaldo:** PIN por aparato, historial de cada factura, papelera de 30 días, respaldo `.zip` y respaldos automáticos en la nube.

## Cómo está hecha

No necesita servidor ni cuenta: se instala como app y guarda todo en el aparato. La nube es opcional.

| Capa | Decisión |
|---|---|
| App | HTML y JavaScript sin framework ni paso de build: lo que está en el repositorio es lo que corre |
| Datos | IndexedDB en el aparato; respaldo `.zip` con todos los archivos |
| Nube (opcional) | Supabase: Postgres y Storage privados, registro cerrado; solo entran los usuarios que crea la empresa ([`nube/supabase.sql`](nube/supabase.sql)) |
| DGII | Módulo propio para NCF y e-NCF, RNC (dígito verificador módulo 11), QR y XML de la e-CF ([`js/rd.js`](js/rd.js)) |
| Documentos | PDF con pdf-lib, lectura de PDF con PDF.js, y Excel y `.zip` generados en el navegador |
| IA (opcional) | API de Claude llamada desde el aparato con la clave del usuario; la clave no sale del aparato ni va en los respaldos |
| Sin internet | Service worker; cada aparato se actualiza solo, sin pasar por la App Store |

## Pruebas

37 suites con Playwright que usan la app como lo haría una persona —agregar facturas, conduces, órdenes, pagos, el pase de lista, la nómina— y revisan el resultado, incluido el contenido de los PDF y los Excel. Usan solo datos inventados y no necesitan internet ni claves.

```bash
node pruebas/correr.js
```

Requisitos y detalle en [`pruebas/README.md`](pruebas/README.md).

## Licencia

© 2026 AngelixVrobles. **Uso gratuito**: cualquiera puede instalarla y usarla sin pagar; no se permite venderla ni copiar, modificar o publicar el código sin permiso por escrito. Texto completo en [`LICENSE`](LICENSE).

[Angelix Vásquez R.](https://github.com/AngelixVrobles), desarrollador full-stack en República Dominicana.
