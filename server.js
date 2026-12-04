const http = require("http");
const env = require("./config/env");
const connectDB = require("./config/db");
const app = require("./app");
const { initSocketServer } = require("./socket/socketServer");

async function startServer() {
    try {
        await connectDB();
        const httpServer = http.createServer(app);
        initSocketServer(httpServer);

        httpServer.listen(env.port, () => {
            console.log(`Server running on http://localhost:${env.port} (REST + Socket.IO)`);
        });
    } catch (error) {
        console.error("Failed to start server:", error.message);
        process.exit(1);
    }
}

startServer();
