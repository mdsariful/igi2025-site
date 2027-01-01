let entries = [];
let currentEntryId = null;

document.querySelectorAll("nav button").forEach(btn => {
    btn.addEventListener("click", () => {
        document.querySelectorAll("nav button").forEach(b => b.classList.remove("active"));
        document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
        btn.classList.add("active");
        document.getElementById("view-" + btn.dataset.view).classList.add("active");
        renderAll();
    });
});

async function refreshData() {
    entries = await fetchSharedEntries();
    renderAll();
}

document.getElementById("submission-form").addEventListener("submit", async e => {
    e.preventDefault();
    const entry = {
        id: uid(),
        teamName: document.getElementById("teamName").value.trim(),
        institution: document.getElementById("institution").value.trim(),
        leaderName: document.getElementById("leaderName").value.trim(),
        leaderEmail: document.getElementById("leaderEmail").value.trim(),
        abstract: document.getElementById("abstract").value.trim(),
        links: {
            paper: document.getElementById("linkPaper").value.trim(),
            slides: document.getElementById("linkSlides").value.trim(),
            video: document.getElementById("linkVideo").value.trim(),
            support: document.getElementById("linkSupport").value.trim()
        },
        supportCount: Number(document.getElementById("supportCount").value) || 0,
        submittedAt: new Date().toISOString(),
        scores: {}, juryComments: "", scored: false, judgedAt: "", judgedBy: ""
    };

    toast("Saving to Google Sheets...");
    await apiAdd(entry);
    await new Promise(r => setTimeout(r, 2000));

    const fresh = await fetchSharedEntries();
    const found = fresh.find(x => x.id === entry.id);
    if (found) {
        entries = fresh;
        e.target.reset();
        document.getElementById("supportCount").value = 0;
        renderAll();
        toast("Saved to Google Sheets ✅");
    } else {
        entries.push(entry);
        saveLocal(entries);
        renderAll();
        toast("Saved locally only — check Sheet tab name / deployment access.");
    }
});

function linkTag(url, label) {
    if (!url) return `<span class="file-tag">${label}: —</span>`;
    return `<a class="file-tag" href="${esc(url)}" target="_blank" rel="noopener">${label}: Open</a>`;
}

function statusPill(e) {
    if (!e.scored) return '<span class="pill pending">Pending Judging</span>';
    const m = getMedal(totalOf(e), true);
    return `<span class="pill ${m.cls}">${m.name} · ${totalOf(e)}/30</span>`;
}

function renderSubmittedList() {
    const box = document.getElementById("submitted-list");
    const list = entries.slice().reverse();
    if (!list.length) { box.innerHTML = '<div class="empty">No submissions yet.</div>'; return; }
    box.innerHTML = `
    <table>
      <thead><tr>
        <th>ID</th><th>Team / Product</th><th>Institution</th><th>Leader</th>
        <th>Links</th><th>Submitted</th><th>Status</th>
      </tr></thead>
      <tbody>
        ${list.map(e => `
          <tr>
            <td><code>${e.id}</code></td>
            <td><b>${esc(e.teamName)}</b></td>
            <td>${esc(e.institution)}</td>
            <td>${esc(e.leaderName)}<br><span style="color:var(--muted);font-size:12px">${esc(e.leaderEmail)}</span></td>
            <td>${linkTag(e.links?.paper, "Paper")}${linkTag(e.links?.slides, "Slides")}${linkTag(e.links?.video, "Video")}${linkTag(e.links?.support, "Support")}</td>
            <td>${new Date(e.submittedAt).toLocaleString()}</td>
            <td>${statusPill(e)}</td>
          </tr>`).join("")}
      </tbody>
    </table>`;
}

function renderEntriesTable() {
    const box = document.getElementById("entries-table");
    const list = entries.slice().reverse();
    if (!list.length) { box.innerHTML = '<div class="empty">No entries to judge yet.</div>'; return; }
    box.innerHTML = `
    <table>
      <thead><tr>
        <th>ID</th><th>Team / Product</th><th>Institution</th>
        <th>Support Docs</th><th>Score</th><th>Medal</th><th>Judge</th><th>Action</th>
      </tr></thead>
      <tbody>
        ${list.map(e => {
        const total = totalOf(e);
        const m = getMedal(total, e.scored);
        return `
          <tr>
            <td><code>${e.id}</code></td>
            <td><b>${esc(e.teamName)}</b><br><span style="color:var(--muted);font-size:12px">${esc(e.abstract || "").slice(0, 80)}</span></td>
            <td>${esc(e.institution)}</td>
            <td>${e.supportCount}</td>
            <td>${e.scored ? `<b>${total}</b>/30` : "—"}</td>
            <td>${e.scored ? `<span class="pill ${m.cls}">${m.name}</span>` : '<span class="pill pending">Pending</span>'}</td>
            <td>${esc(e.judgedBy || "—")}</td>
            <td>
              <button class="btn small" onclick="openJudging('${e.id}')">${e.scored ? "Review / Edit" : "Judge"}</button>
              <button class="btn small danger" onclick="deleteEntry('${e.id}')">Delete</button>
            </td>
          </tr>`;
    }).join("")}
      </tbody>
    </table>`;
}

function openJudging(id) {
    currentEntryId = id;
    const entry = entries.find(e => e.id === id);
    if (!entry) return;
    document.getElementById("modalTitle").textContent = "Judging: " + entry.teamName;
    document.getElementById("modalSub").innerHTML = `<b>${esc(entry.institution)}</b> · Leader: ${esc(entry.leaderName)} · Support docs: ${entry.supportCount}`;
    document.getElementById("criterion-list").innerHTML = CRITERIA.map(c => `
    <div class="criterion">
      <h4>${c.title}</h4>
      <div class="score-row">
        <div class="desc">${c.levels.map(l => `<div>${esc(l)}</div>`).join("")}</div>
        <div class="score">
          <label>Score (0–5)</label>
          <input type="number" min="0" max="5" step="1" data-criterion="${c.id}" value="${entry.scores?.[c.id] ?? ""}" oninput="updateTotalPreview()" />
        </div>
      </div>
    </div>`).join("");
    document.getElementById("juryComments").value = entry.juryComments || "";
    document.getElementById("judgeName").value = entry.judgedBy || "";
    document.getElementById("modalBackdrop").classList.add("open");
    updateTotalPreview();
}

function closeJudging() {
    document.getElementById("modalBackdrop").classList.remove("open");
    currentEntryId = null;
}

document.getElementById("closeModal").addEventListener("click", closeJudging);
document.getElementById("cancelScore").addEventListener("click", closeJudging);

function collectScores() {
    const scores = {};
    document.querySelectorAll('#criterion-list input[data-criterion]').forEach(inp => {
        let v = parseInt(inp.value, 10); if (isNaN(v)) v = 0;
        v = Math.max(0, Math.min(5, v));
        inp.value = v;
        scores[inp.dataset.criterion] = v;
    });
    return scores;
}

function updateTotalPreview() {
    const scores = collectScores();
    const total = CRITERIA.reduce((s, c) => s + (scores[c.id] || 0), 0);
    document.getElementById("totalScore").textContent = total;
    const pill = document.getElementById("medalPreview");
    const m = getMedal(total, true);
    pill.className = "pill " + m.cls;
    pill.textContent = `${m.name} medal · ${total}/30`;
}

document.getElementById("saveScore").addEventListener("click", async () => {
    const entry = entries.find(e => e.id === currentEntryId);
    if (!entry) { toast("Entry not found."); return; }

    const payload = {
        action: "update",
        id: entry.id,
        scores: collectScores(),
        juryComments: document.getElementById("juryComments").value.trim(),
        scored: true,
        judgedAt: new Date().toISOString(),
        judgedBy: document.getElementById("judgeName").value.trim()
    };

    closeJudging();
    toast("Saving score...");
    await apiUpdate(payload);
    await new Promise(r => setTimeout(r, 1500));
    await refreshData();
    toast("Score saved.");
});

async function deleteEntry(id) {
    if (!confirm("Delete this entry permanently?")) return;
    toast("Deleting...");
    await apiDelete(id);
    await new Promise(r => setTimeout(r, 1500));
    await refreshData();
    toast("Deleted.");
}

function renderRubricTable() {
    document.getElementById("rubric-table").innerHTML = `
    <table>
      <thead><tr><th>No.</th><th>Criteria</th><th>0–1 points</th><th>2–3 points</th><th>4–5 points</th></tr></thead>
      <tbody>
        ${CRITERIA.map((c, i) => `
          <tr>
            <td><b>${i + 1}</b></td>
            <td><b>${esc(c.title.replace(/^\d+\.\s*/, ""))}</b></td>
            <td>${esc(c.levels[0])}</td>
            <td>${esc(c.levels[1])}</td>
            <td>${esc(c.levels[2])}</td>
          </tr>`).join("")}
        <tr><td><b>7</b></td><td><b>Jury Comments (if any)</b></td><td colspan="3">Qualitative feedback recorded by the committee (not scored).</td></tr>
      </tbody>
    </table>
    <div class="rubric-box" style="margin-top:16px">
      <b>Medal thresholds:</b> Gold ≥ 26 · Silver ≥ 21 · Bronze ≥ 16 · Merit &lt; 16 (total out of 30).
    </div>`;
}

function renderAll() {
    renderSubmittedList();
    renderEntriesTable();
    renderRubricTable();
}

// initial load
refreshData();