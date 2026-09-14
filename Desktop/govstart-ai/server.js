const http = require("http");
const fs = require("fs");
const path = require("path");
const {URL} = require("url");

const port = Number(process.env.PORT) || 3000;
const root = __dirname;
const dataFile = path.join(root, "data.json");
const htmlFile = path.join(root, "procureX.html");

const starter = {
  startups: [
    {id: 1, name: "AquaSense AI", category: "Water Management", score: 91, status: "Pilot Ready"},
    {id: 2, name: "AgriVision", category: "Agriculture", score: 88, status: "Shortlisted"},
    {id: 3, name: "CivicShield", category: "Public Safety", score: 86, status: "Evaluation"}
  ],
  requirements: [
    {id: 101, title: "Smart Water Leakage Detection", department: "Jal Shakti", category: "Water Management", status: "Open"},
    {id: 102, title: "AI Crop Disease Detection", department: "Agriculture", category: "Agriculture", status: "Matching"}
  ],
  submissions: [],
  matches: [],
  pilots: [],
  evaluations: []
};

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function readData() {
  try {
    return JSON.parse(fs.readFileSync(dataFile, "utf8"));
  } catch (error) {
    const data = clone(starter);
    writeData(data);
    return data;
  }
}

function writeData(data) {
  fs.writeFileSync(dataFile, JSON.stringify(data, null, 2));
}

function send(response, status, body, type = "application/json") {
  response.writeHead(status, {
    "Content-Type": type,
    "Access-Control-Allow-Origin": "*",
    "Cache-Control": "no-store"
  });
  response.end(type === "application/json" ? JSON.stringify(body) : body);
}

function readBody(request) {
  return new Promise((resolve, reject) => {
    let body = "";
    request.on("data", chunk => { body += chunk; });
    request.on("end", () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (error) { reject(error); }
    });
    request.on("error", reject);
  });
}

function addItem(request, response, collection, fields) {
  readBody(request).then(input => {
    if (fields.some(field => !String(input[field] || "").trim())) {
      send(response, 400, {error: "Missing required fields", fields});
      return;
    }
    const data = readData();
    const item = {id: Date.now()};
    fields.forEach(field => { item[field] = String(input[field]).trim(); });
    if (collection === "startups") {
      item.score = Number(input.score) || 0;
      item.status = item.score >= 85 ? "Pilot Ready" : "Evaluation";
    }
    if (collection === "pilots") {
      item.progress = 10;
      item.status = "Active Pilot";
    }
    data[collection].unshift(item);
    writeData(data);
    send(response, 201, item);
  }).catch(() => send(response, 400, {error: "Request body must be valid JSON"}));
}

const server = http.createServer(async (request, response) => {
  const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
  const method = request.method;

  if (method === "OPTIONS") {
    response.writeHead(204, {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Access-Control-Allow-Headers": "Content-Type"});
    response.end();
    return;
  }

  if (method === "GET" && url.pathname === "/api/health") {
    send(response, 200, {ok: true, service: "procureX", time: new Date().toISOString()});
    return;
  }

  if (method === "GET" && url.pathname === "/api/state") {
    send(response, 200, readData());
    return;
  }

  if (method === "POST" && url.pathname === "/api/state") {
    try {
      const data = await readBody(request);
      const required = ["startups", "requirements", "submissions", "matches", "pilots", "evaluations"];
      if (required.some(key => !Array.isArray(data[key]))) {
        send(response, 400, {error: "Invalid state shape"});
        return;
      }
      writeData(data);
      send(response, 200, data);
    } catch (error) {
      send(response, 400, {error: "Request body must be valid JSON"});
    }
    return;
  }

  if (method === "POST" && url.pathname === "/api/startups") {
    addItem(request, response, "startups", ["name", "category"]);
    return;
  }

  if (method === "POST" && url.pathname === "/api/requirements") {
    addItem(request, response, "requirements", ["title", "department", "category"]);
    return;
  }

  if (method === "POST" && url.pathname === "/api/pilots") {
    addItem(request, response, "pilots", ["startup", "department"]);
    return;
  }

  if (method === "GET" && (url.pathname === "/" || url.pathname === "/procureX.html")) {
    send(response, 200, fs.readFileSync(htmlFile), "text/html; charset=utf-8");
    return;
  }

  send(response, 404, {error: "Not found"});
});

server.listen(port, () => {
  console.log(`ProcureX running at http://localhost:${port}`);
});
