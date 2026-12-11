import jwt from 'jsonwebtoken';
import { env } from '../../config/env';

export const authHeaders = {
    Authorization: `Bearer ${jwt.sign({ sub: 'integration-test-user' }, env.jwtSecret, { expiresIn: 3600 })}`
};
