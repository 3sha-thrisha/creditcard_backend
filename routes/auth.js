const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const db = require('../database');
const authenticateToken = require('../middleware/authMiddleware');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecret_fraudguard_key_2026';

// Register User
router.post('/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        if (!username || !email || !password) {
            return res.status(400).json({ error: 'All fields are required.' });
        }

        const id = crypto.randomUUID();
        const hashedPassword = await bcrypt.hash(password, 10);
        const timestamp = new Date().toISOString();

        db.run(
            `INSERT INTO users (id, username, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)`,
            [id, username, email, hashedPassword, timestamp],
            function(err) {
                if (err) {
                    if (err.message.includes('UNIQUE constraint failed')) {
                        return res.status(400).json({ error: 'Username or Email already exists.' });
                    }
                    return res.status(500).json({ error: err.message });
                }
                res.status(201).json({ message: 'User registered successfully!' });
            }
        );
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Login User
router.post('/login', (req, res) => {
    const { email, password } = req.body;
    
    db.get(`SELECT * FROM users WHERE email = ?`, [email], async (err, user) => {
        if (err) return res.status(500).json({ error: err.message });
        if (!user) return res.status(400).json({ error: 'Invalid email or password.' });

        const validPassword = await bcrypt.compare(password, user.password_hash);
        if (!validPassword) return res.status(400).json({ error: 'Invalid email or password.' });

        const token = jwt.sign({ id: user.id, username: user.username, email: user.email }, JWT_SECRET, { expiresIn: '12h' });
        res.json({
            message: 'Login successful',
            token,
            user: { id: user.id, username: user.username, email: user.email }
        });
    });
});

// Update Profile
router.put('/update', authenticateToken, (req, res) => {
    const { username, email } = req.body;
    const userId = req.user.id;

    if (!username || !email) {
        return res.status(400).json({ error: 'Both username and email are required to update.' });
    }

    db.run(
        `UPDATE users SET username = ?, email = ? WHERE id = ?`,
        [username, email, userId],
        function (err) {
            if (err) {
                if (err.message.includes('UNIQUE constraint failed')) {
                    return res.status(400).json({ error: 'Username or Email is already taken by another user.' });
                }
                return res.status(500).json({ error: err.message });
            }
            
            // Re-issue token with new details
            const token = jwt.sign({ id: userId, username, email }, JWT_SECRET, { expiresIn: '12h' });
            
            res.json({
                message: 'Profile updated successfully',
                token,
                user: { id: userId, username, email }
            });
        }
    );
});

module.exports = router;
