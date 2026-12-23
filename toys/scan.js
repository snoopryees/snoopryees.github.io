// Marks every string on this page that is typed straight into the HTML, then fakes a
// translation of them so you can see what a longer language would do to the layout.
// Written for this page. It has nothing to do with any studio's tooling.

const SKIP = "script, style, svg, [data-scan-do], [data-stage], .readings, .sign";
const HIDDEN = [["alt", "picture descriptions"], ["aria-label", "screen reader labels"], ["placeholder", "placeholders"], ["title", "tooltips"]];

const ACCENT = Object.fromEntries([..."aeiounycAEIOUNYC"].map((c, i) => [c, [..."áëîöûñýçÅÉÏÔÜÑÝÇ"][i]]));
// Accents show which text was reached; the extra length stands in for German or French
function pseudo(text) {
  const words = text.replace(/[a-z]/gi, (c) => ACCENT[c] ?? c);
  const more = Math.round(text.trim().length * 0.3);
  return more ? words.replace(/(\s*)$/, " " + "~".repeat(Math.min(more, 24)) + "$1") : words;
}

function collect() {
  const nodes = [], walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (/\p{L}/u.test(n.data) && !n.parentElement.closest(SKIP) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT),
  });
  while (walk.nextNode()) nodes.push(walk.currentNode);
  const attrs = HIDDEN.map(([name, label]) => [label, [...document.querySelectorAll(`[${name}]`)].filter((e) => /\p{L}/u.test(e.getAttribute(name)) && !e.closest("[data-scan-do], .flap")).length]).filter(([, n]) => n);
  return { nodes, attrs };
}

export default function scan(root) {
  const box = root.querySelector("[data-scan-do]");
  root.hidden = false;
  box.innerHTML = `
    <p class="actions"><button class="button" type="button" data-do="scan">Scan the page</button></p>
    <p class="scan-says" role="status"></p>`;
  const says = box.querySelector(".scan-says"), actions = box.querySelector(".actions");
  let found = null, marked = [];

  function clear() {
    marked.forEach((e) => e.classList.remove("hard"));
    found?.nodes.forEach((n) => { if (n.was !== undefined) n.data = n.was; });
    marked = []; found = null;
  }

  function run() {
    clear();
    found = collect();
    marked = [...new Set(found.nodes.map((n) => n.parentElement))];
    marked.forEach((e) => e.classList.add("hard"));
    const hidden = found.attrs.reduce((sum, [, n]) => sum + n, 0);
    says.textContent = `${found.nodes.length} strings on screen, and ${hidden} more nobody sees: ${found.attrs.map(([label, n]) => `${n} ${label}`).join(", ")}. None come from a string table, so this page would be a lot of work to translate.`;
    actions.innerHTML = `
      <button class="button" type="button" data-do="fake" aria-pressed="false">Pretend to translate it</button>
      <button class="button" type="button" data-do="clear">Clear the marks</button>`;
  }

  box.addEventListener("click", (e) => {
    const button = e.target.closest("[data-do]");
    if (!button) return;
    const what = button.dataset.do;
    if (what === "scan") { run(); actions.firstElementChild.focus(); }
    if (what === "fake") {
      const on = button.getAttribute("aria-pressed") !== "true";
      button.setAttribute("aria-pressed", on);
      button.textContent = on ? "Back to English" : "Pretend to translate it";
      const top = root.getBoundingClientRect().top;
      for (const n of found.nodes) { n.was ??= n.data; n.data = on ? pseudo(n.was) : n.was; }
      scrollBy({ top: root.getBoundingClientRect().top - top, behavior: "instant" }); // the page above just changed height
    }
    if (what === "clear") {
      const top = root.getBoundingClientRect().top;
      clear();
      says.textContent = "";
      actions.innerHTML = `<button class="button" type="button" data-do="scan">Scan the page</button>`;
      actions.firstElementChild.focus({ preventScroll: true });
      scrollBy({ top: root.getBoundingClientRect().top - top, behavior: "instant" });
    }
  });
}
