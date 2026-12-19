const root = document.getElementById("painel-vendas-terra");
const selector = root.querySelector("[data-country]");
const selection = root.querySelector("[data-selection]");
const countryRows = [...root.querySelectorAll("button[data-iso]")];
const demoSales = document.documentElement.dataset.salesMode === "demo";
const numbers = demoSales ? { BR:289, AR:14, CO:14, US:11, MX:9, EC:6, VE:5, ES:3, GT:3, BO:2,
  PT:6, FR:4, DE:3, JP:3, AU:2, CA:2, GB:2, ZA:1, IN:1, NZ:1 } : {};
const stats = Object.fromEntries(Object.entries(numbers).map(([iso, users]) => [iso, {users}]));
const byIso = new Map(geo.countries.map(country => [country.iso, country]));
const ordered = [...geo.countries].sort((a,b) => a.name.localeCompare(b.name, "pt-BR"));
const names = new Set();
const repeated = new Set();
for (const country of ordered) {
  if (names.has(country.name)) repeated.add(country.name);
  names.add(country.name);
}
const labelFor = country => repeated.has(country.name) ? country.name+' ('+country.iso+')' : country.name;
const options = document.createDocumentFragment();
for (const country of ordered) {
  options.append(new Option(labelFor(country), country.iso));
}
selector.append(options);

let restoring = false;
let selectedIso = "";
let salesSelection = null;
function select(iso) {
  const country = byIso.get(iso);
  selectedIso = country ? country.iso : "";
  selector.value = selectedIso;
  const users = numbers[selectedIso];
  if (salesSelection) salesSelection(country);
  else selection.textContent = country
    ? labelFor(country) + (users ? " · " + users + (users === 1 ? " usuário ativo" : " usuários ativos") : (demoSales ? " · Sem atividade no recorte" : " · Sem fonte de atividade conectada"))
    : "Arraste para girar a Terra";
  for (const row of countryRows) {
    row.setAttribute("aria-pressed", String(row.dataset.iso === selectedIso));
  }
  if (!restoring && window.openai?.setWidgetState) {
    window.openai.setWidgetState({
      modelContent: {pais: country?.name || null},
      privateContent: {iso: selectedIso}
    })?.catch?.(() => {});
  }
}

const globe = initSalesGlobe(root, geo, stats, select);
function focusCountry(iso) {
  if (byIso.has(iso)) globe.focusCountry(iso);
  else globe.reset();
}
selector.addEventListener("change", () => focusCountry(selector.value));
for (const row of countryRows) {
  row.addEventListener("click", () => focusCountry(row.dataset.iso));
}
root.querySelector("[data-zoom-in]").addEventListener("click", () => globe.zoomBy(1.22));
root.querySelector("[data-zoom-out]").addEventListener("click", () => globe.zoomBy(1 / 1.22));
root.querySelector("[data-reset]").addEventListener("click", () => globe.reset());

function restore(state) {
  const iso = state?.privateContent?.iso;
  if (typeof iso !== "string" || iso === selectedIso) return;
  restoring = true;
  try { focusCountry(iso); } finally { restoring = false; }
}
restore(window.openai?.widgetState);
window.addEventListener("openai:set_globals", event => restore(event.detail?.globals?.widgetState));
