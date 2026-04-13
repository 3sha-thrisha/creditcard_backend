const fs = require('fs');
const path = require('path');
const createCsvWriter = require('csv-writer').createObjectCsvWriter;
const csvParser = require('csv-parser');
const db = require('./database');
const { analyzeTransaction } = require('./services/fraudDetection');
const crypto = require('crypto');

const DATASET_PATH = path.join(__dirname, 'mock_dataset.csv');

async function generateDataset() {
    console.log('Generating synthetic dataset...');
    const csvWriter = createCsvWriter({
        path: DATASET_PATH,
        header: [
            { id: 'amount', title: 'AMOUNT' },
            { id: 'merchant', title: 'MERCHANT' },
            { id: 'location', title: 'LOCATION' },
            { id: 'timestamp', title: 'TIMESTAMP' }
        ]
    });

    const merchants = ['Amazon', 'Walmart', 'Steam', 'DarkWeb Inc', 'Unknown Sender', 'Netflix', 'Local Store'];
    const locations = ['New York', 'Los Angeles', 'CountryX', 'Offshore Island', 'London', 'Berlin'];
    
    const records = [];
    for(let i=0; i<500; i++) {
        const isSuspiciousAmount = Math.random() < 0.15; // 15% chance
        const amount = isSuspiciousAmount ? (Math.random() * 8000 + 1000).toFixed(2) : (Math.random() * 300 + 5).toFixed(2);
        
        const merchant = merchants[Math.floor(Math.random() * merchants.length)];
        const location = locations[Math.floor(Math.random() * locations.length)];
        
        const date = new Date();
        date.setDate(date.getDate() - Math.floor(Math.random() * 30));
        date.setHours(Math.floor(Math.random() * 24));
        date.setMinutes(Math.floor(Math.random() * 60));

        records.push({
            amount, merchant, location, timestamp: date.toISOString()
        });
    }

    await csvWriter.writeRecords(records);
    console.log(`Generated 500 records at ${DATASET_PATH}`);
}

async function seedDatabase() {
    console.log('Seeding database with dataset records...');
    const results = [];
    
    fs.createReadStream(DATASET_PATH)
        .pipe(csvParser())
        .on('data', (data) => results.push(data))
        .on('end', () => {
            db.serialize(() => {
                db.run('BEGIN TRANSACTION');
                const stmt = db.prepare(`INSERT INTO transactions (id, amount, merchant, timestamp, location, is_fraud, risk_score) VALUES (?, ?, ?, ?, ?, ?, ?)`);

                results.forEach((row) => {
                    const amount = parseFloat(row.AMOUNT);
                    const merchant = row.MERCHANT;
                    const location = row.LOCATION;
                    const timestamp = row.TIMESTAMP;
                    
                    const { is_fraud, risk_score } = analyzeTransaction({ amount, merchant, location });
                    const id = crypto.randomUUID();
                    
                    stmt.run([id, amount, merchant, timestamp, location, is_fraud ? 1 : 0, risk_score]);
                });
                stmt.finalize();
                db.run('COMMIT', (err) => {
                    if (err) console.error('Error committing transaction', err);
                    else console.log(`Database seeded with ${results.length} records successfully.`);
                    process.exit(0);
                });
            });
        });
}

async function run() {
    await generateDataset();
    await seedDatabase();
}

run();
