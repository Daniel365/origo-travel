import { DataSourceOptions } from 'typeorm';
import { ENTITIES } from '../entities';

export class DatabaseConfig {
  static options({ synchronize }: { synchronize?: boolean } = {}): DataSourceOptions {
    let sync = process.env.DB_SYNCHRONIZE === 'true';
    if (synchronize !== undefined) {
      sync = synchronize;
    }
    return {
      type: 'postgres',
      host: process.env.DB_HOST || '127.0.0.1',
      port: Number(process.env.DB_PORT || 54320),
      database: process.env.DB_NAME || 'travel',
      username: process.env.DB_USER || 'postgres',
      password: process.env.DB_PASSWORD || '',
      entities: ENTITIES,
      synchronize: sync,
      logging: false,
    };
  }
}
