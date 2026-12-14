import express, {Application} from "express" ;
import { authenticateToken } from './middleware/auth.middleware';
import { swaggerSpec } from "./config/swagger";
import swaggerUi from 'swagger-ui-express';
import authRoutes from './routes/auth';
import reviewRoutes from './routes/reviews';
import userRoutes from './routes/users';
import restaurantRoutes from './routes/restaurants';
import cors from 'cors';



export const app: Application = express();

app.use(cors());

app.use(express.json());
app.get("/ping", (_req, res) => {
    res.status(200).json({ message: "This is your restaurant reviews!" });
});
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/reviews', authenticateToken, reviewRoutes);
app.use('/api/v1/users', authenticateToken, userRoutes);
app.use('/api/v1/restaurants', authenticateToken, restaurantRoutes);
app.use((_req, _res, next) => setTimeout(next, 2000));
app.use((req, _res, next) => {  
    console.log(`${req.method} ${req.originalUrl}`);
    next();
});

app.use(
'/api-docs',
swaggerUi.serve,
swaggerUi.setup(swaggerSpec)
);