// interceptors/transform-response/transform-response.interceptor.ts (ganti isinya)
import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { RESPONSE_MESSAGE } from '../../common/decorators/response-message.decorator.js';

export interface StandardResponse<T> {
  success: boolean;
  message: string;
  statusCode: number;
  data: T;
}

@Injectable()
export class TransformResponseInterceptor<T> implements NestInterceptor<T, StandardResponse<T>> {
  constructor(private readonly reflector: Reflector) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<StandardResponse<T>> {
    const response = context.switchToHttp().getResponse();
    const message =
      this.reflector.get<string>(RESPONSE_MESSAGE, context.getHandler()) ?? 'Data berhasil diambil';

    return next.handle().pipe(
      map((data: T) => {
        const statusCode: number = response.statusCode;
        return { success: statusCode >= 200 && statusCode < 300, message, statusCode, data };
      }),
    );
  }
}