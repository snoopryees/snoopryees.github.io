// The same receipt, read by the same model two ways. assets/projects/receipt.json holds what
// the model really returned; this lines each reading up with its line on the paper.

// Mark the characters of `read` that differ from `truth`, by edit distance.
function compare(read, truth) {
  const n = read.length, m = truth.length;
  const cost = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= n; i++) for (let j = 1; j <= m; j++) {
    cost[i][j] = Math.min(cost[i - 1][j] + 1, cost[i][j - 1] + 1, cost[i - 1][j - 1] + (read[i - 1] !== truth[j - 1]));
  }
  let html = "";
  for (let i = n, j = m; i > 0;) {
    const same = j > 0 && read[i - 1] === truth[j - 1];
    if (j > 0 && cost[i][j] === cost[i - 1][j - 1] + !same) { html = (same ? read[i - 1] : `<b>${read[i - 1]}</b>`) + html; i--; j--; }
    else if (cost[i][j] === cost[i - 1][j] + 1) { html = `<b>${read[i - 1]}</b>` + html; i--; }
    else j--;
  }
  return html;
}

export default async function receipt(root) {
  const { rows } = await (await fetch("assets/projects/receipt.json")).json();
  const paper = root.querySelector(".receipt-paper"), box = document.querySelector("[data-receipt-do]");
  const sharp = paper.querySelector("img");

  // What the model is given when it reads the whole thing: the photo at 354 pixels across
  const small = new Image(336, 727);
  small.src = "assets/projects/receipt-whole.webp";
  small.alt = "";
  small.className = "receipt-small";
  paper.append(small);

  const list = document.createElement("ol");
  list.className = "readings";
  list.setAttribute("aria-label", "What the model read, line by line");
  list.innerHTML = rows.map((r, i) => `<li style="top:${r.y}%;height:${r.h}%;--i:${i}"><span></span></li>`).join("");
  paper.append(list); // the rows are percentages of the paper's height, even where it is cut off
  const lines = [...list.children];

  box.innerHTML = `
    <div class="choices" role="group" aria-label="How the model reads it">
      <button type="button" data-way="whole">Read it whole</button>
      <button type="button" data-way="tiles">Read it in five tiles</button>
    </div>
    <p class="tally" role="status"></p>
    <ul class="marks"><li><i class="right"></i>right item code</li><li><i class="wrong"></i>wrong item code</li><li><i class="missed"></i>line missed</li></ul>`;
  const tally = box.querySelector(".tally");

  function show(way) {
    root.dataset.way = way;
    box.querySelectorAll("button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.way === way));
    let found = 0, right = 0, run = -1; // where the current run of missed lines began
    rows.forEach((row, i) => {
      const read = way === "tiles" ? row : row.whole;
      const exact = read?.code === row.code;
      found += !!read; right += exact;
      lines[i].dataset.read = !read ? "missed" : exact ? "right" : "wrong";
      lines[i].firstChild.innerHTML = read ? `${compare(read.code, row.code)} ${compare(read.name, row.name)}` : "missed";
      lines[i].style.height = row.h + "%";
      // Lines missed one after another become one dark band with one mark
      if (!read && run >= 0 && row.y - rows[i - 1].y - rows[i - 1].h < 0.5) {
        lines[i].dataset.read = "merged";
        lines[run].style.height = row.y + row.h - rows[run].y + "%";
        lines[run].firstChild.textContent = `${i - run + 1} lines missed`;
      } else run = read ? -1 : i;
    });
    tally.innerHTML = `<strong>${found}</strong> of ${rows.length} lines found, <strong>${right}</strong> with the right item code`;
  }

  box.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) show(b.dataset.way); });
  show("whole");
  sharp.decode?.().catch(() => {});
}
