const db = require('./database');

db.serialize(() => {
    db.run("DELETE FROM transactions", (err) => {
        if (err) {
            console.error("Failed to delete transactions:", err.message);
        } else {
            console.log("Success! All transaction data has been wiped from the system.");
            console.log("Your user accounts remain preserved.");
        }
        process.exit(0);
    });
});
