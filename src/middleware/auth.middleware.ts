import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export const authenticateToken = (req: Request, res: Response, next: NextFunction): void => {
    const authorization = req.get('authorization');
    const token = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];

    if (!token) {
        res.status(401).json({ message: 'Authentication token required' });
        return;
    }

    try {
        const payload = jwt.verify(token, env.jwtSecret);
        if (typeof payload === 'string' || typeof payload.sub !== 'string') {
            res.status(401).json({ message: 'Invalid authentication token' });
            return;
        }

        res.locals.authenticatedUserId = payload.sub;
        next();
    } catch (error) {
        if (error instanceof jwt.JsonWebTokenError) {
            res.status(401).json({ message: 'Invalid or expired authentication token' });
            return;
        }
        next(error);
    }
};
