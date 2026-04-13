const express = require('express');
const cors = require('cors');
const transactionsRouter = require('./routes/transactions');
const authRouter = require('./routes/auth');
const authenticateToken = require('./middleware/authMiddleware');

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRouter);
app.use('/api/transactions', authenticateToken, transactionsRouter);

// Start Server
app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
});
