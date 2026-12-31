import { ArrayMaxSize, IsArray, IsString } from 'class-validator';

export class SaveBenefitsDto {
  @IsArray()
  @ArrayMaxSize(1000)
  @IsString({ each: true })
  codes: string[];
}
