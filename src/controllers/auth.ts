import { Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { OAuth2Client } from 'google-auth-library';
import { UserModel } from '../models/users';
import { env } from '../config/env';

const googleClient = new OAuth2Client();

const userProfile = (user: { _id: { toString(): string }; name: string; email: string }) => ({
    id: user._id.toString(),
    name: user.name,
    email: user.email
});

export class AuthController {
    /**
     * @openapi
     * /auth/register:
     *   post:
     *     summary: Register an account
     *     tags:
     *       - Authentication
     *     security: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [name, email, password]
     *             properties:
     *               name:
     *                 type: string
     *               email:
     *                 type: string
     *                 format: email
     *               password:
     *                 type: string
     *                 minLength: 8
     *     responses:
     *       201:
     *         description: Account created
     *       400:
     *         description: Invalid registration data
     *       409:
     *         description: Email is already registered
     */
    register = async (req: Request, res: Response): Promise<void> => {
        try {
            const { name, email, password } = req.body as {
                name: string;
                email: string;
                password: string;
            };
            const passwordHash = await bcrypt.hash(password, 12);
            const user = await UserModel.create({ name, email, passwordHash });
            const token = jwt.sign({ sub: user._id.toString() }, env.jwtSecret, {
                expiresIn: env.tokenExpirySeconds
            });

            res.status(201).json({ user: userProfile(user), token });
        } catch (error) {
            if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
                res.status(409).json({ message: 'Email is already registered' });
                return;
            }
            throw error;
        }
    };

    /**
     * @openapi
     * /auth/login:
     *   post:
     *     summary: Log in to an account
     *     tags:
     *       - Authentication
     *     security: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [email, password]
     *             properties:
     *               email:
     *                 type: string
     *                 format: email
     *               password:
     *                 type: string
     *     responses:
     *       200:
     *         description: Login successful
     *       400:
     *         description: Invalid login data
     *       401:
     *         description: Email or password is incorrect
     */
    login = async (req: Request, res: Response): Promise<void> => {
        const { email, password } = req.body as { email: string; password: string };
        const user = await UserModel.findOne({ email }).select('+passwordHash');

        if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
            res.status(401).json({ message: 'Email or password is incorrect' });
            return;
        }

        const token = jwt.sign({ sub: user._id.toString() }, env.jwtSecret, {
            expiresIn: env.tokenExpirySeconds
        });
        res.status(200).json({ user: userProfile(user), token });
    };

    /**
     * @openapi
     * /auth/google:
     *   post:
     *     summary: Sign in with Google
     *     tags:
     *       - Authentication
     *     security: []
     *     requestBody:
     *       required: true
     *       content:
     *         application/json:
     *           schema:
     *             type: object
     *             required: [credential]
     *             properties:
     *               credential:
     *                 type: string
     *                 description: Google ID token from Google Identity Services
     *     responses:
     *       200:
     *         description: Google sign-in successful; returns this application's JWT
     *       401:
     *         description: Invalid Google credential or unverified email
     *       409:
     *         description: Google account is already linked to another user
     *       503:
     *         description: Google sign-in is not configured
     */
    googleLogin = async (req: Request, res: Response): Promise<void> => {
        if (!env.googleClientId) {
            res.status(503).json({ message: 'Google sign-in is not configured' });
            return;
        }

        let payload;
        try {
            const ticket = await googleClient.verifyIdToken({
                idToken: req.body.credential as string,
                audience: env.googleClientId
            });
            payload = ticket.getPayload();
        } catch {
            res.status(401).json({ message: 'Invalid Google credential' });
            return;
        }

        if (!payload?.sub || !payload.email || payload.email_verified !== true) {
            res.status(401).json({ message: 'Google account must have a verified email address' });
            return;
        }

        const email = payload.email.trim().toLowerCase();
        try {
            let user = await UserModel.findOne({ googleId: payload.sub });

            if (!user) {
                user = await UserModel.findOne({ email }).select('+googleId');
                if (user?.googleId && user.googleId !== payload.sub) {
                    res.status(409).json({ message: 'Google account is linked to another user' });
                    return;
                }

                if (user) {
                    user.googleId = payload.sub;
                    await user.save();
                } else {
                    user = await UserModel.create({
                        name: payload.name?.trim() || email.split('@')[0],
                        email,
                        googleId: payload.sub
                    });
                }
            }

            const token = jwt.sign({ sub: user._id.toString() }, env.jwtSecret, {
                expiresIn: env.tokenExpirySeconds
            });
            res.status(200).json({ user: userProfile(user), token });
        } catch (error) {
            if (typeof error === 'object' && error !== null && 'code' in error && error.code === 11000) {
                res.status(409).json({ message: 'Google account could not be linked to this user' });
                return;
            }
            throw error;
        }
    };
}
