const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const dbPath = path.resolve(__dirname, 'fraud_app.db');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Error opening database', err.message);
    } else {
        console.log('Connected to the SQLite database.');
        db.run(`CREATE TABLE IF NOT EXISTS transactions (
            id TEXT PRIMARY KEY,
            amount REAL,
            merchant TEXT,
            timestamp DATETIME,
            location TEXT,
            is_fraud BOOLEAN,
            risk_score REAL
        )`, (err) => {
            if (err) {
                console.error('Error creating transactions table', err.message);
            }
        });

        db.run(`CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT UNIQUE,
            email TEXT UNIQUE,
            password_hash TEXT,
            created_at DATETIME
        )`, (err) => {
            if (err) {
                console.error('Error creating users table', err.message);
            }
        });
    }
});

module.exports = db;
