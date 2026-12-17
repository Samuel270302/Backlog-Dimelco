// Capturas para el manual del capturador (docs/manual). Recorre la app real con la
// semilla de prueba como «Planeador Explotec» (Explotec, sin SAP) y guarda cada pantalla.
// Uso: tests/e2e.sh manual_capturador.mjs   y luego   node tools/armar_manual.mjs
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdirSync, readFileSync, rmSync } from "node:fs";
import { extname, join } from "node:path";
import { iniciarServidorRest } from "./servidor_rest.mjs";
import { token } from "./utilidades.mjs";

const require = createRequire(import.meta.url);
let playwright;
try {
  playwright = require("playwright");
} catch {
  playwright = require("/opt/node-tools/node_modules/playwright/index.js");
}
const { chromium } = playwright;

// Ejemplo por unidad: Explotec (sin SAP, por defecto) o HEMCO (con SAP). La edición de
// HEMCO usa SEMILLA=semilla_manual_hemco.sql MANUAL_UNIDAD=HEM y guarda en docs/manual/img-hemco.
const EJEMPLOS = {
  EXP: {
    img: "img",
    correo: "planeador.explotec@grupodimelco.com",
    equipo: "TD22008LC · PowerROC T35",
    marca: "Epiroc",
    reporta: "Operador turno B",
    otroSistema: "Sistema de supresión de incendios",
    sistema: "Perforadora",
    origen: "Operador",
    descripcion: "Cambio de membrana del acumulador de entrada de la perforadora COP 1840HE por pérdida de carga",
    componente: "Acumulador de entrada COP 1840HE",
    repuestos: [
      ["3115 2472 00", "1", "", "Membrana del acumulador de entrada"],
      ["3115 2901 00", "1", "1", "Soporte de membrana"],
      ["3115 9153 90", "1", "", "Juego de juntas tóricas COP 1840HE"],
    ],
    obsItem: 2,
    hh: [["Mecánico", "2", "3"], ["Electromecánico", "1", "2"]],
    fotoArchivo: ["acumulador-cop1840.png", "Acumulador de entrada<br>COP 1840HE"],
    fotoPegada: "Vista general<br>TD22008LC",
    justificacion: "La perforadora pierde carga en el acumulador de entrada; baja la penetración y, si sigue operando, se dañan las juntas y el pistón.",
    comentario: ["Se solicitó la membrana y el juego de juntas a bodega", "membrana y el juego"],
    logosExplotec: 2,
    otProgramar: "",
    tarjetaKanban: "Cambio de membrana",
    porEquipo: "TD22008LC",
    comentarioEjecutar: "Se cambiaron 3 rodillos inferiores y se probó el desplazamiento",
    unidad: "Explotec",
    pmEquipo: "B1-31 · PowerROC T50",
    pmCod: "B1-31",
    pmOt: "",
    sigla: "EXP",
  },
  HEM: {
    img: "img-hemco",
    correo: "planeador.martha@grupodimelco.com",
    equipo: "Scooptram #5 · Scooptram ST1030",
    marca: "EPIROC",
    reporta: "Operador turno B",
    otroSistema: "Cámara de retroceso",
    sistema: "Sistema hidráulico",
    origen: "Inspección",
    descripcion: "Reempaque de block de implementos por fugas de aceite",
    componente: "Block de implementos",
    // Números de parte del formato 105 de HEMCO (Scooptram ST1030).
    repuestos: [
      ["6060003007", "2", "", "Juego de cierres EOD"],
      ["6060013890", "2", "", "Kit de retenes (dirección)"],
      ["5541120900", "2", "", "Juego de cierres"],
      ["6060015161", "4", "1", "Kit de sellos"],
    ],
    obsItem: 4,
    hh: [["Mecánico", "2", "4"]],
    fotoArchivo: ["block-implementos.png", "Block de implementos<br>Scooptram #5"],
    fotoPegada: "Vista general<br>Scooptram #5",
    justificacion: "Fugas de aceite en el block de implementos; si sigue operando se pierde aceite hidráulico y se arriesga el daño de las bombas.",
    comentario: ["Se solicitaron los kits de sellos a bodega", "kits de sellos"],
    logosExplotec: 0,
    otProgramar: "4500431", // OT SAP de ejemplo
    tarjetaKanban: "Reempaque de block",
    porEquipo: "Scooptram #5",
    comentarioEjecutar: "Se cambiaron las mangueras de la viga y se probó el avance",
    unidad: "HEMCO",
    pmEquipo: "Simba #2 · Simba S7 D",
    pmCod: "Simba #2",
    pmOt: "4500433", // OT SAP de ejemplo
    sigla: "HEM",
  },
};
const UNIDAD = process.env.MANUAL_UNIDAD ?? "EXP";
const EJ = EJEMPLOS[UNIDAD];
if (!EJ) throw new Error(`MANUAL_UNIDAD desconocida: ${UNIDAD}`);

const RAIZ = new URL("..", import.meta.url).pathname;
const IMG = join(RAIZ, "docs", "manual", EJ.img);
rmSync(IMG, { recursive: true, force: true });
mkdirSync(IMG, { recursive: true });
const PUERTO_APP = 5189;
const PUERTO_REST = 5190;

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png" };
const estatico = createServer((req, res) => {
  let ruta = req.url.split("?")[0];
  if (ruta === "/") ruta = "/index.html";
  const archivo = join(RAIZ, "dist", ruta);
  if (!existsSync(archivo)) return res.writeHead(404).end();
  res.writeHead(200, { "content-type": MIME[extname(archivo)] ?? "application/octet-stream" });
  res.end(readFileSync(archivo));
});
await new Promise((r) => estatico.listen(PUERTO_APP, r));
const rest = await iniciarServidorRest({
  conexion: { host: process.env.PGHOST, port: Number(process.env.PGPORT), user: "postgres", database: "postgres" },
  puerto: PUERTO_REST,
});
const base = `http://localhost:${PUERTO_APP}/`;
const CAP = { id: "00000000-0000-0000-0000-00000000000f", email: EJ.correo };

const navegador = await chromium.launch();
let n = 0;

async function contexto({ conSesion = true, ancho = 1366, alto = 860, movil = false } = {}) {
  const ctx = await navegador.newContext({
    viewport: { width: ancho, height: alto },
    deviceScaleFactor: 2,
    locale: "es-NI",
    timezoneId: "America/Managua",
    ...(movil ? { isMobile: true, hasTouch: true } : {}),
  });
  const sesion = {
    access_token: token(CAP),
    refresh_token: "prueba",
    token_type: "bearer",
    expires_at: Math.floor(Date.now() / 1000) + 86400,
    expires_in: 86400,
    user: { id: CAP.id, email: CAP.email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
  await ctx.addInitScript(
    ([s, url, con]) => {
      localStorage.setItem("backlog.conexion", JSON.stringify({ url, anonKey: "llave-anon-de-prueba-0123456789" }));
      if (con) localStorage.setItem("sb-localhost-auth-token", JSON.stringify(s));
    },
    [sesion, `http://localhost:${PUERTO_REST}`, conSesion]
  );
  await ctx.route("**/realtime/**", (r) => r.abort());
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.log("error de página:", e.message));
  return p;
}

// Marca en rojo los elementos que explica cada paso del manual.
async function marcar(p, ...locs) {
  for (const l of locs)
    await l.evaluateAll((els) =>
      els.forEach((e) => {
        e.dataset.marcaManual = "1";
        e.style.outline = "3px solid #e00000";
        e.style.outlineOffset = "3px";
        e.style.borderRadius = e.style.borderRadius || "4px";
      })
    );
}
async function limpiar(p) {
  await p.evaluate(() =>
    document.querySelectorAll("[data-marca-manual]").forEach((e) => {
      e.style.outline = "";
      e.style.outlineOffset = "";
      delete e.dataset.marcaManual;
    })
  );
}
async function foto(p, nombre, { loc, completa = false } = {}) {
  n++;
  const archivo = join(IMG, `${String(n).padStart(2, "0")}-${nombre}.jpg`);
  await p.waitForTimeout(250);
  // Sin servidor de tiempo real en la prueba: el pie se muestra como en uso normal.
  await p.evaluate(() => {
    const pie = document.querySelector(".pie-estado");
    if (!pie) return;
    const punto = pie.querySelector(".punto-conexion");
    if (punto) punto.className = "punto-conexion en_linea";
    for (const n of pie.childNodes) if (n.nodeType === 3 && n.textContent.trim()) n.textContent = "En línea";
  });
  if (loc) await loc.screenshot({ path: archivo, type: "jpeg", quality: 82 });
  else await p.screenshot({ path: archivo, type: "jpeg", quality: 82, fullPage: completa });
  console.log(`captura ${archivo.split("/").pop()}`);
  await limpiar(p);
}
// Un select se muestra abierto (como lista) para la captura.
async function abrirLista(loc, filas = 8) {
  await loc.evaluate((s, f) => {
    const filas = Math.min(f, s.options.length + s.querySelectorAll("optgroup").length);
    s.setAttribute("size", String(filas));
    s.style.height = `${filas * 17 + 8}px`;
  }, filas);
}
async function cerrarLista(loc) {
  await loc.evaluate((s) => {
    s.removeAttribute("size");
    s.style.height = "";
  });
}
async function aviso(p, texto) {
  await p.locator(".aviso", { hasText: texto }).first().waitFor({ timeout: 8000 });
}

// Fotos de ejemplo con texto, generadas en el navegador.
async function imagenEjemplo(texto, color) {
  const p = await navegador.newPage({ viewport: { width: 640, height: 480 } });
  await p.setContent(`<body style="margin:0;display:grid;place-items:center;height:100vh;background:linear-gradient(135deg,${color},#222);font:bold 34px Segoe UI,Arial;color:#fff;text-align:center">${texto}</body>`);
  const b = await p.screenshot({ type: "png" });
  await p.close();
  return b;
}

try {
  // 1. Entrar
  const login = await contexto({ conSesion: false });
  await login.goto(base);
  await login.getByRole("button", { name: "Entrar" }).waitFor();
  await login.getByLabel("Correo").fill(EJ.correo);
  await login.getByLabel("Contraseña").fill("••••••••••");
  await marcar(login, login.locator("form, .tarjeta-login").first());
  await foto(login, "login");

  const p = await contexto();
  await p.goto(base + "#/flota");
  await p.getByRole("heading", { name: "Por equipo" }).waitFor();
  await p.waitForTimeout(600);
  await foto(p, "inicio-por-equipo");
  await marcar(p, p.locator("aside, .menu-lateral").first());
  await foto(p, "menu", { loc: p.locator("aside, .menu-lateral").first() });

  // 2. Nuevo backlog
  await p.goto(base + "#/nuevo");
  await p.getByRole("heading", { name: "Nuevo backlog" }).waitFor();
  await p.waitForTimeout(500);
  await marcar(p, p.locator(".barra-acciones .nota").last());
  await foto(p, "nuevo-vacio");

  const equipo = p.getByLabel("Equipo", { exact: true });
  await abrirLista(equipo, 9);
  await marcar(p, equipo);
  await foto(p, "nuevo-lista-equipos", { loc: p.locator(".panel-formulario").first() });
  await cerrarLista(equipo);
  await equipo.selectOption({ label: EJ.equipo });
  await p.locator(".datos-equipo", { hasText: EJ.marca }).waitFor();
  await marcar(p, p.locator(".datos-equipo"));
  await foto(p, "nuevo-equipo-elegido", { loc: p.locator(".panel-formulario").first() });

  await p.getByLabel("Reportado por").fill(EJ.reporta);
  await p.getByLabel("Aprobado por").fill("Supervisor de mina");
  await p.getByText("Urgente", { exact: true }).click();
  await p.getByLabel("Prioridad").selectOption("P2");
  await marcar(p, p.getByLabel("Reportado por"), p.getByLabel("Aprobado por"), p.locator(".opciones-radio"), p.getByLabel("Prioridad"));
  await foto(p, "nuevo-encabezado", { loc: p.locator(".panel-formulario").first() });

  const sistema = p.getByLabel("Sistema", { exact: true });
  await abrirLista(sistema, 19);
  await marcar(p, sistema);
  await foto(p, "nuevo-lista-sistemas", { loc: p.locator(".panel-formulario").first() });
  await cerrarLista(sistema);
  await sistema.selectOption({ label: "Otro" });
  await p.getByLabel("¿Cuál sistema?").fill(EJ.otroSistema);
  await marcar(p, sistema, p.getByLabel("¿Cuál sistema?"));
  await foto(p, "nuevo-sistema-otro", { loc: p.locator(".panel-formulario").first() });
  await sistema.selectOption({ label: EJ.sistema });
  await p.getByLabel("Origen").selectOption(EJ.origen);
  const avisoSap = p.getByLabel("Aviso SAP (si existe)");
  await marcar(p, sistema, p.getByLabel("Origen"), ...((await avisoSap.count()) ? [avisoSap] : []));
  await foto(p, "nuevo-sistema-origen", { loc: p.locator(".panel-formulario").first() });

  const trabajo = p.locator(".panel-formulario", { has: p.getByRole("heading", { name: "Trabajo" }) });
  await p.getByLabel("Descripción del trabajo").fill(EJ.descripcion);
  await p.getByLabel("Componente", { exact: true }).fill(EJ.componente);
  await marcar(p, trabajo);
  await foto(p, "nuevo-trabajo", { loc: trabajo });

  for (const [i, [parte, cant, stock, desc]] of EJ.repuestos.entries()) {
    await p.getByRole("button", { name: "Agregar repuesto" }).click();
    await p.getByLabel(`Número de parte ítem ${i + 1}`).fill(parte);
    await p.getByLabel(`Cantidad ítem ${i + 1}`).fill(cant);
    if (stock) await p.getByLabel(`Stock ítem ${i + 1}`).fill(stock);
    await p.getByLabel(`Descripción ítem ${i + 1}`).fill(desc);
    await p.getByLabel(`Componente ítem ${i + 1}`).fill(EJ.componente);
  }
  await p.getByLabel(`Observaciones ítem ${EJ.obsItem}`).fill("Hay 1 en bodega");
  const repuestos = p.locator(".panel-formulario", { has: p.getByRole("heading", { name: "Repuestos" }) });
  await marcar(p, p.getByRole("button", { name: "Agregar repuesto" }));
  await foto(p, "nuevo-repuestos", { loc: repuestos });

  for (const [i, [esp, personas, horas]] of EJ.hh.entries()) {
    await p.getByRole("button", { name: "Agregar especialidad" }).click();
    await p.locator(".fila-hh").nth(i).getByLabel("Especialidad").selectOption({ label: esp });
    await p.locator(".fila-hh").nth(i).getByLabel("Personas").fill(personas);
    await p.locator(".fila-hh").nth(i).getByLabel("Horas").fill(horas);
  }
  const hh = p.locator(".panel-formulario", { has: p.getByRole("heading", { name: "Especialidades y HH" }) });
  await marcar(p, p.locator(".hh-total"), hh.locator("strong"));
  await foto(p, "nuevo-hh", { loc: hh });

  await p.getByLabel("Archivos de fotos").setInputFiles([
    { name: EJ.fotoArchivo[0], mimeType: "image/png", buffer: await imagenEjemplo(EJ.fotoArchivo[1], "#7a3b1d") },
  ]);
  const pegada = await imagenEjemplo(EJ.fotoPegada, "#1d4f7a");
  await p.evaluate((b64) => {
    const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const dt = new DataTransfer();
    dt.items.add(new File([bytes], "image.png", { type: "image/png" }));
    document.body.dispatchEvent(new ClipboardEvent("paste", { clipboardData: dt, bubbles: true }));
  }, pegada.toString("base64"));
  await p.locator(".lista-archivos li").nth(1).waitFor();
  const fotos = p.locator(".panel-formulario", { has: p.getByRole("heading", { name: "Fotos" }) });
  await marcar(p, p.getByRole("button", { name: "Agregar fotos" }), fotos.locator(".solo-escritorio"));
  await foto(p, "nuevo-fotos", { loc: fotos });

  await p.getByPlaceholder("Por qué hay que hacer el trabajo").fill(EJ.justificacion);
  await marcar(p, p.getByRole("button", { name: "Registrar backlog" }));
  await foto(p, "nuevo-justificacion-registrar", { loc: p.locator(".pagina-formulario") });
  await p.setViewportSize({ width: 1366, height: 2300 });
  await foto(p, "nuevo-completo", { completa: true });
  await p.setViewportSize({ width: 1366, height: 860 });

  await p.getByRole("button", { name: "Registrar backlog" }).click();
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "Identificado" }).waitFor({ timeout: 10000 });
  await p.waitForTimeout(600);
  const id = p.url().split("/backlog/")[1];
  await marcar(p, p.locator(".ficha-folio"), p.locator(".ficha-acciones"));
  await foto(p, "ficha-datos");
  await p.getByRole("tab", { name: /^Repuestos/ }).click();
  await foto(p, "ficha-repuestos");
  await p.getByRole("tab", { name: /^HH/ }).click();
  await foto(p, "ficha-hh");
  await p.getByRole("tab", { name: /^Fotos/ }).click();
  await p.waitForFunction(() => [...document.querySelectorAll(".rejilla-fotos img")].every((i) => i.complete && i.naturalWidth > 0));
  await foto(p, "ficha-fotos");
  await p.getByRole("tab", { name: /^Bitácora/ }).click();
  await p.getByLabel("Comentario").fill(EJ.comentario[0]);
  await p.getByRole("button", { name: "Comentar" }).click();
  await p.locator(".evento-texto", { hasText: EJ.comentario[1] }).waitFor();
  await marcar(p, p.locator(".comentar"));
  await foto(p, "ficha-bitacora");

  // Formato impreso
  await p.getByRole("tab", { name: "Datos" }).click();
  const [ventana] = await Promise.all([p.context().waitForEvent("page"), p.getByRole("button", { name: "Imprimir formato" }).click()]);
  await ventana.waitForFunction(() => document.title && !document.title.startsWith("Generando"));
  const htmlFormato = await ventana.content();
  if ((htmlFormato.match(/alt="Explotec"/g) ?? []).length !== EJ.logosExplotec)
    throw new Error(`El formato debía llevar ${EJ.logosExplotec} logos de Explotec`);
  await ventana.setViewportSize({ width: 900, height: 1270 });
  await ventana.waitForTimeout(500);
  await foto(ventana, "formato-impreso");
  await ventana.close();

  // Borrar (se cancela)
  await p.getByRole("button", { name: "Borrar", exact: true }).click();
  await p.getByRole("dialog").getByLabel("Motivo del borrado").fill("Registrado dos veces (duplicado de otro folio)");
  await foto(p, "borrar-dialogo");
  await p.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();

  // Avanzar y retroceder estados (018: el capturador es autónomo)
  const acciones = p.locator(".ficha-acciones");
  await marcar(p, acciones);
  await foto(p, "estados-acciones", { loc: p.locator(".ficha-cabecera") });
  await acciones.getByRole("button", { name: "Aprobar y planificar", exact: true }).click();
  await p.getByRole("dialog").waitFor();
  await foto(p, "estados-aprobar");
  await p.getByRole("dialog").getByRole("button", { name: "Aprobar y planificar", exact: true }).click();
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "En planificación" }).waitFor();
  await acciones.getByRole("button", { name: "Volver a Identificado", exact: true }).click();
  await p.getByRole("dialog").getByLabel("Motivo").fill("Falta confirmar el diagnóstico con el supervisor");
  await foto(p, "estados-retroceso");
  await p.getByRole("dialog").getByRole("button", { name: "Cancelar" }).click();

  // Programar y reprogramar (semilla: luz de trabajo del brazo, Identificado y sin repuestos)
  const manana = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const pasado = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  await p.goto(base + "#/backlog/60000000-0000-0000-0000-000000000002");
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "Identificado" }).waitFor();
  await acciones.getByRole("button", { name: "Aprobar y planificar", exact: true }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Aprobar y planificar", exact: true }).click();
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "En planificación" }).waitFor();
  await acciones.getByRole("button", { name: "Listo para programar", exact: true }).click();
  await p.getByRole("dialog").getByRole("button", { name: "Listo para programar", exact: true }).click();
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "Listo para programar" }).waitFor();
  await acciones.getByRole("button", { name: "Programar", exact: true }).click();
  const dProg = p.getByRole("dialog");
  await dProg.getByLabel("Fecha programada").fill(manana);
  if (EJ.otProgramar) await dProg.getByLabel("OT SAP").fill(EJ.otProgramar);
  await marcar(p, dProg.getByLabel(EJ.otProgramar ? "OT SAP" : "N° OT"));
  await foto(p, "estados-programar");
  await dProg.getByRole("button", { name: "Programar", exact: true }).click();
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "Programado" }).waitFor();
  await acciones.getByRole("button", { name: "Reprogramar", exact: true }).click();
  const dRep = p.getByRole("dialog");
  await dRep.getByLabel("Fecha programada").fill(pasado);
  await dRep.getByLabel("Motivo").fill("El equipo sigue en producción mañana");
  await foto(p, "estados-reprogramar");
  await dRep.getByRole("button", { name: "Cancelar" }).click();

  // Kanban
  await p.goto(base + "#/kanban");
  await p.locator(".tarjeta-kanban").first().waitFor();
  await p.waitForTimeout(500);
  await foto(p, "kanban");
  const tarjeta = p.locator(".tarjeta-kanban", { hasText: EJ.tarjetaKanban });
  await tarjeta.click();
  await p.waitForTimeout(500);
  await marcar(p, tarjeta);
  await foto(p, "kanban-tarjeta", { loc: tarjeta });

  // Por equipo desplegado
  await p.goto(base + "#/flota");
  await p.getByRole("heading", { name: "Por equipo" }).waitFor();
  const ps011 = p.locator(".tarjeta-equipo, article", { hasText: EJ.porEquipo }).first();
  await ps011.click().catch(() => {});
  await p.waitForTimeout(500);
  await foto(p, "por-equipo-desplegado");

  // Ejecutar un backlog programado (semilla: backlog ...003, Programado)
  await p.goto(base + "#/backlog/60000000-0000-0000-0000-000000000003");
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "Programado" }).waitFor();
  await p.getByRole("tab", { name: /^HH/ }).click();
  const reales = p.locator(".bloque-ficha", { has: p.getByRole("heading", { name: "HH reales" }) });
  await reales.getByLabel("Especialidad nueva").selectOption({ label: "Mecánico" });
  await reales.getByLabel("Personas nuevas").fill("2");
  await reales.getByLabel("Horas nuevas").fill("4.5");
  await marcar(p, reales);
  await foto(p, "ejecutar-hh-reales");
  await reales.getByRole("button", { name: "Agregar" }).click();
  await reales.getByText("9", { exact: true }).first().waitFor();
  await p.locator(".ficha-acciones").getByRole("button", { name: "Marcar ejecutado", exact: true }).click();
  const dlg = p.getByRole("dialog");
  await dlg.getByLabel(/Comentario/).fill(EJ.comentarioEjecutar);
  await foto(p, "ejecutar-dialogo");
  await dlg.getByRole("button", { name: "Marcar ejecutado", exact: true }).click();
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "Ejecutado" }).waitFor();
  await p.waitForTimeout(400);
  await marcar(p, p.locator(".ficha-folio"));
  await foto(p, "ejecutar-resultado");
  await acciones.getByRole("button", { name: "Validar", exact: true }).click();
  await p.getByRole("dialog").waitFor();
  await foto(p, "validar-dialogo");
  await p.getByRole("dialog").getByRole("button", { name: "Validar", exact: true }).click();
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "Validado" }).waitFor();
  await p.waitForTimeout(400);
  await marcar(p, p.locator(".ficha-folio"), acciones);
  await foto(p, "validado-bloqueado", { loc: p.locator(".ficha-cabecera") });

  // Calendario, indicadores, capacidad
  await p.goto(base + "#/calendario");
  await p.getByRole("heading", { name: "Calendario" }).waitFor();
  await p.waitForTimeout(600);
  await foto(p, "calendario");
  await p.goto(base + "#/indicadores");
  await p.getByRole("heading", { name: "Indicadores" }).waitFor();
  await p.waitForTimeout(800);
  await foto(p, "indicadores");
  await p.goto(base + "#/capacidad");
  await p.getByRole("button", { name: `Cambiar Mecánico ${EJ.unidad}` }).click();
  await p.getByLabel("Personas Mecánico").fill("3");
  await p.getByLabel("Horas por turno Mecánico").fill("10");
  await p.getByLabel("Turnos Mecánico").fill("2");
  await marcar(p, p.locator("tr", { has: p.getByLabel("Personas Mecánico") }));
  await foto(p, "capacidad");

  // Cambiar contraseña
  await p.getByRole("button", { name: "Cambiar contraseña" }).click();
  await p.getByRole("dialog").waitFor();
  await foto(p, "cambiar-contrasena");
  await p.keyboard.press("Escape");

  // Celular
  const m = await contexto({ ancho: 390, alto: 844, movil: true });
  await m.goto(base + "#/flota");
  await m.getByRole("heading", { name: "Por equipo" }).waitFor().catch(() => {});
  await m.waitForTimeout(800);
  await foto(m, "movil-inicio");
  await m.goto(base + "#/nuevo");
  await m.waitForTimeout(800);
  await foto(m, "movil-nuevo");
  await m.goto(base + "#/kanban");
  await m.locator(".tarjeta-kanban").first().waitFor();
  await m.waitForTimeout(500);
  await foto(m, "movil-kanban");
  await m.goto(base + `#/backlog/${id}`);
  await m.waitForTimeout(800);
  await foto(m, "movil-ficha");

  // Preventivos y paquetes (el equipo del preventivo tiene el correctivo de la luz de trabajo programado para mañana).
  const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const lunesDe = (iso) => {
    const d = new Date(iso + "T00:00:00");
    d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
    return d.toISOString().slice(0, 10);
  };
  await p.goto(base + "#/preventivos");
  await p.getByRole("heading", { name: "Preventivos", exact: true }).waitFor();
  await p.getByRole("button", { name: "Programar preventivo" }).click();
  const dPm = p.getByRole("dialog");
  await dPm.getByLabel("Equipo del preventivo").selectOption({ label: EJ.pmEquipo });
  await dPm.getByLabel("Actividad del preventivo").fill("PM 500 h motor diésel");
  await dPm.getByLabel("Fecha programada del preventivo").fill(manana);
  await dPm.getByLabel("Horómetro programado").fill("4500");
  await dPm.getByLabel("Observaciones del preventivo").fill("Tomar muestra de aceite antes de drenar");
  if (EJ.pmOt) await dPm.getByLabel("N° de OT del preventivo").fill(EJ.pmOt);
  await foto(p, "preventivo-programar");
  await dPm.getByRole("button", { name: "Programar", exact: true }).click();
  await aviso(p, `PM-${EJ.sigla}-000001 programado`);
  await p.locator(".aviso").first().waitFor({ state: "detached", timeout: 15000 }).catch(() => {});
  await marcar(p, p.locator(".tabla-preventivos tbody tr").first());
  await foto(p, "preventivos-lista");

  await p.goto(base + "#/calendario");
  await p.getByRole("heading", { name: "Calendario" }).waitFor();
  if (lunesDe(manana) !== lunesDe(new Date().toISOString().slice(0, 10))) await p.getByRole("button", { name: "Semana siguiente" }).click();
  const tarjetaPm = p.locator(".grilla-semana").getByLabel(`PM-${EJ.sigla}-000001 ${EJ.pmCod}`);
  await tarjetaPm.waitFor();
  const botonPaquete = p.getByRole("button", { name: `Paquete ${EJ.pmCod} ${ddmm(manana)}` });
  await marcar(p, tarjetaPm, botonPaquete);
  await foto(p, "calendario-preventivo");
  await botonPaquete.click();
  const dPq = p.getByRole("dialog");
  await dPq.locator(".tabla-ordenes-paquete tbody tr").nth(1).waitFor();
  await marcar(p, dPq.getByRole("button", { name: "Imprimir paquete" }));
  await foto(p, "paquete-vista");
  const [vPq] = await Promise.all([p.context().waitForEvent("page"), dPq.getByRole("button", { name: "Imprimir paquete" }).click()]);
  await vPq.waitForFunction(() => document.title && !document.title.startsWith("Generando"));
  await vPq.setViewportSize({ width: 900, height: 1270 });
  await foto(vPq, "paquete-caratula", { loc: vPq.locator(".hoja").nth(0) });
  await foto(vPq, "paquete-ot-preventivo", { loc: vPq.locator(".hoja").nth(1) });
  await vPq.close();
  await p.goto(base + "#/paquetes");
  await p.locator(".tabla-paquetes tbody tr").first().waitFor();
  await p.locator(".aviso").first().waitFor({ state: "detached", timeout: 15000 }).catch(() => {});
  await foto(p, "paquetes-lista");
  await p.goto(base + "#/calendario");
  await p.getByRole("button", { name: "Mes", exact: true }).click();
  await p.locator(".mes .paquete-mes").first().waitFor();
  await marcar(p, p.locator(".alternar-vista"), p.locator(".mes .paquete-mes.con-pm").first());
  await foto(p, "mes-calendario");
  await p.getByRole("button", { name: "Semana", exact: true }).click();

  await p.goto(base + "#/preventivos");
  await p.getByRole("link", { name: `PM-${EJ.sigla}-000001` }).click();
  await p.getByRole("heading", { name: `${EJ.pmCod} · PM 500 h motor diésel` }).waitFor();
  await p.locator(".ficha-acciones").getByRole("button", { name: "Marcar ejecutado" }).click();
  const dEj = p.getByRole("dialog");
  const material = async (parte, desc, cant, um, item) => {
    await dEj.getByLabel("Número de parte del material nuevo").fill(parte);
    await dEj.getByLabel("Descripción del material nuevo").fill(desc);
    await dEj.getByLabel("Cantidad del material nuevo").fill(cant);
    await dEj.getByLabel("Unidad del material nuevo").fill(um);
    await dEj.getByRole("button", { name: "Agregar" }).click();
    await dEj.getByLabel(`Descripción material ${item}`).waitFor();
  };
  await material("", "Filtro de aceite de motor", "2", "un", 1);
  await material("", "Filtro de combustible primario", "1", "un", 2);
  await material("", "Aceite de motor 15W40", "32", "L", 3);
  await dEj.getByLabel("Horómetro al ejecutar").fill("4512");
  await dEj.getByLabel("Ejecutado por").fill("Mecánico turno A");
  await dEj.getByLabel("Comentario de cierre").fill("Sin novedades. Muestra de aceite enviada al laboratorio.");
  await foto(p, "preventivo-ejecutar");
  await dEj.getByRole("button", { name: "Marcar ejecutado", exact: true }).click();
  await p.locator(".ficha-folio .etiqueta-estado", { hasText: "Ejecutado" }).waitFor();
  await p.locator(".aviso").first().waitFor({ state: "detached", timeout: 15000 }).catch(() => {});
  await foto(p, "preventivo-ficha", { completa: true });

  console.log(`\nMANUAL OK: ${n} capturas en docs/manual/${EJ.img}`);
} catch (e) {
  console.error("FALLA:", e.message);
  process.exitCode = 1;
} finally {
  await navegador.close();
  estatico.close();
  await rest.cerrar();
}
