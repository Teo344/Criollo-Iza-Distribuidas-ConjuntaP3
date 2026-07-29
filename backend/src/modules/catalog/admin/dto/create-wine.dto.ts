import {
  IsBoolean, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, IsUrl, Min,
} from 'class-validator';

export class CreateWineDto {
  @IsNotEmpty() @IsString() name!: string;
  @IsNotEmpty() @IsString() type!: string;
  @IsNotEmpty() @IsString() wineryName!: string;
  @IsNotEmpty() @IsString() origin!: string;
  @IsOptional() @IsString() country?: string;
  @IsNotEmpty() @IsString() grape!: string;
  @IsOptional() @IsInt() vintage?: number;
  @IsOptional() @IsString() tastingNote?: string;
  @IsOptional() @IsString() pairing?: string;
  @IsOptional() @IsString() denominationOfOrigin?: string;
  @IsOptional() @IsString() aging?: string;
  @IsOptional() descriptors?: Record<string, unknown>;
  @IsNumber() @Min(0) referencePrice!: number;
  @IsOptional() @IsInt() @Min(0) criticScore?: number;
  @IsOptional() @IsUrl() imageUrl?: string;
  @IsOptional() @IsBoolean() verified?: boolean;
}
