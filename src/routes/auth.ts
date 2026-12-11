import { Router } from 'express';
import { AuthController } from '../controllers/auth';
import { validate } from '../middleware/validate.middleware';
import { loginUserZSchema, registerUserZSchema } from '../models/users';
import { z } from 'zod';

const router = Router();
const authController = new AuthController();
const googleCredentialSchema = z.object({
    credential: z.string().trim().min(1).max(8192)
});

router.post('/register', validate(registerUserZSchema), authController.register);
router.post('/login', validate(loginUserZSchema), authController.login);
router.post('/google', validate(googleCredentialSchema), authController.googleLogin);

export default router;
