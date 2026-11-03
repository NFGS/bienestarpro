import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Inject,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AccountLockedException } from './account-locked.exception';
import {
  AuthService,
  AuthenticatedUser,
  SessionResponse,
} from './auth.service';
import { ActivateTotpDto } from './dto/activate-totp.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { ForgotPasswordDto, ResetPasswordDto } from './dto/password-reset.dto';
import { LoginDto } from './dto/login.dto';
import { AuthenticatedRequest, JwtAuthGuard } from './jwt-auth.guard';
import { AllowWhilePasswordChangeRequired } from './password-change.decorator';
import {
  REFRESH_COOKIE_NAME,
  clearRefreshCookie,
  readCookie,
  serializeRefreshCookie,
} from './refresh-cookie';
import { PasswordResetService } from './password-reset.service';
import { SameOriginGuard } from './same-origin.guard';
import { SESSION_CONFIG } from './session-config';
import type { SessionConfig } from './session-config';
import type { IssuedRefresh } from './sessions.service';

function firstHeader(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Sesión (RF-01, RF-48, ADR-0021). Ingreso, renovación y cierre llevan `SameOriginGuard` (CSRF) y
 * pertenecen al grupo estricto del limitador de uso; ninguna respuesta de `/api/auth/*` se guarda
 * en cachés (`Cache-Control: no-store`). Rutas del núcleo (M4): sin `@ModuleGate` (ADR-0019).
 */
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly passwordReset: PasswordResetService,
    @Inject(SESSION_CONFIG) private readonly config: SessionConfig,
  ) {}

  /**
   * CU-01 / RF-01: iniciar sesión (documento o correo + contraseña [+ TOTP]). Devuelve el token de
   * acceso en el cuerpo y el de renovación en la cookie `httpOnly`.
   * Con la cuenta bloqueada y la contraseña correcta responde 429 con `Retry-After` (SEG-19).
   */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SameOriginGuard)
  @Header('Cache-Control', 'no-store')
  async login(
    @Body() dto: LoginDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionResponse> {
    try {
      const grant = await this.auth.login(dto.identifier, dto.password, dto.totpCode, {
        sharedDevice: dto.sharedDevice === true,
      });
      this.setRefreshCookie(request, reply, grant.refresh);
      return grant.session;
    } catch (error) {
      if (error instanceof AccountLockedException) {
        void reply.header('Retry-After', String(error.retryAfterSeconds));
      }
      throw error;
    }
  }

  /**
   * RF-48 / ADR-0021 §5: renueva el acceso con la cookie y la rota. Sin cookie, o con una vencida,
   * revocada o reutilizada, responde 401 `session_expired` y borra la cookie.
   */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SameOriginGuard)
  @Header('Cache-Control', 'no-store')
  async refresh(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionResponse> {
    try {
      const grant = await this.auth.refresh(this.refreshTokenOf(request));
      this.setRefreshCookie(request, reply, grant.refresh);
      return grant.session;
    } catch (error) {
      void reply.header('set-cookie', clearRefreshCookie(this.secureFor(request)));
      throw error;
    }
  }

  /** ADR-0021 §6: revoca la familia de la cookie, la borra y responde 204 aunque no haya cookie. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @UseGuards(SameOriginGuard)
  @Header('Cache-Control', 'no-store')
  async logout(
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<void> {
    void reply.header('set-cookie', clearRefreshCookie(this.secureFor(request)));
    await this.auth.logout(this.refreshTokenOf(request));
  }

  /**
   * CU-44 / SEG-12: cambiar la contraseña (también la temporal del primer ingreso). Revoca todas
   * las sesiones del usuario y abre una nueva en este dispositivo (nueva cookie y nuevo acceso).
   */
  @Post('change-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @AllowWhilePasswordChangeRequired()
  @Header('Cache-Control', 'no-store')
  async changePassword(
    @Body() dto: ChangePasswordDto,
    @Req() request: FastifyRequest & AuthenticatedRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<SessionResponse> {
    try {
      const grant = await this.auth.changePassword(
        request.user as AuthenticatedUser,
        dto.currentPassword,
        dto.newPassword,
        {
          totpVerified: request.authPayload?.totp === true,
          currentRefreshToken: this.refreshTokenOf(request),
        },
      );
      this.setRefreshCookie(request, reply, grant.refresh);
      return grant.session;
    } catch (error) {
      if (error instanceof AccountLockedException) {
        void reply.header('Retry-After', String(error.retryAfterSeconds));
      }
      throw error;
    }
  }

  /** SEG-12: solicitar recuperación; siempre responde igual para no enumerar cuentas. */
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SameOriginGuard)
  @Header('Cache-Control', 'no-store')
  forgotPassword(@Body() dto: ForgotPasswordDto): Promise<{ ok: true }> {
    return this.passwordReset.request(dto.email);
  }

  /** SEG-12: consumir el token de recuperación y fijar una contraseña nueva. */
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @UseGuards(SameOriginGuard)
  @Header('Cache-Control', 'no-store')
  resetPassword(@Body() dto: ResetPasswordDto): Promise<{ ok: true }> {
    return this.passwordReset.reset(dto.token, dto.newPassword);
  }

  /** Sesión actual (para restaurar la sesión en la PWA). */
  @Get('me')
  @UseGuards(JwtAuthGuard)
  @AllowWhilePasswordChangeRequired()
  @Header('Cache-Control', 'no-store')
  me(@Req() request: AuthenticatedRequest): AuthenticatedUser {
    return request.user as AuthenticatedUser;
  }

  /** CU-05 / RF-05: iniciar el enrolamiento del segundo factor. */
  @Post('totp/enroll')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @AllowWhilePasswordChangeRequired()
  @Header('Cache-Control', 'no-store')
  enrollTotp(@Req() request: AuthenticatedRequest) {
    return this.auth.startTotpEnrollment(request.user as AuthenticatedUser);
  }

  /** CU-05 / RF-05: activar el segundo factor con un código real. */
  @Post('totp/activate')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard)
  @AllowWhilePasswordChangeRequired()
  @Header('Cache-Control', 'no-store')
  activateTotp(
    @Body() dto: ActivateTotpDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.auth.activateTotp(
      request.user as AuthenticatedUser,
      dto.code,
    );
  }

  private refreshTokenOf(request: { headers: { cookie?: string | string[] } }): string | undefined {
    return readCookie(request.headers.cookie, REFRESH_COOKIE_NAME);
  }

  /**
   * `Secure` siempre en producción. Fuera de ella solo si la página llegó por https: en
   * `http://localhost` (Vite) algunos navegadores descartan las cookies `Secure`.
   */
  private secureFor(request: FastifyRequest): boolean {
    if (this.config.secureCookie === 'always') {
      return true;
    }
    const origin = firstHeader(request.headers.origin)?.trim();
    if (origin !== undefined && origin !== '') {
      return origin.toLowerCase().startsWith('https://');
    }
    return request.protocol === 'https';
  }

  private setRefreshCookie(request: FastifyRequest, reply: FastifyReply, refresh: IssuedRefresh): void {
    void reply.header(
      'set-cookie',
      serializeRefreshCookie(refresh.token, {
        secure: this.secureFor(request),
        maxAgeSeconds: refresh.maxAgeSeconds,
      }),
    );
  }
}
