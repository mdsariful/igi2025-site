const WEB_APP_URL = "https://script.google.com/macros/s/AKfycbw4IXEms5gpX0nRk7NVRNLE_vbPX1ZkP4Q8eQwA5QMpFb8ZecclyZxN7iZaOQVxzeRcdw/exec";
const STORAGE_KEY = "igi2025_entries_v1";

const CRITERIA = [
    {
        id: "novelty", title: "1. Novelty & Uniqueness", levels: [
            "0–1: Lacks originality; not unique in concept or design.",
            "2–3: Some originality, but includes elements that are not completely unique.",
            "4–5: Highly original and unique, showcasing innovative ideas and approaches."]
    },
    {
        id: "benefit", title: "2. Benefit to Mankind", levels: [
            "0–1: Minimal benefit; does not address significant needs.",
            "2–3: Basic benefits; addresses some needs.",
            "4–5: Greatly benefits end users at various levels (nation, community, field) and addresses significant needs."]
    },
    {
        id: "commercialization", title: "3. Commercialization", levels: [
            "0–1: Not marketable; lacks user-friendliness; difficult to adopt.",
            "2–3: Some marketability and user-friendliness; requires improvements for wider adoption.",
            "4–5: Highly marketable and user-friendly; easy to adopt and use."]
    },
    {
        id: "status", title: "4. Status of Invention / Innovation / Design", levels: [
            "0–1: Not a prototype or ready for use; lacks recognition or publication.",
            "2–3: Prototype or ready for use; limited recognition or publication.",
            "4–5: Prototype or ready for use with excellent recognition or publication, indicating credibility and validation."]
    },
    {
        id: "video", title: "5. Video Presentation", levels: [
            "0–1: Poor quality, unclear, not concise; exceeds 5 minutes.",
            "2–3: Moderate quality, clear but not concise; exactly five minutes.",
            "4–5: High quality, very clear, concise; within 5 minutes."]
    },
    {
        id: "documents", title: "6. Supporting Documents", levels: [
            "0–1: No related documents.",
            "2–3: Only ONE related document (copyright, publication, patent, LOI, etc.).",
            "4–5: Many remarkable achievements (copyright, publication, patent, LOI, etc.)."]
    }
];

const MEDALS = [
    { name: "Gold", min: 26, cls: "gold" },
    { name: "Silver", min: 21, cls: "silver" },
    { name: "Bronze", min: 16, cls: "bronze" },
    { name: "Merit", min: 0, cls: "merit" }
];

function uid() { return "IGI-" + Date.now().toString(36).toUpperCase() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase(); }
function esc(s) { return String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;"); }
function getMedal(total, scored) { if (!scored) return { name: "Not scored", cls: "pending" }; for (const m of MEDALS) { if (total >= m.min) return m; } return MEDALS[MEDALS.length - 1]; }
function totalOf(e) { const s = e.scores || {}; return CRITERIA.reduce((sum, c) => sum + (Number(s[c.id]) || 0), 0); }

let toastTimer;
function toast(msg) { const el = document.getElementById("toast"); if (!el) return; el.textContent = msg; el.classList.add("show"); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("show"), 2200); }

function setConn(online, text) {
    const el = document.getElementById("connStatus");
    if (!el) return;
    el.className = "conn-status " + (online ? "online" : "offline");
    el.textContent = text || (online ? "Connected to Google Sheets" : "Offline (local only)");
}

async function apiGet() {
    if (!WEB_APP_URL || WEB_APP_URL.includes("PASTE_YOUR")) return null;
    try {
        const r = await fetch(WEB_APP_URL + "?t=" + Date.now(), { method: "GET" });
        if (!r.ok) throw new Error("GET failed");
        return await r.json();
    } catch (e) { console.warn("API GET error", e); return null; }
}

// IMPORTANT: no-cors is required for Google Apps Script POST from browser
async function apiPost(payload) {
    if (!WEB_APP_URL || WEB_APP_URL.includes("PASTE_YOUR")) return false;
    try {
        await fetch(WEB_APP_URL, {
            method: "POST",
            mode: "no-cors",
            headers: { "Content-Type": "text/plain;charset=utf-8" },
            body: JSON.stringify(payload)
        });
        return true;
    } catch (e) { console.warn("API POST error", e); return false; }
}

function saveLocal(entries) { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); }
function loadLocal() { try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || []; } catch (e) { return []; } }

async function fetchSharedEntries() {
    setConn(false, "Syncing…");
    const remote = await apiGet();
    if (remote && Array.isArray(remote)) {
        saveLocal(remote);
        setConn(true, "Connected to Google Sheets");
        return remote;
    }
    setConn(false, "Offline (local only)");
    return loadLocal();
}