import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { Types } from 'mongoose';
import { LoginTicket, OAuth2Client } from 'google-auth-library';
import { app } from '../../app';
import { env } from '../../config/env';
import { UserModel } from '../../models/users';

describe('Authentication routes', () => {
    const email = `auth-${new Types.ObjectId()}@example.com`;
    const googleEmail = `google-auth-${new Types.ObjectId()}@example.com`;
    const configuredGoogleClientId = env.googleClientId;

    afterEach(async () => {
        await UserModel.deleteOne({ email });
        await UserModel.deleteOne({ email: googleEmail });
        env.googleClientId = configuredGoogleClientId;
        vi.restoreAllMocks();
    });

    it('registers, logs in, rejects duplicate emails, and protects API routes with a JWT', async () => {
        const registration = await request(app)
            .post('/api/v1/auth/register')
            .send({ name: 'Auth Test User', email, password: 'secure-password-123' });

        expect(registration.status).toBe(201);
        expect(registration.body.user).toMatchObject({ name: 'Auth Test User', email });
        expect(registration.body.token).toEqual(expect.any(String));
        expect(registration.body).not.toHaveProperty('passwordHash');

        const storedUser = await UserModel.findOne({ email }).select('+passwordHash');
        expect(storedUser?.passwordHash).not.toBe('secure-password-123');

        const duplicateRegistration = await request(app)
            .post('/api/v1/auth/register')
            .send({ name: 'Duplicate User', email, password: 'secure-password-123' });
        expect(duplicateRegistration.status).toBe(409);

        const login = await request(app)
            .post('/api/v1/auth/login')
            .send({ email: email.toUpperCase(), password: 'secure-password-123' });
        expect(login.status).toBe(200);
        expect(login.body.token).toEqual(expect.any(String));

        const wrongPassword = await request(app)
            .post('/api/v1/auth/login')
            .send({ email, password: 'incorrect-password' });
        expect(wrongPassword.status).toBe(401);

        const unauthorized = await request(app).get('/api/v1/restaurants');
        expect(unauthorized.status).toBe(401);

        const authorized = await request(app)
            .get('/api/v1/restaurants')
            .set('Authorization', `Bearer ${login.body.token}`);
        expect(authorized.status).toBe(200);
    });

    it('verifies a Google ID token, links the user, and returns this API JWT', async () => {
        env.googleClientId = 'test-google-client-id';
        const payload = {
            iss: 'https://accounts.google.com',
            aud: 'test-google-client-id',
            iat: 1,
            exp: 9999999999,
            sub: 'google-subject-for-test',
            email: googleEmail,
            email_verified: true,
            name: 'Google Test User'
        };
        const verifyIdToken = vi.spyOn(OAuth2Client.prototype, 'verifyIdToken')
            .mockResolvedValue(new LoginTicket(undefined, payload) as never);

        const firstLogin = await request(app)
            .post('/api/v1/auth/google')
            .send({ credential: 'google-id-token' });

        expect(firstLogin.status).toBe(200);
        expect(firstLogin.body.user).toMatchObject({ name: 'Google Test User', email: googleEmail });
        expect(firstLogin.body.token).toEqual(expect.any(String));
        expect(verifyIdToken).toHaveBeenCalledWith({
            idToken: 'google-id-token',
            audience: 'test-google-client-id'
        });

        const storedUser = await UserModel.findOne({ email: googleEmail }).select('+googleId');
        expect(storedUser?.googleId).toBe('google-subject-for-test');

        const secondLogin = await request(app)
            .post('/api/v1/auth/google')
            .send({ credential: 'google-id-token' });

        expect(secondLogin.status).toBe(200);
        expect(secondLogin.body.user.id).toBe(firstLogin.body.user.id);
    });

    it('rejects invalid Google credentials', async () => {
        env.googleClientId = 'test-google-client-id';
        vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockRejectedValue(new Error('Invalid token'));

        const response = await request(app)
            .post('/api/v1/auth/google')
            .send({ credential: 'invalid-google-id-token' });

        expect(response.status).toBe(401);
    });

    it('rejects unverified Google email addresses', async () => {
        env.googleClientId = 'test-google-client-id';
        vi.spyOn(OAuth2Client.prototype, 'verifyIdToken').mockResolvedValue(
            new LoginTicket(undefined, {
                iss: 'https://accounts.google.com',
                aud: 'test-google-client-id',
                iat: 1,
                exp: 9999999999,
                sub: 'unverified-google-subject',
                email: googleEmail,
                email_verified: false
            }) as never
        );

        const response = await request(app)
            .post('/api/v1/auth/google')
            .send({ credential: 'unverified-google-id-token' });

        expect(response.status).toBe(401);
    });
});
