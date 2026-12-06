const express = require("express");
const mysql = require("mysql2/promise");
const bcrypt = require("bcryptjs");
const session = require("express-session");
const path = require("path");

const app = express();
const PORT = 3000;

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(
    session({
        secret: process.env.SESSION_SECRET || "change_this_session_secret",
        resave: false,
        saveUninitialized: false,
        cookie: {
            maxAge: 1000 * 60 * 60
        }
    })
);

app.use(express.static(path.join(__dirname)));

const db = mysql.createPool({
    host: process.env.DB_HOST || "localhost",
    port: process.env.DB_PORT || 3306,
    user: process.env.DB_USER || "root",
    password: process.env.DB_PASSWORD || "",
    database: process.env.DB_NAME || "culturehub"
});

async function checkDatabaseConnection() {
    try {
        const connection = await db.getConnection();
        console.log("Connected to MySQL database: culturehub");
        connection.release();
    } catch (error) {
        console.error("MySQL connection failed:", error.code || error.message);
    }
}

function handleDatabaseError(error, res, defaultMessage) {
    console.error("Database error:", error.code || "", error.message);

    if (error.code === "ECONNREFUSED" || error.code === "ETIMEDOUT" || error.code === "ENOTFOUND") {
        return res.status(500).json({ message: "Database connection failed. Please make sure MySQL is running." });
    }
    if (error.code === "ER_ACCESS_DENIED_ERROR") {
        return res.status(500).json({ message: "Database connection failed. Please check MySQL username and password." });
    }
    if (error.code === "ER_BAD_DB_ERROR") {
        return res.status(500).json({ message: "Database 'culturehub' does not exist. Please run database.sql in MySQL." });
    }
    if (error.code === "ER_NO_SUCH_TABLE") {
        return res.status(500).json({ message: "Required database table is missing. Please run database.sql in MySQL." });
    }
    if (error.code === "ER_BAD_FIELD_ERROR") {
        return res.status(500).json({ message: "Database column mismatch. Please update your table using database.sql." });
    }
    if (error.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ message: "An account with this email already exists." });
    }

    return res.status(500).json({ message: defaultMessage });
}

app.post("/api/register", async function (req, res) {
    try {
        const fullName = (req.body.full_name || "").trim();
        const email = (req.body.email || "").trim().toLowerCase();
        const password = req.body.password || "";

        if (!fullName || !email || !password) {
            return res.status(400).json({ message: "Missing required fields." });
        }

        if (!email.includes("@") || !email.includes(".")) {
            return res.status(400).json({ message: "Invalid email address." });
        }

        if (password.length < 6) {
            return res.status(400).json({ message: "Password must be at least 6 characters long." });
        }

        const [existingUsers] = await db.execute(
            "SELECT id FROM users WHERE email = ?",
            [email]
        );

        if (existingUsers.length > 0) {
            return res.status(409).json({ message: "Email already registered." });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        await db.execute(
            "INSERT INTO users (full_name, email, password) VALUES (?, ?, ?)",
            [fullName, email, hashedPassword]
        );

        return res.status(201).json({ message: "Registration successful. You can now log in." });
    } catch (error) {
        return handleDatabaseError(error, res, "Registration failed due to a server error.");
    }
});

app.post("/api/login", async function (req, res) {
    try {
        const email = (req.body.email || "").trim().toLowerCase();
        const password = req.body.password || "";

        if (!email || !password) {
            return res.status(400).json({ message: "Email and password are required." });
        }

        const [users] = await db.execute(
            "SELECT id, full_name, email, password FROM users WHERE email = ?",
            [email]
        );

        if (users.length === 0) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        const user = users[0];
        const isMatch = await bcrypt.compare(password, user.password);

        if (!isMatch) {
            return res.status(401).json({ message: "Invalid email or password." });
        }

        req.session.user = {
            id: user.id,
            full_name: user.full_name,
            email: user.email
        };

        return res.json({
            message: "Login successful.",
            user: req.session.user
        });
    } catch (error) {
        return handleDatabaseError(error, res, "Login failed due to a server error.");
    }
});

app.get("/api/me", function (req, res) {
    if (req.session.user) {
        return res.json({
            loggedIn: true,
            user: req.session.user
        });
    }
    return res.json({ loggedIn: false });
});

app.post("/api/logout", function (req, res) {
    req.session.destroy(function (err) {
        if (err) {
            return res.status(500).json({ message: "Could not log out." });
        }
        res.clearCookie("connect.sid");
        return res.json({ message: "Logged out successfully." });
    });
});

app.get("/api/users", async function (req, res) {
    try {
        const [rows] = await db.execute(
            "SELECT id, full_name, email, created_at FROM users ORDER BY id DESC"
        );
        return res.json(rows);
    } catch (error) {
        return handleDatabaseError(error, res, "Could not fetch users.");
    }
});

app.post("/api/contact", async function (req, res) {
    try {
        const name = (req.body.name || "").trim();
        const email = (req.body.email || "").trim();
        const subject = (req.body.subject || "").trim();
        const message = (req.body.message || "").trim();

        if (!name || !email || !subject || !message) {
            return res.status(400).json({ message: "All contact fields are required." });
        }

        if (!email.includes("@") || !email.includes(".")) {
            return res.status(400).json({ message: "Invalid email address." });
        }

        await db.execute(
            "INSERT INTO contact_messages (name, email, subject, message, status) VALUES (?, ?, ?, ?, ?)",
            [name, email, subject, message, "Pending"]
        );

        return res.status(201).json({ message: "Your message has been sent." });
    } catch (error) {
        return handleDatabaseError(error, res, "Could not save message due to a server error.");
    }
});

app.get("/api/messages", async function (req, res) {
    try {
        const [rows] = await db.execute(
            "SELECT id, name, email, subject, message, status, created_at FROM contact_messages ORDER BY id DESC"
        );
        return res.json(rows);
    } catch (error) {
        return handleDatabaseError(error, res, "Could not fetch contact messages.");
    }
});

app.put("/api/messages/:id", async function (req, res) {
    try {
        const id = req.params.id;
        const name = (req.body.name || "").trim();
        const email = (req.body.email || "").trim();
        const subject = (req.body.subject || "").trim();
        const message = (req.body.message || "").trim();
        const status = (req.body.status || "").trim();

        if (!name || !email || !subject || !message || !status) {
            return res.status(400).json({ message: "All fields are required to update a message." });
        }

        if (!email.includes("@") || !email.includes(".")) {
            return res.status(400).json({ message: "Invalid email address." });
        }

        const [result] = await db.execute(
            "UPDATE contact_messages SET name = ?, email = ?, subject = ?, message = ?, status = ? WHERE id = ?",
            [name, email, subject, message, status, id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Message not found." });
        }

        return res.json({ message: "Message updated successfully." });
    } catch (error) {
        return handleDatabaseError(error, res, "Could not update message.");
    }
});

app.delete("/api/messages/:id", async function (req, res) {
    try {
        const id = req.params.id;
        const [result] = await db.execute(
            "DELETE FROM contact_messages WHERE id = ?",
            [id]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({ message: "Message not found." });
        }

        return res.json({ message: "Message deleted successfully." });
    } catch (error) {
        return handleDatabaseError(error, res, "Could not delete message.");
    }
});

app.listen(PORT, function () {
    console.log("Culture Hub server running at http://localhost:" + PORT);
    checkDatabaseConnection();
});