// Edición HEMCO del manual del capturador: cambia los pasajes del ejemplo de Explotec
// (sin SAP) por el ejemplo de HEMCO (con SAP) y quita las notas propias de Explotec.
// Cada reemplazo debe encontrar su texto: si el manual cambia, la edición avisa.
// Uso: MANUAL_UNIDAD=HEM node tools/armar_manual.mjs

const EJEMPLO_HEMCO =
  '<div class="ejemplo"><b>Ejemplo que se usa en todo el manual (unidad HEMCO).</b> En la inspección del Scooptram #5 (Scooptram ST1030, Epiroc) se encuentran fugas de aceite en el block de implementos. El supervisor de mina aprueba registrarlo como backlog. Hay que reempacar el block; los repuestos son los del formato "Mantenimiento correctivo programado" N° 105: juego de cierres EOD 6060003007 (2), kit de retenes 6060013890 (2), juego de cierres 5541120900 (2) y kit de sellos 6060015161 (4; hay 1 en bodega). El trabajo lleva 2 mecánicos 4 horas. HEMCO usa SAP: el aviso, la OT y los códigos de los repuestos son los de SAP.</div>';

// [patrón, reemplazo]: texto exacto o expresión regular que debe aparecer una sola vez.
const REEMPLAZOS = [
  [/<div class="ejemplo"><b>Ejemplo que se usa en todo el manual \(unidad Explotec\)\..*?<\/div>/s, EJEMPLO_HEMCO],
  ['<div class="sub">Manual del capturador</div>', '<div class="sub">Manual del capturador · Edición HEMCO</div>'],
  ['(Scooptram ST1030, Boomer S1D, PowerROC T35, Furukawa HCR, etc.)', '(en HEMCO: Scooptram ST1030, Simba S7D, Boomer 282 y Boltec S)'],
  ['sistema "Perforadora", componente "Acumulador de entrada COP 1840HE"', 'sistema "Sistema hidráulico", componente "Block de implementos"'],
  ['Equipo TD22008LC elegido', 'Equipo Scooptram #5 elegido'],
  ['Sistema Perforadora y origen Operador. En Explotec no aparece el campo Aviso SAP.', 'Sistema hidráulico, origen Inspección y el campo Aviso SAP, que solo aparece en HEMCO.'],
  ['"Cambio de membrana del acumulador de entrada de la perforadora COP 1840HE por pérdida de carga", no solo "pierde carga"',
    '"Reempaque de block de implementos por fugas de aceite", no solo "fuga de aceite"'],
  ['<tr><td>Cód. interno</td><td>Código interno del repuesto en la bodega de la unidad. En HEMCO la columna se llama Código SAP.</td></tr>',
    '<tr><td>Código SAP</td><td>Código del material en SAP. Obligatorio si no hay número de parte.</td></tr>'],
  ['Tres repuestos con número de parte, cantidad, stock y descripción.', 'Los cuatro repuestos del formato 105 con número de parte, cantidad, stock y descripción.'],
  ['2 mecánicos × 3 horas = 6 HH; 1 electromecánico × 2 horas = 2 HH; total 8 HH.', '2 mecánicos × 4 horas = 8 HH.'],
  ['(por ejemplo BL-EXP-000005: BL, sigla de la unidad, EXP para Explotec, y número correlativo)', '(por ejemplo BL-HEM-000005: BL, sigla de la unidad, HEM para HEMCO, y número correlativo)'],
  [' (en Explotec, también el de Explotec a la par)', ''],
  [/<div class="nota">Si el backlog lo creó, o lo imprime, un usuario con correo <b>@explotec\.com<\/b>.*?<\/div>\n?/s, ''],
  [/<li><span class="paso">2<\/span><b>N° OT<\/b>: en Explotec.*?<\/li>/s,
    '<li><span class="paso">2</span><b>OT SAP</b>: el número de la orden de trabajo creada en SAP. En HEMCO es obligatoria; sin ella la app no deja programar.</li>'],
  ['Programar la reparación de la luz de trabajo del B1-31 (PowerROC T50): fecha, N° OT (vacío para que lo asigne la app) y si aprovecha un PM.',
    'Programar la reparación de la luz de trabajo del Simba #2 (Simba S7 D): fecha, OT SAP (número de ejemplo) y si aprovecha un PM.'],
  ['Reprogramar el B1-31: fecha nueva y motivo.', 'Reprogramar el Simba #2: fecha nueva y motivo.'],
  ['Equipo TD22008LC desplegado con su backlog.', 'Equipo Scooptram #5 desplegado con su backlog.'],
  ['Carga de HH reales del B1-27 (XQZ152): 2 mecánicos × 4,5 horas.', 'Carga de HH reales del Boomer #3 (Boomer 282): 2 mecánicos × 4,5 horas.'],
  ['Marcar ejecutado el cambio de rodillos del B1-27: fecha y comentario.', 'Marcar ejecutado el cambio de mangueras de la viga del Boomer #3: fecha y comentario.'],
  ['Backlog del B1-27 validado', 'Backlog del Boomer #3 validado'],
  [/<li><span class="paso">4<\/span><b>N° OT<\/b>: en Explotec.*?<\/li>/s,
    '<li><span class="paso">4</span><b>OT SAP</b>: el número de la orden de trabajo creada en SAP (obligatorio en HEMCO).</li>'],
  ['Programar el PM 500 h del motor diésel del B1-31 (PowerROC T50).', 'Programar el PM 500 h del motor diésel del Simba #2 (Simba S7 D).'],
  ['(PM-EXP-000001)', '(PM-HEM-000001)'],
  [/<div class="ejemplo">El número de OT es un solo correlativo.*?<\/div>/s,
    '<div class="ejemplo">En HEMCO cada orden lleva la OT que se creó en SAP; la app no numera OT en esta unidad. Lo que sí numera la app es el folio del preventivo (PM-HEM-…) y el del paquete (PQ-HEM-…).</div>'],
  ['el correctivo del B1-31 el mismo día', 'el correctivo del Simba #2 el mismo día'],
  ['Paquete del B1-31:', 'Paquete del Simba #2:'],
  ['(PQ-EXP-000001)', '(PQ-HEM-000001)'],
  ['Carátula del paquete PQ-EXP-000001.', 'Carátula del paquete PQ-HEM-000001.'],
  [/<div class="nota">En el paquete decide quien imprime: si es un usuario con correo <b>@explotec\.com<\/b>.*?<\/div>\n?/s, ''],
];

export function edicionHemco(html) {
  for (const [patron, nuevo] of REEMPLAZOS) {
    const veces = typeof patron === "string" ? html.split(patron).length - 1 : (html.match(new RegExp(patron.source, patron.flags + "g")) ?? []).length;
    if (veces !== 1) throw new Error(`Edición HEMCO: el texto «${String(patron).slice(0, 70)}» aparece ${veces} veces (se esperaba 1)`);
    html = html.replace(patron, nuevo);
  }
  // Nada del ejemplo de Explotec debe quedar en la edición de HEMCO.
  const restos = html.match(/B1-\d+|TD22008LC|PowerROC|XQZ152|BL-EXP|OT-EXP|PM-EXP|PQ-EXP|@explotec/g);
  if (restos) throw new Error(`Edición HEMCO: quedan menciones del ejemplo de Explotec: ${[...new Set(restos)].join(", ")}`);
  return html;
}
