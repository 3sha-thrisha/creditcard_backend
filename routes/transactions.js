const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const multer = require('multer');
const fs = require('fs');
const csvParser = require('csv-parser');
const upload = multer({ dest: 'uploads/' });
const db = require('../database');
const { analyzeTransaction } = require('../services/fraudDetection');

// POST a new transaction
router.post('/analyze', (req, res) => {
    const { amount, merchant, location } = req.body;
    
    if (amount == null || !merchant || !location) {
        return res.status(400).json({ error: 'Missing required fields: amount, merchant, location' });
    }

    const { is_fraud, risk_score } = analyzeTransaction({ amount, merchant, location });
    const id = crypto.randomUUID();
    const timestamp = new Date().toISOString();

    const sql = `INSERT INTO transactions (id, amount, merchant, timestamp, location, is_fraud, risk_score) VALUES (?, ?, ?, ?, ?, ?, ?)`;
    const params = [id, amount, merchant, timestamp, location, is_fraud ? 1 : 0, risk_score];

    db.run(sql, params, function (err) {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.status(201).json({
            id, amount, merchant, timestamp, location, is_fraud, risk_score
        });
    });
});

// POST a batch dataset
router.post('/upload', upload.single('dataset'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }

    const results = [];
    const filepath = req.file.path;

    fs.createReadStream(filepath)
        .pipe(csvParser())
        .on('data', (data) => results.push(data))
        .on('end', () => {
            db.serialize(() => {
                db.run('BEGIN TRANSACTION');
                const stmt = db.prepare(`INSERT INTO transactions (id, amount, merchant, timestamp, location, is_fraud, risk_score) VALUES (?, ?, ?, ?, ?, ?, ?)`);

                let processedCount = 0;
                let fraudCount = 0;

                results.forEach((row) => {
                    const amount = parseFloat(row.AMOUNT || row.amount || row.Amount);
                    let merchant = row.MERCHANT || row.merchant;
                    let location = row.LOCATION || row.location;
                    
                    // Handle Kaggle time (which is seconds since first transaction), fallback to ISO
                    let timestamp = row.TIMESTAMP || row.timestamp || new Date().toISOString();
                    if (row.Time !== undefined && String(row.Time).trim() !== '') {
                        const parsedSeconds = parseInt(row.Time);
                        if (!isNaN(parsedSeconds)) {
                            const date = new Date();
                            date.setSeconds(date.getSeconds() - parsedSeconds);
                            timestamp = date.toISOString();
                        }
                    }

                    let is_fraud = false;
                    let risk_score = 0;

                    if (row.Class !== undefined && String(row.Class).trim() !== '') {
                        // Kaggle Anonymized Format
                        merchant = merchant || 'Anonymized ID';
                        location = location || 'Offline Sector';
                        if (isNaN(amount)) return;

                        is_fraud = row.Class === '1' || row.Class === 1;
                        risk_score = is_fraud ? 0.99 : 0.05;
                    } else {
                        // Traditional Format
                        if (isNaN(amount) || !merchant || !location) return;

                        const analysis = analyzeTransaction({ amount, merchant, location });
                        is_fraud = analysis.is_fraud;
                        risk_score = analysis.risk_score;
                    }

                    const id = crypto.randomUUID();
                    
                    if (is_fraud) fraudCount++;
                    processedCount++;

                    stmt.run([id, amount, merchant, timestamp, location, is_fraud ? 1 : 0, risk_score]);
                });

                stmt.finalize();
                db.run('COMMIT', (err) => {
                    fs.unlinkSync(filepath); // clean up temp file
                    if (err) {
                        return res.status(500).json({ error: err.message });
                    }
                    res.status(201).json({
                        message: 'Dataset processed successfully',
                        processedCount,
                        fraudCount
                    });
                });
            });
        })
        .on('error', (error) => {
            fs.unlinkSync(filepath);
            res.status(500).json({ error: 'Error parsing CSV dataset' });
        });
});

// GET all transactions
router.get('/', (req, res) => {
    const sql = `SELECT * FROM transactions ORDER BY timestamp DESC`;
    db.all(sql, [], (err, rows) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        res.json(rows.map(row => ({
            ...row,
            is_fraud: row.is_fraud === 1
        })));
    });
});

// GET transaction stats for dashboard
router.get('/stats', (req, res) => {
    const sql = `SELECT 
        COUNT(*) as totalTransactions,
        SUM(CASE WHEN is_fraud = 1 THEN 1 ELSE 0 END) as fraudCases,
        SUM(CASE WHEN is_fraud = 0 THEN 1 ELSE 0 END) as safeCases
        FROM transactions`;
    
    db.get(sql, [], (err, row) => {
        if (err) {
            return res.status(500).json({ error: err.message });
        }
        const total = row.totalTransactions || 0;
        const safeRate = total > 0 ? (row.safeCases / total) * 100 : 100;
        
        res.json({
            totalTransactions: total,
            fraudCases: row.fraudCases || 0,
            safeRate: safeRate
        });
    });
});

module.exports = router;
