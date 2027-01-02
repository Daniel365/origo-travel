import { Injectable } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';

@Injectable()
export class PasswordService {
  private readonly rounds = 10;

  async hash({ plain }: { plain: string }): Promise<string> {
    return bcrypt.hash(plain, this.rounds);
  }

  async verify({ plain, hash }: { plain: string; hash: string }): Promise<boolean> {
    return bcrypt.compare(plain, hash);
  }
}
