import { config } from 'dotenv';
import { DataSource } from 'typeorm';
import { ALL_ENTITIES } from '../database/entities.js';

config();

export default new DataSource({
  type: 'postgres',
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5436', 10),
    username: process.env.DB_USERNAME || '',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_DATABASE || '',
  entities: ALL_ENTITIES,
  migrations: ['dist/migrations/*.js'],
  synchronize: false,
});