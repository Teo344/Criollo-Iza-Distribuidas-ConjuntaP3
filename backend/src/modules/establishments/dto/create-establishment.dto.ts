import { EstablishmentType } from '@prisma/client';
import {
  IsEmail,
  IsEnum,
  IsLatitude,
  IsLongitude,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class CreateEstablishmentDto {
  @IsString()
  @MaxLength(180)
  name!: string;

  @IsEnum(EstablishmentType)
  type!: EstablishmentType;

  @IsLatitude()
  lat!: number;

  @IsLongitude()
  lng!: number;

  @IsString()
  @MaxLength(240)
  address!: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;

  @IsOptional()
  @IsEmail()
  contactEmail?: string;
}
