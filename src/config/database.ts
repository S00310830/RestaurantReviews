import {env} from '../config/env';

import mongoose from 'mongoose';

const uri = env.mongoURI ;

export const disconnectDB = async (): Promise<void> => {
  await mongoose.disconnect();
}

export const connectDB = async (): Promise<void> => {
    try {
        console.log('Connecting to MongoDB...');
        const conn = await mongoose.connect(uri);
        console.log(`MongoDB Connected (Mongoose): ${conn.connection.host}`);
    } catch (error) {
        const errorType = error instanceof Error ? error.name : 'Unknown error';
        console.error(`Error connecting to MongoDB (check MONGODB_URI and network access). Error type: ${errorType}`);
        process.exit(1);
    }
};