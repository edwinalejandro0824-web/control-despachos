(() => {
"use strict";

/* ====================== Listas (hoja "data" del Excel) ====================== */
let UMBS = ["CJ","GALLETAS","KG","KG PMB","KG PMCH","KG PMV","MAQUILA","MHCH","MHM","MINI","PMB","PMCH","PMS","PMV","PMM","PROMO","UND","WPMCH","WPMV","WPMB"];
const SIN_COBRO = ["REPOSICION", "OBSEQUIO", "DEGUSTACION"];
const RESPONSABLES = ["CHOCOTENTACION","TIENDAS","DEGUSTACION","OBSEQUIO","REPOSICION","VENDEDOR"];
const STATUS = ["DESPACHADO","VALIDADO","COMISION"];
const STATUS_TXT = { DESPACHADO: "DESPACHADO", VALIDADO: "VALIDADO", COMISION: "COMISIÓN" };
/** Lo que se muestra como status: venta de vendedor ya cobrada al cliente = COMISIÓN POR PAGAR; con la comisión registrada = COMISIÓN PAGADA. */
const statusVista = d => d.status === "COMISION" ? { cls: "COMISION", txt: "COMISIÓN PAGADA" }
  : d.status === "VALIDADO" && d.responsable === "VENDEDOR" && d.vendedor_id ? { cls: "COMPEND", txt: "COMISIÓN POR PAGAR" }
  : { cls: d.status, txt: STATUS_TXT[d.status] || d.status };
const COND_TXT = { CONTADO: "Contado", CREDITO: "Crédito 7 días" };
const MESES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
const DIAS = ["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
const PCT = CONFIG.COMISION_PORCENTAJE, DIAS_CREDITO = CONFIG.DIAS_CREDITO, DIA_TASA = CONFIG.DIA_TASA_COMISION;
const IVA_PCT = CONFIG.IVA_PORCENTAJE ?? 16, CATALOGO = CONFIG.CATALOGO || {};

/* ====================== Utilidades ====================== */
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nf = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nf4 = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 2, maximumFractionDigits: 4 });
const qf = new Intl.NumberFormat("es-VE", { maximumFractionDigits: 3 });
const CUR = { USD: "USD", BS: "Bs." };
const mon = d => d.moneda === "BS" ? "BS" : "USD";
const money = (n, m) => `${CUR[m === "BS" ? "BS" : "USD"]} ${nf.format(n || 0)}`;
const moneyHTML = (n, m) => `<span class="cur ${m === "BS" ? "BS" : "USD"}">${CUR[m === "BS" ? "BS" : "USD"]}</span> ${nf.format(n || 0)}`;
const curTag = m => m === "BS" ? `<span class="cur BS">Bs. BCV</span>` : `<span class="cur USD">USD</span>`;
const pad = n => String(n).padStart(2, "0");
const isoOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = iso => { const [y, m, d] = iso.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (iso, n) => { const d = parse(iso); d.setDate(d.getDate() + n); return isoOf(d); };
const today = () => isoOf(new Date());
const diffDays = (a, b) => Math.round((parse(a) - parse(b)) / 864e5);
const fdate = iso => iso && /^\d{4}-\d{2}-\d{2}/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : (iso || "");
const fdt = ts => { const d = new Date(ts); return `${fdate(isoOf(d))} ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
const norm = s => String(s || "").trim().replace(/\s+/g, " ").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Clave más estricta para detectar clientes repetidos: sin tildes, mayúsculas, signos ni espacios. */
const ckey = s => norm(s).replace(/[^a-z0-9]/g, "");
const round2 = n => Math.round((n + Number.EPSILON) * 100) / 100;
const num = v => v == null || v === "" ? 0 : Number(v);
/** IVA de una línea: el monto guardado es la base imponible (sin IVA); solo se calcula si la línea lo lleva. */
const ivaOf = d => d.iva ? round2(num(d.monto) * IVA_PCT / 100) : 0;
/** Las ventas sin número de nota (S/NT, N/A…) solo se agrupan si son del mismo día. */
function lev(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; }
  return p[b.length];
}
/** ¿Dos nombres de cliente parecen ser la misma persona? (mismas letras sin espacios/signos, o casi iguales) */
const parecidos = (a, b) => { const x = ckey(a), y = ckey(b); return x && y && (x === y || (Math.min(x.length, y.length) >= 6 && x.replace(/\D/g, "") === y.replace(/\D/g, "") && lev(x, y) <= (x.length < 12 ? 1 : 2))); };
const sinNumero = nota => !/\d/.test(nota || "");
const empty = m => `<div class="empty">${m}</div>`;
const monthIni = ym => `${ym}-01`;
const monthFin = ym => { const [y, m] = ym.split("-").map(Number); return isoOf(new Date(y, m, 0)); };
const monthName = ym => { const [y, m] = ym.split("-").map(Number); return `${MESES[m - 1]} ${y}`; };
const fechaTasa = ym => { const fin = monthFin(ym); return +fin.slice(8) >= DIA_TASA ? `${ym}-${pad(DIA_TASA)}` : fin; };

/* ====================== Estado ====================== */
const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
const S = {
  user: null, perfil: null, admin: false,
  docs: [], byId: new Map(), vendedores: [], tasas: new Map(), comisiones: [], perfiles: [], clientes: new Map(), clientesRaw: [], productos: new Map(), abonos: [], notas: [],
  loaded: false, tab: null, ptype: "mes", anchor: today(), channel: null
};

function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 3800); }
function msg(sel, kind, txt) { const el = $(sel); el.className = "msg " + kind; el.textContent = txt; el.hidden = !txt; }
const errTxt = e => (e && (e.message || e.error_description)) || String(e);
async function logEvento(tipo, detalle) { try { await sb.from("eventos").insert({ tipo, detalle: detalle || null }); } catch {} }

/* ====================== Reglas de negocio ====================== */
const condOf = d => d.condicion === "CONTADO" ? "CONTADO" : "CREDITO";
const venceOf = d => d.vence || addDays(d.fecha, condOf(d) === "CONTADO" ? 0 : DIAS_CREDITO);
const isVencido = d => d.status === "DESPACHADO" && today() > venceOf(d);
const vendName = id => S.vendedores.find(v => v.id === id)?.nombre || "";
/** Descripción del producto en la nota: la que escribió el administrador; si no, la del catálogo; si no, el código UMB. */
const descProd = umb => { const g = S.productos.get(umb); return g && g !== umb ? g : (CATALOGO[umb]?.desc || umb); };

/** Ventas que entran en la comisión hasta el cierre del mes `ym` para el vendedor `vid`: las cobradas en ese mes
 *  y también las de meses anteriores que todavía no se han pagado (aún no pasaron a status COMISIÓN). */
function lineasComision(vid, ym) {
  const fin = monthFin(ym);
  return S.docs.filter(d => d.vendedor_id === vid && d.status === "VALIDADO" && !d.comision_id && d.fecha_pago && d.fecha_pago <= fin);
}
/** De esas ventas, las despachadas en meses anteriores al elegido (cobradas ahora o antes, sin comisión pagada). */
const ordenDespacho = (a, b) => a.fecha.localeCompare(b.fecha) || (a.fecha_pago || "").localeCompare(b.fecha_pago || "") || String(a.nota).localeCompare(String(b.nota));
function atrasadasComision(lineas, ym) {
  const ini = monthIni(ym), at = lineas.filter(d => d.fecha < ini);
  if (!at.length) return null;
  return { n: at.length, desde: at.map(d => d.fecha).sort()[0], usd: round2(at.filter(d => mon(d) === "USD").reduce((a, d) => a + num(d.monto), 0)), bs: round2(at.filter(d => mon(d) === "BS").reduce((a, d) => a + num(d.monto), 0)) };
}
/** Mismo cálculo que la función pagar_comision de la base de datos. */
function calcComision(lineas, tasa) {
  const usd = round2(lineas.filter(d => mon(d) === "USD").reduce((a, d) => a + num(d.monto), 0));
  const bs = round2(lineas.filter(d => mon(d) === "BS").reduce((a, d) => a + num(d.monto), 0));
  const t = num(tasa);
  const base = t > 0 ? round2(usd + bs / t) : (bs ? null : usd);
  const comUsd = base == null ? null : round2(base * PCT / 100);
  const comBs = comUsd == null || !(t > 0) ? null : round2(comUsd * t);
  return { n: lineas.length, usd, bs, base, comUsd, comBs, tasa: t };
}
/** Cierre = último día del mes en curso (28, 29, 30 o 31 según el mes). */
function cierreTxt(ym) {
  const fin = monthFin(ym), dias = +fin.slice(8), hoy = today();
  const falta = diffDays(fin, hoy);
  const estado = hoy > fin ? "cerrado" : hoy.slice(0, 7) !== ym ? "por iniciar" : falta === 0 ? "cierra hoy" : `faltan ${falta} ${falta === 1 ? "día" : "días"}`;
  return `Cierre del mes: <b>${fdate(fin)}</b> (mes de ${dias} días · ${estado}) · Tasa BCV para pagar: la del ${fdate(fechaTasa(ym))}`;
}
/** Acumulado día a día del vendedor en el mes: lo vendido (por fecha de despacho) y lo cobrado (por fecha de pago). */
function diarioHTML(vid, ym) {
  const ini = monthIni(ym), fin = monthFin(ym), hasta = today() < fin ? today() : fin;
  const mias = S.docs.filter(d => d.vendedor_id === vid);
  const hayBs = mias.some(d => mon(d) === "BS" && ((d.fecha >= ini && d.fecha <= fin) || (d.fecha_pago >= ini && d.fecha_pago <= fin)));
  const filas = []; let acU = 0, acB = 0, vU = 0, vB = 0;
  for (let dia = ini; dia <= hasta; dia = addDays(dia, 1)) {
    const vend = mias.filter(d => d.fecha === dia), cob = mias.filter(d => d.status !== "DESPACHADO" && d.fecha_pago === dia);
    if (!vend.length && !cob.length) continue;
    const s = (rows, m) => rows.filter(d => mon(d) === m).reduce((a, d) => a + d.monto, 0);
    const dvU = s(vend, "USD"), dvB = s(vend, "BS"), dcU = s(cob, "USD"), dcB = s(cob, "BS");
    vU += dvU; vB += dvB; acU += dcU; acB += dcB;
    filas.push(`<tr><td class="num" style="text-align:left">${DIAS[parse(dia).getDay()].slice(0, 3)} ${fdate(dia)}</td><td class="n">${dvU ? nf.format(dvU) : "—"}</td>${hayBs ? `<td class="n">${dvB ? nf.format(dvB) : "—"}</td>` : ""}<td class="n">${dcU ? nf.format(dcU) : "—"}</td>${hayBs ? `<td class="n">${dcB ? nf.format(dcB) : "—"}</td>` : ""}<td class="n"><b>${nf.format(acU)}</b></td><td class="n"><b>${nf.format(round2(acU * PCT / 100))}</b></td></tr>`);
  }
  if (!filas.length) return empty(`Sin ventas ni cobros del ${fdate(ini)} al ${fdate(hasta)}.`);
  return `<table><thead><tr><th>Día</th><th class="n">Vendido USD</th>${hayBs ? `<th class="n">Vendido Bs.</th>` : ""}<th class="n">Cobrado USD</th>${hayBs ? `<th class="n">Cobrado Bs.</th>` : ""}<th class="n">Cobrado acumulado USD</th><th class="n">Comisión ${PCT}% acumulada USD</th></tr></thead>
    <tbody>${filas.join("")}</tbody>
    <tfoot><tr><td>Total al ${fdate(hasta)}</td><td class="n">${nf.format(vU)}</td>${hayBs ? `<td class="n">${nf.format(vB)}</td>` : ""}<td class="n">${nf.format(acU)}</td>${hayBs ? `<td class="n">${nf.format(acB)}</td>` : ""}<td class="n">${nf.format(acU)}</td><td class="n">${nf.format(round2(acU * PCT / 100))}</td></tr></tfoot></table>
    ${hayBs ? `<p class="muted" style="font-size:.78rem;margin:8px 0 0">Los cobros en Bs. se pasan a USD con la tasa BCV del ${fdate(fechaTasa(ym))} al calcular la comisión final.</p>` : ""}`;
}
function calcHTML(c, ym) {
  const ft = fechaTasa(ym);
  return `<div class="calc">
    <span>Ventas cobradas en USD (${c.n} ${c.n === 1 ? "línea" : "líneas"})</span><span class="num">${money(c.usd, "USD")}</span>
    ${c.bs ? `<span>Ventas cobradas en Bs. (${money(c.bs, "BS")}) ÷ tasa ${c.tasa ? nf4.format(c.tasa) : "—"}</span><span class="num">${c.tasa ? money(c.bs / c.tasa, "USD") : "Falta la tasa"}</span>` : ""}
    <span><b>Total cobrado hasta el cierre de ${monthName(ym)} (base)</b></span><span class="num">${c.base == null ? "—" : money(c.base, "USD")}</span>
    <span>Comisión ${PCT}%</span><span class="num">${c.comUsd == null ? "—" : money(c.comUsd, "USD")}</span>
    <span>Tasa BCV del ${fdate(ft)}</span><span class="num">${c.tasa ? "Bs. " + nf4.format(c.tasa) + " por USD" : `<span class="red">Pendiente</span>`}</span>
    <span class="total">Comisión a pagar en bolívares</span><span class="num total">${c.comBs == null ? `<span class="red">Falta la tasa</span>` : money(c.comBs, "BS")}</span>
  </div>`;
}

/* ====================== Periodos (reportes) ====================== */
function range() {
  const a = S.anchor;
  if (S.ptype === "dia") return [a, a];
  if (S.ptype === "semana") { const dow = (parse(a).getDay() + 6) % 7; const s = addDays(a, -dow); return [s, addDays(s, 6)]; }
  return [monthIni(a.slice(0, 7)), monthFin(a.slice(0, 7))];
}
function periodLabel() {
  const [s, e] = range(), d = parse(s);
  if (S.ptype === "dia") return `Reporte diario · ${DIAS[d.getDay()]} ${fdate(s)}`;
  if (S.ptype === "semana") return `Reporte semanal · del ${fdate(s)} al ${fdate(e)}`;
  return `Reporte mensual · ${monthName(s.slice(0, 7))}`;
}
const inPeriod = () => { const [s, e] = range(); return S.docs.filter(d => d.fecha >= s && d.fecha <= e); };

/* ====================== Autenticación ====================== */
let signup = false;
function showView(v) { ["#vLogin", "#vMfa", "#vPend", "#vApp"].forEach(s => $(s).hidden = s !== v); }
$("#lToggle").addEventListener("click", () => {
  signup = !signup;
  $("#lNombreWrap").hidden = !signup;
  $("#lBtn").textContent = signup ? "Crear cuenta" : "Iniciar sesión";
  $("#lToggle").textContent = signup ? "Ya tengo una cuenta" : "Crear una cuenta nueva";
  $("#lClave").autocomplete = signup ? "new-password" : "current-password";
  msg("#lMsg", "", "");
});
$("#formLogin").addEventListener("submit", async e => {
  e.preventDefault();
  const email = $("#lCorreo").value.trim(), password = $("#lClave").value, nombre = $("#lNombre").value.trim();
  if (!email || !password) return msg("#lMsg", "err", "Indique su correo y su contraseña.");
  if (signup && password.length < 8) return msg("#lMsg", "err", "La contraseña debe tener al menos 8 caracteres.");
  if (signup && !nombre) return msg("#lMsg", "err", "Indique su nombre y apellido.");
  $("#lBtn").disabled = true;
  try {
    if (signup) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { nombre } } });
      if (error) throw error;
      if (!data.session) msg("#lMsg", "ok", "Cuenta creada. Revise su correo para confirmarla y luego inicie sesión.");
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) {
    msg("#lMsg", "err", /Invalid login/i.test(errTxt(err)) ? "Correo o contraseña incorrectos." : "No fue posible continuar: " + errTxt(err));
  } finally { $("#lBtn").disabled = false; }
});
$("#lReset").addEventListener("click", async () => {
  const email = $("#lCorreo").value.trim();
  if (!email) return msg("#lMsg", "err", "Escriba su correo y vuelva a pulsar «Olvidé mi contraseña».");
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.href.split("#")[0] });
  msg("#lMsg", error ? "err" : "ok", error ? "No se pudo enviar el correo: " + errTxt(error) : "Le enviamos un correo para restablecer la contraseña.");
});
async function salir() { await logEvento("cierre_sesion"); await sb.auth.signOut(); location.reload(); }
$("#btnSalir").addEventListener("click", salir);
$("#pendSalir").addEventListener("click", salir);

/* Verificación en dos pasos (código de app autenticadora, TOTP) */
const lsGet = k => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
let mfaFactorId = null, mfaEnrolando = false;
async function puerta(user) {
  try {
    const { data: aal, error } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error) throw error;
    if (aal.currentLevel === "aal2") return iniciar(user);
    // Dispositivo ya registrado: no se pide el código.
    const kd = "dx_dispositivo_" + user.id, tk = lsGet(kd);
    if (aal.nextLevel === "aal2" && tk) {
      const { data: ok } = await sb.rpc("confiar_sesion", { p_token: tk });
      if (ok === true) { logEvento("inicio_sesion", { correo: user.email, dispositivo: "registrado" }); return iniciar(user); }
      lsSet(kd, null); // vencido o revocado: se vuelve a pedir el código
    }
    const { data: fl, error: e2 } = await sb.auth.mfa.listFactors();
    if (e2) throw e2;
    const f = (fl.totp || [])[0]; // solo los verificados
    mfaEnrolando = !f;
    $("#mfaEnroll").hidden = !!f; msg("#mfaMsg", "", ""); $("#mfaCode").value = "";
    if (f) { mfaFactorId = f.id; $("#mfaSub").textContent = "Escriba el código de su app autenticadora"; }
    else {
      for (const u of (fl.all || []).filter(x => x.status !== "verified")) await sb.auth.mfa.unenroll({ factorId: u.id });
      const { data, error: e3 } = await sb.auth.mfa.enroll({ factorType: "totp", friendlyName: "App autenticadora " + new Date().toISOString().slice(0, 10) });
      if (e3) throw e3;
      mfaFactorId = data.id; $("#mfaQr").src = data.totp.qr_code; $("#mfaSecret").textContent = data.totp.secret;
      $("#mfaSub").textContent = "Configure su app autenticadora (solo la primera vez)";
    }
    showView("#vMfa"); $("#mfaCode").focus();
  } catch (err) {
    showView("#vLogin"); msg("#lMsg", "err", "No fue posible iniciar la verificación en dos pasos: " + errTxt(err));
  }
}
$("#formMfa").addEventListener("submit", async e => {
  e.preventDefault();
  const code = $("#mfaCode").value.replace(/\s/g, "");
  if (!/^\d{6}$/.test(code)) return msg("#mfaMsg", "err", "Escriba los 6 dígitos del código.");
  $("#mfaBtn").disabled = true;
  try {
    const { error } = await sb.auth.mfa.challengeAndVerify({ factorId: mfaFactorId, code });
    if (error) throw error;
    const { data } = await sb.auth.getUser();
    try { // registra este dispositivo para no volver a pedir el código aquí
      const tk = Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
      const { error: er } = await sb.rpc("registrar_dispositivo", { p_token: tk, p_nombre: navigator.userAgent });
      if (!er) lsSet("dx_dispositivo_" + data.user.id, tk);
    } catch {}
    await logEvento(mfaEnrolando ? "mfa_activado" : "inicio_sesion", { correo: data.user.email });
    iniciar(data.user);
  } catch (err) {
    msg("#mfaMsg", "err", /invalid|expired/i.test(errTxt(err)) ? "Código incorrecto o vencido. Intente con el código actual de la app." : "No fue posible verificar: " + errTxt(err));
    $("#mfaCode").select();
  } finally { $("#mfaBtn").disabled = false; }
});
$("#mfaSalir").addEventListener("click", async () => { await sb.auth.signOut(); location.reload(); });

sb.auth.onAuthStateChange((ev, session) => {
  if (ev === "PASSWORD_RECOVERY") {
    const nueva = window.prompt("Escriba su nueva contraseña (mínimo 8 caracteres):");
    if (nueva && nueva.length >= 8) sb.auth.updateUser({ password: nueva }).then(({ error }) => toast(error ? "No se pudo cambiar la contraseña." : "Contraseña actualizada."));
  }
  if (ev === "SIGNED_IN" || ev === "INITIAL_SESSION") {
    if (session && (!S.user || S.user.id !== session.user.id)) { if (!S.verificando) { S.verificando = true; setTimeout(() => puerta(session.user).finally(() => S.verificando = false), 0); } }
    else if (!session) showView("#vLogin");
  }
  if (ev === "SIGNED_OUT") showView("#vLogin");
});

async function iniciar(user) {
  S.user = user;
  const { data: perfil, error } = await sb.from("perfiles").select("*").eq("id", user.id).maybeSingle();
  if (error || !perfil) { showView("#vPend"); $("#pendCorreo").textContent = user.email; return; }
  S.perfil = perfil; S.admin = perfil.rol === "admin" && perfil.activo; S.operadora = perfil.rol === "operadora" && perfil.activo; S.full = S.admin || S.operadora;
  if (!perfil.activo) { showView("#vPend"); $("#pendCorreo").textContent = user.email; return; }
  $("#whoName").textContent = perfil.nombre; $("#whoRole").textContent = S.admin ? "ADMINISTRADOR" : S.operadora ? "OPERADORA" : "VENDEDOR";
  showView("#vApp");
  buildNav();
  await cargarTodo();
  suscribir();
}

/* ====================== Carga de datos ====================== */
async function fetchAll(table, order) {
  const out = []; const size = 1000;
  for (let from = 0; ; from += size) {
    const { data, error } = await sb.from(table).select("*").order(order).range(from, from + size - 1);
    if (error) throw error;
    out.push(...data); if (data.length < size) break;
  }
  return out;
}
async function cargarTodo() {
  $("#dot").className = "dot";
  try {
    const [docs, vend, tasas, coms, perfs, clis, prods, emp, abos, nots] = await Promise.all([
      fetchAll("despachos", "fecha"), fetchAll("vendedores", "nombre"), fetchAll("tasas_bcv", "fecha"),
      fetchAll("comisiones", "mes"), S.admin ? fetchAll("perfiles", "nombre") : Promise.resolve([]),
      fetchAll("clientes", "nombre"), fetchAll("productos", "umb"), sb.from("empresa").select("*").eq("id", 1).maybeSingle().then(r => r.data),
      S.full ? fetchAll("abonos", "creado_en") : Promise.resolve([]), fetchAll("notas_entrega", "emitida_en")
    ]);
    S.docs = docs.map(d => ({ ...d, cantidad: num(d.cantidad), precio: num(d.precio), monto: num(d.monto), iva: !!d.iva }));
    S.byId = new Map(S.docs.map(d => [d.id, d]));
    S.vendedores = vend; S.tasas = new Map(tasas.map(t => [t.fecha, num(t.tasa)])); S.comisiones = coms; S.perfiles = perfs;
    S.clientes = new Map(clis.map(c => [norm(c.nombre), c])); S.clientesRaw = clis; S.productosRaw = prods; UMBS = prods.filter(p => p.activo !== false).map(p => p.umb); S.productos = new Map(prods.map(p => [p.umb, p.descripcion])); S.precios = new Map(prods.filter(p => p.precio_usd != null).map(p => [p.umb, num(p.precio_usd)]));
    if (emp) { S.empresa = emp; Object.assign(CONFIG.EMPRESA, { NOMBRE: emp.nombre, MARCA: emp.marca || CONFIG.EMPRESA.MARCA, RIF: emp.rif || "", DIRECCION: emp.direccion || "", TELEFONO: emp.telefono || "" }); }
    S.abonos = abos.map(a => ({ ...a, monto: num(a.monto) })); S.notas = nots;
    S.loaded = true; $("#dot").className = "dot on"; $("#banner").hidden = true;
    fillSelects(); refrescarUmbs(); render(); avisoVencidos();
    if (S.full && !S.tasaAuto) { S.tasaAuto = true; tasaAutomatica(); }
  } catch (err) {
    $("#dot").className = "dot off";
    $("#banner").textContent = "No fue posible cargar la información: " + errTxt(err) + ". Verifique su conexión a internet.";
    $("#banner").hidden = false;
  }
}
/** Tasa BCV automática: al abrir la aplicación (administrador), si la tasa del día no está registrada, se consulta y se guarda. */
async function tasaAutomatica() {
  try {
    const hoy = today(); if (S.tasas.get(hoy)) return;
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 8000);
    const j = await (await fetch("https://ve.dolarapi.com/v1/dolares/oficial", { signal: ctl.signal })).json(); clearTimeout(t);
    const tasa = num(j.promedio), fecha = String(j.fechaActualizacion || "").slice(0, 10) || hoy;
    if (!(tasa > 0) || tasa > 100000 || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || fecha > hoy || S.tasas.get(fecha)) return;
    const { error } = await sb.from("tasas_bcv").insert({ fecha, tasa, fuente: "BCV (automática)" });
    if (!error) { S.tasas.set(fecha, tasa); toast(`Tasa BCV del ${fdate(fecha)} registrada automáticamente: Bs. ${nf4.format(tasa)}.`); }
  } catch {}
}
let reloadT = null;
function suscribir() {
  if (S.channel) return;
  S.channel = sb.channel("cambios")
    .on("postgres_changes", { event: "*", schema: "public", table: "despachos" }, () => { clearTimeout(reloadT); reloadT = setTimeout(cargarTodo, 400); })
    .on("postgres_changes", { event: "*", schema: "public", table: "comisiones" }, () => { clearTimeout(reloadT); reloadT = setTimeout(cargarTodo, 400); })
    .on("postgres_changes", { event: "*", schema: "public", table: "tasas_bcv" }, () => { clearTimeout(reloadT); reloadT = setTimeout(cargarTodo, 400); })
    .on("postgres_changes", { event: "*", schema: "public", table: "abonos" }, () => { clearTimeout(reloadT); reloadT = setTimeout(cargarTodo, 400); })
    .subscribe(st => { if (st === "SUBSCRIBED") $("#dot").className = "dot on"; if (st === "CHANNEL_ERROR" || st === "TIMED_OUT") $("#dot").className = "dot off"; });
}

/* ====================== Navegación ====================== */
function tabsFor() {
  return S.full
    ? [["reportes", "Reportes"], ["registro", "Registro de despachos"], ["nuevo", "Nuevo despacho"], ["cobranza", "Cuentas por cobrar"], ["clientes", "Clientes"], ["comisiones", "Comisiones"], ...(S.admin ? [["admin", "Administración"]] : [])]
    : [["misventas", "Mis ventas y comisiones"], ["nuevo", "Nuevo despacho"]];
}
function buildNav() {
  $("#nav").innerHTML = tabsFor().map(([k, t]) => `<button role="tab" data-tab="${k}" aria-selected="false">${t}${k === "cobranza" ? `<span class="badge" id="vencBadge" hidden></span>` : ""}</button>`).join("");
  $$("#nav button").forEach(b => b.addEventListener("click", () => goTab(b.dataset.tab)));
  let t = null; try { t = localStorage.getItem("tab"); } catch {}
  goTab(tabsFor().some(([k]) => k === t) ? t : tabsFor()[0][0]);
  // vendedor: el despacho siempre es suyo
  $("#nRespWrap").hidden = !S.full; $("#nPagoSet").hidden = !S.full;
}
function goTab(t) {
  S.tab = t;
  $$("#nav button").forEach(x => x.setAttribute("aria-selected", x.dataset.tab === t));
  $$("section[role=tabpanel]").forEach(p => p.hidden = p.id !== "p-" + t);
  $("#periodBar").hidden = !(t === "reportes" || t === "registro");
  try { localStorage.setItem("tab", t); } catch {}
  if (t === "admin") { cargarHistorial(); cargarEventos(); }
  render();
}

/* ====================== Render ====================== */
function render() {
  if (!S.perfil) return;
  if (S.full) renderAlert();
  $("#pLabel").textContent = periodLabel(); $("#pFecha").value = S.anchor;
  $$("[data-ptype]").forEach(b => b.setAttribute("aria-pressed", b.dataset.ptype === S.ptype));
  ({ reportes: renderReportes, registro: renderRegistro, cobranza: renderCobranza, clientes: renderClientes, comisiones: renderComisiones, misventas: renderMisVentas, admin: renderAdmin }[S.tab] || (() => {}))();
  refreshFormLists();
}
/* ---- Saldos por cobrar: por nota, con IVA y descontando los abonos ---- */
const notaKey = d => `${norm(d.cliente)}|${d.nota}|${mon(d)}${sinNumero(d.nota) ? "|" + d.fecha : ""}`;
function abonosDe(g) {
  return S.abonos.filter(a => !a.anulado && a.nota === g.nota && a.moneda === g.m && norm(a.cliente) === norm(g.cliente) && (!sinNumero(g.nota) || a.fecha_despacho === g.fecha));
}
/** Una fila por nota pendiente de cobro: total con IVA, abonado y saldo. */
function saldosPendientes() {
  const m = new Map();
  for (const d of S.docs) {
    if (d.status !== "DESPACHADO") continue;
    const k = notaKey(d), g = m.get(k) || { key: k, cliente: d.cliente, nota: d.nota, m: mon(d), fecha: d.fecha, lines: [] };
    g.lines.push(d); m.set(k, g);
  }
  return [...m.values()].map(g => {
    const t = totalesIva(g.lines.map(d => ({ total: d.monto, iva: d.iva })));
    const abonado = round2(abonosDe(g).reduce((a, x) => a + x.monto, 0));
    return { ...g, base: t.sub, iva: t.iva, total: t.total, abonado, saldo: Math.max(0, round2(t.total - abonado)), vence: g.lines.map(venceOf).sort()[0], vencido: g.lines.some(isVencido) };
  });
}
/** Facturas vencidas de un cliente (para avisar antes de registrar un pedido nuevo). */
function vencidosDe(cliente) {
  const k = norm(cliente); if (!k) return null;
  const v = saldosPendientes().filter(x => norm(x.cliente) === k && x.vencido && x.saldo > 0);
  if (!v.length) return null;
  const o = { notas: v.length, USD: 0, BS: 0, dias: 0, nombre: v[0].cliente };
  v.forEach(x => { o[x.m] += x.saldo; o.dias = Math.max(o.dias, diffDays(today(), x.vence)); });
  return o;
}
const textoVencido = o => `«${o.nombre}» tiene ${o.notas} ${o.notas === 1 ? "factura vencida" : "facturas vencidas"} por ${[o.USD ? money(o.USD, "USD") : "", o.BS ? money(o.BS, "BS") : ""].filter(Boolean).join(" y ")}; la más atrasada lleva ${o.dias} ${o.dias === 1 ? "día" : "días"} de atraso.`;
function avisoVencidos() {
  const el = $("#nAvisoVenc"), o = S.loaded ? vencidosDe($("#nCliente").value) : null;
  el.hidden = !o; el.className = "msg err"; if (o) el.textContent = "⚠ " + textoVencido(o) + " Revise el pago antes de despachar un pedido nuevo.";
}
$("#nCliente").addEventListener("input", avisoVencidos);
$("#nCliente").addEventListener("change", avisoVencidos);
function vencidos() {
  const g = new Map();
  for (const s of saldosPendientes()) {
    if (!s.vencido || !(s.saldo > 0)) continue;
    const k = norm(s.cliente), o = g.get(k) || { cliente: s.cliente, USD: 0, BS: 0, vence: s.vence };
    o[s.m] += s.saldo; if (s.vence < o.vence) o.vence = s.vence; g.set(k, o);
  }
  return [...g.values()];
}
function renderAlert() {
  const v = vencidos(), t = v.reduce((a, o) => ({ USD: a.USD + o.USD, BS: a.BS + o.BS }), { USD: 0, BS: 0 });
  $("#alerta").hidden = !v.length;
  const b = $("#vencBadge"); if (b) { b.hidden = !v.length; b.textContent = v.length; }
  if (!v.length) return;
  const montos = [t.USD ? money(t.USD, "USD") : "", t.BS ? money(t.BS, "BS") + " (BCV)" : ""].filter(Boolean).join(" y ");
  $("#alertaTxt").textContent = `${v.length} ${v.length === 1 ? "cliente tiene" : "clientes tienen"} pagos vencidos por ${montos}. El plazo de pago ya se cumplió.`;
}
function group(rows, key) {
  const out = new Map();
  for (const r of rows) { const k = key(r), o = out.get(k) || { n: 0, cant: 0, USD: 0, BS: 0 }; o.n++; o.cant += r.cantidad; o[mon(r)] += r.monto; out.set(k, o); }
  return out;
}
function groupTable(map, label, opts = {}) {
  const rows = [...map].sort((a, b) => (b[1].USD - a[1].USD) || (b[1].BS - a[1].BS));
  if (!rows.length) return empty("Sin movimientos en el período.");
  const t = rows.reduce((a, [, o]) => ({ n: a.n + o.n, USD: a.USD + o.USD, BS: a.BS + o.BS }), { n: 0, USD: 0, BS: 0 });
  return `<table><thead><tr><th>${label}</th><th class="n">Líneas</th>${opts.cant ? `<th class="n">Cantidad</th>` : ""}<th class="n">Monto USD</th><th class="n">Monto Bs. BCV</th></tr></thead><tbody>
  ${rows.map(([k, o]) => `<tr><td>${opts.code ? `<span class="code">${esc(k)}</span>` : esc(k)}</td><td class="n">${o.n}</td>${opts.cant ? `<td class="n">${qf.format(o.cant)}</td>` : ""}<td class="n">${o.USD ? nf.format(o.USD) : "—"}</td><td class="n">${o.BS ? nf.format(o.BS) : "—"}</td></tr>`).join("")}
  </tbody><tfoot><tr><td>Total</td><td class="n">${t.n}</td>${opts.cant ? `<td></td>` : ""}<td class="n">${nf.format(t.USD)}</td><td class="n">${nf.format(t.BS)}</td></tr></tfoot></table>`;
}
function kpiBlock(rows, m) {
  const r = rows.filter(d => mon(d) === m); if (!r.length) return "";
  const sum = f => r.filter(f).reduce((a, d) => a + d.monto, 0);
  const tot = sum(() => true), pag = sum(d => d.status !== "DESPACHADO"), pen = sum(d => d.status === "DESPACHADO"), ven = sum(isVencido);
  return `<div class="curhead ${m === "BS" ? "bs" : "usd"}"><b>${m === "BS" ? "BOLÍVARES (Bs. tasa BCV)" : "DÓLARES (USD)"}</b><span class="muted" style="font-size:.78rem">${r.length} líneas · ${new Set(r.map(d => d.nota)).size} notas / facturas</span></div>
  <div class="kgrid">
    <div class="kpi k-tot"><span class="lbl">Total despachado</span><span class="val">${money(tot, m)}</span><span class="sub">Suma de la columna Monto total</span></div>
    <div class="kpi k-ok"><span class="lbl">Cobrado · VALIDADO y COMISIÓN</span><span class="val">${money(pag, m)}</span><span class="sub">${tot ? Math.round(pag / tot * 100) : 0}% del total</span></div>
    <div class="kpi k-pend"><span class="lbl">Por cobrar · DESPACHADO</span><span class="val">${money(pen, m)}</span><span class="sub">${r.filter(d => d.status === "DESPACHADO").length} líneas pendientes</span></div>
    <div class="kpi k-bad"><span class="lbl">Vencido a la fecha</span><span class="val">${money(ven, m)}</span><span class="sub">${r.filter(isVencido).length} líneas con plazo cumplido</span></div>
  </div>`;
}
/** Pagos recibidos en el período (por fecha de pago), sin importar cuándo se despachó la venta. Montos sin IVA. */
function renderPagos() {
  const [s, e] = range(), validadas = S.docs.filter(d => d.status !== "DESPACHADO" && d.fecha_pago && d.fecha_pago >= s && d.fecha_pago <= e && d.monto > 0 && !SIN_COBRO.includes(d.responsable));
  const esAjuste = d => /ajuste/i.test(d.referencia || ""); // regularizaciones del ajuste masivo: no entró dinero
  const pagos = validadas.filter(d => !esAjuste(d)), ajustes = validadas.filter(esAjuste);
  const tasaEn = f => { const k = [...S.tasas.keys()].filter(x => x <= f).sort().at(-1); return k ? S.tasas.get(k) : null; };
  const titulo = S.ptype === "mes" || S.ptype === "mensual" ? monthName(s.slice(0, 7)) : `${fdate(s)}${s === e ? "" : " al " + fdate(e)}`;
  if (!pagos.length && !ajustes.length) { $("#kpisPagos").innerHTML = `<div class="card"><h3>Pagos recibidos · ${esc(titulo)}</h3>${empty("No se registraron pagos en este período.")}</div>`; return; }
  const usd = pagos.filter(d => mon(d) === "USD"), bs = pagos.filter(d => mon(d) === "BS");
  const sum = a => a.reduce((t, d) => t + d.monto, 0);
  const bsUsd = bs.reduce((t, d) => { const tc = tasaEn(d.fecha_pago); return t + (tc ? d.monto / tc : 0); }, 0), sinTasa = bs.filter(d => !tasaEn(d.fecha_pago)).length;
  const total = sum(usd) + bsUsd;
  const delPeriodo = pagos.filter(d => d.fecha >= s && d.fecha <= e), anteriores = pagos.filter(d => d.fecha < s);
  const eq = d => mon(d) === "USD" ? d.monto : (tasaEn(d.fecha_pago) ? d.monto / tasaEn(d.fecha_pago) : 0);
  const notas = new Set(pagos.map(d => notaKey(d))).size;
  $("#kpisPagos").innerHTML = `<div class="curhead usd"><b>PAGOS RECIBIDOS · ${esc(titulo.toUpperCase())}</b><span class="muted" style="font-size:.78rem">${pagos.length} líneas · ${notas} notas / facturas · por fecha de pago, sin IVA</span></div>
  <div class="kgrid">
    <div class="kpi k-ok"><span class="lbl">Total cobrado en el período · USD</span><span class="val">${money(total, "USD")}</span><span class="sub">Dólares${bs.length ? " + bolívares convertidos a la tasa BCV de cada pago" : ""}${sinTasa ? ` · ${sinTasa} pagos en Bs. sin tasa` : ""}</span></div>
    <div class="kpi k-tot"><span class="lbl">Cobrado en USD</span><span class="val">${money(sum(usd), "USD")}</span><span class="sub">${usd.length} líneas</span></div>
    ${bs.length ? `<div class="kpi k-tot"><span class="lbl">Cobrado en Bs. BCV</span><span class="val">${money(sum(bs), "BS")}</span><span class="sub">≈ ${money(bsUsd, "USD")} · ${bs.length} líneas</span></div>` : ""}
    <div class="kpi k-pend"><span class="lbl">De ventas del mismo período</span><span class="val">${money(delPeriodo.reduce((t, d) => t + eq(d), 0), "USD")}</span><span class="sub">${delPeriodo.length} líneas despachadas y cobradas en el período</span></div>
    ${ajustes.length ? `<div class="kpi k-tot"><span class="lbl">Regularizado por ajuste (no es pago)</span><span class="val">${money(ajustes.reduce((t, d) => t + eq(d), 0), "USD")}</span><span class="sub">${ajustes.length} líneas con referencia «AJUSTE»; no se suman a lo cobrado</span></div>` : ""}
    <div class="kpi k-pend"><span class="lbl">De ventas de períodos anteriores</span><span class="val">${money(anteriores.reduce((t, d) => t + eq(d), 0), "USD")}</span><span class="sub">${anteriores.length} líneas despachadas antes y cobradas ahora</span></div>
  </div>`;
}
/** Resumen de lo que salió sin costo (reposición, obsequio, degustación) y su valor referencial en USD. No suma a ventas ni a cuentas por cobrar. */
function renderSinCosto(rows) {
  const sc = rows.filter(d => SIN_COBRO.includes(d.responsable));
  if (!sc.length) { $("#porSin").innerHTML = empty("En este período no salió mercancía sin costo."); return; }
  const fila = (nombre, ds) => {
    const porUmb = new Map(); ds.forEach(d => porUmb.set(d.umb, (porUmb.get(d.umb) || 0) + d.cantidad));
    const usd = ds.reduce((a, d) => a + num(d.valor_ref), 0), sinValor = ds.filter(d => !num(d.precio_ref)).length;
    return `<tr><td><b>${esc(nombre)}</b></td><td class="n">${ds.length}</td><td>${[...porUmb].map(([u, c]) => `${nf.format(c).replace(/,00$/, "")} ${esc(u)}`).join(" · ")}</td><td class="n"><b>${money(usd, "USD")}</b>${sinValor ? `<small class="muted"> · ${sinValor} sin valor</small>` : ""}</td></tr>`;
  };
  $("#porSin").innerHTML = `<table><thead><tr><th>Concepto</th><th class="n">Líneas</th><th>Unidades</th><th class="n">Valor referencial USD</th></tr></thead><tbody>
    ${SIN_COBRO.map(r => [r, sc.filter(d => d.responsable === r)]).filter(([, ds]) => ds.length).map(([r, ds]) => fila(r, ds)).join("")}
    ${fila("TOTAL", sc)}</tbody></table>`;
}
function renderReportes() {
  if (!S.loaded) { $("#kpis").innerHTML = empty("Cargando información…"); return; }
  renderPagos();
  const rows = inPeriod();
  if (!rows.length) { $("#kpis").innerHTML = empty("No hay despachos registrados en este período."); ["#chart", "#porCond", "#porResp", "#porUmb", "#porCli", "#porSin"].forEach(s => $(s).innerHTML = ""); return; }
  $("#kpis").innerHTML = kpiBlock(rows, "USD") + kpiBlock(rows, "BS");
  renderSinCosto(rows);
  const [s, e] = range();
  if (S.ptype === "dia") {
    $("#chartTitle").textContent = "Ventas del día por condición (USD)";
    const c = group(rows.filter(d => mon(d) === "USD"), condOf), mx = Math.max(...[...c.values()].map(o => o.USD), 1);
    $("#chart").innerHTML = ["CONTADO", "CREDITO"].map(k => { const v = c.get(k)?.USD || 0; return `<div style="display:grid;grid-template-columns:minmax(0,1fr) auto;gap:4px 10px;margin-bottom:10px"><span>${COND_TXT[k]}</span><span class="num">${money(v, "USD")}</span><div style="grid-column:1/-1;height:8px;background:var(--sunk);border-radius:4px;overflow:hidden"><div style="height:100%;width:${v / mx * 100}%;background:var(--bar)"></div></div></div>`; }).join("");
  } else {
    $("#chartTitle").textContent = "Ventas despachadas por día (USD)";
    const days = []; for (let d = s; d <= e; d = addDays(d, 1)) days.push(d);
    const per = days.map(d => rows.filter(r => r.fecha === d && mon(r) === "USD").reduce((a, r) => a + r.monto, 0)), mx = Math.max(...per, 1);
    const lbl = S.ptype === "semana" ? days.map(d => DIAS[parse(d).getDay()].slice(0, 3) + " " + d.slice(8)) : days.map((d, i) => (i === 0 || (i + 1) % 5 === 0) ? String(+d.slice(8)) : "");
    $("#chart").innerHTML = `<div class="bars">${per.map((v, i) => `<div style="height:${v / mx * 100}%" title="${fdate(days[i])}: ${money(v, "USD")}"></div>`).join("")}</div><div class="bars-x">${lbl.map(l => `<span>${l}</span>`).join("")}</div>`;
  }
  $("#porCond").innerHTML = groupTable(group(rows, d => COND_TXT[condOf(d)]), "Condición");
  $("#porResp").innerHTML = groupTable(group(rows, d => d.responsable === "VENDEDOR" && d.vendedor_id ? `VENDEDOR · ${vendName(d.vendedor_id)}` : d.responsable), "Responsable");
  $("#porUmb").innerHTML = groupTable(group(rows, d => d.umb), "UMB", { code: true, cant: true });
  $("#porCli").innerHTML = groupTable(group(rows, d => d.cliente), "Cliente");
}
function estadoCell(d) {
  if (d.status !== "DESPACHADO") return "";
  const dd = diffDays(today(), venceOf(d));
  if (dd > 0) return `<span class="chip VENCIDO">VENCIDO · ${dd} ${dd === 1 ? "día" : "días"}</span>`;
  return `<span class="chip PORVENCER">${dd === 0 ? "Vence hoy" : `Vence en ${-dd} ${dd === -1 ? "día" : "días"}`}</span>`;
}
function filaDespacho(d, acciones) {
  return `<tr class="${isVencido(d) ? "vencido" : ""}">
    <td class="num" style="text-align:left">${fdate(d.fecha)}</td><td>${esc(d.cliente)}</td><td class="n">${qf.format(d.cantidad)}</td>
    <td><span class="code">${esc(d.umb)}</span></td><td class="n">${nf4.format(d.precio)}</td><td>${curTag(mon(d))}</td><td class="n">${moneyHTML(d.monto, mon(d))}${d.iva ? `<span class="sub">+ IVA ${IVA_PCT}%: ${nf.format(ivaOf(d))}</span>` : ""}</td>
    <td>${(v => `<span class="chip ${v.cls}">${esc(v.txt)}</span>`)(statusVista(d))}</td>
    <td class="num" style="text-align:left">${fdate(d.fecha_pago) || "—"}</td><td class="num" style="text-align:left">${esc(d.referencia) || "—"}</td>
    <td><span class="code">${esc(d.nota)}</span></td><td>${esc(d.responsable)}${d.vendedor_id ? `<span class="sub">${esc(vendName(d.vendedor_id))}</span>` : ""}</td>
    <td>${esc(d.observacion)}</td><td>${COND_TXT[condOf(d)]}</td>
    <td style="white-space:nowrap">${fdate(venceOf(d))}${estadoCell(d) ? `<span class="sub">${estadoCell(d)}</span>` : ""}</td>
    ${acciones ? `<td style="white-space:nowrap">${acciones(d)}</td>` : ""}</tr>`;
}
const HEAD_DESP = `<th>Fecha despacho</th><th>Cliente</th><th class="n">Cantidad</th><th>UMB</th><th class="n">Precio</th><th>Moneda</th><th class="n">Monto total</th><th>Status</th><th>Fecha de pago</th><th>Nro. de referencia</th><th>N° Factura / Entrega</th><th>Responsable</th><th>Observación</th><th>Condición</th><th>Vence</th>`;
function tablaDespachos(rows, acciones, vacio) {
  if (!rows.length) return empty(vacio);
  const t = { USD: 0, BS: 0 }; rows.forEach(d => t[mon(d)] += d.monto);
  return `<table><thead><tr>${HEAD_DESP}${acciones ? "<th></th>" : ""}</tr></thead><tbody>${rows.map(d => filaDespacho(d, acciones)).join("")}</tbody>
  <tfoot><tr><td colspan="6">${rows.length} registros</td><td class="n">${t.USD ? moneyHTML(t.USD, "USD") : ""}${t.BS ? `<span class="sub">${moneyHTML(t.BS, "BS")}</span>` : ""}</td><td colspan="${acciones ? 9 : 8}"></td></tr></tfoot></table>`;
}
function renderRegistro() {
  if (!S.loaded) { $("#tablaReg").innerHTML = empty("Cargando información…"); return; }
  const q = norm($("#q").value), st = $("#fStatus").value, rp = $("#fResp").value, mo = $("#fMon").value;
  const base = inPeriod();
  const rows = base.filter(d => (!st || d.status === st) && (!rp || d.responsable === rp) && (!mo || mon(d) === mo) &&
    (!q || norm(d.cliente).includes(q) || norm(d.nota).includes(q) || norm(d.referencia).includes(q))).sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.nota).localeCompare(String(b.nota)));
  $("#tablaReg").innerHTML = tablaDespachos(rows, d =>
    `<button class="btn small" data-nota="${d.id}" title="Ver o descargar la nota de entrega">Nota</button> ${d.status === "DESPACHADO" ? `<button class="btn small" data-pay="${d.id}">Cobrar</button> ` : ""}<button class="btn small" data-edit="${d.id}">Editar</button> ${S.admin ? `<button class="btn small danger" data-del="${d.id}">Eliminar</button>` : ""}`,
    base.length ? "Ningún registro coincide con los filtros." : "No hay despachos registrados en este período.");
}
/** Filtros de Cuentas por cobrar (se aplican por nota pendiente). */
function cobroFiltros() {
  return { q: norm($("#cbQ").value), sit: $("#cbSit").value, mon: $("#cbMon").value, cond: $("#cbCond").value, resp: $("#cbResp").value, vend: $("#cbVend").value,
    desde: $("#cbDesde").value, hasta: $("#cbHasta").value, orden: $("#cbOrden").value };
}
function cobroPasa(s, f) {
  const l0 = s.lines[0], dd = diffDays(today(), s.vence);
  if (f.q && !(norm(s.cliente).includes(f.q) || norm(s.nota).includes(f.q) || s.lines.some(d => norm(d.referencia).includes(f.q)))) return false;
  if (f.mon && s.m !== f.mon) return false;
  if (f.cond && !s.lines.some(d => condOf(d) === f.cond)) return false;
  if (f.resp && l0.responsable !== f.resp) return false;
  if (f.vend && l0.vendedor_id !== f.vend) return false;
  if (f.desde && l0.fecha < f.desde) return false;
  if (f.hasta && l0.fecha > f.hasta) return false;
  if (f.sit === "VENCIDO" && !(dd > 0)) return false;
  if (f.sit === "VENCIDO30" && !(dd > 30)) return false;
  if (f.sit === "VENCIDO60" && !(dd > 60)) return false;
  if (f.sit === "PORVENCER" && !(dd <= 0)) return false;
  return true;
}
function cobroLimpiar() { ["#cbQ", "#cbSit", "#cbMon", "#cbCond", "#cbResp", "#cbVend", "#cbDesde", "#cbHasta"].forEach(x => $(x).value = ""); $("#cbOrden").value = "vence"; renderCobranza(); }
["#cbQ", "#cbSit", "#cbMon", "#cbCond", "#cbResp", "#cbVend", "#cbDesde", "#cbHasta", "#cbOrden"].forEach(x => $(x).addEventListener("input", () => renderCobranza()));
$("#cbLimpiar").addEventListener("click", cobroLimpiar);
function renderCobranza() {
  if (!S.loaded) { $("#tablaCobro").innerHTML = empty("Cargando información…"); return; }
  if (!$("#cbVend").dataset.lleno || $("#cbVend").dataset.lleno !== String(S.vendedores.length)) {
    const v = $("#cbVend").value; $("#cbVend").innerHTML = `<option value="">Todos</option>` + S.vendedores.map(x => `<option value="${x.id}">${esc(x.nombre)}</option>`).join(""); $("#cbVend").value = v; $("#cbVend").dataset.lleno = S.vendedores.length;
  }
  const filtros = cobroFiltros(), hayFiltro = Object.entries(filtros).some(([k, v]) => k !== "orden" && v);
  const todos = saldosPendientes(), pend = todos.filter(x => cobroPasa(x, filtros));
  $("#cbLimpiar").hidden = !hayFiltro && filtros.orden === "vence";
  const g = new Map();
  for (const s of pend) {
    const k = norm(s.cliente), o = g.get(k) || { cliente: s.cliente, key: k, USD: 0, BS: 0, vU: 0, vB: 0, lineas: 0, notas: [], vence: s.vence, conds: new Set(), abonado: { USD: 0, BS: 0 } };
    o[s.m] += s.saldo; if (s.vencido) o[s.m === "BS" ? "vB" : "vU"] += s.saldo;
    o.lineas += s.lines.length; o.notas.push(s); o.abonado[s.m] += s.abonado;
    s.lines.forEach(d => o.conds.add(COND_TXT[condOf(d)])); if (s.vence < o.vence) o.vence = s.vence; g.set(k, o);
  }
  const ord = { vence: (a, b) => a.vence.localeCompare(b.vence), monto: (a, b) => (b.USD - a.USD) || (b.BS - a.BS), nombre: (a, b) => a.cliente.localeCompare(b.cliente, "es") };
  const list = [...g.values()].sort(ord[filtros.orden] || ord.vence);
  const T = list.reduce((a, o) => ({ USD: a.USD + o.USD, BS: a.BS + o.BS, vU: a.vU + o.vU, vB: a.vB + o.vB }), { USD: 0, BS: 0, vU: 0, vB: 0 });
  $("#cobroKpis").innerHTML = `
    <div class="kpi k-pend"><span class="lbl">Total por cobrar · USD${hayFiltro ? " (filtrado)" : ""}</span><span class="val">${money(T.USD, "USD")}</span><span class="sub">Con IVA y menos abonos</span></div>
    <div class="kpi k-pend"><span class="lbl">Total por cobrar · Bs. BCV${hayFiltro ? " (filtrado)" : ""}</span><span class="val">${money(T.BS, "BS")}</span><span class="sub">Con IVA y menos abonos</span></div>
    <div class="kpi k-bad"><span class="lbl">Vencido · USD${hayFiltro ? " (filtrado)" : ""}</span><span class="val">${money(T.vU, "USD")}</span></div>
    <div class="kpi k-bad"><span class="lbl">Vencido · Bs. BCV${hayFiltro ? " (filtrado)" : ""}</span><span class="val">${money(T.vB, "BS")}</span></div>`;
  if (!list.length) { $("#tablaCobro").innerHTML = empty(hayFiltro ? "Ninguna cuenta coincide con esos filtros. Pulse «Limpiar filtros»." : "No hay cuentas pendientes por cobrar."); return; }
  const conAbonos = new Set(S.abonos.map(a => norm(a.cliente)));
  const notaChip = s => `<span class="code">${esc(s.nota)}</span>${s.iva ? ` <span class="chip PORVENCER" title="Incluye IVA ${nf.format(s.iva)}">+IVA</span>` : ""}${s.abonado ? `<span class="sub">abonó ${money(s.abonado, s.m)} · saldo ${money(s.saldo, s.m)}</span>` : ""}`;
  $("#tablaCobro").innerHTML = `<table><thead><tr><th>Cliente</th><th>Notas / facturas pendientes</th><th>Condición</th><th class="n">Por cobrar USD</th><th class="n">Por cobrar Bs. BCV</th><th>Vence</th><th>Situación</th><th></th></tr></thead><tbody>
  ${list.map(o => { const dd = diffDays(today(), o.vence), venc = dd > 0; return `<tr class="${venc ? "vencido" : ""}">
    <td><b>${esc(o.cliente)}</b><span class="sub">${o.lineas} ${o.lineas === 1 ? "línea" : "líneas"}</span></td>
    <td>${o.notas.map(notaChip).join("<br>")}</td><td>${[...o.conds].join(", ")}</td>
    <td class="n ${o.vU ? "red" : ""}">${o.USD ? nf.format(o.USD) : "—"}</td><td class="n ${o.vB ? "red" : ""}">${o.BS ? nf.format(o.BS) : "—"}</td>
    <td class="num" style="text-align:left">${fdate(o.vence)}</td>
    <td>${venc ? `<span class="chip VENCIDO">VENCIDO · ${dd} ${dd === 1 ? "día" : "días"} de atraso</span>` : `<span class="chip PORVENCER">${dd === 0 ? "Vence hoy" : `Vence en ${-dd} ${dd === -1 ? "día" : "días"}`}</span>`}</td>
    <td style="white-space:nowrap"><button class="btn small primary" data-paycli="${esc(o.key)}">Registrar pago</button>${conAbonos.has(o.key) ? ` <button class="btn small" data-abonos="${esc(o.key)}">Abonos</button>` : ""}</td></tr>`; }).join("")}
  </tbody><tfoot><tr><td colspan="3">${list.length} clientes con saldo pendiente${hayFiltro ? ` · filtrado (${pend.length} de ${todos.length} notas)` : ""}</td><td class="n">${nf.format(T.USD)}</td><td class="n">${nf.format(T.BS)}</td><td colspan="3"></td></tr></tfoot></table>`;
}

/* ====================== Comisiones (administrador) ====================== */
/** Tasa para pagar la comisión del mes: la del día 30 (último día en febrero). La base de datos guarda
 *  la tasa BCV cada día de forma automática; si ese día no hubo tasa nueva (fin de semana) vale la vigente.
 *  Antes del día 30 se muestra la tasa vigente como provisional. */
function tasaComision(ym) {
  const ft = fechaTasa(ym), f = [...S.tasas.keys()].filter(x => x <= ft).sort().at(-1);
  if (!f || f < monthIni(ym)) return null;
  return { tasa: S.tasas.get(f), fecha: f, provisional: today() < ft };
}
function tasaDeMes(ym) { return tasaComision(ym)?.tasa ?? null; }
function tasaHoyHTML(ym) {
  const ult = [...S.tasas.keys()].sort().at(-1), tp = tasaComision(ym), ft = fechaTasa(ym);
  return `<div class="kpi k-tot"><span class="lbl">Tasa BCV del día</span>
      <span class="val">${ult ? "Bs. " + nf4.format(S.tasas.get(ult)) : "—"}</span>
      <span class="sub">${ult ? `Vigente desde el ${fdate(ult)} · se actualiza automáticamente cada día` : "Aún no se ha recibido la tasa del BCV"}</span></div>
    <div class="kpi ${tp && !tp.provisional ? "k-ok" : "k-pend"}"><span class="lbl">Tasa para pagar la comisión de ${monthName(ym)}</span>
      <span class="val">${tp ? "Bs. " + nf4.format(tp.tasa) : "—"}</span>
      <span class="sub">${!tp ? `Se toma la tasa BCV del ${fdate(ft)}` : tp.provisional ? `Provisional (tasa del ${fdate(tp.fecha)}): el ${fdate(ft)} se fija sola con la tasa de ese día` : `Tasa BCV del ${fdate(tp.fecha)}, fijada para el pago`}</span></div>`;
}
/* ====================== Clientes: último pedido ====================== */
function clientesResumen() {
  const m = new Map();
  S.clientesRaw.forEach(c => m.set(norm(c.nombre), { nombre: c.nombre, ultimo: "", pedidos: new Set(), lineas: 0, usd: 0, bs: 0, resp: "" }));
  S.docs.forEach(d => {
    const k = norm(d.cliente);
    const o = m.get(k) || (m.set(k, { nombre: d.cliente, ultimo: "", pedidos: new Set(), lineas: 0, usd: 0, bs: 0, resp: "" }), m.get(k));
    o.pedidos.add(d.fecha + "|" + (d.nota || "")); o.lineas++;
    if (mon(d) === "BS") o.bs += num(d.monto); else o.usd += num(d.monto);
    if (d.fecha > o.ultimo) { o.ultimo = d.fecha; o.resp = d.responsable === "VENDEDOR" && d.vendedor_id ? "VENDEDOR · " + vendName(d.vendedor_id) : d.responsable; }
  });
  return [...m.values()].map(o => ({ ...o, n: o.pedidos.size, dias: o.ultimo ? Math.max(0, diffDays(today(), o.ultimo)) : null }));
}
const haceTxt = n => n == null ? "—" : n === 0 ? "hoy" : n === 1 ? "ayer" : n < 60 ? `hace ${n} días` : `hace ${Math.floor(n / 30)} ${Math.floor(n / 30) === 1 ? "mes" : "meses"} (${n} días)`;
function clChip(dias) {
  if (dias == null) return `<span class="chip PORVENCER">SIN PEDIDOS</span>`;
  return dias <= 30 ? `<span class="chip VALIDADO">ACTIVO</span>` : dias <= 60 ? `<span class="chip PORVENCER">+30 DÍAS</span>` : `<span class="chip VENCIDO">+${dias > 90 ? 90 : 60} DÍAS</span>`;
}
function clientesFiltrados() {
  const q = norm($("#clQ").value), sit = $("#clSit").value, orden = $("#clOrden").value;
  const pasa = c => (!q || norm(c.nombre).includes(q)) && (!sit || (sit === "ACTIVO" ? c.dias != null && c.dias <= 30 : sit === "NUNCA" ? c.dias == null : c.dias != null && c.dias > +sit));
  const cmp = { reciente: (a, b) => (a.dias ?? 1e9) - (b.dias ?? 1e9), antiguo: (a, b) => (b.dias ?? 1e9) - (a.dias ?? 1e9), total: (a, b) => (b.usd - a.usd) || (b.bs - a.bs), pedidos: (a, b) => b.n - a.n, nombre: (a, b) => a.nombre.localeCompare(b.nombre, "es") }[orden];
  return clientesResumen().filter(pasa).sort((a, b) => cmp(a, b) || a.nombre.localeCompare(b.nombre, "es"));
}
function clLimpiar() { $("#clQ").value = ""; $("#clSit").value = ""; $("#clOrden").value = "reciente"; renderClientes(); }
["#clQ", "#clSit", "#clOrden"].forEach(x => $(x).addEventListener("input", () => renderClientes()));
$("#clLimpiar").addEventListener("click", clLimpiar);
function renderClientes() {
  if (!S.loaded) { $("#tablaClientes").innerHTML = empty("Cargando información…"); return; }
  const todos = clientesResumen(), lista = clientesFiltrados();
  const act = todos.filter(c => c.dias != null && c.dias <= 30).length, inact = todos.filter(c => c.dias != null && c.dias > 30).length, nunca = todos.filter(c => c.dias == null).length;
  $("#clLimpiar").hidden = !($("#clQ").value || $("#clSit").value || $("#clOrden").value !== "reciente");
  $("#clKpis").innerHTML = `<div class="kpi k-tot"><span class="lbl">Clientes</span><span class="val">${todos.length}</span><span class="sub">en el sistema</span></div>
    <div class="kpi k-ok"><span class="lbl">Activos</span><span class="val">${act}</span><span class="sub">pidieron en los últimos 30 días</span></div>
    <div class="kpi k-pend"><span class="lbl">Sin pedir hace +30 días</span><span class="val">${inact}</span><span class="sub">candidatos para llamar</span></div>
    <div class="kpi"><span class="lbl">Sin ningún pedido</span><span class="val">${nunca}</span><span class="sub">registrados, sin despachos</span></div>`;
  $("#tablaClientes").innerHTML = lista.length ? `<table><thead><tr><th>Cliente</th><th>Último pedido</th><th>Tiempo sin pedir</th><th></th><th class="n">Pedidos</th><th class="n">Total USD</th><th class="n">Total Bs.</th><th>Último responsable</th></tr></thead><tbody>
    ${lista.map(c => `<tr><td><b>${esc(c.nombre)}</b></td><td class="num" style="text-align:left">${c.ultimo ? fdate(c.ultimo) : "—"}</td><td>${haceTxt(c.dias)}</td><td>${clChip(c.dias)}</td><td class="n">${c.n}</td><td class="n">${c.usd ? nf.format(c.usd) : "—"}</td><td class="n">${c.bs ? nf.format(c.bs) : "—"}</td><td>${esc(c.resp) || "—"}</td></tr>`).join("")}
    </tbody></table><p class="muted" style="font-size:.8rem">${lista.length} ${lista.length === 1 ? "cliente" : "clientes"}. Los totales suman todos los despachos del cliente, en USD y en Bs. por separado.</p>` : empty("Ningún cliente con estos filtros.");
}

function atrasHTML(lineas, ym) {
  const a = atrasadasComision(lineas, ym); if (!a) return "";
  const m = [a.usd ? money(a.usd, "USD") : "", a.bs ? money(a.bs, "BS") : ""].filter(Boolean).join(" + ");
  return `<div class="msg info" style="margin:0 0 10px">Incluye <b>${a.n} ${a.n === 1 ? "venta despachada" : "ventas despachadas"} en meses anteriores a ${monthName(ym)}</b> (desde el ${fdate(a.desde)}, ${m}) que ya se cobraron y no se les había pagado la comisión. Están en la pestaña «Cobradas de otros meses» y se pagan junto con este mes.</div>`;
}
let tasaManual = false;
function renderComisiones() {
  $("#cPct").textContent = PCT + "%";
  if (!$("#cMes").value) $("#cMes").value = today().slice(0, 7);
  const ym = $("#cMes").value, ft = fechaTasa(ym), enCurso = ym === today().slice(0, 7);
  $("#cFechaTasaTxt").textContent = fdate(ft);
  $("#cTasaHoy").innerHTML = tasaHoyHTML(ym);
  const tp = tasaComision(ym);
  if (!tasaManual && document.activeElement !== $("#cTasa")) $("#cTasa").value = tp?.tasa ?? "";
  $("#cTasaInfo").textContent = tasaManual ? "Tasa escrita a mano: pulse «Guardar tasa» para fijarla."
    : !tp ? `Aún no hay tasa BCV para ${monthName(ym)}. Escríbala y pulse «Guardar tasa».`
    : tp.provisional ? `Provisional: tasa BCV vigente del ${fdate(tp.fecha)}. El ${fdate(ft)} se coloca sola la tasa de ese día.`
    : tp.fecha === ft ? `Tasa BCV del ${fdate(ft)}, colocada automáticamente.`
    : `El ${fdate(ft)} no hubo tasa nueva; se usa la vigente del ${fdate(tp.fecha)}.`;
  if (!S.loaded) return;
  const tasa = num($("#cTasa").value);

  const avisos = [];
  if (enCurso) avisos.push(`Mes en curso: la comisión mostrada es lo acumulado con los cobros registrados hasta hoy, ${fdate(today())}. Puede seguir subiendo hasta el cierre del mes; se paga el mes siguiente.`);
  const sinVend = S.docs.filter(d => d.responsable === "VENDEDOR" && !d.vendedor_id && d.status === "VALIDADO");
  if (sinVend.length) avisos.push(`${sinVend.length} ${sinVend.length === 1 ? "venta cobrada del responsable VENDEDOR no tiene" : "ventas cobradas del responsable VENDEDOR no tienen"} vendedor asignado y no entran en ninguna comisión. Asígnelo con «Editar» en el Registro de despachos.`);
  const sinFecha = S.docs.filter(d => d.vendedor_id && d.status === "VALIDADO" && !d.fecha_pago);
  if (sinFecha.length) avisos.push(`${sinFecha.length} ${sinFecha.length === 1 ? "venta VALIDADO de un vendedor no tiene" : "ventas VALIDADO de vendedores no tienen"} fecha de pago, así que no se sabe en qué mes se cobraron. Complete la fecha con «Editar».`);
  $("#cAvisos").innerHTML = avisos.map(a => `<div class="msg info">${esc(a)}</div>`).join("");

  const vids = new Set([...S.vendedores.filter(v => v.activo).map(v => v.id), ...S.docs.filter(d => d.vendedor_id).map(d => d.vendedor_id)]);
  const cards = [...vids].map(vid => {
    const lineas = lineasComision(vid, ym).sort(ordenDespacho), ini0 = monthIni(ym);
    const delMes = lineas.filter(d => d.fecha >= ini0), otros = lineas.filter(d => d.fecha < ini0);
    const pest = S.cTab?.[vid] === "otros" && otros.length ? "otros" : S.cTab?.[vid] === "mes" ? "mes" : (!delMes.length && otros.length ? "otros" : "mes");
    const pagadas = S.comisiones.filter(c => c.vendedor_id === vid && c.mes === monthIni(ym));
    const movio = S.docs.some(d => d.vendedor_id === vid && ((d.fecha >= monthIni(ym) && d.fecha <= monthFin(ym)) || (d.fecha_pago >= monthIni(ym) && d.fecha_pago <= monthFin(ym))));
    if (!lineas.length && !pagadas.length && !movio) return "";
    const c = calcComision(lineas, tasa);
    return `<div class="card vcard">
      <header><h2>${esc(vendName(vid))} · ${monthName(ym)}</h2>
        ${lineas.length ? `<button class="btn primary" data-pagarcom="${vid}" ${c.comBs == null ? "disabled title='Indique la tasa BCV'" : ""}>Registrar pago de comisión</button>` : pagadas.length ? `<span class="chip COMISION">COMISIÓN PAGADA</span>` : ""}</header>
      <p class="muted" style="margin:0;font-size:.85rem">${cierreTxt(ym)}</p>
      <div><h3>Acumulado día a día (en USD)</h3><div class="tbl">${diarioHTML(vid, ym)}</div></div>
      ${lineas.length ? `<div><h3>Comisión a pagar</h3>${atrasHTML(lineas, ym)}${calcHTML(c, ym)}</div>` : ""}
      ${pagadas.map(p => `<div class="msg ok">Pagado el ${fdate(p.pagado_en)}: ${money(p.comision_bs, "BS")} (${money(p.comision_usd, "USD")} × ${nf4.format(p.tasa_bcv)}) por ${p.lineas} ventas cobradas${p.referencia_pago ? ` · Ref. ${esc(p.referencia_pago)}` : ""}.</div>`).join("")}
      ${lineas.length ? `<div class="stabs" role="tablist">
          <button type="button" role="tab" aria-selected="${pest === "mes"}" data-ctab="mes" data-vid="${vid}">Despachos de ${monthName(ym)} <span class="cnt">${delMes.length}</span></button>
          <button type="button" role="tab" aria-selected="${pest === "otros"}" data-ctab="otros" data-vid="${vid}">Cobradas de otros meses <span class="cnt ${otros.length ? "alert" : ""}">${otros.length}</span></button>
        </div>
        <div class="tbl">${pest === "otros" ? tablaDespachos(otros, null, "No hay ventas de meses anteriores cobradas pendientes de comisión.") : tablaDespachos(delMes, null, `No hay despachos de ${monthName(ym)} cobrados todavía.`)}</div>` : ""}
    </div>`;
  }).filter(Boolean);
  $("#cVendedores").innerHTML = cards.length ? cards.join("") : `<div class="card">${empty(`Ningún vendedor tiene ventas cobradas pendientes de comisión hasta ${monthName(ym)}.`)}</div>`;

  const hist = [...S.comisiones].sort((a, b) => b.mes.localeCompare(a.mes) || b.creado_en.localeCompare(a.creado_en));
  $("#cPagadas").innerHTML = hist.length ? `<table><thead><tr><th>Mes cobrado</th><th>Vendedor</th><th class="n">Ventas</th><th class="n">Base USD</th><th class="n">${PCT}% USD</th><th class="n">Tasa BCV</th><th class="n">Pagado Bs.</th><th>Pagado el</th><th>Referencia</th><th></th></tr></thead><tbody>
    ${hist.map(p => `<tr><td>${monthName(p.mes.slice(0, 7))}</td><td>${esc(vendName(p.vendedor_id))}</td><td class="n">${p.lineas}</td><td class="n">${nf.format(p.base_usd)}</td><td class="n">${nf.format(p.comision_usd)}</td><td class="n">${nf4.format(p.tasa_bcv)}<span class="sub">${fdate(p.fecha_tasa)}</span></td><td class="n"><b>${nf.format(p.comision_bs)}</b></td><td>${fdate(p.pagado_en)}</td><td>${esc(p.referencia_pago) || "—"}</td><td>${S.admin ? `<button class="btn small danger" data-anular="${p.id}">Anular</button>` : ""}</td></tr>`).join("")}
    </tbody></table>` : empty("Todavía no se ha pagado ninguna comisión.");
}
/** PDF de las comisiones del mes seleccionado: resumen por vendedor y el detalle de ventas de cada uno. */
$("#cPdf").addEventListener("click", () => {
  if (!S.loaded) return toast("Espere a que cargue la información.");
  const ym = $("#cMes").value || today().slice(0, 7), tasa = num($("#cTasa").value), ini = monthIni(ym);
  const vids = new Set([...S.vendedores.map(v => v.id), ...S.docs.filter(d => d.vendedor_id).map(d => d.vendedor_id)]);
  const resumen = [], detalle = []; let totBase = 0, totCom = 0, totBs = 0, hayPend = false, sinTasa = false;
  const detTabla = (titulo, rows) => ({ titulo, columnas: [{ t: "Despachado" }, { t: "Cobrado el" }, { t: "Cliente" }, { t: "N° nota" }, { t: "Monto", n: true }],
    filas: rows.sort((a, b) => (a.fecha || "").localeCompare(b.fecha || "") || (a.fecha_pago || "").localeCompare(b.fecha_pago || "")).map(d => [fdate(d.fecha), fdate(d.fecha_pago), esc(d.cliente), esc(d.nota), `${mon(d) === "BS" ? "Bs." : "USD"} ${nf.format(d.monto)}`]), pie: null });
  [...vids].forEach(vid => {
    const lineas = lineasComision(vid, ym), pagadas = S.comisiones.filter(c => c.vendedor_id === vid && c.mes === ini);
    if (lineas.length) {
      const c = calcComision(lineas, tasa); hayPend = true;
      if (c.comBs == null) sinTasa = true; else { totBase += c.base; totCom += c.comUsd; totBs += c.comBs; }
      resumen.push([esc(vendName(vid)), c.n, c.base == null ? "—" : nf.format(c.base), c.comUsd == null ? "—" : nf.format(c.comUsd), c.tasa ? nf4.format(c.tasa) : "—", c.comBs == null ? "Falta la tasa" : nf.format(c.comBs), "Por pagar"]);
      const delMes = lineas.filter(d => d.fecha >= ini), otros = lineas.filter(d => d.fecha < ini);
      if (delMes.length) detalle.push(detTabla(`${vendName(vid)} · despachos de ${monthName(ym)} cobrados (por pagar)`, delMes));
      if (otros.length) detalle.push(detTabla(`${vendName(vid)} · despachados en meses anteriores y cobrados (por pagar)`, otros));
    }
    pagadas.forEach(p => {
      totBase += num(p.base_usd); totCom += num(p.comision_usd); totBs += num(p.comision_bs);
      resumen.push([esc(vendName(vid)), p.lineas, nf.format(p.base_usd), nf.format(p.comision_usd), nf4.format(p.tasa_bcv), nf.format(p.comision_bs), `Pagada el ${fdate(p.pagado_en)}${p.referencia_pago ? " · Ref. " + esc(p.referencia_pago) : ""}`]);
      const ls = S.docs.filter(d => d.comision_id === p.id);
      if (ls.length) detalle.push(detTabla(`${vendName(vid)} · ventas de la comisión pagada el ${fdate(p.pagado_en)}`, [...ls]));
    });
  });
  if (!resumen.length) return toast(`No hay comisiones de ${monthName(ym)} para descargar.`);
  const kpis = [{ moneda: "USD", items: [{ lbl: "Total cobrado (base)", val: money(totBase, "USD") }, { lbl: `Comisión ${PCT}%`, val: money(totCom, "USD"), cls: "ok" }] },
    { moneda: "BS", items: [{ lbl: "Comisión total en bolívares", val: sinTasa ? "Falta la tasa BCV" : money(totBs, "BS"), cls: "ok" }, { lbl: `Tasa BCV del ${fdate(fechaTasa(ym))}`, val: tasa ? "Bs. " + nf4.format(tasa) : "—" }] }];
  const html = Documentos.reporteHTML({
    titulo: `Comisiones de vendedores · ${monthName(ym)}`, periodo: `Ventas cobradas hasta el ${fdate(monthFin(ym))} (incluye meses anteriores aún no pagados)`, usuario: S.perfil.nombre, kpis,
    tablas: [{ titulo: "Resumen por vendedor", columnas: [{ t: "Vendedor" }, { t: "Ventas", n: true }, { t: "Base USD", n: true }, { t: `Comisión ${PCT}% USD`, n: true }, { t: "Tasa BCV", n: true }, { t: "Comisión Bs.", n: true }, { t: "Estado" }], filas: resumen, pie: null }, ...detalle],
    nota: `La comisión es el ${PCT}% de las ventas cobradas hasta el cierre del mes (status VALIDADO con fecha de pago en el mes o en meses anteriores que aún no se habían pagado). Se calcula en USD y se paga en bolívares a la tasa BCV indicada.${hayPend ? " Las filas «Por pagar» aún no tienen el pago registrado." : ""}`
  });
  Documentos.abrir(html, { titulo: `Comisiones · ${monthName(ym)}`, archivo: `Comisiones ${ym}.pdf` });
  logEvento("exportacion", { formato: "pdf", tipo: "comisiones", mes: ym, registros: resumen.length });
});
async function guardarTasa(fecha, tasa, fuente) {
  if (!(tasa > 0)) { toast("Indique una tasa válida."); return false; }
  const { error } = await sb.from("tasas_bcv").upsert({ fecha, tasa, fuente: fuente || "Manual" });
  if (error) { toast("No se pudo guardar la tasa: " + errTxt(error)); return false; }
  S.tasas.set(fecha, tasa); toast(`Tasa del ${fdate(fecha)} guardada: Bs. ${nf4.format(tasa)}.`); render(); return true;
}
$("#cMes").addEventListener("change", () => { tasaManual = false; $("#cTasa").value = ""; render(); });
$("#cTasa").addEventListener("input", () => { tasaManual = true; renderComisiones(); });
$("#cGuardarTasa").addEventListener("click", async () => { if (await guardarTasa(fechaTasa($("#cMes").value), num($("#cTasa").value))) { tasaManual = false; renderComisiones(); } });
let comVid = null;
function abrirPagoComision(vid) {
  const ym = $("#cMes").value, tasa = num($("#cTasa").value), lineas = lineasComision(vid, ym), c = calcComision(lineas, tasa);
  if (c.comBs == null) return toast("Indique la tasa BCV antes de registrar el pago.");
  comVid = vid;
  $("#comTitulo").textContent = `Pago de comisión · ${vendName(vid)} · ${monthName(ym)}`;
  $("#comCalc").innerHTML = calcHTML(c, ym); $("#comRef").value = ""; $("#comMsg").hidden = true;
  $("#dlgCom").showModal();
}
$("#formCom").addEventListener("submit", async ev => {
  if (ev.submitter?.value !== "ok") return; ev.preventDefault();
  const ym = $("#cMes").value, tasa = num($("#cTasa").value);
  $("#comSave").disabled = true;
  try {
    if (!S.tasas.get(fechaTasa(ym)) || S.tasas.get(fechaTasa(ym)) !== tasa) await sb.from("tasas_bcv").upsert({ fecha: fechaTasa(ym), tasa, fuente: "Manual" });
    const { data, error } = await sb.rpc("pagar_comision", { p_vendedor: comVid, p_mes: monthIni(ym), p_tasa: tasa, p_fecha_tasa: fechaTasa(ym), p_porcentaje: PCT, p_referencia: $("#comRef").value });
    if (error) throw error;
    $("#dlgCom").close(); toast(`Comisión registrada: ${money(data.comision_bs, "BS")}. ${data.lineas} ventas pasaron a COMISIÓN.`);
    await cargarTodo();
  } catch (err) { msg("#comMsg", "err", "No se pudo registrar: " + errTxt(err)); }
  finally { $("#comSave").disabled = false; }
});
let anularId = null;
$("#formAnular").addEventListener("submit", async ev => {
  if (ev.submitter?.value !== "ok") return; ev.preventDefault();
  const motivo = $("#anMotivo").value.trim();
  if (!motivo) return msg("#anMsg", "err", "Indique el motivo de la anulación.");
  $("#anSave").disabled = true;
  const { error } = await sb.rpc("anular_comision", { p_comision: anularId, p_motivo: motivo });
  $("#anSave").disabled = false;
  if (error) return msg("#anMsg", "err", "No se pudo anular: " + errTxt(error));
  $("#dlgAnular").close(); toast("Pago de comisión anulado. Las ventas volvieron a VALIDADO."); cargarTodo();
});

/* ====================== Mis ventas (vendedor) ====================== */
function renderMisVentas() {
  if (!$("#mvMes").value) $("#mvMes").value = today().slice(0, 7);
  const ym = $("#mvMes").value, ini = monthIni(ym), fin = monthFin(ym), vid = S.perfil.vendedor_id;
  $("#mvTitulo").textContent = `Mis ventas · ${vid ? vendName(vid) : S.perfil.nombre} · ${monthName(ym)}`;
  if (!vid) { $("#mvKpis").innerHTML = `<div class="msg info">Su usuario todavía no está asociado a un vendedor. Pida al administrador que lo asocie.</div>`; ["#mvCierre", "#mvDiario", "#mvCalc", "#mvCobradas", "#mvVentas", "#mvPend", "#mvHist"].forEach(s => $(s).innerHTML = ""); return; }
  if (!S.loaded) return;
  const mias = S.docs.filter(d => d.vendedor_id === vid);
  const vendidas = mias.filter(d => d.fecha >= ini && d.fecha <= fin);
  const cobradas = mias.filter(d => d.status !== "DESPACHADO" && d.fecha_pago && d.fecha_pago >= ini && d.fecha_pago <= fin);
  const pend = mias.filter(d => d.status === "DESPACHADO");
  const porPagar = lineasComision(vid, ym);
  const pagada = S.comisiones.filter(c => c.vendedor_id === vid && c.mes === ini);
  const c = calcComision(porPagar, tasaDeMes(ym));
  const s = (rows, m) => rows.filter(d => mon(d) === m).reduce((a, d) => a + d.monto, 0);
  $("#mvKpis").innerHTML = `
    <div class="kpi k-tot"><span class="lbl">Vendido en el mes</span><span class="val">${money(s(vendidas, "USD"), "USD")}</span><span class="sub">${vendidas.length} líneas${s(vendidas, "BS") ? ` · además ${money(s(vendidas, "BS"), "BS")}` : ""}</span></div>
    <div class="kpi k-ok"><span class="lbl">Cobrado en el mes</span><span class="val">${money(s(cobradas, "USD"), "USD")}</span><span class="sub">${cobradas.length} líneas${s(cobradas, "BS") ? ` · además ${money(s(cobradas, "BS"), "BS")}` : ""}</span></div>
    <div class="kpi k-pend"><span class="lbl">Pendiente por cobrar (total)</span><span class="val">${money(s(pend, "USD"), "USD")}</span><span class="sub">${pend.length} líneas · no generan comisión todavía</span></div>
    <div class="kpi k-ok"><span class="lbl">Comisión ${PCT}% del mes</span><span class="val big">${pagada.length ? money(pagada.reduce((a, p) => a + num(p.comision_usd), 0), "USD") : (c.comUsd == null ? "—" : money(c.comUsd, "USD"))}</span><span class="sub">${pagada.length ? "Pagada" : "Se paga el mes siguiente"}</span></div>`;
  $("#mvTasaHoy").innerHTML = tasaHoyHTML(ym);
  $("#mvCierre").innerHTML = cierreTxt(ym);
  $("#mvDiario").innerHTML = diarioHTML(vid, ym);
  $("#mvCalc").innerHTML = (pagada.length ? pagada.map(p => `<div class="msg ok" style="margin-bottom:10px">Comisión de ${monthName(ym)} pagada el ${fdate(p.pagado_en)}: <b>${money(p.comision_bs, "BS")}</b> (${money(p.comision_usd, "USD")} a tasa BCV ${nf4.format(p.tasa_bcv)}).</div>`).join("") : "")
    + (porPagar.length ? atrasHTML(porPagar, ym) + calcHTML(c, ym) + `<p class="muted" style="font-size:.8rem;margin:10px 0 0">El monto en bolívares se calcula con la tasa BCV del ${fdate(fechaTasa(ym))}${tasaDeMes(ym) ? "" : ", que aún no está registrada"}.</p>` : (pagada.length ? "" : empty("No hay ventas cobradas pendientes de comisión hasta este mes.")));
  $("#mvCobradas").innerHTML = tablaDespachos(cobradas, null, "No cobró ventas en este mes.");
  $("#mvVentas").innerHTML = tablaDespachos(vendidas, null, "No hay ventas despachadas en este mes.");
  $("#mvPend").innerHTML = tablaDespachos(pend, null, "No tiene ventas pendientes por cobrar.");
  const hist = S.comisiones.filter(p => p.vendedor_id === vid).sort((a, b) => b.mes.localeCompare(a.mes));
  $("#mvHist").innerHTML = hist.length ? `<table><thead><tr><th>Mes cobrado</th><th class="n">Ventas</th><th class="n">Base USD</th><th class="n">${PCT}% USD</th><th class="n">Tasa BCV</th><th class="n">Pagado Bs.</th><th>Pagado el</th></tr></thead><tbody>
    ${hist.map(p => `<tr><td>${monthName(p.mes.slice(0, 7))}</td><td class="n">${p.lineas}</td><td class="n">${nf.format(p.base_usd)}</td><td class="n">${nf.format(p.comision_usd)}</td><td class="n">${nf4.format(p.tasa_bcv)}</td><td class="n"><b>${nf.format(p.comision_bs)}</b></td><td>${fdate(p.pagado_en)}</td></tr>`).join("")}</tbody></table>` : empty("Aún no tiene comisiones pagadas.");
}
$("#mvMes").addEventListener("change", renderMisVentas);

/* ====================== Administración ====================== */
function renderAdmin() {
  const vOpts = `<option value="">— Ninguno —</option>` + S.vendedores.map(v => `<option value="${v.id}">${esc(v.nombre)}</option>`).join("");
  $("#aUsuarios").innerHTML = S.perfiles.length ? `<table><thead><tr><th>Nombre</th><th>Rol</th><th>Vendedor</th><th>Activo</th></tr></thead><tbody>
    ${S.perfiles.map(p => `<tr><td>${esc(p.nombre)}<span class="sub">${esc(p.correo)}</span></td>
      <td><select data-urol="${p.id}" ${p.id === S.user.id ? "disabled" : ""}><option value="vendedor" ${p.rol === "vendedor" ? "selected" : ""}>Vendedor</option><option value="operadora" ${p.rol === "operadora" ? "selected" : ""}>Operadora</option><option value="admin" ${p.rol === "admin" ? "selected" : ""}>Administrador</option></select></td>
      <td><select data-uvend="${p.id}">${vOpts.replace(`value="${p.vendedor_id}"`, `value="${p.vendedor_id}" selected`)}</select></td>
      <td><input type="checkbox" data-uact="${p.id}" ${p.activo ? "checked" : ""} ${p.id === S.user.id ? "disabled" : ""} aria-label="Activo"></td></tr>`).join("")}</tbody></table>` : empty("Sin usuarios.");
  $("#aVendedores").innerHTML = S.vendedores.length ? `<table><thead><tr><th>Vendedor</th><th class="n">Ventas registradas</th><th>Activo</th></tr></thead><tbody>
    ${S.vendedores.map(v => `<tr><td>${esc(v.nombre)}</td><td class="n">${S.docs.filter(d => d.vendedor_id === v.id).length}</td><td><input type="checkbox" data-vact="${v.id}" ${v.activo ? "checked" : ""} aria-label="Activo"></td></tr>`).join("")}</tbody></table>` : empty("Agregue el primer vendedor.");
  renderClientesDup();
  const tasas = [...S.tasas].sort((a, b) => b[0].localeCompare(a[0]));
  $("#aTasas").innerHTML = tasas.length ? `<table><thead><tr><th>Fecha</th><th class="n">Bs. por USD</th></tr></thead><tbody>${tasas.map(([f, t]) => `<tr><td>${fdate(f)}</td><td class="n">${nf4.format(t)}</td></tr>`).join("")}</tbody></table>` : empty("Sin tasas registradas.");
  if (!$("#aTasaFecha").value) $("#aTasaFecha").value = today();
  if (!$("#aProductos").contains(document.activeElement)) {
    $("#aProductos").innerHTML = `<table><thead><tr><th>UMB</th><th>Descripción en la nota de entrega</th><th class="n">Precio USD sin IVA</th><th>Activo</th><th></th></tr></thead><tbody>
    ${(S.productosRaw || []).map(r => { const u = r.umb, usado = S.docs.some(d => d.umb === u); return `<tr><td><span class="code">${esc(u)}</span></td><td><input data-prod="${esc(u)}" value="${esc(descProd(u))}" aria-label="Descripción de ${esc(u)}"></td><td><input data-precio="${esc(u)}" type="number" step="0.0001" min="0" inputmode="decimal" value="${precioUsd(u) ?? ""}" placeholder="—" style="text-align:right;max-width:120px" aria-label="Precio de ${esc(u)}"></td><td><input type="checkbox" data-pact="${esc(u)}" ${r.activo !== false ? "checked" : ""} aria-label="Activo ${esc(u)}" title="Si lo desactiva, deja de aparecer al registrar despachos"></td><td>${usado ? "" : `<button type="button" class="btn small" data-pdel="${esc(u)}" title="Eliminar (solo si no tiene despachos)">Eliminar</button>`}</td></tr>`; }).join("")}</tbody></table>`;
  }
  if (S.empresa && !$("#formEmpresa").contains(document.activeElement)) { const e = S.empresa; $("#emNombre").value = e.nombre || ""; $("#emMarca").value = e.marca || ""; $("#emRif").value = e.rif || ""; $("#emTel").value = e.telefono || ""; $("#emDir").value = e.direccion || ""; }
}
let dupGrupos = [];
function renderClientesDup() {
  if (!$("#aClientes") || $("#aClientes").contains(document.activeElement)) return;
  const cnt = new Map(); S.docs.forEach(d => cnt.set(d.cliente, (cnt.get(d.cliente) || 0) + 1));
  const nombres = [...cnt.keys()].sort((a, b) => a.localeCompare(b)), usado = new Set(); dupGrupos = [];
  nombres.forEach((n, i) => {
    if (usado.has(n)) return;
    const g = [n]; nombres.slice(i + 1).forEach(m => { if (!usado.has(m) && g.some(x => parecidos(x, m))) g.push(m); });
    if (g.length > 1) { g.forEach(x => usado.add(x)); dupGrupos.push(g); }
  });
  $("#aClientes").innerHTML = dupGrupos.length ? `<table><thead><tr><th>Nombres encontrados</th><th>Nombre correcto</th><th></th></tr></thead><tbody>${dupGrupos.map((g, i) => `<tr><td>${g.map(n => `${esc(n)} <span class="muted">(${cnt.get(n)} ${cnt.get(n) === 1 ? "línea" : "líneas"})</span>`).join("<br>")}</td>
    <td><select data-dupsel="${i}">${g.map(n => `<option value="${esc(n)}"${n === g.slice().sort((a, b) => cnt.get(b) - cnt.get(a))[0] ? " selected" : ""}>${esc(n)}</option>`).join("")}</select></td>
    <td><button class="btn small primary" data-unificar="${i}">Unificar</button></td></tr>`).join("")}</tbody></table>` : empty("No se encontraron clientes con nombres parecidos.");
}
async function unificarClientes(i) {
  const g = dupGrupos[i], destino = document.querySelector(`[data-dupsel="${i}"]`)?.value; if (!g || !destino) return;
  if (!confirm(`¿Unificar ${g.length} nombres en «${destino}»?\nTodas las ventas, notas y abonos pasarán a ese nombre.`)) return;
  const { data, error } = await sb.rpc("unificar_cliente", { p_origenes: g.filter(n => n !== destino), p_destino: destino });
  if (error) return msg("#aCliMsg", "err", "No se pudo unificar: " + errTxt(error));
  toast(`Clientes unificados en «${destino}» (${data} ${data === 1 ? "línea actualizada" : "líneas actualizadas"}).`); cargarTodo();
}
async function cargarHistorial() {
  let q = sb.from("historial").select("*").order("fecha", { ascending: false }).limit(300);
  if ($("#aHistTabla").value) q = q.eq("tabla", $("#aHistTabla").value);
  const { data, error } = await q;
  if (error) { $("#aHist").innerHTML = empty("No se pudo cargar el historial."); return; }
  const OP = { INSERT: "Creó", UPDATE: "Modificó", DELETE: "Eliminó" };
  const cambios = h => {
    if (h.operacion !== "UPDATE") return `<pre class="json">${esc(JSON.stringify(h.despues || h.antes))}</pre>`;
    const ks = Object.keys(h.despues || {}).filter(k => JSON.stringify(h.antes?.[k]) !== JSON.stringify(h.despues?.[k]) && k !== "actualizado_en");
    return ks.map(k => `<div><b>${esc(k)}</b>: ${esc(h.antes?.[k] ?? "—")} → ${esc(h.despues?.[k] ?? "—")}</div>`).join("") || "<span class='muted'>Sin cambios de datos</span>";
  };
  $("#aHist").innerHTML = data.length ? `<table><thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Acción</th><th>Tabla</th><th>Detalle</th></tr></thead><tbody>
    ${data.map(h => `<tr><td class="num" style="text-align:left">${fdt(h.fecha)}</td><td>${esc(h.usuario_correo || "Sistema")}</td><td>${OP[h.operacion] || h.operacion}</td><td>${esc(h.tabla)}</td><td style="min-width:260px;font-size:.78rem">${cambios(h)}</td></tr>`).join("")}</tbody></table>` : empty("Sin movimientos registrados.");
}
async function cargarEventos() {
  const { data, error } = await sb.from("eventos").select("*").order("fecha", { ascending: false }).limit(200);
  if (error) { $("#aEventos").innerHTML = empty("No se pudo cargar la actividad."); return; }
  const nom = id => S.perfiles.find(p => p.id === id)?.nombre || id;
  const TXT = { inicio_sesion: "Inició sesión", cierre_sesion: "Cerró sesión", exportacion: "Descargó un reporte", comision_pagada: "Registró pago de comisión", comision_anulada: "Anuló pago de comisión", tasa_guardada: "Guardó tasa BCV", nota_entrega: "Generó nota de entrega", nota_anulada: "Anuló nota de entrega", abono_registrado: "Registró abono", abono_anulado: "Anuló abono", clientes_unificados: "Unificó clientes" };
  $("#aEventos").innerHTML = data.length ? `<table><thead><tr><th>Fecha y hora</th><th>Usuario</th><th>Actividad</th><th>Detalle</th></tr></thead><tbody>
    ${data.map(e => `<tr><td class="num" style="text-align:left">${fdt(e.fecha)}</td><td>${esc(nom(e.usuario))}</td><td>${TXT[e.tipo] || esc(e.tipo)}</td><td><pre class="json">${esc(e.detalle ? JSON.stringify(e.detalle) : "")}</pre></td></tr>`).join("")}</tbody></table>` : empty("Sin actividad registrada.");
}
$("#aHistCargar").addEventListener("click", cargarHistorial);
$("#aHistTabla").addEventListener("change", cargarHistorial);
$("#formVend").addEventListener("submit", async e => {
  e.preventDefault(); const nombre = $("#aVendNombre").value.trim().replace(/\s+/g, " ");
  if (!nombre) return toast("Indique el nombre del vendedor.");
  const { error } = await sb.from("vendedores").insert({ nombre });
  if (error) return toast(/duplicate/i.test(errTxt(error)) ? "Ya existe un vendedor con ese nombre." : "No se pudo agregar: " + errTxt(error));
  $("#aVendNombre").value = ""; toast(`Vendedor ${nombre} agregado.`); cargarTodo();
});
$("#formEmpresa").addEventListener("submit", async ev => {
  ev.preventDefault();
  const f = id => $(id).value.trim().replace(/\s+/g, " "), nombre = f("#emNombre");
  if (!nombre) return msg("#emMsg", "err", "Indique el nombre de la empresa.");
  const { error } = await sb.from("empresa").update({ nombre, marca: f("#emMarca"), rif: f("#emRif"), telefono: f("#emTel"), direccion: f("#emDir"), actualizado_en: new Date().toISOString() }).eq("id", 1);
  if (error) return msg("#emMsg", "err", "No se pudo guardar: " + errTxt(error));
  msg("#emMsg", "ok", "Datos guardados. Las notas nuevas saldrán con ellos."); cargarTodo();
});
$("#formTasa").addEventListener("submit", e => { e.preventDefault(); guardarTasa($("#aTasaFecha").value, num($("#aTasaValor").value)).then(ok => ok && ($("#aTasaValor").value = "")); });
const upd2 = async (table, col, id, patch, ok) => { const { error } = await sb.from(table).update(patch).eq(col, id); toast(error ? "No se pudo guardar: " + errTxt(error) : ok); cargarTodo(); };
function refrescarUmbs() {
  document.querySelectorAll("select.umb").forEach(sel => {
    const v = sel.value, optTxt = u => precioUsd(u) != null ? `${descProd(u)} (${u})` : u;
    sel.innerHTML = UMBS.map(c => `<option value="${esc(c)}">${esc(optTxt(c))}</option>`).join("");
    if (v && UMBS.includes(v)) sel.value = v;
  });
  const todos = (S.productosRaw || []).map(p => p.umb);
  if (todos.length) { const ev = $("#eUmb").value; $("#eUmb").innerHTML = opts(todos); if (ev && todos.includes(ev)) $("#eUmb").value = ev; }
}
$("#formProd").addEventListener("submit", async e => {
  e.preventDefault();
  const umb = $("#pUmb").value.trim().replace(/\s+/g, " ").toUpperCase(), desc = $("#pDesc").value.trim().replace(/\s+/g, " ") || umb, pv = $("#pPrecio").value.trim();
  const precio = pv === "" ? null : parseFloat(pv);
  if (!umb || umb.length > 30) return msg("#pMsg", "err", "Escriba el código (UMB) del producto, de hasta 30 caracteres.");
  if (precio !== null && !(precio >= 0 && precio < 100000)) return msg("#pMsg", "err", "Indique un precio válido en USD.");
  if ((S.productosRaw || []).some(p => p.umb === umb)) return msg("#pMsg", "err", `El código ${umb} ya existe. Edítelo en la tabla de abajo.`);
  $("#pBtn").disabled = true;
  const { error } = await sb.from("productos").insert({ umb, descripcion: desc, precio_usd: precio, activo: true });
  $("#pBtn").disabled = false;
  if (error) return msg("#pMsg", "err", "No se pudo guardar: " + errTxt(error));
  msg("#pMsg", "ok", `Producto ${umb} agregado. Ya sale al registrar despachos.`); $("#formProd").reset(); cargarTodo();
});
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-pdel]"); if (!b) return;
  const u = b.dataset.pdel; if (!confirm(`¿Eliminar el producto ${u}? Esta acción no se puede deshacer.`)) return;
  const { error } = await sb.from("productos").delete().eq("umb", u);
  toast(error ? "No se pudo eliminar (¿tiene despachos?): " + errTxt(error) : `Producto ${u} eliminado.`); cargarTodo();
});
document.addEventListener("change", async e => {
  const t = e.target, upd = async (table, id, patch, ok) => { const { error } = await sb.from(table).update(patch).eq("id", id); toast(error ? "No se pudo guardar: " + errTxt(error) : ok); cargarTodo(); };
  if (t.dataset.urol) upd("perfiles", t.dataset.urol, { rol: t.value }, "Rol actualizado.");
  if (t.dataset.uvend !== undefined && t.matches("[data-uvend]")) upd("perfiles", t.dataset.uvend, { vendedor_id: t.value || null }, "Vendedor asociado.");
  if (t.dataset.uact) upd("perfiles", t.dataset.uact, { activo: t.checked }, t.checked ? "Usuario activado." : "Usuario desactivado.");
  if (t.dataset.vact) upd("vendedores", t.dataset.vact, { activo: t.checked }, "Vendedor actualizado.");
  if (t.dataset.prod) {
    const descripcion = t.value.trim().replace(/\s+/g, " ") || t.dataset.prod;
    const { error } = await sb.from("productos").upsert({ umb: t.dataset.prod, descripcion });
    if (error) return toast("No se pudo guardar: " + errTxt(error));
    S.productos.set(t.dataset.prod, descripcion); toast(`${t.dataset.prod}: «${descripcion}» guardado.`);
  }
  if (t.dataset.pact) upd2("productos", "umb", t.dataset.pact, { activo: t.checked }, t.checked ? "Producto activado." : "Producto desactivado: ya no sale al registrar despachos.");
  if (t.dataset.precio) {
    const v = t.value.trim() === "" ? null : parseFloat(t.value);
    if (v !== null && !(v >= 0 && v < 100000)) return toast("Indique un precio válido en USD.");
    const { error } = await sb.from("productos").update({ precio_usd: v }).eq("umb", t.dataset.precio);
    if (error) return toast("No se pudo guardar: " + errTxt(error));
    if (v === null) S.precios.delete(t.dataset.precio); else S.precios.set(t.dataset.precio, v);
    toast(`${t.dataset.precio}: precio USD ${v === null ? "quitado" : nf4.format(v) + " sin IVA"} guardado. Se aplica a los despachos nuevos.`);
  }
});

/* ====================== Nuevo despacho ====================== */
let notaTouched = false, statusTouched = false, seq = 0;
function fillSelects() {
  const vOpts = S.vendedores.filter(v => v.activo).map(v => `<option value="${v.id}">${esc(v.nombre)}</option>`).join("");
  $("#nVend").innerHTML = `<option value="" disabled selected>Seleccione…</option>` + vOpts;
  $("#eVend").innerHTML = `<option value="">— Ninguno —</option>` + S.vendedores.map(v => `<option value="${v.id}">${esc(v.nombre)}</option>`).join("");
}
async function refreshFormLists() {
  const clients = [...new Map([...S.docs.map(d => [norm(d.cliente), d.cliente]), ...[...S.clientes.values()].map(c => [norm(c.nombre), c.nombre])]).values()].sort((a, b) => a.localeCompare(b));
  const dl = clients.map(c => `<option value="${esc(c)}"></option>`).join("");
  if ($("#listaClientes").innerHTML !== dl) $("#listaClientes").innerHTML = dl;
  if (!notaTouched && S.loaded && S.tab === "nuevo") { const { data } = await sb.rpc("siguiente_nota"); if (data && !notaTouched) $("#nNota").value = data; }
}
function suggestPrice(cliente, umb, moneda) {
  const c = norm(cliente); let own = null, any = null;
  for (const d of S.docs) {
    if (d.umb !== umb || mon(d) !== moneda) continue;
    if (!any || d.fecha > any.fecha) any = d;
    if (c && norm(d.cliente) === c && (!own || d.fecha > own.fecha)) own = d;
  }
  if (own) return { precio: own.precio, from: `Último precio a este cliente (${fdate(own.fecha)})` };
  if (any) return { precio: any.precio, from: `Último precio usado para ${umb} (${fdate(any.fecha)})` };
  return null;
}
/** Precio del catálogo (brochure) sin IVA. En Bs. se convierte con la tasa BCV de la fecha del despacho. */
const precioUsd = umb => S.precios?.get(umb) ?? CATALOGO[umb]?.precio ?? null;
function precioCatalogo(umb, moneda, fecha) {
  const c = precioUsd(umb) == null ? null : { precio: precioUsd(umb) }; if (!c) return null;
  if (moneda !== "BS") return { precio: c.precio, from: "Precio de catálogo sin IVA (brochure 2026)." };
  const t = tasaPara(fecha);
  if (!(t.tasa > 0)) return { precio: null, from: "Venta en Bs.: falta registrar la tasa BCV (Administración › Tasas BCV) o escriba el precio en Bs." };
  return { precio: round2(c.precio * t.tasa), from: `Catálogo USD ${nf4.format(c.precio)} × tasa BCV ${nf4.format(t.tasa)} (${fdate(t.fecha)}), sin IVA.` };
}
function addLine() {
  const i = ++seq, el = document.createElement("div"); el.className = "line";
  const optTxt = u => precioUsd(u) != null ? `${descProd(u)} (${u})` : u;
  el.innerHTML = `<label class="f">Producto <span class="req">*</span><select class="umb" id="l${i}-umb">${UMBS.map(c => `<option value="${esc(c)}">${esc(optTxt(c))}</option>`).join("")}</select></label>
    <label class="f">Cantidad <span class="req">*</span><input class="cant" id="l${i}-cant" type="number" min="0" step="any" inputmode="decimal"></label>
    <label class="f"><span class="lblprecio">Precio sin IVA</span> <span class="req">*</span><input class="precio" id="l${i}-precio" type="number" min="0" step="0.01" inputmode="decimal"></label>
    <label class="ivachk"><input type="checkbox" class="iva"><span>+ IVA ${IVA_PCT}%</span></label>
    <div class="monto" aria-live="polite">—</div>
    <button type="button" class="iconbtn" data-rm aria-label="Quitar producto" title="Quitar producto">✕</button><div class="hint"></div>`;
  $("#lines").append(el); fillPrice(el, true); aplicarSinCobro(); recalc();
}
function fillPrice(el, force) {
  const pr = el.querySelector(".precio"); if (!force && pr.dataset.touched) return;
  const umb = el.querySelector(".umb").value, moneda = $("#nMoneda").value;
  const s = precioCatalogo(umb, moneda, $("#nFecha").value || today()) || suggestPrice($("#nCliente").value, umb, moneda);
  pr.value = s && s.precio != null ? s.precio : ""; delete pr.dataset.touched;
  el.querySelector(".hint").textContent = s ? s.from : "Sin precio anterior para este producto en esta moneda: indíquelo.";
}
/** Totales de una lista de líneas {total, iva}: el IVA es el 16% de la base imponible (suma de las líneas con IVA). */
function totalesIva(lineas) {
  const sub = round2(lineas.reduce((a, l) => a + l.total, 0));
  const baseImp = round2(lineas.filter(l => l.iva).reduce((a, l) => a + l.total, 0));
  const iva = round2(baseImp * IVA_PCT / 100);
  return { sub, baseImp, iva, total: round2(sub + iva) };
}
/** Reposición, obsequio y degustación: no se cobran. Quedan VALIDADO y el monto es solo un valor referencial en USD. */
const esSinCobro = () => S.full && SIN_COBRO.includes($("#nResp").value);
function aplicarSinCobro() {
  const on = esSinCobro();
  if (on) { $("#nMoneda").value = "USD"; $("#nStatus").value = "VALIDADO"; statusTouched = true; }
  $("#nMoneda").disabled = on; $("#nStatus").disabled = on;
  $$(".line").forEach(el => {
    el.querySelector(".lblprecio").textContent = on ? "Valor referencial USD (no se cobra)" : "Precio sin IVA";
    const iva = el.querySelector(".iva"); if (on) iva.checked = false; iva.disabled = on;
  });
  $("#nSinCobroAviso").hidden = !on;
}
function recalc() {
  const m = $("#nMoneda").value, lineas = [];
  $$(".line").forEach(el => {
    const c = parseFloat(el.querySelector(".cant").value), p = parseFloat(el.querySelector(".precio").value), conIva = el.querySelector(".iva").checked;
    const v = c > 0 && p >= 0 ? round2(c * p) : null;
    el.querySelector(".monto").innerHTML = v == null ? "—" : money(v, m) + (conIva ? `<small class="ivamt">+ IVA ${nf.format(round2(v * IVA_PCT / 100))}</small>` : "");
    if (v != null) lineas.push({ total: v, iva: conIva });
  });
  const t = totalesIva(lineas), sufijo = m === "BS" ? " (BCV)" : "";
  $("#nTotal").textContent = esSinCobro() ? `Sin costo · valor referencial ${money(t.total, "USD")}` : money(t.total, m) + sufijo;
  $("#nDesglose").textContent = t.iva ? `Subtotal ${money(t.sub, m)} · Base imponible ${money(t.baseImp, m)} · IVA ${IVA_PCT}% ${money(t.iva, m)}` : "Sin IVA";
}
function updateVence() {
  const c = document.querySelector("input[name=cond]:checked")?.value, f = $("#nFecha").value;
  $("#nVence").textContent = !c ? "Seleccione si la venta es de contado o a crédito." : `Fecha de vencimiento del pago: ${fdate(addDays(f || today(), c === "CONTADO" ? 0 : DIAS_CREDITO))}. Si no se registra el pago antes de esa fecha, aparecerá en rojo como VENCIDO.`;
  if (c === "CONTADO" && S.full && !$("#nFPago").value) $("#nFPago").value = f || today();
}
function autoStatus() { if (!statusTouched) $("#nStatus").value = $("#nFPago").value && $("#nRef").value.trim() ? "VALIDADO" : "DESPACHADO"; }
function validFecha(f, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f || "")) return `Indique la ${label}.`;
  const dd = diffDays(today(), f);
  if (dd < -1) return `La ${label} (${fdate(f)}) es posterior a hoy. Verifique el día, el mes y el año.`;
  if (dd > 120) return `La ${label} (${fdate(f)}) tiene más de cuatro meses. Verifique el día, el mes y el año.`;
  return "";
}
$("#formNuevo").addEventListener("submit", async ev => {
  ev.preventDefault(); msg("#nMsg", "", "");
  const fail = t => { msg("#nMsg", "err", t); $("#nMsg").scrollIntoView({ block: "nearest" }); };
  const fecha = $("#nFecha").value, cliente = $("#nCliente").value.trim().replace(/\s+/g, " "), nota = $("#nNota").value.trim().toUpperCase();
  const responsable = S.full ? $("#nResp").value : "VENDEDOR";
  const vendedor_id = S.full ? (responsable === "VENDEDOR" ? $("#nVend").value : null) : S.perfil.vendedor_id;
  const moneda = $("#nMoneda").value, condicion = document.querySelector("input[name=cond]:checked")?.value;
  const sinCobro = SIN_COBRO.includes(responsable), status = sinCobro ? "VALIDADO" : S.full ? $("#nStatus").value : "DESPACHADO";
  const exento = status === "VALIDADO" && SIN_COBRO.includes(responsable); // reposición, obsequio y degustación no se cobran
  const fecha_pago = S.full && status !== "DESPACHADO" ? ($("#nFPago").value || (exento ? fecha : "")) : null, referencia = S.full && status !== "DESPACHADO" ? ($("#nRef").value.trim() || (exento ? "SIN COBRO" : "")) : null;
  let e = validFecha(fecha, "fecha de despacho"); if (e) return fail(e);
  if (!cliente) return fail("Indique el nombre del cliente.");
  if (!nota) return fail("Indique el N° de factura o nota de entrega (escriba S/NT si no tiene).");
  if (S.full && !/^S\/?NT$/i.test(nota)) { const used = S.docs.find(d => (d.nota || "").toUpperCase() === nota); if (used) return fail(`El N° ${nota} ya está registrado para ${used.cliente} con fecha ${fdate(used.fecha)}. Verifique el número.`); }
  if (!responsable) return fail("Seleccione el responsable.");
  if (responsable === "VENDEDOR" && !vendedor_id) return fail(S.full ? "Seleccione el vendedor." : "Su usuario no está asociado a un vendedor. Pida al administrador que lo asocie.");
  if (!condicion) return fail("Indique si la venta es de contado o a crédito.");
  if (status === "VALIDADO" && (!fecha_pago || !referencia)) return fail("Para el status VALIDADO indique la fecha de pago y el número de referencia.");
  if (fecha_pago) { e = validFecha(fecha_pago, "fecha de pago"); if (e) return fail(e); }
  const filas = [];
  for (const el of $$(".line")) {
    const umb = el.querySelector(".umb").value, cantidad = parseFloat(el.querySelector(".cant").value), precio = parseFloat(el.querySelector(".precio").value);
    if (!(cantidad > 0)) return fail(`Indique la cantidad de ${umb}.`);
    if (!(precio >= 0)) return fail(`Indique el precio de ${umb}.`);
    if (moneda === "USD" && precio > 100) return fail(`El precio de ${umb} (${nf.format(precio)}) parece estar en bolívares. Cambie la moneda a Bs. o corrija el precio.`);
    filas.push({ fecha, cliente, cantidad, umb, precio: sinCobro ? 0 : precio, precio_ref: sinCobro ? precio : 0, moneda, status, fecha_pago, referencia, nota: /^S\/?NT$/i.test(nota) ? "S/NT" : nota, responsable, observacion: $("#nObs").value.trim() || null, condicion, vendedor_id, iva: sinCobro ? false : el.querySelector(".iva").checked });
  }
  if (!filas.length) return fail("Agregue al menos un producto.");
  if (!S.clientes.has(norm(cliente)) && !S.docs.some(d => norm(d.cliente) === norm(cliente))) {
    const nombres = [...new Set([...S.docs.map(d => d.cliente), ...[...S.clientes.values()].map(c => c.nombre)])];
    const sim = nombres.find(n => parecidos(n, cliente));
    if (sim && confirm(`Ya existe un cliente llamado «${sim}», muy parecido a «${cliente}».\n\nAceptar = es el mismo cliente (se usa «${sim}»).\nCancelar = es un cliente distinto (se crea como nuevo).`)) {
      $("#nCliente").value = sim; filas.forEach(f => f.cliente = sim);
    }
  }
  const venc = vencidosDe(cliente);
  if (venc && !confirm(`⚠ ${textoVencido(venc)}\n\n¿Desea registrar este despacho de todos modos?`)) return;
  $("#nSave").disabled = true;
  // Número correlativo: lo asigna la base de datos en el momento de guardar, así dos personas nunca reciben el mismo.
  if (!notaTouched && /^N\/E\d+$/.test(nota)) {
    const { data: asignada, error: errN } = await sb.rpc("reservar_nota");
    if (errN || !asignada) { $("#nSave").disabled = false; return fail("No se pudo asignar el número de nota: " + errTxt(errN)); }
    filas.forEach(f => f.nota = asignada);
  }
  const { data: creadas, error } = await sb.from("despachos").insert(filas).select("id");
  $("#nSave").disabled = false;
  if (error) return fail("No se pudo guardar: " + errTxt(error));
  await guardarCliente(filas[0].cliente, { rif: $("#nRif").value, telefono: $("#nTel").value, direccion: $("#nDir").value });
  toast(`Despacho ${filas[0].nota} registrado (${filas.length} ${filas.length === 1 ? "producto" : "productos"}).`);
  $("#lines").innerHTML = ""; ["#nObs", "#nCliente", "#nRef", "#nFPago", "#nRif", "#nTel", "#nDir"].forEach(s => $(s).value = "");
  $$("input[name=cond]").forEach(r => r.checked = false);
  notaTouched = false; statusTouched = false; autoStatus(); updateVence(); addLine();
  await cargarTodo();
  const ids = new Set((creadas || []).map(r => r.id)), nuevas = S.docs.filter(d => ids.has(d.id));
  if (nuevas.length) abrirNota(nuevas, true);
});

/* ====================== Clientes ====================== */
/** Guarda RIF, teléfono y dirección del cliente (solo los campos con datos, para no borrar lo ya guardado). */
async function guardarCliente(nombre, datos) {
  const patch = Object.fromEntries(Object.entries(datos).map(([k, v]) => [k, String(v || "").trim().replace(/\s+/g, " ")]).filter(([, v]) => v));
  const previo = S.clientes.get(norm(nombre));
  if (!Object.keys(patch).length || (previo && Object.entries(patch).every(([k, v]) => previo[k] === v))) return;
  const { data, error } = previo
    ? await sb.from("clientes").update(patch).eq("id", previo.id).select().maybeSingle()
    : await sb.from("clientes").insert({ nombre: nombre.trim().replace(/\s+/g, " "), ...patch }).select().maybeSingle();
  if (error) return toast("No se pudieron guardar los datos del cliente: " + errTxt(error));
  if (data) S.clientes.set(norm(data.nombre), data);
}
$("#nCliente").addEventListener("change", () => {
  const c = S.clientes.get(norm($("#nCliente").value)); if (!c) return;
  [["#nRif", c.rif], ["#nTel", c.telefono], ["#nDir", c.direccion]].forEach(([s, v]) => { if (!$(s).value && v) $(s).value = v; });
});

/* ====================== Nota de entrega ====================== */
let notaCtx = null;
/** Líneas que forman la misma nota de entrega (mismo N° y cliente; si no tiene número, además el mismo día). */
function lineasDeNota(d) {
  return S.docs.filter(x => x.nota === d.nota && norm(x.cliente) === norm(d.cliente) && (!sinNumero(d.nota) || x.fecha === d.fecha))
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.creado_en).localeCompare(String(b.creado_en)));
}
/** Tasa BCV registrada para la fecha o, si no hay, la más reciente anterior. */
function tasaPara(fecha) {
  if (S.tasas.get(fecha)) return { fecha, tasa: S.tasas.get(fecha) };
  const prev = [...S.tasas].filter(([f]) => f <= fecha).sort((a, b) => b[0].localeCompare(a[0]))[0] || [...S.tasas].sort((a, b) => b[0].localeCompare(a[0]))[0];
  return prev ? { fecha: prev[0], tasa: prev[1] } : { fecha, tasa: null };
}
function abrirNota(rows, preguntar) {
  const d0 = rows[0], monedas = new Set(rows.map(mon)), hayBs = monedas.has("BS"), mixta = monedas.size > 1;
  notaCtx = { rows };
  $("#ntTitulo").textContent = preguntar ? "¿Desea generar la nota de entrega?" : "Nota de entrega";
  $("#ntSub").textContent = `${d0.nota} · ${d0.cliente} · ${fdate(d0.fecha)}`;
  const tt = m => { const r = rows.filter(d => mon(d) === m).map(d => ({ total: d.monto, iva: d.iva })); return r.length ? totalesIva(r) : null; };
  const tot = { USD: tt("USD"), BS: tt("BS") }, hayIva = rows.some(d => d.iva);
  const celdaTot = m => tot[m] ? moneyHTML(tot[m].total, m) + (tot[m].iva ? `<span class="sub">incluye IVA ${nf.format(tot[m].iva)}</span>` : "") : "";
  $("#ntResumen").innerHTML = `<div class="tbl"><table><thead><tr><th class="n">Cant.</th><th>Producto</th><th class="n">Precio</th><th class="n">Total</th><th>IVA</th></tr></thead><tbody>
    ${rows.map(d => `<tr><td class="n">${qf.format(d.cantidad)}</td><td><span class="code">${esc(d.umb)}</span> ${esc(descProd(d.umb) !== d.umb ? descProd(d.umb) : "")}</td><td class="n">${nf4.format(d.precio)}</td><td class="n">${moneyHTML(d.monto, mon(d))}</td><td>${d.iva ? `${IVA_PCT}%` : ""}</td></tr>`).join("")}
    </tbody><tfoot><tr><td colspan="3">Total a pagar</td><td class="n">${[celdaTot("USD"), celdaTot("BS")].filter(Boolean).join("<br>")}</td><td></td></tr></tfoot></table></div>`;
  $("#ntIvaTxt").textContent = hayIva ? `Los productos marcados con IVA suman el ${IVA_PCT}% sobre su base imponible.` : "Esta nota no lleva IVA: el espacio del I.V.A. queda en blanco.";
  $("#ntMonedaTxt").textContent = !hayBs ? "La venta se registró en USD: la nota se emite en USD."
    : mixta ? "La nota tiene montos en USD y en Bs.: para emitirla en una sola moneda, los Bs. se convierten a USD con la tasa BCV."
    : "La venta se registró en bolívares. ¿Cómo desea emitir la nota?";
  $("#ntMonedaOpc").hidden = !hayBs;
  $$("input[name=ntMon]").forEach(r => { r.checked = r.value === (mixta ? "USD" : "BS"); r.disabled = mixta && r.value === "BS"; });
  const t = tasaPara(d0.fecha);
  $("#ntTasa").value = t.tasa ?? ""; $("#ntTasaFecha").value = t.fecha;
  const c = S.clientes.get(norm(d0.cliente)) || {};
  $("#ntRif").value = c.rif || ""; $("#ntTel").value = c.telefono || ""; $("#ntDir").value = c.direccion || "";
  $("#ntObs").value = [...new Set(rows.map(d => d.observacion).filter(Boolean))].join(" · ");
  $("#ntNo").textContent = preguntar ? "Ahora no" : "Cancelar";
  msg("#ntMsg", "", ""); ntTasaVisible();
  // Despacho recién guardado y sin bolívares: no hay nada que decidir, la nota sale lista para imprimir.
  if (preguntar && !hayBs) return generarNota();
  $("#dlgNota").showModal();
}
function ntTasaVisible() {
  const hayBs = notaCtx?.rows.some(d => mon(d) === "BS"), usd = document.querySelector("input[name=ntMon]:checked")?.value === "USD";
  $("#ntTasaRow").hidden = !(hayBs && usd);
}
$$("input[name=ntMon]").forEach(r => r.addEventListener("change", ntTasaVisible));
$("#ntTasaHoy").addEventListener("click", async () => {
  try {
    const j = await (await fetch("https://ve.dolarapi.com/v1/dolares/oficial")).json(), t = num(j.promedio);
    if (!(t > 0)) throw new Error("sin dato");
    $("#ntTasa").value = t; $("#ntTasaFecha").value = today();
    msg("#ntMsg", "info", `Tasa BCV de hoy (${fdate(today())}): Bs. ${nf4.format(t)}. Verifique que corresponda a la fecha de la venta.`);
  } catch { msg("#ntMsg", "err", "No se pudo consultar la tasa en línea. Escríbala manualmente."); }
});
$("#formNota").addEventListener("submit", ev => {
  if (ev.submitter?.value !== "ok") return; ev.preventDefault();
  generarNota();
});
async function generarNota() {
  const rows = notaCtx.rows, d0 = rows[0], hayBs = rows.some(d => mon(d) === "BS");
  const moneda = hayBs ? document.querySelector("input[name=ntMon]:checked").value : "USD";
  const convertir = moneda === "USD" && hayBs, tasa = num($("#ntTasa").value), tasaFecha = $("#ntTasaFecha").value || d0.fecha;
  if (convertir && !(tasa > 0)) return msg("#ntMsg", "err", "Indique la tasa BCV para convertir los bolívares a dólares.");
  $("#ntSi").disabled = true;
  await guardarCliente(d0.cliente, { rif: $("#ntRif").value, telefono: $("#ntTel").value, direccion: $("#ntDir").value });
  const lineas = rows.map(d => {
    const conv = convertir && mon(d) === "BS";
    return { cantidad: d.cantidad, concepto: descProd(d.umb), precio: conv ? d.precio / tasa : d.precio, total: conv ? round2(d.monto / tasa) : d.monto, iva: !!d.iva };
  });
  const total = totalesIva(lineas).total;
  const totalBs = round2(rows.filter(d => mon(d) === "BS").reduce((a, d) => a + d.monto, 0));
  const emitidaEn = new Date().toISOString();
  const datos = {
    nota: d0.nota, fecha: d0.fecha, emitida: emitidaEn, condicion: condOf(d0), dias: DIAS_CREDITO, moneda,
    cliente: { nombre: d0.cliente, rif: $("#ntRif").value.trim(), telefono: $("#ntTel").value.trim(), direccion: $("#ntDir").value.trim() },
    lineas, ivaPct: IVA_PCT, conversion: convertir ? { tasa, fecha: tasaFecha, totalOriginal: totalBs } : null,
    observacion: $("#ntObs").value.trim(), referencia: [...new Set(rows.map(d => d.referencia).filter(Boolean))].join(" / "),
    despachadoPor: S.perfil.nombre
  };
  const previa = notaGuardada(d0);
  const { error } = await sb.from("notas_entrega").upsert({
    nota: d0.nota, cliente: d0.cliente, fecha: d0.fecha, moneda, moneda_venta: mon(d0), tasa_bcv: convertir ? tasa : null,
    total, emitida_en: emitidaEn, emitida_por: S.user.id, contenido: datos, veces: (previa?.veces || 0) + 1
  }, { onConflict: "nota,cliente,fecha" });
  if (error) toast("La nota se generó, pero no se pudo guardar su copia fija: " + errTxt(error));
  else { const { data: fresh } = await sb.from("notas_entrega").select("*").eq("nota", d0.nota).eq("fecha", d0.fecha); if (fresh) { S.notas = S.notas.filter(x => !(x.nota === d0.nota && x.fecha === d0.fecha && norm(x.cliente) === norm(d0.cliente))).concat(fresh.filter(x => norm(x.cliente) === norm(d0.cliente))); } }
  logEvento("nota_entrega", { nota: d0.nota, cliente: d0.cliente, moneda, total });
  $("#ntSi").disabled = false; $("#dlgNota").close();
  mostrarNota(datos, notaGuardada(d0));
}
/** Copia fija (guardada) de la nota emitida para esta venta, si existe. */
function notaGuardada(d) { return S.notas.find(x => x.nota === d.nota && x.fecha === d.fecha && norm(x.cliente) === norm(d.cliente)) || null; }
/** Muestra la nota tal como se emitió; el administrador puede reemitirla o anularla. */
function mostrarNota(datos, reg) {
  const anulada = !!reg?.anulada, d0 = { nota: datos.nota, cliente: datos.cliente.nombre, fecha: datos.fecha };
  const html = Documentos.notaHTML({ ...datos, anulada, anuladaMotivo: reg?.anulada_motivo });
  const acciones = [];
  if (S.admin && reg && !anulada) {
    acciones.push({ texto: "Anular esta nota", cls: "danger", fn: () => anularNotaUI(reg) });
    acciones.push({ texto: "Volver a emitir con datos nuevos", fn: () => { Documentos.cerrar(); const rows = lineasDeNota({ nota: d0.nota, cliente: d0.cliente, fecha: d0.fecha }); if (rows.length) abrirNota(rows, false); } });
  }
  Documentos.abrir(html, {
    titulo: `Nota de entrega ${d0.nota} · ${d0.cliente}${anulada ? " (ANULADA)" : ""}`, archivo: `Nota de entrega ${d0.nota} - ${d0.cliente}.pdf`, acciones,
    aviso: anulada ? `Nota anulada${reg.anulada_motivo ? ": " + reg.anulada_motivo : ""}.` : reg ? `Copia fija emitida el ${fdate(String(reg.emitida_en).slice(0, 10))}${reg.veces > 1 ? ` (reemitida ${reg.veces - 1} ${reg.veces === 2 ? "vez" : "veces"})` : ""}. Muestra exactamente lo que se entregó al cliente.` : ""
  });
}
async function anularNotaUI(reg) {
  const motivo = prompt(`Motivo para anular la nota ${reg.nota} (queda registrado):`); if (!motivo || !motivo.trim()) return;
  const { error } = await sb.rpc("anular_nota", { p_id: reg.id, p_motivo: motivo.trim() });
  if (error) return toast("No se pudo anular: " + errTxt(error));
  Documentos.cerrar(); await cargarTodo(); toast(`Nota ${reg.nota} anulada. Las ventas siguen registradas; corrija o elimine las líneas si corresponde.`);
}
$("#addLine").addEventListener("click", addLine);
$("#lines").addEventListener("click", e => { if (e.target.closest("[data-rm]")) { e.target.closest(".line").remove(); recalc(); } });
$("#lines").addEventListener("change", e => { if (e.target.matches(".umb")) fillPrice(e.target.closest(".line"), true); recalc(); });$("#lines").addEventListener("input", e => { if (e.target.matches(".precio")) { e.target.dataset.touched = "1"; e.target.closest(".line").querySelector(".hint").textContent = "Precio indicado manualmente."; } recalc(); });
$("#nCliente").addEventListener("change", () => $$(".line").forEach(el => fillPrice(el, false)));
$("#nMoneda").addEventListener("change", () => { $$(".line").forEach(el => fillPrice(el, false)); recalc(); });
$("#nNota").addEventListener("input", () => notaTouched = true);
$("#nFecha").addEventListener("change", () => { updateVence(); $$(".line").forEach(el => fillPrice(el, false)); recalc(); });
$("#nResp").addEventListener("change", () => { $("#nVendWrap").hidden = $("#nResp").value !== "VENDEDOR"; aplicarSinCobro(); $$(".line").forEach(el => fillPrice(el, false)); recalc(); });
$$("input[name=cond]").forEach(r => r.addEventListener("change", () => { updateVence(); autoStatus(); }));
$("#nStatus").addEventListener("change", () => statusTouched = true);
["#nFPago", "#nRef"].forEach(s => $(s).addEventListener("input", autoStatus));

/* ====================== Registrar pago y abonos ====================== */
let pagoNotas = [];
function openPago(rows, titulo) {
  const keys = new Set(rows.map(notaKey));
  pagoNotas = saldosPendientes().filter(s => keys.has(s.key)).sort((a, b) => a.vence.localeCompare(b.vence));
  $("#pagoTitulo").textContent = titulo;
  $("#pagoLineas").innerHTML = pagoNotas.map((s, i) => `<label style="grid-column:1/-1"><input type="checkbox" data-i="${i}" checked><span><span class="code">${esc(s.nota)}</span> · ${fdate(s.fecha)} · ${s.lines.length} ${s.lines.length === 1 ? "línea" : "líneas"}${s.iva ? ` · incluye IVA ${nf.format(s.iva)}` : ""}${s.vencido ? ` <span class="chip VENCIDO">VENCIDO</span>` : ""}${s.abonado ? `<span class="sub">Total ${money(s.total, s.m)} · ya abonó ${money(s.abonado, s.m)}</span>` : ""}</span><span class="num">${moneyHTML(s.saldo, s.m)}</span></label>`).join("");
  $("#pgFecha").value = today(); $("#pgRef").value = ""; $("#pgMsg").hidden = true; pagoTotal(); $("#dlgPago").showModal();
}
const pagoSel = () => $$("#pagoLineas input:checked").map(c => pagoNotas[+c.dataset.i]);
function pagoTotal() {
  const sel = pagoSel(), t = { USD: 0, BS: 0 }; sel.forEach(s => t[s.m] += s.saldo);
  $("#pgTotal").textContent = [t.USD ? money(t.USD, "USD") : "", t.BS ? money(t.BS, "BS") : ""].filter(Boolean).join(" + ") || "Ninguna nota seleccionada";
  const uno = sel.length === 1;
  $("#pgMontoWrap").hidden = !uno; $("#pgInfo").hidden = !uno;
  if (uno) {
    $("#pgMonto").value = sel[0].saldo.toFixed(2); $("#pgMonto").max = sel[0].saldo;
    $("#pgMontoMon").textContent = "(" + (sel[0].m === "BS" ? "Bs." : "USD") + ")";
    $("#pgInfo").textContent = "Deje el saldo completo para cobrar toda la nota, o escriba un monto menor para registrar un abono. Con varias notas seleccionadas se cobra el saldo completo de cada una.";
  }
}
$("#pagoLineas").addEventListener("change", pagoTotal);
$("#formPago").addEventListener("submit", async ev => {
  if (ev.submitter?.value !== "ok") return; ev.preventDefault();
  const sel = pagoSel(), fecha_pago = $("#pgFecha").value, referencia = $("#pgRef").value.trim();
  if (!sel.length) return msg("#pgMsg", "err", "Seleccione al menos una nota.");
  const e = validFecha(fecha_pago, "fecha de pago"); if (e) return msg("#pgMsg", "err", e);
  if (!referencia) return msg("#pgMsg", "err", "Indique el número de referencia del pago.");
  let montos = sel.map(s => s.saldo);
  if (sel.length === 1) {
    const m = round2(parseFloat($("#pgMonto").value));
    if (!(m > 0)) return msg("#pgMsg", "err", "Indique el monto que paga el cliente.");
    if (m > sel[0].saldo + 0.01) return msg("#pgMsg", "err", `El monto supera el saldo de la nota (${money(sel[0].saldo, sel[0].m)}).`);
    montos = [m];
  }
  $("#pgSave").disabled = true;
  let hechas = 0, completas = 0, parcial = 0, fallo = null;
  for (let i = 0; i < sel.length; i++) {
    const { data, error } = await sb.rpc("registrar_abono", { p_ids: sel[i].lines.map(d => d.id), p_monto: montos[i], p_fecha: fecha_pago, p_referencia: referencia, p_iva: IVA_PCT });
    if (error) { fallo = error; break; }
    hechas++; if (data?.completo) completas++; else parcial++;
  }
  $("#pgSave").disabled = false;
  if (fallo) { if (hechas) cargarTodo(); return msg("#pgMsg", "err", (hechas ? `Se registraron ${hechas} de ${sel.length} notas. ` : "") + "No se pudo registrar el pago: " + errTxt(fallo)); }
  $("#dlgPago").close();
  toast(parcial ? `Abono registrado. La nota queda con saldo pendiente.` : `Pago registrado: ${completas} ${completas === 1 ? "nota pasa" : "notas pasan"} a VALIDADO.`); cargarTodo();
});

/* ---- Lista de abonos de un cliente ---- */
let abCliente = "";
function abrirAbonos(key) {
  abCliente = key; const lista = S.abonos.filter(a => norm(a.cliente) === key).sort((a, b) => b.fecha.localeCompare(a.fecha) || String(b.creado_en).localeCompare(String(a.creado_en)));
  $("#abTitulo").textContent = "Abonos · " + (lista[0]?.cliente || "");
  $("#abMsg").hidden = true;
  $("#abLista").innerHTML = lista.length ? `<table><thead><tr><th>Fecha</th><th>Nota</th><th class="n">Monto</th><th>Referencia</th><th>Estado</th><th></th></tr></thead><tbody>${lista.map(a => `<tr${a.anulado ? ' style="opacity:.55"' : ""}><td class="num" style="text-align:left">${fdate(a.fecha)}</td><td><span class="code">${esc(a.nota)}</span></td><td class="n">${moneyHTML(a.monto, a.moneda === "BS" ? "BS" : "USD")}</td><td>${esc(a.referencia)}</td><td>${a.anulado ? `<span class="chip VENCIDO">ANULADO</span><span class="sub">${esc(a.anulado_motivo || "")}</span>` : a.completo_ids ? `<span class="chip VALIDADO">Cerró la nota</span>` : "Abono"}</td><td>${a.anulado || !S.admin ? "" : `<button class="btn small danger" type="button" data-anabono="${a.id}">Anular</button>`}</td></tr>`).join("")}</tbody></table>` : empty("Este cliente no tiene abonos registrados.");
  if (!$("#dlgAbonos").open) $("#dlgAbonos").showModal();
}
async function anularAbono(id) {
  const motivo = prompt("Motivo para anular este abono (queda registrado):"); if (!motivo || !motivo.trim()) return;
  const { error } = await sb.rpc("anular_abono", { p_id: id, p_motivo: motivo.trim() });
  if (error) return msg("#abMsg", "err", "No se pudo anular: " + errTxt(error));
  await cargarTodo(); abrirAbonos(abCliente); toast("Abono anulado. Queda constancia en el historial.");
}

/* ====================== Editar ====================== */
let editId = null;
function openEdit(id) {
  const d = S.byId.get(id); if (!d) return;
  if (d.comision_id) return toast("Esta venta ya tiene la comisión pagada. Para modificarla, anule primero el pago de comisión.");
  editId = id; $("#edSub").textContent = `${d.nota} · ${d.cliente}`;
  $("#eFecha").value = d.fecha; $("#eCliente").value = d.cliente; $("#eCant").value = d.cantidad; $("#eUmb").value = d.umb; $("#ePrecio").value = d.precio;
  $("#eIva").checked = !!d.iva; $("#eMon").value = mon(d); $("#eCond").value = condOf(d); $("#eStatus").value = d.status; $("#eFPago").value = d.fecha_pago || "";
  $("#eRef").value = d.referencia || ""; $("#eNota").value = d.nota || ""; $("#eResp").value = d.responsable; $("#ePrecioRef").value = d.precio_ref ? d.precio_ref : ""; editSinCobro(); $("#eVend").value = d.vendedor_id || ""; $("#eObs").value = d.observacion || "";
  $("#edMsg").hidden = true; editTotal(); $("#dlgEdit").showModal();
}
function editTotal() {
  const base = round2((parseFloat($("#eCant").value) || 0) * (parseFloat($("#ePrecio").value) || 0)), m = $("#eMon").value, iva = $("#eIva").checked ? round2(base * IVA_PCT / 100) : 0;
  $("#edTotal").textContent = iva ? `Base ${money(base, m)} + IVA ${IVA_PCT}% ${money(iva, m)} = ${money(base + iva, m)}` : "Monto total (sin IVA): " + money(base, m);
}
["#eCant", "#ePrecio", "#eMon", "#eIva"].forEach(s => $(s).addEventListener("input", editTotal));
const editSinCobro = () => { const on = SIN_COBRO.includes($("#eResp").value); $("#ePrecioRefWrap").hidden = !on; $("#ePrecio").closest("label").hidden = on; };
$("#eResp").addEventListener("change", editSinCobro);
$("#formEdit").addEventListener("submit", async ev => {
  if (ev.submitter?.value !== "ok") return; ev.preventDefault();
  const fail = t => msg("#edMsg", "err", t);
  const responsable = $("#eResp").value, sinCobro = SIN_COBRO.includes(responsable);
  const fecha = $("#eFecha").value, cantidad = parseFloat($("#eCant").value), precio = sinCobro ? 0 : parseFloat($("#ePrecio").value), precioRef = sinCobro ? (parseFloat($("#ePrecioRef").value) || 0) : 0;
  const status = sinCobro && $("#eStatus").value === "DESPACHADO" ? "VALIDADO" : $("#eStatus").value; // lo que no se cobra no queda pendiente
  const fecha_pago = $("#eFPago").value || null, referencia = $("#eRef").value.trim() || null, vendedor_id = $("#eVend").value || null;
  let e = validFecha(fecha, "fecha de despacho"); if (e) return fail(e);
  if (!$("#eCliente").value.trim()) return fail("Indique el cliente.");
  if (!(cantidad > 0)) return fail("Indique la cantidad.");
  if (!(precio >= 0)) return fail("Indique el precio.");
  if ($("#eMon").value === "USD" && precio > 100) return fail("El precio parece estar en bolívares. Cambie la moneda a Bs. o corrija el precio.");
  if (status === "COMISION") return fail("El status COMISIÓN lo asigna el sistema al registrar el pago de la comisión en la pestaña Comisiones.");
  const exento = status === "VALIDADO" && (precio === 0 || sinCobro); // ventas de $0 o sin cobro no llevan referencia de pago
  if (status === "VALIDADO" && !exento && (!fecha_pago || !referencia)) return fail("Para el status VALIDADO indique la fecha de pago y el número de referencia.");
  if (fecha_pago) { e = validFecha(fecha_pago, "fecha de pago"); if (e) return fail(e); }
  if (responsable === "VENDEDOR" && !vendedor_id) return fail("Seleccione el vendedor de esta venta.");
  $("#edSave").disabled = true;
  const { error } = await sb.from("despachos").update({
    fecha, cliente: $("#eCliente").value.trim().replace(/\s+/g, " "), cantidad, umb: $("#eUmb").value, precio, precio_ref: precioRef, moneda: $("#eMon").value,
    status, fecha_pago: fecha_pago || (exento ? fecha : null), referencia: referencia || (exento ? "SIN COBRO" : null), nota: $("#eNota").value.trim().toUpperCase(), responsable, vendedor_id: responsable === "VENDEDOR" ? vendedor_id : null,
    observacion: $("#eObs").value.trim() || null, condicion: $("#eCond").value, iva: $("#eIva").checked
  }).eq("id", editId);
  $("#edSave").disabled = false;
  if (error) return fail("No se pudo guardar: " + errTxt(error));
  $("#dlgEdit").close(); toast("Registro actualizado."); cargarTodo();
});

/* ====================== Ajuste masivo de status ====================== */
function ajParams(aplicar) {
  return { p_responsable: $("#ajResp").value, p_desde: $("#ajDesde").value || null, p_hasta: $("#ajHasta").value || null,
    p_referencia: $("#ajRef").value.trim(), p_fecha_pago: $("#ajFecha").value || null, p_aplicar: aplicar };
}
const ajTxt = r => `${r.lineas} ${r.lineas === 1 ? "línea" : "líneas"} (${r.notas} ${r.notas === 1 ? "nota" : "notas"}) · USD ${nf.format(r.usd)}${+r.bs ? " · Bs. " + nf.format(r.bs) : ""}` + (r.excluidas_con_abono ? ` · ${r.excluidas_con_abono} líneas con abonos parciales no se tocan` : "");
$("#ajPrevia").addEventListener("click", async () => {
  if (!ajParams(false).p_referencia) return msg("#ajMsg", "err", "Indique la referencia del ajuste (por ejemplo: AJUSTE).");
  $("#ajPrevia").disabled = true;
  const { data, error } = await sb.rpc("ajuste_masivo", ajParams(false));
  $("#ajPrevia").disabled = false;
  if (error) return msg("#ajMsg", "err", errTxt(error));
  $("#ajAplicar").disabled = !data.lineas; $("#ajAplicar").hidden = false;
  msg("#ajMsg", data.lineas ? "ok" : "err", data.lineas ? `Se cambiarán de DESPACHADO a VALIDADO: ${ajTxt(data)}.` + ($("#ajResp").value === "VENDEDOR" ? " Atención: son ventas de vendedores y pasarán a ser comisionables." : "") : "No hay ventas DESPACHADAS que coincidan con ese filtro.");
});
$("#ajAplicar").addEventListener("click", async () => {
  if (!confirm("¿Aplicar el cambio masivo? Quedará registrado en el historial.")) return;
  $("#ajAplicar").disabled = true;
  const { data, error } = await sb.rpc("ajuste_masivo", ajParams(true));
  if (error) { $("#ajAplicar").disabled = false; return msg("#ajMsg", "err", errTxt(error)); }
  $("#ajAplicar").hidden = true; msg("#ajMsg", "ok", `Listo. Se pasaron a VALIDADO ${ajTxt(data)}.`); cargarTodo();
});
["#ajResp", "#ajDesde", "#ajHasta", "#ajRef", "#ajFecha"].forEach(s => $(s).addEventListener("input", () => { $("#ajAplicar").hidden = true; msg("#ajMsg", "", ""); }));

/* ====================== Acciones en tablas ====================== */
let armed = null;
document.addEventListener("click", async e => {
  const t = e.target.closest("button"); if (!t) { if (armed) { armed.classList.remove("armed"); armed.textContent = "Eliminar"; armed = null; } return; }
  if (t.dataset.pay) { const d = S.byId.get(t.dataset.pay); if (d) openPago(S.docs.filter(x => x.status === "DESPACHADO" && x.nota === d.nota && norm(x.cliente) === norm(d.cliente)), `Registrar pago · ${d.nota} · ${d.cliente}`); }
  if (t.dataset.unificar) unificarClientes(+t.dataset.unificar);
  if (t.dataset.abonos) abrirAbonos(t.dataset.abonos);
  if (t.dataset.anabono) anularAbono(t.dataset.anabono);
  if (t.dataset.paycli) { const rows = S.docs.filter(x => x.status === "DESPACHADO" && norm(x.cliente) === t.dataset.paycli); if (rows.length) openPago(rows, "Registrar pago · " + rows[0].cliente); }
  if (t.dataset.edit) openEdit(t.dataset.edit);
  if (t.dataset.nota) { const d = S.byId.get(t.dataset.nota); if (d) { const reg = notaGuardada(d); if (reg?.contenido) mostrarNota(reg.contenido, reg); else abrirNota(lineasDeNota(d), false); } }
  if (t.dataset.pagarcom) abrirPagoComision(t.dataset.pagarcom);
  if (t.dataset.ctab) { (S.cTab ||= {})[t.dataset.vid] = t.dataset.ctab; renderComisiones(); }
  if (t.dataset.anular) { const p = S.comisiones.find(c => c.id === t.dataset.anular); anularId = p.id; $("#anSub").textContent = `${vendName(p.vendedor_id)} · ${monthName(p.mes.slice(0, 7))} · ${money(p.comision_bs, "BS")}`; $("#anMotivo").value = ""; $("#anMsg").hidden = true; $("#dlgAnular").showModal(); }
  if (t.dataset.del) {
    const d = S.byId.get(t.dataset.del);
    if (d?.comision_id) return toast("No se puede eliminar: la comisión de esta venta ya fue pagada.");
    if (armed !== t) { if (armed) { armed.classList.remove("armed"); armed.textContent = "Eliminar"; } armed = t; t.classList.add("armed"); t.textContent = "Confirmar eliminación"; return; }
    t.disabled = true;
    const { error } = await sb.from("despachos").delete().eq("id", t.dataset.del);
    toast(error ? "No se pudo eliminar: " + errTxt(error) : "Registro eliminado. Queda constancia en el historial.");
    armed = null; cargarTodo(); return;
  }
  if (armed && t !== armed) { armed.classList.remove("armed"); armed.textContent = "Eliminar"; armed = null; }
});

/* ====================== CSV ====================== */
$("#exportBtn").addEventListener("click", () => {
  const [s, e] = range(), rows = inPeriod().sort((a, b) => a.fecha.localeCompare(b.fecha));
  const head = ["Fecha Despacho", "Cliente", "Cantidad", "UMB", "Precio", "Moneda", "monto total (sin IVA)", "Lleva IVA", "IVA 16%", "Status", "Fecha de Pago", "nro de referencia", "N° de Factura / Entrega", "Responsable", "Vendedor", "Observación", "Condición de pago", "Vence"];
  const q = v => { const t = String(v ?? ""); return /[";\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
  const n = v => String(v ?? "").replace(".", ",");
  const csv = "﻿" + [head, ...rows.map(d => [fdate(d.fecha), d.cliente, n(d.cantidad), d.umb, n(d.precio), mon(d) === "BS" ? "Bs. BCV" : "USD", n(d.monto), d.iva ? "SI" : "NO", n(ivaOf(d)), d.status, fdate(d.fecha_pago), d.referencia, d.nota, d.responsable, vendName(d.vendedor_id), d.observacion, COND_TXT[condOf(d)], fdate(venceOf(d))])].map(r => r.map(q).join(";")).join("\r\n");
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = `despachos_${s}_al_${e}.csv`; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  logEvento("exportacion", { desde: s, hasta: e, registros: rows.length });
});

/* ====================== Reporte en PDF ====================== */
$("#rPdf").addEventListener("click", () => {
  const [s, e] = range(), rows = inPeriod().sort((a, b) => a.fecha.localeCompare(b.fecha) || String(a.nota).localeCompare(String(b.nota)));
  if (!rows.length) return toast("No hay despachos registrados en este período.");
  const tipo = { dia: "diario", semana: "semanal", mes: "mensual" }[S.ptype];
  const sumM = (r, m) => r.filter(d => mon(d) === m).reduce((a, d) => a + d.monto, 0);
  const kpis = ["USD", "BS"].map(m => {
    const r = rows.filter(d => mon(d) === m); if (!r.length) return null;
    const s1 = f => r.filter(f).reduce((a, d) => a + d.monto, 0);
    return { moneda: m, items: [
      { lbl: `Total despachado (${r.length} líneas)`, val: money(s1(() => true), m) },
      { lbl: "Cobrado · validado y comisión", val: money(s1(d => d.status !== "DESPACHADO"), m), cls: "ok" },
      { lbl: "Por cobrar · despachado", val: money(s1(d => d.status === "DESPACHADO"), m), cls: "pend" },
      { lbl: "Vencido a la fecha", val: money(s1(isVencido), m), cls: "bad" }] };
  }).filter(Boolean);
  const tablaGrupo = (titulo, key, label, cant) => {
    const g = [...group(rows, key)].sort((a, b) => (b[1].USD - a[1].USD) || (b[1].BS - a[1].BS));
    const t = g.reduce((a, [, o]) => ({ n: a.n + o.n, USD: a.USD + o.USD, BS: a.BS + o.BS }), { n: 0, USD: 0, BS: 0 });
    return { titulo, columnas: [{ t: label }, { t: "Líneas", n: true }, ...(cant ? [{ t: "Cantidad", n: true }] : []), { t: "Monto USD", n: true }, { t: "Monto Bs.", n: true }],
      filas: g.map(([k, o]) => [esc(k), o.n, ...(cant ? [qf.format(o.cant)] : []), o.USD ? nf.format(o.USD) : "—", o.BS ? nf.format(o.BS) : "—"]),
      pie: ["Total", t.n, ...(cant ? [""] : []), nf.format(t.USD), nf.format(t.BS)] };
  };
  const tablas = [tablaGrupo("Por cliente", d => d.cliente, "Cliente")];
  if ($("#rDetalle").checked) tablas.push({
    titulo: `Detalle de despachos (${rows.length})`,
    columnas: [{ t: "Fecha" }, { t: "Cliente" }, { t: "Cant.", n: true }, { t: "UMB" }, { t: "Precio", n: true }, { t: "Monto", n: true }, { t: "Status" }, { t: "N° nota" }, { t: "Responsable" }],
    filas: rows.map(d => [fdate(d.fecha), esc(d.cliente), qf.format(d.cantidad), esc(d.umb), nf4.format(d.precio), `${mon(d) === "BS" ? "Bs." : "USD"} ${nf.format(d.monto)}`, esc(statusVista(d).txt), esc(d.nota), esc(d.responsable === "VENDEDOR" && d.vendedor_id ? "VENDEDOR · " + vendName(d.vendedor_id) : d.responsable)]),
    pie: ["Total", "", "", "", "", [sumM(rows, "USD") ? money(sumM(rows, "USD"), "USD") : "", sumM(rows, "BS") ? money(sumM(rows, "BS"), "BS") : ""].filter(Boolean).join("<br>"), "", "", ""]
  });
  const html = Documentos.reporteHTML({
    titulo: `Reporte ${tipo} de despachos y cobranzas`, periodo: periodLabel().replace(/^Reporte \w+ · /, ""), usuario: S.perfil.nombre, kpis,
    pares: [[tablaGrupo("Por responsable", d => d.responsable === "VENDEDOR" && d.vendedor_id ? `VENDEDOR · ${vendName(d.vendedor_id)}` : d.responsable, "Responsable"),
             tablaGrupo("Por status", d => statusVista(d).txt, "Status")],
            [tablaGrupo("Por condición de pago", d => COND_TXT[condOf(d)], "Condición"), tablaGrupo("Por UMB", d => d.umb, "UMB", true)]],
    tablas, nota: "Los montos en USD y en Bs. (tasa BCV) se muestran por separado y no se suman entre sí. Vencido: despachos sin cobrar cuyo plazo de pago ya pasó."
  });
  Documentos.abrir(html, { titulo: `Reporte ${tipo} · ${periodLabel().replace(/^Reporte \w+ · /, "")}`, archivo: `Reporte ${tipo} ${s} al ${e}.pdf` });
  logEvento("exportacion", { formato: "pdf", desde: s, hasta: e, registros: rows.length });
});

/* ====================== Filtros y periodo ====================== */
["#q", "#fStatus", "#fResp", "#fMon"].forEach(s => $(s).addEventListener("input", renderRegistro));
$$("[data-ptype]").forEach(b => b.addEventListener("click", () => { S.ptype = b.dataset.ptype; render(); }));
$("#pFecha").addEventListener("change", e => { if (e.target.value) { S.anchor = e.target.value; render(); } });
function shift(dir) {
  if (S.ptype === "dia") S.anchor = addDays(S.anchor, dir);
  else if (S.ptype === "semana") S.anchor = addDays(S.anchor, 7 * dir);
  else { const d = parse(S.anchor); S.anchor = isoOf(new Date(d.getFullYear(), d.getMonth() + dir, 1)); }
  render();
}
$("#pPrev").addEventListener("click", () => shift(-1));
$("#pNext").addEventListener("click", () => shift(1));
$("#alertaVer").addEventListener("click", () => goTab("cobranza"));

/* ====================== Inicio ====================== */
const opts = (arr, txt) => arr.map(v => `<option value="${v}">${txt ? txt[v] : v}</option>`).join("");
$("#nResp").innerHTML = `<option value="" disabled selected>Seleccione…</option>` + opts(RESPONSABLES);
$("#eResp").innerHTML = opts(RESPONSABLES); $("#ajResp").innerHTML = opts(RESPONSABLES); $("#fResp").innerHTML += opts(RESPONSABLES);
$("#nStatus").innerHTML = opts(["DESPACHADO", "VALIDADO"], STATUS_TXT); $("#eStatus").innerHTML = opts(STATUS, STATUS_TXT); $("#fStatus").innerHTML += opts(STATUS, STATUS_TXT);
$("#eUmb").innerHTML = opts(UMBS);
$("#nFecha").value = today(); updateVence(); addLine();
document.addEventListener("visibilitychange", () => { if (!document.hidden && S.perfil) render(); });
if ("serviceWorker" in navigator) {
  const habia = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register("sw.js").then(r => r.update().catch(() => {})).catch(() => {});
  // Cuando llega una versión nueva: si está en la pantalla de acceso se recarga sola; si está trabajando, se avisa.
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!habia) return;
    if ($("#vApp").hidden) location.reload();
    else toast("Hay una versión nueva de la aplicación. Se aplicará al recargar la página (F5).");
  });
}
if (/TU-PROYECTO/.test(CONFIG.SUPABASE_URL)) { showView("#vLogin"); msg("#lMsg", "info", "La aplicación aún no está conectada a la base de datos (falta configurar config.js)."); }
})();
