// src/app.ts
import dotenv from 'dotenv';
dotenv.config();

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';

// Import routes
import authRoutes from './routes/auth';
import userRoutes from './routes/users';
import leadRoutes from './routes/leads';
import analyticsRoutes from './routes/analytics';
import emailRoutes from './routes/email';
import tagsRoutes from './routes/tags';
import exportRoutes from './routes/export';
import paymentRoutes from './routes/payments'; 

// Import middleware
import { authenticateUser } from './middleware/auth';

const app = express();

// Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// Health check
app.get('/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        version: '1.0.0'
    });
});

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', authenticateUser, userRoutes);
app.use('/api/leads', authenticateUser, leadRoutes);
app.use('/api/analytics', authenticateUser, analyticsRoutes);
app.use('/api/email', authenticateUser, emailRoutes);
app.use('/api/tags', authenticateUser, tagsRoutes);
app.use('/api/export', authenticateUser, exportRoutes);
app.use('/api/payments', paymentRoutes); // ADD THIS - Note: auth middleware is inside the payment routes

// Basic API info
app.get('/api', (req, res) => {
    res.json({
        message: 'Lead Generation SaaS API',
        version: '1.0.0',
        endpoints: {
            auth: '/api/auth',
            users: '/api/users',
            leads: '/api/leads',
            analytics: '/api/analytics',
            email: '/api/email',
            payments: '/api/payments' // ADD THIS
        }
    });
});

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({
        error: 'Route not found',
        path: req.originalUrl
    });
});

// Error handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
    console.error('Error:', err);
    res.status(500).json({
        error: 'Internal server error',
        message: err.message
    });
});

export default app;