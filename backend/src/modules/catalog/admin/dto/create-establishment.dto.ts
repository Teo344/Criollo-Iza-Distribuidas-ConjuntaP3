import { EstablishmentTier, EstablishmentType } from '@prisma/client';
import {
  IsBoolean, IsEmail, IsEnum, IsLatitude, IsLongitude, IsNotEmpty, IsOptional, IsString,
} from 'class-validator';

export class CreateEstablishmentDto {
  @IsNotEmpty() @IsString() name!: string;
  @IsEnum(EstablishmentType) type!: EstablishmentType;
  @IsLatitude() lat!: number;
  @IsLongitude() lng!: number;
  @IsNotEmpty() @IsString() address!: string;
  @IsOptional() @IsEnum(EstablishmentTier) membershipTier?: EstablishmentTier;
  @IsOptional() @IsString() contactPhone?: string;
  @IsOptional() @IsEmail() contactEmail?: string;
  @IsOptional() @IsBoolean() authorized?: boolean;
  @IsOptional() @IsString() ownerUserId?: string;
}
