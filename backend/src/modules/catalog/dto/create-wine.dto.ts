import {
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Min,
  MaxLength,
} from 'class-validator';

export class CreateWineDto {
  @IsString()
  @MaxLength(180)
  name!: string;

  @IsString()
  @MaxLength(80)
  type!: string;

  @IsString()
  @MaxLength(180)
  wineryName!: string;

  @IsString()
  @MaxLength(180)
  origin!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  country?: string;

  @IsString()
  @MaxLength(120)
  grape!: string;

  @IsOptional()
  @IsInt()
  vintage?: number;

  @IsOptional()
  @IsString()
  tastingNote?: string;

  @IsOptional()
  @IsString()
  pairing?: string;

  @IsNumber()
  @Min(0)
  referencePrice!: number;

  @IsOptional()
  @IsInt()
  criticScore?: number;

  @IsOptional()
  @IsString()
  imageUrl?: string;
}
