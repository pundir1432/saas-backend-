const mongoose = require("mongoose");
const env = require("./env");

// Reuse connection across warm serverless invocations on Vercel
const cached = global.__mongooseCache || { conn: null, promise: null };
global.__mongooseCache = cached;

async function connectDB() {
    if (!env.mongoUri) {
        throw new Error("MONGODB_URI (or MONGO_URI) is missing in environment variables");
    }

    if (cached.conn && mongoose.connection.readyState === 1) {
        return cached.conn;
    }

    if (!cached.promise) {
        cached.promise = mongoose
            .connect(env.mongoUri, {
                serverSelectionTimeoutMS: 10000,
                maxPoolSize: 10
            })
            .then((mongooseInstance) => {
                console.log(`MongoDB connected: ${mongooseInstance.connection.host}`);
                return mongooseInstance;
            })
            .catch((err) => {
                cached.promise = null;
                throw err;
            });
    }

    cached.conn = await cached.promise;
    return cached.conn;
}

module.exports = connectDB;
