import http from "http";

const server = http.createServer((req, res) => {
  if (req.method === "GET" && req.url === "/api/questions/pending-resolution") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      questions: [
        {
          id: "test-q-1",
          text_he: "Did Real Madrid win the Champions League final in 2024 against Borussia Dortmund?",
          options: [
            { id: "opt1", text_he: "Yes, Real Madrid won" },
            { id: "opt2", text_he: "No, Borussia Dortmund won" }
          ]
        }
      ]
    }));
  } else if (req.method === "POST" && req.url === "/api/resolve") {
    let body = "";
    req.on("data", chunk => body += chunk.toString());
    req.on("end", () => {
      console.log("\n[MOCK SERVER] Received POST /api/resolve:");
      console.log(JSON.parse(body));
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
      
      // Stop the server after receiving the result
      setTimeout(() => process.exit(0), 100);
    });
  } else {
    res.writeHead(404);
    res.end();
  }
});

server.listen(4000, () => {
  console.log("[MOCK SERVER] Running on port 4000");
});
