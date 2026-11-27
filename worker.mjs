import { assets } from "./assets.js";

const types = new Set(["tarefa","evento","linkedin","instagram"]);
const statuses = new Set(["A fazer","Em produção","Em aprovação","Programado","Concluído"]);
const headers = {"Cache-Control":"private, no-store"};
const json = (body, status = 200) => Response.json(body, {status, headers});
const validId = id => typeof id === "string" && /^[a-zA-Z0-9.-]{1,100}$/.test(id);

function normalize(item) {
  if (!item || !validId(item.id) || !types.has(item.type) || !statuses.has(item.status)) return null;
  if (typeof item.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.date)) return null;
  const date = new Date(item.date + "T12:00:00Z");
  if (!Number.isFinite(+date) || date.toISOString().slice(0,10) !== item.date) return null;
  if (typeof item.title !== "string" || !item.title.trim() || item.title.length > 120) return null;
  if (item.time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.time)) return null;
  if (item.link && !/^https?:\/\//i.test(item.link)) return null;
  const record = {id:item.id, type:item.type, date:item.date, title:item.title.trim(), status:item.status};
  for (const [key,limit] of [["time",5],["owner",100],["notes",5000],["link",2048],["completedAt",40],["previousStatus",40]]) {
    if (item[key] === undefined) continue;
    if (typeof item[key] !== "string" || item[key].length > limit) return null;
    record[key] = item[key];
  }
  return record;
}
async function api(request, env, url) {
  const db = env.DB;
  const canEdit = Boolean(env.AGENDA_EDITOR_EMAIL && request.headers.get("oai-authenticated-user-email")?.toLowerCase() === env.AGENDA_EDITOR_EMAIL.toLowerCase());
  if (url.pathname === "/api/items/session" && request.method === "GET") return json({canEdit});
  if (!db) return json({error:"Banco da agenda indisponível."},503);
  if (url.pathname === "/api/items" && request.method === "GET") {
    const {results} = await db.prepare("SELECT data FROM agenda_items WHERE deleted = 0 ORDER BY id").all();
    return json(results.map(row => {
      const {notes, link, ...summary} = JSON.parse(row.data);
      return canEdit ? {...summary,notes,link} : summary;
    }));
  }
  if (!canEdit) return json({error:"A edição está disponível para a conta responsável pela agenda."},403);
  if (request.headers.get("Origin") !== url.origin) return json({error:"Origem inválida."},403);
  if (url.pathname === "/api/items/import" && request.method === "POST") {
    const input = await request.json().catch(() => null);
    if (!Array.isArray(input) || !input.length || input.length > 50) return json({error:"Lote inválido."},400);
    const records = input.map(normalize);
    if (records.some(record => !record)) return json({error:"Há um registro local inválido no lote."},400);
    await db.batch(records.map(record => db.prepare(
      "INSERT INTO agenda_items (id,data) VALUES (?,?) ON CONFLICT(id) DO NOTHING"
    ).bind(record.id,JSON.stringify(record))));
    return json({ok:true});
  }
  const id = url.pathname.split("/")[3];
  if (!id || url.pathname !== "/api/items/" + id || !validId(id)) return json({error:"Registro inválido."},404);
  if (request.method === "PUT") {
    const record = normalize(await request.json().catch(() => null));
    if (!record || record.id !== id) return json({error:"Confira os dados do registro."},400);
    const result = await db.prepare(
      "INSERT INTO agenda_items (id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data WHERE deleted=0"
    ).bind(id,JSON.stringify(record)).run();
    if (!result.meta.changes) return json({error:"Esse item já foi excluído."},409);
    return json(record);
  }
  if (request.method === "DELETE") {
    await db.prepare("UPDATE agenda_items SET deleted=1, data='{}' WHERE id=?").bind(id).run();
    return json({ok:true});
  }
  return json({error:"Ação indisponível."},405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith("/api/")) {
      try { return await api(request, env, url); }
      catch (error) {
        console.error(error.message);
        return json({error:"Não foi possível acessar o banco da agenda."},503);
      }
    }
    if (!Object.hasOwn(assets,url.pathname)) return new Response("Página não encontrada.", {status:404});
    const [type, payload] = assets[url.pathname];
    return new Response(Uint8Array.from(atob(payload), char => char.charCodeAt(0)), {
      headers:{...headers,"Content-Type":type,"X-Content-Type-Options":"nosniff"}
    });
  }
};

