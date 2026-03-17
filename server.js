const express = require("express");
const cors = require("cors");
const path = require("path");

const authRoutes = require("./routes/auth");
const assetRoutes = require("./routes/assets");
const complaintRoutes = require("./routes/complaints");
const userRoutes = require("./routes/users");
const workerRoutes = require("./routes/worker");
const reportRoutes = require("./routes/reports");

const app = express();

app.use(cors());
app.use(express.json());

/* Serve uploaded images */
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

/* Serve frontend static files */
app.use(express.static(path.join(__dirname, "../frontend")));

/* API routes */
app.use("/api/auth", authRoutes);
app.use("/api/assets", assetRoutes);
app.use("/api/complaints", complaintRoutes);
app.use("/api/users", userRoutes);
app.use("/api/worker", workerRoutes);
app.use("/api/reports", reportRoutes);

/* 🔹 Home route → frontend */
app.get("/", (req, res) => {
    res.sendFile(path.join(__dirname, "../frontend/index.html"));
});

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});
