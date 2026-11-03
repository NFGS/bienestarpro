import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedUser } from '../auth/auth.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../auth/jwt-auth.guard';
import { Roles } from '../auth/roles.decorator';
import { RolesGuard } from '../auth/roles.guard';
import { RequireTotpGuard } from '../auth/require-totp.guard';
import { CreateUserDto } from './dto/create-user.dto';
import { ResetTotpDto } from './dto/reset-totp.dto';
import { ResetUserPasswordDto } from './dto/reset-user-password.dto';
import { UserQueryDto } from './dto/user-query.dto';
import { UserResponseDto } from './dto/user-response.dto';
import { ApiCreatedResponse, ApiOkResponse } from '@nestjs/swagger';
import { UpdateUserDto } from './dto/update-user.dto';
import { UsersService } from './users.service';

@Controller('users')
@UseGuards(JwtAuthGuard, RolesGuard, RequireTotpGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @Roles('superadmin', 'coordinacion')
  @ApiOkResponse({ type: [UserResponseDto] })
  list(
    @Req() request: AuthenticatedRequest,
    @Query() query: UserQueryDto,
  ) {
    return this.users.list(request.user as AuthenticatedUser, query);
  }

  @Post()
  @Roles('superadmin', 'coordinacion')
  @ApiCreatedResponse({ type: UserResponseDto })
  create(
    @Body() dto: CreateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.create(dto, request.user as AuthenticatedUser);
  }

  @Patch(':id')
  @Roles('superadmin', 'coordinacion')
  @ApiOkResponse({ type: UserResponseDto })
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateUserDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.update(id, dto, request.user as AuthenticatedUser);
  }

  /** SEG-12: clave temporal para otra persona (solo superadmin; motivo obligatorio). */
  @Post(':id/password/reset')
  @Roles('superadmin')
  @HttpCode(HttpStatus.OK)
  resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResetUserPasswordDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.resetPassword(id, dto.reason, request.user as AuthenticatedUser);
  }

  /** CU-45: reinicio del segundo factor de otra persona (solo superadmin; motivo obligatorio). */
  @Post(':id/totp/reset')
  @Roles('superadmin')
  @HttpCode(HttpStatus.OK)
  resetTotp(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ResetTotpDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.users.resetTotp(id, dto.reason, request.user as AuthenticatedUser);
  }
}
