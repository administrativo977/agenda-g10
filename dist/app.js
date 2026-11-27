const $ = (id) => document.getElementById(id);
const types = {
  tarefa: ["Tarefa", "#1964ad", "#eaf3fd", "#154f86"],
  evento: ["Evento", "#13826b", "#e5f6f0", "#075846"],
  linkedin: ["LinkedIn", "#1975ad", "#e6f3fb", "#125581"],
  instagram: ["Instagram", "#a64383", "#f9eafb", "#803064"]
};
const socialLinks = {
  linkedin: "https://www.linkedin.com/feed/",
  instagram: "https://business.facebook.com/latest/planner"
};
const key = "agenda-g10-v1";
const form = $("form");
const field = (name) => form.elements.namedItem(name);
const weekday = new Intl.DateTimeFormat("pt-BR", {weekday:"long", timeZone:"UTC"});
const shortDate = new Intl.DateTimeFormat("pt-BR", {day:"numeric",month:"short",timeZone:"UTC"});
const parseDate = (date) => new Date(date + "T12:00:00Z");
const iso = (date) => date.toISOString().slice(0,10);
function today() {
  const parts = new Intl.DateTimeFormat("en", {
    year:"numeric", month:"2-digit", day:"2-digit", timeZone:"America/Sao_Paulo"
  }).formatToParts();
  const values = Object.fromEntries(parts.map(({type,value}) => [type,value]));
  return values.year + "-" + values.month + "-" + values.day;
}
function shift(date, delta) {
  const d = parseDate(date);
  d.setUTCDate(d.getUTCDate() + delta);
  return iso(d);
}
function monday(date) {
  return shift(date, -((parseDate(date).getUTCDay() + 6) % 7));
}
function node(tag, className, content) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined) element.textContent = content;
  return element;
}
function button(label, className, action) {
  const element = node("button", className, label);
  element.type = "button";
  element.onclick = action;
  return element;
}
let week = monday(today());
let filter = "all";
let editing = null;
let noticeTimer;
function notice(message) {
  $("notice").textContent = message;
  clearTimeout(noticeTimer);
  noticeTimer = setTimeout(() => $("notice").textContent = "", 4500);
}
function readLocal() {
  try { return JSON.parse(localStorage.getItem(key) || "[]"); }
  catch { return []; }
}
let items = [];
let busy = false;
let canEdit = false;
async function api(path, method = "GET", data) {
  const response = await fetch("/api/items" + path, {
    method, cache:"no-store",
    ...(data === undefined ? {} : {headers:{"Content-Type":"application/json"},body:JSON.stringify(data)})
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "Não foi possível acessar a agenda.");
  return result;
}
async function refresh() {
  if (busy) return;
  try {
    const result = await api("");
    if (!busy) { items = result; render(); }
  } catch { notice("Não foi possível atualizar a agenda."); }
}
async function change(path, method, data) {
  if (busy) return false;
  busy = true;
  try {
    const result = await api(path,method,data);
    if (method === "PUT") items = [...items.filter(item => item.id !== result.id),result];
    if (method === "DELETE") items = items.filter(item => "/" + item.id !== path);
    return true;
  } catch (error) { notice(error.message); return false; }
  finally { busy = false; }
}

function renderCompleted(completed) {
  const archive = $("completedItems");
  archive.replaceChildren();
  if (!completed.length) {
    archive.append(node("p","empty","Nenhum item concluído."));
    return;
  }
  for (const item of [...completed].sort((a,b) => (b.completedAt || b.date).localeCompare(a.completedAt || a.date))) {
    const row = node("div","archive-row");
    const details = node("div","archive-details");
    details.append(node("strong","",item.title),node("small","",
      [types[item.type][0],shortDate.format(parseDate(item.date)) + " " + item.date.slice(0,4),item.owner].filter(Boolean).join(" · ")));
    const edit = button("Ver item", "", () => open(item.date,item));
    const restore = button("Reabrir", "", () => setCompleted(item.id,false));
    row.append(details);
    if (canEdit) row.append(edit,restore);
    archive.append(row);
  }
}
async function setCompleted(id, complete) {
  const item = items.find(record => record.id === id);
  if (!item || !await change("/" + id,"PUT",{
    ...item,
    status: complete ? "Concluído" : (item.previousStatus || "A fazer"),
    previousStatus: complete ? item.status : undefined,
    completedAt: complete ? new Date().toISOString() : undefined
  })) return;
  if ($("editor").open) $("editor").close();
  render();
  notice(complete ? "Item guardado em Concluídas." : "Item reaberto.");
}

function render() {
  const sunday = shift(week,6);
  $("range").textContent = shortDate.format(parseDate(week)) + " a " +
    shortDate.format(parseDate(sunday)) + " de " + sunday.slice(0,4);
  $("todayLabel").textContent = "Segunda a domingo";
  const completed = items.filter(item => item.status === "Concluído");
  const weekly = items.filter(item => item.status !== "Concluído" && item.date >= week && item.date <= sunday);
  renderCompleted(completed);
  const counts = [
    ["Itens na semana", weekly.length],
    ["Conteúdos", weekly.filter(item => socialLinks[item.type]).length],
    ["Eventos", weekly.filter(item => item.type === "evento").length],
    ["Concluídas", completed.length]
  ];
  $("stats").replaceChildren(...counts.map(([label, count]) => {
    const isArchive = label === "Concluídas";
    const box = isArchive ? button("", "stat archive-toggle", () => {
      const panel = $("completedPanel");
      panel.hidden = !panel.hidden;
      box.setAttribute("aria-expanded", String(!panel.hidden));
    }) : node("div","stat");
    if (isArchive) {
      box.setAttribute("aria-controls","completedPanel");
      box.setAttribute("aria-expanded", String(!$("completedPanel").hidden));
    }
    box.append(node("b","",count),node("span","",label));
    return box;
  }));
  $("tabs").replaceChildren(...[["all","Todos"], ...Object.entries(types).map(([id,[label]]) => [id,label])].map(([id,label]) => {
    const tab = button(label, id === filter ? "active" : "", () => { filter = id; render(); });
    tab.setAttribute("aria-pressed", id === filter);
    return tab;
  }));
  const status = $("statusFilter").value;
  const query = $("search").value.trim().toLocaleLowerCase("pt-BR");
  const visible = weekly.filter(item => (!status || item.status === status) && (filter === "all" || filter === item.type) &&
    [item.title,item.owner,item.notes].join(" ").toLocaleLowerCase("pt-BR").includes(query));
  const board = $("board");
  board.classList.toggle("list", $("view").value === "list");
  board.replaceChildren();
  for (let i=0; i<7; i++) {
    const date = shift(week,i);
    const name = weekday.format(parseDate(date));
    const day = node("section", date === today() ? "day current" : "day");
    const head = node("div","day-head");
    head.append(node("h3","",name), node("span","",Number(date.slice(-2))));
    const container = node("div","items");
    const entries = visible.filter(item => item.date === date)
      .sort((a,b) => (a.time || "00:00").localeCompare(b.time || "00:00"));
    for (const item of entries) {
      const [label,accent,tint,ink] = types[item.type];
      const card = canEdit ? button("", "card", () => open(item.date,item)) : node("div","card");
      for (const [k,v] of Object.entries({accent,tint,ink})) card.style.setProperty("--"+k,v);
      card.append(node("small","kind",[item.time,label].filter(Boolean).join(" · ")),
        node("strong","",item.title),node("small","card-status",item.status));

      if (item.owner) card.append(node("small","card-owner",item.owner));
      const entry = node("div","entry");
      const complete = button("✓", "complete-quick", () => setCompleted(item.id,true));
      complete.setAttribute("aria-label","Concluir " + item.title);
      complete.title = "Marcar como concluída";
      entry.append(card);
      if (canEdit) entry.append(complete);
      container.append(entry);
    }
    if (!entries.length) container.append(node("div","empty",query || status || filter !== "all" ? "Sem resultados" : "Sem itens"));
    const add = button("+ Adicionar", "add", () => open(date));
    add.setAttribute("aria-label","Adicionar item na " + name);
    day.append(head,container);
    if (canEdit) day.append(add);
    board.append(day);
  }
}
function syncType() {
  const type = field("type").value;
  const url = socialLinks[type];
  $("social").hidden = !url;
  $("noteLabel").querySelector("span").textContent = url ? "Legenda do conteúdo" : "Detalhes";
  if (url) {
    $("native").href = url;
    $("native").textContent = type === "linkedin" ? "Abrir LinkedIn" : "Abrir Meta Business Suite";
  }
}
function open(date, item) {
  editing = item?.id || null;
  field("status").querySelector('option[value="Concluído"]')?.remove();
  form.reset();

  field("date").value = date;
  field("type").value = item?.type || (filter === "all" ? "tarefa" : filter);
  if (item) for (const name of ["title","status","time","owner","notes","link"]) field(name).value = item[name] || "";
  $("formTitle").textContent = item ? "Editar item" : "Novo item";
  $("remove").hidden = !item;
  $("duplicate").hidden = !item;
  $("complete").hidden = !item;
  const archived = item?.status === "Concluído";
  field("status").disabled = archived;
  if (archived) field("status").add(new Option("Concluído","Concluído",true,true));
  $("complete").textContent = archived ? "Reabrir" : "Concluir";
  $("complete").onclick = () => setCompleted(item.id,!archived);
  syncType();
  $("editor").showModal();
  field("title").focus();
}
for (const [id,[label]] of Object.entries(types)) field("type").append(new Option(label,id));
field("type").onchange = syncType;

$("new").onclick = () => {
  const date = today();
  const inWeek = monday(date) === week;
  open(inWeek ? date : week);
};
$("close").onclick = () => $("editor").close();
$("prev").onclick = () => { week = shift(week,-7); render(); };
$("next").onclick = () => { week = shift(week,7); render(); };
$("today").onclick = () => { week = monday(today()); render(); };
for (const option of field("status").options) $("statusFilter").append(new Option(option.text,option.value));
$("statusFilter").onchange = render;
$("jump").onchange = () => {
  if ($("jump").value) { week = monday($("jump").value); render(); }
};
$("duplicate").onclick = () => {
  editing = null;
  $("formTitle").textContent = "Duplicar item";
  $("remove").hidden = true;
  $("duplicate").hidden = true;
  field("status").disabled = false;
  $("complete").hidden = true;
  field("status").selectedIndex = 0;
  field("date").focus();
};
$("search").oninput = render;
$("view").onchange = render;
form.onsubmit = async (event) => {
  event.preventDefault();
  const data = Object.fromEntries(new FormData(form));
  data.title = data.title.trim();
  if (!data.title) { notice("Informe um título."); field("title").focus(); return; }
  if (data.link && !/^https?:\/\//i.test(data.link)) { notice("Use um link HTTP ou HTTPS."); return; }
  const id = editing || (globalThis.crypto?.randomUUID?.() ?? Date.now() + "-" + Math.random());
  const current = items;
  const previous = current.find(item => item.id === id);
  if (!await change("/" + id,"PUT",{ ...previous, id, ...data })) return;
  week = monday(data.date);
  if (filter !== "all") filter = data.type;
  $("search").value = "";
  $("statusFilter").value = "";
  $("editor").close();
  render();
  notice("Item salvo na agenda.");
};
$("remove").onclick = async () => {
  if (!confirm("Excluir este item da agenda?")) return;
  if (!await change("/" + editing,"DELETE")) return;
  $("editor").close();
  render();
  notice("Item excluído.");
};
$("copy").onclick = async () => {
  const notes = field("notes").value.trim();
  if (!notes) { notice("Escreva uma legenda para copiar."); return; }
  try { await navigator.clipboard.writeText(notes); notice("Legenda copiada."); }
  catch { field("notes").select(); notice("Legenda selecionada. Use Ctrl+C para copiar."); }
};
window.addEventListener("focus", refresh);
setInterval(refresh, 30000);
function escapeCalendar(value) {
  return String(value).replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/[,;]/g,"\\$&");
}
function fold(line) {
  const encoder = new TextEncoder();
  let width = 0;
  let result = "";
  for (const char of line) {
    const size = encoder.encode(char).length;
    if (width + size > 75) { result += "\r\n "; width = 1; }
    result += char;
    width += size;
  }
  return result;
}
$("export").onclick = () => {
  const all = items;
  if (!all.length) { notice("Adicione um item antes de exportar."); return; }
  const stamp = new Date().toISOString().replace(/[-:]/g,"").replace(/\.\d+/,"");
  const lines = ["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//G10 Corretora//Agenda G10//PT","CALSCALE:GREGORIAN"];
  for (const item of all) {
    const day = item.date.replace(/-/g,"");
    const timed = item.time ? new Date(item.date + "T" + item.time + ":00-03:00").toISOString().replace(/[-:]/g,"").replace(/\.\d+/,"") : null;
    const description = [types[item.type][0],item.status,item.owner,item.notes,item.link].filter(Boolean).join("\n");
    lines.push("BEGIN:VEVENT","UID:" + item.id + "@agenda-g10","DTSTAMP:" + stamp,
      timed ? "DTSTART:" + timed : "DTSTART;VALUE=DATE:" + day,
      "SUMMARY:" + escapeCalendar(item.title),"DESCRIPTION:" + escapeCalendar(description),"END:VEVENT");
  }
  lines.push("END:VCALENDAR","");
  const url = URL.createObjectURL(new Blob([lines.map(fold).join("\r\n")], {type:"text/calendar;charset=utf-8"}));
  const link = node("a");
  link.href = url;
  link.download = "agenda-g10.ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url),1000);
};
render();
refresh();
(async () => {
  try { ({canEdit} = await api("/session")); } catch { return; }
  $("new").hidden = !canEdit;
  $("signIn").hidden = canEdit;
  render();
  if (!canEdit) return;
  const local = readLocal();
  if (!Array.isArray(local) || !local.length) return;
  try {
    for (let i=0; i<local.length; i+=50) await api("/import","POST",local.slice(i,i+50));
    localStorage.removeItem(key);
    await refresh();
  } catch { notice("Os registros antigos continuam neste navegador."); }
})();
