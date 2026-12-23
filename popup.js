const $ = id => document.getElementById(id);
const SITES = {"facebook.com":"Facebook","instagram.com":"Instagram","linkedin.com":"LinkedIn"};
let leads = [];

const say = t => { $("msg").textContent = t; };
const safeUrl = u => /^https?:\/\//i.test(u);
function siteOf(u){
  try { const h = new URL(u).hostname; return SITES[Object.keys(SITES).find(d => h === d || h.endsWith("." + d))]; }
  catch { return undefined; }
}
async function store(){
  await chrome.storage.local.set({leads});
  $("count").textContent = leads.length;
}
function show(list){
  $("save").hidden = list; $("list").hidden = !list;
  $("tabList").classList.toggle("on", list); $("tabSave").classList.toggle("on", !list);
  say(""); if (list) render();
}
function el(tag, text, cls){ const e = document.createElement(tag); e.textContent = text; if (cls) e.className = cls; return e; }
function render(){
  const q = $("search").value.toLowerCase();
  const found = leads.filter(l => (l.name + " " + l.notes).toLowerCase().includes(q));
  $("items").replaceChildren(...found.map(l => {
    const card = el("div", "", "card");
    const a = el("a", l.name); if (safeUrl(l.url)) a.href = l.url; a.target = "_blank"; a.rel = "noopener noreferrer";
    const del = el("button", "Delete");
    del.onclick = async () => {
      if (del.textContent === "Delete"){ del.textContent = "Pakka delete? Dobara dabao"; return; }
      leads = leads.filter(x => x !== l); await store(); render();
    };
    card.append(a, el("div", [siteOf(l.url), l.status].filter(Boolean).join(" · "), "meta"),
      el("div", [l.email, l.phone].filter(Boolean).join(" · ")), el("div", l.notes, "meta"), del);
    return card;
  }));
  if (!found.length) $("items").append(el("p", "Abhi kuch nahi hai.", "card"));
}
$("form").onsubmit = async e => {
  e.preventDefault();
  const lead = {};
  for (const k of ["name","url","email","phone","status","notes","problem","solution"]) lead[k] = $(k).value.trim();
  if (!safeUrl(lead.url)){ say("Link http ya https se shuru hona chahiye."); return; }
  const i = leads.findIndex(l => l.url === lead.url);
  if (i >= 0) leads[i] = lead; else leads.unshift(lead);
  await store(); say(i >= 0 ? "Update ho gaya." : "Save ho gaya.");
};
function csvCell(v){
  v = String(v || "");
  if (/^[=@\t\r]/.test(v) || (/^[+-]/.test(v) && !/^[+-][\d\s().-]*$/.test(v))) v = "'" + v;
  return '"' + v.replace(/"/g, '""') + '"';
}
$("export").onclick = () => {
  const keys = ["name","url","email","phone","status","notes","problem","solution"];
  const lines = [keys, ...leads.map(l => keys.map(k => l[k]))];
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + lines.map(r => r.map(csvCell).join(",")).join("\r\n")], {type:"text/csv"}));
  a.download = "leads.csv"; a.click();
};
$("write").onclick = () => {
  const name = $("name").value.trim().split(" ")[0], problem = $("problem").value.trim(), solution = $("solution").value.trim();
  if (!name || !problem || !solution){ say("Pehle naam, problem aur solution likho."); return; }
  $("draft").value = `Hi ${name},\n\nI noticed this may be a challenge for you: ${problem}.\n\nI help with this through ${solution}. Would you be open to a short chat? If not, no problem at all.\n\nThanks`;
  $("draftBox").hidden = false; say("");
};
$("copy").onclick = async () => {
  try { await navigator.clipboard.writeText($("draft").value); say("Copy ho gaya."); }
  catch { say("Copy nahi hua. Text select karke copy karo."); }
};
const isProfile = u => { try { const x = new URL(u); return siteOf(u) === "LinkedIn" && x.pathname.startsWith("/in/"); } catch { return false; } };
const toggleFind = () => { $("find").hidden = !isProfile($("url").value); };
$("url").oninput = toggleFind;
$("saveKey").onclick = async () => {
  await chrome.storage.local.set({apiKey: $("key").value.trim()});
  $("key").value = ""; $("keyBox").open = false; say("Key save ho gayi.");
};
$("find").onclick = async () => {
  const {apiKey} = await chrome.storage.local.get({apiKey: ""});
  if (!apiKey){ $("keyBox").open = true; say("Pehle apni API key daalo."); return; }
  const profile = $("url").value.split(/[?#]/)[0];
  $("find").disabled = true; say("Dhoondh raha hoon...");
  try {
    const q = new URLSearchParams({profile, email_type: "work", include_phone: "false"});
    const res = await fetch("https://api.contactout.com/v1/people/linkedin?" + q, {headers: {Accept: "application/json", token: apiKey}, signal: AbortSignal.timeout(60000)});
    if (!res.ok) throw new Error("HTTP " + res.status);
    const email = (await res.json()).profile?.work_email?.[0];
    if (email){ $("email").value = email; say("Work email mil gaya. Save karna mat bhoolo."); }
    else say("Is profile ka work email nahi mila.");
  } catch (x) { say("Lookup fail: " + x.message + ". Key aur credits check karo."); }
  $("find").disabled = false;
};
$("tabSave").onclick = () => show(false);
$("tabList").onclick = () => show(true);
$("search").oninput = render;
(async () => {
  leads = (await chrome.storage.local.get({leads: []})).leads;
  $("count").textContent = leads.length;
  const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
  const site = tab && siteOf(tab.url);
  $("site").textContent = site ? "● " + site + " page" : "Facebook, Instagram ya LinkedIn profile kholo";
  if (!site) return;
  $("url").value = tab.url;
  toggleFind();
  const old = leads.find(l => l.url === tab.url);
  if (old) for (const k of ["name","email","phone","status","notes","problem","solution"]) $(k).value = old[k] || (k === "status" ? "Naya" : "");
  else $("name").value = (tab.title || "").replace(/^\(\d+\)\s*/, "").split(/\s[|•\-–]\s|\s\(@/)[0].trim();
})();
