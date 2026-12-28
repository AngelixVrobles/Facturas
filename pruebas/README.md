# Pruebas

Pruebas automáticas de la app: abren la app en un navegador (Chromium), hacen lo que haría una persona (agregar facturas, conduces, órdenes, pagos, el pase de lista…) y revisan el resultado, también dentro de los PDF y los Excel que salen.

Usan solo datos inventados. Las muestras (dos facturas en PDF y dos fotos de un conduce) las genera `muestras.py` cada vez. La lectura automática se simula: las pruebas no usan ninguna clave ni internet.

## Qué hace falta

- Node 18 o más nuevo, con Playwright y su Chromium:

  ```bash
  npm install --no-save playwright
  ```

  ```bash
  npx playwright install chromium
  ```

- Python 3 con Pillow, reportlab y openpyxl:

  ```bash
  pip install pillow reportlab openpyxl
  ```

- `pdftotext`, `pdfinfo` y `pdftoppm` (paquete *poppler-utils*) y LibreOffice (`soffice`), que usa la prueba del Excel para abrirlo y calcular sus fórmulas.

## Correrlas

Desde la carpeta de la app:

```bash
node pruebas/correr.js
```

Para correr solo algunas:

```bash
node pruebas/correr.js conduces.js abonos.js
```

Cada prueba dice `OK` o `FALLA` en cada revisión, y al final `correr.js` dice cuáles pasaron. Los archivos que salen (PDF, Excel y capturas) quedan en la carpeta temporal `facturas-pruebas` (se cambia con la variable `PRUEBAS_TMP`).

| Prueba | Qué revisa |
|---|---|
| `codigo-qr.js` | El código QR de las órdenes se dibuja bien y se puede leer. |
| `actualizacion.js` | La app se actualiza sola cuando hay versión nueva. |
| `con-y-sin-orden.js` | Las etiquetas de orden de compra, el filtro Con orden / Sin orden, el PDF del pago y el Excel. |
| `excel.js` | El Excel detallado: hojas, columnas, totales por moneda y fórmulas (abierto con LibreOffice). |
| `conduces.js` | Conduces: lectura, enlace solo a su factura, conduces esperando factura, PDF y Excel; órdenes por proyecto. |
| `notas-credito-cruce-fechas.js` | Notas de crédito que restan, avisos del cruce orden-conduce-factura, filtro por fecha y listas largas. |
| `pase-de-lista.js` | Obreros, marcas de entrada, pase sorpresa y salida, reglas de la empresa (la tardanza descuenta medio día y el sábado es día entero), resumen, Excel y PDF de la planilla. |
| `nomina.js` | Una nómina completa, con los montos que se esperan sacados a mano: los días del pase de lista, el sereno con sus días y su pago fijo, el completivo de los trabajos aparte (medio día, varios días, un precio acordado en lugar del día), los avances y la retención de los maestros, los ajustes y cada aviso de «Para revisar»; devolverla, aprobarla con firma, que lo aprobado no se mueva; las fotos de antes y después desde el pase de lista; los cobros con firma, en la hoja, por transferencia y «No cobró»; el efectivo, el cierre y el candado (cambiar, borrar y restaurar un respaldo); el PDF, el Excel; lo que queda para la siguiente (días marcados después, trabajos anotados con la nómina ya mandada, lo que no va y lo que se deshace); el aviso si cambia lo acordado con un maestro; lo gastado de la obra, la papelera y la computadora. |
| `andamios.js` | Los días en los andamios, que los paga el socio: «And» en el pase de lista (todo el día, medio día, quitarlo, el que no vino), fuera de los días y del pago; quién estuvo y qué días en el resumen, el PDF, el Excel y la planilla en blanco; en la nómina, cuánto fue y quién lo paga, para que lo sepa quien manda el dinero: al lado del total sin sumarse, al aprobar, en el PDF y el Excel, y nunca en los cobros ni en el efectivo; que no se deje pagar el mismo día aquí, los avisos (algo que habla de andamios y suma, un monto sin nadie marcado, uno que llega de otro teléfono después de aprobada), el día marcado después de aprobada (se descuenta en la siguiente) y lo que cambió; que no se pierda al cambiar las fechas de la quincena, y que quepa en el teléfono y la computadora. |
| `nomina-nube.js` | La nómina con dos teléfonos y la nube: el dueño la ve en «Para hacer», la devuelve y la aprueba desde el suyo; los dos cobran sin señal y se junta todo; deshacer, cerrar en uno mientras el otro la cambia, la misma quincena empezada en los dos, una cerrada que en la nube aparece cambiada o borrada, y un monto cambiado por debajo después de aprobada (avisa y no deja pagar). |
| `recepcion-traslados.js` | Que lo que salió de una obra sea lo que llegó: anotar lo que llegó, faltantes y lo que se cobra, fotos al salir y al llegar, aclarar o corregir la diferencia, «Para hacer», la hoja con la columna «Recibido», el Excel y el aviso si la misma persona entrega y recibe. |
| `varias-ordenes.js` | Una factura con varias órdenes de compra: agregarlas, lo estimado con todas juntas, la orden que ya tiene su factura, quitar la principal, enlazar desde la orden, la lectura con varias órdenes, el Excel, las órdenes sin factura por proveedor y el mensaje para pedir las facturas. |
| `informe-quincenal.js` | El informe quincenal para el jefe: las fechas solas (desde el día después del último informe hasta hoy), la vista previa, el PDF con membrete (resumen, lo que requiere atención, por obra, por proveedor, lo pendiente, el detalle, los pagos y las firmas), el Excel con sus seis hojas y el aviso en «Para hacer» a los 14 días. |
| `conduces-y-ordenes.js` | Conduces enlazados a su orden de compra: solos (la única orden abierta del proveedor o la que el conduce menciona), a mano desde el conduce (con lo que pidió la orden) o desde la orden, la orden con lo que ya llegó y el aviso si llegó más de lo pedido, la factura que toma la orden de sus conduces, la pestaña «Con conduce» (esas órdenes no cuentan como facturas que faltan), el mensaje para pedir facturas y la vista de teléfono y computadora. |
| `fechas-de-la-quincena.js` | Ordenar las quincenas del pase de lista desde el día en que empezó una (cada 14 días): una planilla corta del 8 al 14 pasa a ser del 1 al 14, las marcas se quedan en su fecha, lo mismo en las otras obras con la casilla, una quincena empezada sin querer se aprovecha, «Deshacer» y las fechas que no se dejan. |
| `foto-y-video-obreros.js` | Foto y video de cada obrero (con una cámara de prueba del navegador): la foto con la cámara de adelante, el video diciendo su nombre que se para solo a los 8 segundos, la cámara que se apaga, la que tarda en abrir mientras la ficha se actualiza o se pasa a otra persona, la cámara del teléfono cuando la app no tiene permiso, «Subir de la galería» (video hecho con ffmpeg, foto vertical, un .MOV sin tipo y uno demasiado pesado), «Compartir el video», «Siguiente sin foto o video» y las caras en el pase de lista, la lista de obreros y la tabla de la computadora. |
| `precio-de-conduces.js` | Conduces sin precio: solo los que esperan factura, el precio del m³ de los iguales (todo su dinero entre todos sus metros), a cada uno por sus metros (también con 2 viajes o la cantidad escrita), el que no dice los metros, «No lleva» y «mostrar» por proveedor, «Deshacer» y que quepa en el teléfono. |
| `viajes-y-conduces.js` | Transporte de material: una orden de 10 m³ lleva 2 conduces de 5 m³ y una de 5 m³, uno; con todos queda «Completa» y «Falta la factura». Con varias órdenes abiertas, cada conduce va a la de su material que todavía espera; un conduce de más no se enlaza solo; a medias y de más; enlazar desde la orden con los que tienen que ver ya marcados; al enlazar uno a mano propone el otro; la factura avisa antes de pagar; la ferretería (su conduce viene con la factura) sigue en «Sin factura»; y marcar o desmarcar un proveedor como transporte. |
| `devoluciones-y-equipos.js` | Saldo a favor por devoluciones: registrar la hoja de devolución con su foto y la lectura automática (proveedor, número, fecha, monto, factura de lo devuelto), la tarjeta en Pagos, «Para hacer», descontarlo en el pago (total neto, PDF con el descuento y la hoja anexa, Excel), quitarlo, el informe del jefe, devuelto en cheque, la papelera, una «factura» que era la hoja y la lectura que la reconoce sola. Y los equipos (andamios) aparte en Conduces, con los días en la obra y «Se devolvió el». |
| `buscar-y-proveedores.js` | Buscar facturas por lo que traen: la lectura que guarda sus renglones, los del XML de la e-CF, «varilla 3/8» (y no la de 1/2), «gama cemento», «Trae: …» en la tarjeta y el renglón marcado en la factura, los artículos de las facturas de antes que se leen solos de una en una (las del XML sin la lectura automática), en pausa no lee nada, cuántas faltan de cuántas arriba en «Para hacer» (con su barra) y en Ajustes, «listos» y el aviso cuando no falta ninguna, lo que ve un aparato sin la clave, «Pausar» y «Leerlos solos», que viene encendido y que la factura que otro aparato está leyendo no se lee dos veces. La orden que dice en qué factura vino lo que pidió y la enlaza, la pista «Puede estar en la factura NCF …» en la lista de órdenes y la orden que trae lo que pidió primero en la factura. El solicitante en las órdenes y su filtro (con los conteos), también en la tabla de la computadora. El directorio de proveedores: el RNC y el comienzo del NCF que se llenan solos en la factura (y el NCF completo escrito encima que no queda repetido), el nombre por el RNC, la devolución, la orden y su PDF, la lista con buscador, la ficha con contacto, correo y dirección, y la hoja «Artículos de las facturas» del Excel. |
| `meses-y-entregas.js` | Facturas y órdenes divididas por mes con su estado; «Para hacer» con los meses pasados sin entregar; la hoja de la entrega (qué se entrega y lo que va sin completar) y marcar también los meses anteriores; después de entregar ya no salen como pendientes sus facturas sin orden, órdenes sin factura ni órdenes por firmar (pagar sigue aparte); los meses entregados recogidos y «Ver»; la factura y la orden dicen con qué mes se entregaron; una factura que llega tarde va con el mes siguiente; no se sugieren órdenes de meses entregados; el buscador los encuentra; y «Deshacer la entrega». |
| `hora-de-las-ordenes.js` | La hora en que se hizo cada orden de compra (con la hora de República Dominicana): en la tarjeta junto a su fecha, también el día si se hizo otro día, nada si no la tiene guardada, en la orden («a las» y «a la 1»), debajo de la fecha en la tabla de la computadora (al ordenar por fecha, las del mismo día van por la hora) y en una orden nueva. |
| `contado.js` | Facturas al contado o pagadas por fuera: salen de pendientes, la reposición a quien pagó (el apartado «Por reponer», armarla con un toque y el PDF del pago), la que está en un pago, la lectura que pregunta si ya se pagó, varias de una vez en la computadora y el Excel. |
| `tachados.js` | Facturas con artículos tachados (devueltos o cambiados): la lectura los anota, el total impreso queda aparte, el total corregido a mano, rebajar el monto con un toque, «Para hacer», anotarlos a mano y la factura del cambio (sola o a mano). |
| `traslados.js` | Traslados de materiales entre obras: la hoja con materiales, precios (escritos a mano o sacados de una orden) y quiénes, el PDF para firmar, la hoja firmada, la cuenta entre obras con el traslado al revés y el pago, lo que cuesta cada obra, el Excel, la papelera y la vista de computadora. |
| `medio-dia.js` | Día entero o medio día en cada día de la planilla: lo que cuenta cada marca, el toque para ponerlo también en las otras obras, el sábado de día entero, el resumen, el Excel y el PDF con el ½. |
| `paginas-y-grapa.js` | Factura y orden engrapadas en un PDF, agregar página, «Es otra página» y separar páginas. |
| `proveedores-presupuesto.js` | Ficha de proveedores, vencimientos, banco en el pago, precio estimado y presupuesto por obra. |
| `fotos-computadora-errores.js` | Recortar y enderezar fotos, vista de computadora (menú a la izquierda, tablas que se ordenan y panel a la derecha), registro de errores y la protección de la página. |
| `abonos.js` | Abonos: balance en la factura, y el pago, el PDF y el Excel con lo que falta por pagar. |
| `conduces-apartado.js` | La pestaña Conduces, los conduces que se adjuntan solos cuando suman lo mismo que la factura, marcar varios en la factura y la dirección del panel de la nube. |
| `respaldo-papelera-nube.js` | La papelera (Deshacer, recuperar, se vacía a los 30 días), el respaldo automático en la nube y restaurarlo, el indicador de la nube, el aviso cuando Supabase la pausa y el recordatorio mensual del respaldo. |
| `pantallas.js` | En el teléfono, las 5 pestañas con «Más», «Para hacer» corto y las etiquetas secundarias; en la computadora, los filtros en una barra, la tabla a la vista y marcar varias facturas para pago, digitadora o Excel. |
| `revision-planilla.js` | En la computadora: la factura con su documento al lado (PDF y foto), el pase de lista como la planilla de papel y las facturas del pago en tabla; en el teléfono no cambia. |
| `historial-pin-aprobacion.js` | El historial de cada factura, el PIN (pedirlo, volver a pedirlo y quitarlo con la contraseña de la nube) y la aprobación de pagos por el dueño desde su teléfono, con dos aparatos y la nube de prueba. |
| `teclado-textos-espacio.js` | En la computadora: los atajos (/ busca, N agrega, flechas, Enter y Esc), que el foco vuelva a la fila y que no se pierda si la tabla se vuelve a dibujar; los textos dicen «esta computadora» o «este teléfono»; las listas de 150 con «Ver más»; cuánto ocupan los archivos en la nube y el aviso cuando se está llenando; en el teléfono, el indicador de la nube solo con el ícono. |
| `guardado.js` | Lo que se ve es siempre lo último que se guardó: dos cosas guardadas seguidas aunque los avisos lleguen en otro orden, algo que se borra enseguida y una que no se pudo guardar mientras otra sí. |
| `ventanas.js` | Las ventanas con el teclado y el lector de pantalla, en el teléfono y en la computadora: la factura, la orden nueva, el menú «Más» y el visor de la foto dicen su nombre; el foco entra al abrirlas; con Tab y Mayús+Tab no sale a lo de atrás, que queda bloqueado (el aviso con «Deshacer» sigue funcionando); al cerrarlas el foco vuelve a lo que las abrió, y en el teléfono no vuelve a la búsqueda para que no salga el teclado. |
| `digitadora.js` | Envíos a la digitadora: lo que falta por mandar, el aviso de la tarde para mandar las de hoy, la lista por día, el PDF con la fecha y la lista en papel, confirmar, «No se la mandé», deshacer y el Excel. |
