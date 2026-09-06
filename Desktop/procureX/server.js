const http = require("http");
const fs = require("fs");
const crypto = require("crypto");

const PORT = 3000;
const DB_FILE = "./database.json";

/* =====================================================
   DATABASE
===================================================== */

const emptyDB = {
    users: [],
    solutions: [],
    requirements: [],
    matches: [],
    pilots: [],
    evaluations: [],
    procurements: [],
    sessions: []
};

if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify(emptyDB, null, 2));
}

function loadDB() {
    try {
        return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
    } catch {
        return emptyDB;
    }
}

function saveDB() {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

let db = loadDB();

/* =====================================================
   HELPERS
===================================================== */

function id(prefix) {
    return prefix + "_" + crypto.randomBytes(6).toString("hex");
}

function hash(password) {
    return crypto
        .createHash("sha256")
        .update(password)
        .digest("hex");
}

function cookies(req) {
    const result = {};

    if (!req.headers.cookie) return result;

    req.headers.cookie.split(";").forEach(x => {
        const [key, ...value] = x.trim().split("=");
        result[key] = value.join("=");
    });

    return result;
}

function currentUser(req) {
    const c = cookies(req);

    if (!c.session) return null;

    const session = db.sessions.find(
        x => x.token === c.session
    );

    if (!session) return null;

    return db.users.find(
        x => x.id === session.userId
    ) || null;
}

function json(res, status, data, headers = {}) {
    res.writeHead(status, {
        "Content-Type": "application/json",
        ...headers
    });

    res.end(JSON.stringify(data));
}

function body(req) {
    return new Promise(resolve => {

        let data = "";

        req.on("data", chunk => {
            data += chunk;
        });

        req.on("end", () => {

            try {
                resolve(data ? JSON.parse(data) : {});
            } catch {
                resolve({});
            }
        });

    });
}

function createSession(userId) {

    const token =
        crypto.randomBytes(32).toString("hex");

    db.sessions =
        db.sessions.filter(
            x => x.userId !== userId
        );

    db.sessions.push({
        userId,
        token,
        createdAt: new Date().toISOString()
    });

    saveDB();

    return token;
}
/* =====================================================
   MATCHING ENGINE

   - category
   - words in solution description
   - words in government requirement
===================================================== */

function calculateScore(solution, requirement) {

    let score = 0;

    if (
        solution.category.toLowerCase() ===
        requirement.category.toLowerCase()
    ) {
        score += 50;
    }

    const stopWords = new Set([
        "this",
        "that",
        "with",
        "from",
        "have",
        "will",
        "your",
        "their",
        "using",
        "solution",
        "system",
        "need",
        "government",
        "based"
    ]);

    const a = solution.description
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, "")
        .split(/\s+/)
        .filter(w => w.length > 3 && !stopWords.has(w));

    const b = requirement.description
        .toLowerCase()
        .replace(/[^a-z0-9 ]/g, "")
        .split(/\s+/)
        .filter(w => w.length > 3 && !stopWords.has(w));

    const common =
        [...new Set(a)].filter(word => b.includes(word));

    score += Math.min(common.length * 8, 40);

    if (
        solution.name
            .toLowerCase()
            .includes(
                requirement.category.toLowerCase()
            )
    ) {
        score += 5;
    }

    return Math.min(Math.max(score, 0), 99);
}

function updateMatches() {

    db.matches = [];

    for (const solution of db.solutions) {

        for (const requirement of db.requirements) {

            const score =
                calculateScore(
                    solution,
                    requirement
                );

            if (score >= 40) {

                db.matches.push({

                    id: id("match"),

                    solutionId:
                        solution.id,

                    requirementId:
                        requirement.id,

                    score,

                    status: "Potential Match",

                    createdAt:
                        new Date().toISOString()

                });

            }

        }

    }

    saveDB();
}

/* =====================================================
   HTML
===================================================== */

const HTML = `<!DOCTYPE html>

<html>

<head>

<meta charset="UTF-8">

<meta
name="viewport"
content="width=device-width,initial-scale=1"
>

<title>ProcureX</title>

<style>

/* ================================
   GLOBAL
================================ */

* {
    box-sizing: border-box;
    margin: 0;
    padding: 0;
}

body {

    font-family:
    Inter,
    Arial,
    sans-serif;

    color: white;

    background:
    radial-gradient(
        circle at 10% 10%,
        #132b58,
        transparent 30%
    ),
    radial-gradient(
        circle at 90% 30%,
        #30175c,
        transparent 30%
    ),
    #050816;

    min-height: 100vh;

    overflow-x: hidden;
}

button,
input,
textarea,
select {
    font-family: inherit;
}

/* ================================
   BACKGROUND
================================ */

.bg {

    position: fixed;

    inset: 0;

    z-index: -1;

    overflow: hidden;
}

.blob {

    position: absolute;

    border-radius: 50%;

    filter: blur(70px);

    opacity: .25;

    animation:
    move 12s infinite alternate ease-in-out;
}

.blob1 {

    width: 300px;
    height: 300px;

    background: #00d9ff;

    top: 10%;
    left: -100px;
}

.blob2 {

    width: 350px;
    height: 350px;

    background: #8b5cf6;

    right: -100px;
    top: 35%;

    animation-delay: 2s;
}

.blob3 {

    width: 250px;
    height: 250px;

    background: #22c55e;

    bottom: -100px;
    left: 40%;

    animation-delay: 4s;
}

@keyframes move {

    from {
        transform: translate(0,0);
    }

    to {
        transform: translate(50px,-40px);
    }
}

/* ================================
   NAVBAR
================================ */

nav {

    position: sticky;

    top: 0;

    z-index: 50;

    display: flex;

    justify-content: space-between;

    align-items: center;

    padding: 17px 6%;

    background:
    rgba(5,8,22,.75);

    backdrop-filter: blur(18px);

    border-bottom:
    1px solid rgba(255,255,255,.08);
}

.logo {

    font-size: 22px;

    font-weight: 900;

    display: flex;

    align-items: center;

    gap: 10px;
}

.logoIcon {

    width: 42px;
    height: 42px;

    display: grid;

    place-items: center;

    border-radius: 13px;

    background:
    linear-gradient(
        135deg,
        #00d9ff,
        #7c3aed
    );

    box-shadow:
    0 0 30px
    rgba(0,217,255,.3);
}

.navRight {

    display: flex;

    align-items: center;

    gap: 10px;
}

.user {

    display: none;

    padding: 9px 15px;

    border-radius: 30px;

    background:
    rgba(255,255,255,.07);

    border:
    1px solid rgba(255,255,255,.1);

    font-size: 13px;
}

/* ================================
   BUTTONS
================================ */

.btn {

    border: 0;

    color: white;

    padding: 12px 19px;

    border-radius: 12px;

    cursor: pointer;

    font-weight: 750;

    background:
    rgba(255,255,255,.07);

    border:
    1px solid rgba(255,255,255,.12);

    transition: .25s;
}

.btn:hover {

    transform:
    translateY(-3px);

    box-shadow:
    0 12px 35px
    rgba(0,0,0,.3);
}

.primary {

    background:
    linear-gradient(
        135deg,
        #00d9ff,
        #6366f1,
        #8b5cf6
    );
}

.green {

    background:
    linear-gradient(
        135deg,
        #16a34a,
        #22c55e
    );
}

.orange {

    background:
    linear-gradient(
        135deg,
        #f97316,
        #f59e0b
    );
}

/* ================================
   HERO
================================ */

.hero {

    min-height: 90vh;

    padding: 70px 7%;

    display: grid;

    grid-template-columns:
    1.1fr .9fr;

    align-items: center;

    gap: 50px;
}

.badge {

    display: inline-block;

    padding: 8px 14px;

    border-radius: 30px;

    color: #7dd3fc;

    background:
    rgba(0,217,255,.08);

    border:
    1px solid
    rgba(0,217,255,.2);

    margin-bottom: 20px;

    animation:
    up .7s ease;
}

.hero h1 {

    font-size:
    clamp(45px,6vw,78px);

    line-height: 1.02;

    letter-spacing: -3px;

    animation:
    up .9s ease;
}

.gradient {

    background:
    linear-gradient(
        90deg,
        #00d9ff,
        #818cf8,
        #c084fc
    );

    -webkit-background-clip: text;

    color: transparent;
}

.hero p {

    max-width: 700px;

    margin-top: 25px;

    line-height: 1.8;

    color: #aab5cd;

    font-size: 17px;

    animation:
    up 1.1s ease;
}

.heroBtns {

    display: flex;

    gap: 14px;

    margin-top: 30px;

    animation:
    up 1.3s ease;
}

/* ================================
   VISUAL
================================ */

.visual {

    min-height: 480px;

    position: relative;

    display: grid;

    place-items: center;
}

.core {

    width: 180px;
    height: 180px;

    border-radius: 50%;

    display: grid;

    place-items: center;

    text-align: center;

    background:
    radial-gradient(
        circle,
        rgba(0,217,255,.25),
        rgba(99,102,241,.08)
    );

    border:
    1px solid
    rgba(0,217,255,.5);

    box-shadow:
    0 0 80px
    rgba(0,217,255,.2);

    animation:
    pulse 3s infinite;
}

.ring {

    position: absolute;

    border:
    1px solid
    rgba(255,255,255,.12);

    border-radius: 50%;

    animation:
    spin 18s linear infinite;
}

.r1 {

    width: 280px;
    height: 280px;
}

.r2 {

    width: 420px;
    height: 420px;

    animation-direction: reverse;

    animation-duration: 30s;
}

.node {

    position: absolute;

    padding: 13px 17px;

    border-radius: 13px;

    background:
    rgba(15,23,42,.85);

    border:
    1px solid
    rgba(255,255,255,.1);

    backdrop-filter: blur(15px);

    animation:
    float 4s infinite ease-in-out;
}

.node1 {
    top: 40px;
}

.node2 {
    right: 0;
}

.node3 {
    bottom: 35px;
}

.node4 {
    left: 0;
}

@keyframes pulse {

    50% {
        transform: scale(1.06);
    }
}

@keyframes spin {

    to {
        transform: rotate(360deg);
    }
}

@keyframes float {

    50% {
        transform: translateY(-12px);
    }
}

@keyframes up {

    from {
        opacity: 0;
        transform: translateY(30px);
    }

    to {
        opacity: 1;
        transform: translateY(0);
    }
}

/* ================================
   SECTION
================================ */

section {

    padding: 80px 7%;
}

.title {

    text-align: center;

    max-width: 800px;

    margin:
    0 auto 45px;
}

.title h2 {

    font-size:
    clamp(32px,4vw,52px);

    margin-bottom: 15px;
}

.title p {

    color: #94a3b8;

    line-height: 1.7;
}

/* ================================
   FLOW
================================ */

.flow {

    display: grid;

    grid-template-columns:
    repeat(7,1fr);

    gap: 12px;
}

.flowCard {

    padding: 22px 15px;

    min-height: 145px;

    text-align: center;

    border-radius: 18px;

    background:
    rgba(255,255,255,.045);

    border:
    1px solid
    rgba(255,255,255,.08);

    transition: .3s;
}

.flowCard:hover {

    transform:
    translateY(-8px);

    border-color:
    rgba(0,217,255,.4);

    box-shadow:
    0 20px 50px
    rgba(0,217,255,.08);
}

.flowCard div {

    font-size: 30px;

    margin-bottom: 14px;
}

.flowCard h3 {

    font-size: 13px;
}

/* ================================
   DASHBOARD
================================ */

#dashboard {

    display: none;
}

.dashHeader {

    display: flex;

    justify-content:
    space-between;

    align-items: center;

    margin-bottom: 30px;
}

.dashHeader h2 {

    font-size: 36px;
}

.muted {

    color: #94a3b8;

    margin-top: 7px;
}

/* ================================
   STATS
================================ */

.stats {

    display: grid;

    grid-template-columns:
    repeat(4,1fr);

    gap: 18px;

    margin-bottom: 25px;
}

.stat {

    padding: 25px;

    border-radius: 20px;

    background:
    rgba(255,255,255,.05);

    border:
    1px solid
    rgba(255,255,255,.08);

    transition: .3s;
}

.stat:hover {

    transform:
    translateY(-5px);

    border-color:
    rgba(0,217,255,.3);
}

.statNum {

    font-size: 40px;

    font-weight: 900;
}

.statLabel {

    color: #94a3b8;

    margin-top: 5px;
}

/* ================================
   DASHBOARD GRID
================================ */

.grid {

    display: grid;

    grid-template-columns:
    1fr 1fr;

    gap: 20px;
}

.panel {

    padding: 25px;

    border-radius: 20px;

    background:
    rgba(255,255,255,.045);

    border:
    1px solid
    rgba(255,255,255,.08);
}

.panel h3 {

    margin-bottom: 18px;
}

.card {

    padding: 17px;

    border-radius: 14px;

    background:
    rgba(0,0,0,.18);

    border:
    1px solid
    rgba(255,255,255,.06);

    margin-bottom: 12px;

    transition: .2s;
}

.card:hover {

    transform:
    translateX(5px);

    border-color:
    rgba(0,217,255,.25);
}

.cardTop {

    display: flex;

    justify-content:
    space-between;

    gap: 10px;
}

.cardTitle {

    font-weight: 800;
}

.small {

    color: #8d9ab5;

    font-size: 12px;

    margin-top: 7px;

    line-height: 1.5;
}

.tag {

    padding: 5px 9px;

    border-radius: 20px;

    background:
    rgba(34,197,94,.1);

    color: #4ade80;

    font-size: 11px;

    white-space: nowrap;
}

.actions {

    display: flex;

    gap: 8px;

    margin-top: 13px;

    flex-wrap: wrap;
}

.smallBtn {

    border: 0;

    padding: 7px 10px;

    border-radius: 8px;

    color: white;

    background:
    rgba(255,255,255,.08);

    cursor: pointer;

    font-size: 11px;
}

/* ================================
   MODALS
================================ */

.modal {

    display: none;

    position: fixed;

    inset: 0;

    z-index: 1000;

    background:
    rgba(0,0,0,.75);

    backdrop-filter: blur(10px);

    justify-content: center;

    align-items: center;

    padding: 20px;
}

.box {

    width:
    min(520px,100%);

    max-height: 90vh;

    overflow-y: auto;

    padding: 30px;

    border-radius: 24px;

    background: #0b1228;

    border:
    1px solid
    rgba(255,255,255,.1);

    animation:
    modal .3s ease;
}

@keyframes modal {

    from {
        opacity: 0;
        transform: scale(.95);
    }

    to {
        opacity: 1;
        transform: scale(1);
    }
}

.field {

    margin-bottom: 15px;
}

.field label {

    display: block;

    color: #aab5cd;

    font-size: 13px;

    margin-bottom: 7px;
}

.input {

    width: 100%;

    padding: 13px;

    border-radius: 11px;

    border:
    1px solid
    rgba(255,255,255,.1);

    background:
    rgba(255,255,255,.05);

    color: white;

    outline: none;
}

.input:focus {

    border-color:
    #00d9ff;

    box-shadow:
    0 0 0 3px
    rgba(0,217,255,.08);
}

textarea.input {

    min-height: 120px;

    resize: vertical;
}

select.input option {

    background: #0b1228;
}

.modalActions {

    display: flex;

    gap: 10px;

    margin-top: 20px;
}

/* ================================
   TOAST
================================ */

.toast {

    position: fixed;

    bottom: 25px;

    right: 25px;

    z-index: 3000;

    padding: 15px 20px;

    border-radius: 14px;

    background:
    #111b38;

    border:
    1px solid
    rgba(0,217,255,.3);

    box-shadow:
    0 15px 50px
    rgba(0,0,0,.4);

    transform:
    translateY(120px);

    opacity: 0;

    transition: .3s;
}

.toast.show {

    transform:
    translateY(0);

    opacity: 1;
}

/* ================================
   FOOTER
================================ */

footer {

    padding: 50px;

    text-align: center;

    color: #64748b;

    border-top:
    1px solid
    rgba(255,255,255,.06);
}

/* ================================
   RESPONSIVE
================================ */

@media(max-width:1000px) {

    .hero {

        grid-template-columns: 1fr;
    }

    .flow {

        grid-template-columns:
        repeat(3,1fr);
    }

}

@media(max-width:700px) {

    .hero,
    section {

        padding-left: 5%;
        padding-right: 5%;
    }

    .flow,
    .stats,
    .grid {

        grid-template-columns: 1fr;
    }

    .heroBtns {

        flex-direction: column;
    }

    .dashHeader {

        flex-direction: column;

        align-items: flex-start;

        gap: 15px;
    }

    .user {

        display: none !important;
    }

    .visual {

        transform: scale(.75);
    }

}

</style>

</head>

<body>

<div class="bg">

    <div class="blob blob1"></div>
    <div class="blob blob2"></div>
    <div class="blob blob3"></div>

</div>

<!-- ================================
     NAVBAR
================================ -->

<nav>

    <div class="logo">

        <div class="logoIcon">
            🚀
        </div>

        ProcureX

    </div>

    <div class="navRight">

        <div
            id="user"
            class="user">
        </div>

        <button
            id="loginBtn"
            class="btn primary"
            onclick="authOpen()">

            Login / Register

        </button>

        <button
            id="logoutBtn"
            class="btn"
            onclick="logout()"
            style="display:none">

            Logout

        </button>

    </div>

</nav>

<!-- ================================
     LANDING
================================ -->

<div id="landing">

<section class="hero">

    <div>

        <div class="badge">
            ✦ SMART PUBLIC PROCUREMENT
        </div>

        <h1>

            From
            <span class="gradient">
                Startup Innovation
            </span>

            to Government
            Implementation

        </h1>

        <p>

            ProcureX creates a transparent digital
            bridge between startups and government
            departments — from solution discovery
            and smart matching to pilot testing,
            performance evaluation and procurement.

        </p>

        <div class="heroBtns">

            <button
                class="btn primary"
                onclick="authOpen()">

                🚀 Enter Platform

            </button>

            <button
                class="btn"
                onclick="
                document
                .getElementById('workflow')
                .scrollIntoView()
                ">

                Explore Workflow ↓

            </button>

        </div>

    </div>

    <div class="visual">

        <div class="ring r1"></div>
        <div class="ring r2"></div>

        <div class="core">

            <div>

                <b>PROCUREX</b>

                <br>

                <small>
                    Innovation → Impact
                </small>

            </div>

        </div>

        <div class="node node1">
            👨‍💻 Startup
        </div>

        <div class="node node2">
            🏛️ Government
        </div>

        <div class="node node3">
            📊 Evaluation
        </div>

        <div class="node node4">
            🤝 Matching
        </div>

    </div>

</section>

<section>

    <div class="title">

        <h2>
            Why ProcureX?
        </h2>

        <p>

            Startups often have innovative solutions
            while government departments have real
            problems. ProcureX connects both through
            a structured and measurable process.

        </p>

    </div>

</section>

<section id="workflow">

    <div class="title">

        <h2>
            Complete Procurement Journey
        </h2>

        <p>
            Every stage is tracked digitally.
        </p>

    </div>

    <div class="flow">

        <div class="flowCard">
            <div>👨‍💻</div>
            <h3>Startup Register</h3>
        </div>

        <div class="flowCard">
            <div>📤</div>
            <h3>Solution Upload</h3>
        </div>

        <div class="flowCard">
            <div>🏛️</div>
            <h3>Requirement</h3>
        </div>

        <div class="flowCard">
            <div>🤝</div>
            <h3>Smart Matching</h3>
        </div>

        <div class="flowCard">
            <div>🧪</div>
            <h3>Pilot / Test</h3>
        </div>

        <div class="flowCard">
            <div>📊</div>
            <h3>Evaluation</h3>
        </div>

        <div class="flowCard">
            <div>🚀</div>
            <h3>Procurement</h3>
        </div>

    </div>

</section>

</div>

<!-- ================================
     DASHBOARD
================================ -->

<section id="dashboard">

    <div class="dashHeader">

        <div>

            <h2 id="welcome">
                Welcome
            </h2>

            <p
                class="muted"
                id="role">
            </p>

        </div>

        <button
            class="btn primary"
            id="createButton"
            onclick="createOpen()">

            + Create

        </button>

    </div>

    <!-- REAL DATABASE STATS -->

    <div class="stats">

        <div class="stat">

            <div
                class="statNum"
                id="s1">
                0
            </div>

            <div
                class="statLabel"
                id="l1">
                My Solutions
            </div>

        </div>

        <div class="stat">

            <div
                class="statNum"
                id="s2">
                0
            </div>

            <div
                class="statLabel"
                id="l2">
                My Requirements
            </div>

        </div>

        <div class="stat">

            <div
                class="statNum"
                id="s3">
                0
            </div>

            <div
                class="statLabel"
                id="l3">
                Matches
            </div>

        </div>

        <div class="stat">

            <div
                class="statNum"
                id="s4">
                0
            </div>

            <div
                class="statLabel"
                id="l4">
                Active Pilots
            </div>

        </div>

    </div>

    <div class="grid">

        <div class="panel">

            <h3 id="leftTitle">
                My Solutions
            </h3>

            <div id="leftContent">
            </div>

        </div>

        <div class="panel">

            <h3 id="rightTitle">
                Smart Matches
            </h3>

            <div id="rightContent">
            </div>

        </div>

    </div>

    <br>

    <div class="panel">

        <h3>
            🔄 Procurement Journey
        </h3>

        <div id="journey">
        </div>

    </div>

</section>

<footer>

    🚀 ProcureX

    <br><br>

    Startup-Friendly Public Procurement Mechanism

    <br><br>

    Hackathon Prototype

</footer>

<!-- ================================
     AUTH MODAL
================================ -->

<div
    id="authModal"
    class="modal">

    <div class="box">

        <h2 id="authTitle">
            Welcome to ProcureX
        </h2>

        <p
            class="muted"
            id="authSub">
            Login to continue
        </p>

        <br>

        <div
            id="registerFields"
            style="display:none">

            <div class="field">

                <label>
                    Account Type
                </label>

                <select
                    id="regRole"
                    class="input">

                    <option value="startup">
                        🚀 Startup
                    </option>

                    <option value="government">
                        🏛️ Government Department
                    </option>

                </select>

            </div>

            <div class="field">

                <label>
                    Full Name
                </label>

                <input
                    id="regName"
                    class="input"
                    placeholder="Your name">

            </div>

            <div class="field">

                <label>
                    Organization
                </label>

                <input
                    id="regOrg"
                    class="input"
                    placeholder="Startup / Department">

            </div>

        </div>

        <div class="field">

            <label>
                Email
            </label>

            <input
                id="email"
                class="input"
                type="email"
                placeholder="name@example.com">

        </div>

        <div class="field">

            <label>
                Password
            </label>

            <input
                id="password"
                class="input"
                type="password"
                placeholder="Password">

        </div>

        <div class="modalActions">

            <button
                class="btn"
                onclick="authClose()">

                Cancel

            </button>

            <button
                class="btn primary"
                id="authSubmit"
                onclick="authSubmit()">

                Login

            </button>

        </div>

        <br>

        <div
            style="text-align:center;color:#94a3b8;font-size:13px">

            <span id="switchText">
                Don't have an account?
            </span>

            <button
                onclick="toggleAuth()"
                style="
                border:0;
                background:none;
                color:#38bdf8;
                cursor:pointer;
                font-weight:800">

                Register

            </button>

        </div>

    </div>

</div>

<!-- ================================
     CREATE MODAL
================================ -->

<div
    id="createModal"
    class="modal">

    <div class="box">

        <h2 id="createTitle">
            Create
        </h2>

        <!-- STARTUP -->

        <div id="startupForm">

            <div class="field">

                <label>
                    Solution Name
                </label>

                <input
                    id="solutionName"
                    class="input"
                    placeholder="AI Waste Management">

            </div>

            <div class="field">

                <label>
                    Category
                </label>

                <select
                    id="solutionCategory"
                    class="input">

                    <option>
                        Waste Management
                    </option>

                    <option>
                        Healthcare
                    </option>

                    <option>
                        Education
                    </option>

                    <option>
                        Environment
                    </option>

                    <option>
                        Transportation
                    </option>

                    <option>
                        Infrastructure
                    </option>

                    <option>
                        Security
                    </option>

                    <option>
                        Technology
                    </option>

                </select>

            </div>

            <div class="field">

                <label>
                    Solution Description
                </label>

                <textarea
                    id="solutionDescription"
                    class="input"
                    placeholder="
Describe what your startup solution
does and what problem it solves.
                    ">
                </textarea>

            </div>

        </div>

        <!-- GOVERNMENT -->

        <div
            id="governmentForm"
            style="display:none">

            <div class="field">

                <label>
                    Requirement Title
                </label>

                <input
                    id="requirementTitle"
                    class="input"
                    placeholder="Smart Waste Management">

            </div>

            <div class="field">

                <label>
                    Category
                </label>

                <select
                    id="requirementCategory"
                    class="input">

                    <option>
                        Waste Management
                    </option>

                    <option>
                        Healthcare
                    </option>

                    <option>
                        Education
                    </option>

                    <option>
                        Environment
                    </option>

                    <option>
                        Transportation
                    </option>

                    <option>
                        Infrastructure
                    </option>

                    <option>
                        Security
                    </option>

                    <option>
                        Technology
                    </option>

                </select>

            </div>

            <div class="field">

                <label>
                    Government Requirement
                </label>

                <textarea
                    id="requirementDescription"
                    class="input"
                    placeholder="
Explain the actual problem or
requirement of your department.
                    ">
                </textarea>

            </div>

        </div>

        <div class="modalActions">

            <button
                class="btn"
                onclick="createClose()">

                Cancel

            </button>

            <button
                class="btn green"
                onclick="createSubmit()">

                Save

            </button>

        </div>

    </div>

</div>

<!-- ================================
     TOAST
================================ -->

<div
    id="toast"
    class="toast">
</div>

<script>

/* =====================================================
   FRONTEND
===================================================== */

let user = null;
let registerMode = false;

function $(id) {
    return document.getElementById(id);
}

function toast(message) {

    const x = $("toast");

    x.textContent = message;

    x.classList.add("show");

    setTimeout(() => {

        x.classList.remove("show");

    }, 3000);
}

/* =====================================================
   AUTH
===================================================== */

function authOpen() {

    $("authModal").style.display = "flex";

}

function authClose() {

    $("authModal").style.display = "none";

}

function toggleAuth() {

    registerMode = !registerMode;

    $("registerFields").style.display =
        registerMode ? "block" : "none";

    $("authTitle").textContent =
        registerMode
        ? "Create ProcureX Account"
        : "Welcome Back";

    $("authSub").textContent =
        registerMode
        ? "Join the procurement ecosystem"
        : "Login to continue";

    $("authSubmit").textContent =
        registerMode
        ? "Create Account"
        : "Login";

    $("switchText").textContent =
        registerMode
        ? "Already have an account?"
        : "Don't have an account?";

}

async function authSubmit() {

    const email =
        $("email").value.trim();

    const password =
        $("password").value;

    if (!email || !password) {

        toast("Enter email and password");

        return;
    }

    if (registerMode) {

        const name =
            $("regName").value.trim();

        const organization =
            $("regOrg").value.trim();

        const role =
            $("regRole").value;

        if (!name || !organization) {

            toast("Complete registration fields");

            return;
        }

        const r =
            await fetch(
                "/api/register",
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                        "application/json"
                    },

                    body: JSON.stringify({
                        name,
                        organization,
                        role,
                        email,
                        password
                    })
                }
            );

        const data =
            await r.json();

        if (!r.ok) {

            toast(data.message);

            return;
        }

        toast("Account created 🎉");

        registerMode = false;

        await login(
            email,
            password
        );

        return;
    }

    await login(
        email,
        password
    );

}

async function login(email, password) {

    const r =
        await fetch(
            "/api/login",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                    "application/json"
                },

                body: JSON.stringify({
                    email,
                    password
                })
            }
        );

    const data =
        await r.json();

    if (!r.ok) {

        toast(data.message);

        return;
    }

    user = data.user;

    authClose();

    showDashboard();

    toast(
        "Welcome " +
        user.name +
        " 👋"
    );

}

/* =====================================================
   CHECK SAVED LOGIN
===================================================== */

async function checkLogin() {

    const r =
        await fetch("/api/me");

    const data =
        await r.json();

    if (data.loggedIn) {

        user = data.user;

        showDashboard();

    }

}

/* =====================================================
   DASHBOARD
===================================================== */

function showDashboard() {

    $("landing").style.display = "none";

    $("dashboard").style.display = "block";

    $("loginBtn").style.display = "none";

    $("logoutBtn").style.display = "block";

    $("user").style.display = "block";

    $("user").textContent =
        "👤 " +
        user.name +
        " • " +
        (
            user.role === "startup"
            ? "Startup"
            : "Government"
        );

    $("welcome").textContent =
        "Welcome, " +
        user.name +
        " 👋";

    $("role").textContent =
        user.role === "startup"
        ? "🚀 " + user.organization +
          " • Startup Dashboard"
        : "🏛️ " + user.organization +
          " • Government Dashboard";

    if (user.role === "startup") {

        $("createButton").textContent =
            "+ Upload Solution";

        $("createTitle").textContent =
            "Upload Startup Solution";

        $("startupForm").style.display =
            "block";

        $("governmentForm").style.display =
            "none";

        $("leftTitle").textContent =
            "🚀 My Solutions";

        $("rightTitle").textContent =
            "🤝 Real Smart Matches";

    } else {

        $("createButton").textContent =
            "+ Post Requirement";

        $("createTitle").textContent =
            "Post Government Requirement";

        $("startupForm").style.display =
            "none";

        $("governmentForm").style.display =
            "block";

        $("leftTitle").textContent =
            "🏛️ My Requirements";

        $("rightTitle").textContent =
            "🔎 Available Solutions";

    }

    loadDashboard();

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

}

/* =====================================================
   LOAD REAL DASHBOARD
===================================================== */

async function loadDashboard() {

    const r =
        await fetch("/api/dashboard");

    const data =
        await r.json();

    if (!r.ok) return;

    /*
       THESE VALUES COME FROM DATABASE.
       NO RANDOM NUMBERS.
    */

    $("s1").textContent =
        data.stats.first;

    $("s2").textContent =
        data.stats.second;

    $("s3").textContent =
        data.stats.third;

    $("s4").textContent =
        data.stats.fourth;

    renderLeft(data);

    renderRight(data);

    renderJourney(data);

}

/* =====================================================
   LEFT PANEL
===================================================== */

function renderLeft(data) {

    const box =
        $("leftContent");

    const items =
        user.role === "startup"
        ? data.solutions
        : data.requirements;

    if (!items.length) {

        box.innerHTML = \`
            <div class="card">
                <div class="cardTitle">
                    No data yet
                </div>

                <div class="small">
                    \${
                      user.role === "startup"
                    ? "Upload your first solution."
                    : "Post your first government requirement."}
                </div>
            </div>
        \`;
        return;
    }

    box.innerHTML =
        items.map(x => {

            if (user.role === "startup") {

                return \`
                <div class="card">

                    <div class="cardTop">

                        <div>
                            <div class="cardTitle">
                                \${safe(x.name)}
                            </div>

                            <div class="small">
                                Category:
                                \${safe(x.category)}
                            </div>
                        </div>

                        <span class="tag">
                            \${safe(x.status)}
                        </span>

                    </div>

                    <div class="small">
                        \${safe(x.description)}
                    </div>

                </div>
                \`;

            }

            return \`
            <div class="card">

                <div class="cardTop">

                    <div>

                        <div class="cardTitle">
                            \${safe(x.title)}
                        </div>

                        <div class="small">
                            Category:
                            \${safe(x.category)}
                        </div>

                    </div>

                    <span class="tag">
                        \${safe(x.status)}
                    </span>

                </div>

                <div class="small">
                    \${safe(x.description)}
                </div>

            </div>
            \`;

        }).join("");

}

/* =====================================================
   RIGHT PANEL
===================================================== */

function renderRight(data) {

    const box =
        $("rightContent");

    if (!data.matches.length) {

        box.innerHTML = \`
            <div class="card">

                <div class="cardTitle">
                    No matching data yet
                </div>

                <div class="small">
                    \${
                    user.role === "startup"
                    ? "When a government requirement matches your solution, it will appear here."
                    : "Matching startup solutions will appear here."
                    }
                </div>

            </div>
        \`;

        return;
    }

    box.innerHTML =
        data.matches.map(m => \`

        <div class="card">

            <div class="cardTop">

                <div>

                    <div class="cardTitle">
                        \${safe(m.solutionName)}
                    </div>

                    <div class="small">
                        Requirement:
                        \${safe(m.requirementTitle)}
                    </div>

                </div>

                <span class="tag">
                    \${m.score}% Match
                </span>

            </div>

            <div class="small">

                Category:
                \${safe(m.category)}

                <br>

                Status:
                \${safe(m.status)}

            </div>

            <div class="actions">

                \${
                m.canPilot
                ?
                \`<button
                    class="smallBtn"
                    onclick="requestPilot('\${m.solutionId}','\${m.requirementId}')">
                    🧪 Request Pilot
                </button>\`
                : ""
                }

            </div>

        </div>

        \`).join("");

}

/* =====================================================
   JOURNEY
===================================================== */

function renderJourney(data) {

    const box =
        $("journey");

    if (!data.journey.length) {

        box.innerHTML = \`
            <div class="card">

                <div class="cardTitle">
                    Your procurement journey is empty
                </div>

                <div class="small">
                    Start by \${
                    user.role === "startup"
                    ? "uploading a solution."
                    : "posting a requirement."
                    }
                </div>

            </div>
        \`;

        return;
    }

    box.innerHTML =
        data.journey.map(x => \`

        <div class="card">

            <div class="cardTop">

                <div>

                    <div class="cardTitle">
                        \${safe(x.title)}
                    </div>

                    <div class="small">
                        \${safe(x.description)}
                    </div>

                </div>

                <span class="tag">
                    \${safe(x.status)}
                </span>

            </div>

                \${
            x.action
            ?
            \`<div class="actions">
                <button
                    class="smallBtn"
                    onclick="\${x.action}">
                    \${x.actionText}
                </button>
            </div>\`
            : ""
            }

        </div>

        \`).join("");

}

/* =====================================================
   PILOT REQUEST
===================================================== */

async function requestPilot(
    solutionId,
    requirementId
) {

    const r =
        await fetch(
            "/api/pilot",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                    "application/json"
                },

                body: JSON.stringify({
                    solutionId,
                    requirementId
                })
            }
        );

    const data =
        await r.json();

    toast(data.message);

    if (r.ok) {

        loadDashboard();

    }

}

/* =====================================================
   EVALUATE
===================================================== */

async function evaluate(pilotId) {

    const score =
        prompt(
            "Enter performance score (0-100):",
            "85"
        );

    if (score === null) return;

    const feedback =
        prompt(
            "Government feedback:",
            "Solution performed well during pilot."
        );

    if (feedback === null) return;

    const r =
        await fetch(
            "/api/evaluation",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                    "application/json"
                },

                body: JSON.stringify({
                    pilotId,
                    score: Number(score),
                    feedback
                })
            }
        );

    const data =
        await r.json();

    toast(data.message);

    if (r.ok) loadDashboard();

}

/* =====================================================
   PROCUREMENT
===================================================== */

async function procure(pilotId) {

    const r =
        await fetch(
            "/api/procurement",
            {
                method: "POST",

                headers: {
                    "Content-Type":
                    "application/json"
                },

                body: JSON.stringify({
                    pilotId
                })
            }
        );

    const data =
        await r.json();

    toast(data.message);

    if (r.ok) loadDashboard();

}

/* =====================================================
   CREATE MODAL
===================================================== */

function createOpen() {

    $("createModal").style.display =
        "flex";

}

function createClose() {

    $("createModal").style.display =
        "none";

}

async function createSubmit() {

    if (user.role === "startup") {

        const name =
            $("solutionName")
                .value
                .trim();

        const category =
            $("solutionCategory")
                .value;

        const description =
            $("solutionDescription")
                .value
                .trim();

        if (!name || !description) {

            toast(
                "Enter complete solution details"
            );

            return;
        }

        const r =
            await fetch(
                "/api/solution",
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                        "application/json"
                    },

                    body: JSON.stringify({
                        name,
                        category,
                        description
                    })
                }
            );

        const data =
            await r.json();

        toast(data.message);

        if (r.ok) {

            $("solutionName").value = "";

            $("solutionDescription").value = "";

            createClose();

            loadDashboard();

        }

    } else {

        const title =
            $("requirementTitle")
                .value
                .trim();

        const category =
            $("requirementCategory")
                .value;

        const description =
            $("requirementDescription")
                .value
                .trim();

        if (!title || !description) {

            toast(
                "Enter complete requirement details"
            );

            return;
        }

        const r =
            await fetch(
                "/api/requirement",
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                        "application/json"
                    },

                    body: JSON.stringify({
                        title,
                        category,
                        description
                    })
                }
            );

        const data =
            await r.json();

        toast(data.message);

        if (r.ok) {

            $("requirementTitle").value = "";

            $("requirementDescription").value = "";

            createClose();

            loadDashboard();

        }

    }

}

/* =====================================================
   LOGOUT
===================================================== */

async function logout() {

    await fetch(
        "/api/logout",
        {
            method: "POST"
        }
    );

    user = null;

    $("dashboard").style.display =
        "none";

    $("landing").style.display =
        "block";

    $("loginBtn").style.display =
        "block";

    $("logoutBtn").style.display =
        "none";

    $("user").style.display =
        "none";

    toast("Logged out successfully");

    window.scrollTo({
        top: 0,
        behavior: "smooth"
    });

}

/* =====================================================
   HTML SAFE
===================================================== */

function safe(text) {

    const div =
        document.createElement("div");

    div.textContent =
        text || "";

    return div.innerHTML;

}

/* =====================================================
   START
===================================================== */

checkLogin();

</script>

</body>

</html>`;

/* =====================================================
   SERVER ROUTES
===================================================== */

const server = http.createServer(
    async (req, res) => {

        try {

            const url =
                new URL(
                    req.url,
                    "http://" +
                    req.headers.host
                );

            /* =========================================
               WEBSITE
            ========================================= */

            if (
                req.method === "GET" &&
                url.pathname === "/"
            ) {

                res.writeHead(200, {
                    "Content-Type":
                    "text/html; charset=utf-8"
                });

                res.end(HTML);

                return;
            }

            /* =========================================
               REGISTER
            ========================================= */

            if (
                req.method === "POST" &&
                url.pathname === "/api/register"
            ) {

                const data =
                    await body(req);

                const email =
                    String(data.email || "")
                        .trim()
                        .toLowerCase();

                if (
                    db.users.some(
                        x => x.email === email
                    )
                ) {

                    json(
                        res,
                        409,
                        {
                            message:
                            "Email already registered."
                        }
                    );

                    return;
                }

                if (
                    !data.name ||
                    !data.organization ||
                    !data.password
                ) {

                    json(
                        res,
                        400,
                        {
                            message:
                            "All fields are required."
                        }
                    );

                    return;
                }

                const user = {

                    id: id("user"),

                    name:
                        String(data.name)
                            .trim(),

                    email,

                    password:
                        hash(data.password),

                    organization:
                        String(
                            data.organization
                        ).trim(),

                    role:
                        data.role === "government"
                        ? "government"
                        : "startup",

                    createdAt:
                        new Date().toISOString()

                };

                db.users.push(user);

                saveDB();

                json(
                    res,
                    201,
                    {
                        message:
                        "Registration successful."
                    }
                );

                return;
            }

            /* =========================================
               LOGIN
            ========================================= */

            if (
                req.method === "POST" &&
                url.pathname === "/api/login"
            ) {

                const data =
                    await body(req);

                const email =
                    String(data.email || "")
                        .trim()
                        .toLowerCase();

                const user =
                    db.users.find(
                        x =>
                            x.email === email &&
                            x.password ===
                            hash(
                                String(
                                    data.password || ""
                                )
                            )
                    );

                if (!user) {

                    json(
                        res,
                        401,
                        {
                            message:
                            "Invalid email or password."
                        }
                    );

                    return;
                }

                const token =
                    createSession(user.id);

                res.writeHead(200, {

                    "Content-Type":
                    "application/json",

                    "Set-Cookie":
                    `session=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`

                });

                res.end(
                    JSON.stringify({

                        message:
                        "Login successful.",

                        user: {

                            id: user.id,

                            name:
                                user.name,

                            email:
                                user.email,

                            organization:
                                user.organization,

                            role:
                                user.role

                        }

                    })
                );

                return;
            }

            /* =========================================
               CURRENT LOGIN
            ========================================= */

            if (
                req.method === "GET" &&
                url.pathname === "/api/me"
            ) {

                const user =
                    currentUser(req);

                if (!user) {

                    json(
                        res,
                        200,
                        {
                            loggedIn: false
                        }
                    );

                    return;
                }

                json(
                    res,
                    200,
                    {

                        loggedIn: true,

                        user: {

                            id: user.id,

                            name:
                                user.name,

                            email:
                                user.email,

                            organization:
                                user.organization,

                            role:
                                user.role

                        }

                    }
                );

                return;
            }

            /* =========================================
               LOGOUT
            ========================================= */

            if (
                req.method === "POST" &&
                url.pathname === "/api/logout"
            ) {

                const c =
                    cookies(req);

                db.sessions =
                    db.sessions.filter(
                        x =>
                            x.token !==
                            c.session
                    );

                saveDB();

                res.writeHead(200, {

                    "Content-Type":
                    "application/json",

                    "Set-Cookie":
                    "session=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0"

                });

                res.end(
                    JSON.stringify({
                        message:
                        "Logout successful."
                    })
                );

                return;
            }

            /* =========================================
               ADD SOLUTION
            ========================================= */

            if (
                req.method === "POST" &&
                url.pathname === "/api/solution"
            ) {

                const user =
                    currentUser(req);

                if (!user) {

                    json(
                        res,
                        401,
                        {
                            message:
                            "Please login."
                        }
                    );

                    return;
                }

                if (user.role !== "startup") {

                    json(
                        res,
                        403,
                        {
                            message:
                            "Only startups can upload solutions."
                        }
                    );

                    return;
                }

                const data =
                    await body(req);

                const solution = {

                    id:
                        id("solution"),

                    userId:
                        user.id,

                    name:
                        String(data.name)
                            .trim(),

                    category:
                        String(data.category),

                    description:
                        String(data.description)
                            .trim(),

                    status:
                        "Submitted",

                    createdAt:
                        new Date().toISOString()

                };

                db.solutions.push(solution);

                updateMatches();

                json(
                    res,
                    201,
                    {
                        message:
                        "Solution saved successfully."
                    }
                );

                return;
            }

            /* =========================================
               ADD REQUIREMENT
            ========================================= */

            if (
                req.method === "POST" &&
                url.pathname === "/api/requirement"
            ) {

                const user =
                    currentUser(req);

                if (!user) {

                    json(
                        res,
                        401,
                        {
                            message:
                            "Please login."
                        }
                    );

                    return;
                }

                if (user.role !== "government") {

                    json(
                        res,
                        403,
                        {
                            message:
                            "Only government departments can post requirements."
                        }
                    );

                    return;
                }

                const data =
                    await body(req);

                const requirement = {

                    id:
                        id("requirement"),

                    userId:
                        user.id,

                    title:
                        String(data.title)
                            .trim(),

                    category:
                        String(data.category),

                    description:
                        String(data.description)
                            .trim(),

                    status:
                        "Open",

                    createdAt:
                        new Date().toISOString()

                };

                db.requirements.push(
                    requirement
                );

                updateMatches();

                json(
                    res,
                    201,
                    {
                        message:
                        "Government requirement saved."
                    }
                );

                return;
            }

            /* =========================================
               DASHBOARD
            ========================================= */

            if (
                req.method === "GET" &&
                url.pathname === "/api/dashboard"
            ) {

                const user =
                    currentUser(req);

                if (!user) {

                    json(
                        res,
                        401,
                        {
                            message:
                            "Login required."
                        }
                    );

                    return;
                }

                updateMatches();

                let solutions = [];
                let requirements = [];
                let matches = [];
                let journey = [];

                if (user.role === "startup") {

                    solutions =
                        db.solutions.filter(
                            x =>
                                x.userId ===
                                user.id
                        );

                    matches =
                        db.matches
                            .filter(m => {

                                const solution =
                                    db.solutions.find(
                                        s =>
                                        s.id ===
                                        m.solutionId
                                    );

                                return (
                                    solution &&
                                    solution.userId ===
                                    user.id
                                );

                            })
                            .map(m => {

                                const s =
                                    db.solutions.find(
                                        x =>
                                        x.id ===
                                        m.solutionId
                                    );

                                const r =
                                    db.requirements.find(
                                        x =>
                                        x.id ===
                                        m.requirementId
                                    );

                                const pilot =
                                    db.pilots.find(
                                        x =>
                                        x.solutionId ===
                                        m.solutionId &&
                                        x.requirementId ===
                                        m.requirementId
                                    );

                                return {

                                    ...m,

                                    solutionName:
                                        s.name,

                                    requirementTitle:
                                        r.title,

                                    category:
                                        s.category,

                                    status:
                                        pilot
                                        ? pilot.status
                                        : m.status,

                                    canPilot:
                                        !pilot &&
                                        m.score >= 40,

                                    solutionId:
                                        m.solutionId,

                                    requirementId:
                                        m.requirementId

                                };

                            });

                    const myPilots =
                        db.pilots.filter(
                            p =>
                                p.startupId ===
                                user.id
                        );

                    const myEvaluations =
                        db.evaluations.filter(
                            e =>
                                myPilots.some(
                                    p =>
                                    p.id ===
                                    e.pilotId
                         ));

                    journey = myEvaluations;

                }

                json(
                    res,
                    200,
                    {
                        solutions,
                        requirements,
                        matches,
                        journey
                    }
                );

                return;
            }

        } catch (error) {
            json(
                res,
                500,
                {
                    message:
                    "Server error."
                }
            );
        }

    });

server.listen(
    PORT,
    () => console.log(`Server running on port ${PORT}`)
);