import { Module } from '@nestjs/common';
import { DictGroupController, DictItemController } from './dict.controller';

@Module({
  controllers: [DictGroupController, DictItemController],
})
export class ConsoleDictModule {}
